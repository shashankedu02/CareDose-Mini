-- Dose records (T-017): what staff reported, the one write path onto a dose
-- event, and record_dose.
-- Contract: docs/DATABASE_SCHEMA.md 3.8, 4, 5.2 and 5.3; docs/API_DOCUMENTATION.md
-- sections 1 and 3. Choices: D-057.
-- Corrections and voids are T-027. CareDose records what people report; it
-- cannot check that a medicine was taken.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.record_outcome as enum ('given', 'skipped', 'refused');

create type public.record_entry_type as enum ('original', 'correction', 'void');

-- ---------------------------------------------------------------------------
-- Table. Append-only: the first row of a dose is the original, and later rows
-- point to the one they replace. No row is ever changed or deleted.
-- ---------------------------------------------------------------------------

create table public.dose_records (
  id uuid primary key default gen_random_uuid(),
  dose_event_id uuid not null references public.dose_events (id),
  -- Copied from the event, for history queries.
  resident_id uuid not null references public.residents (id),
  sequence_no smallint not null,
  entry_type public.record_entry_type not null,
  supersedes_id uuid references public.dose_records (id),
  outcome public.record_outcome,
  quantity_given numeric(8,2),
  reason text,
  reported_at timestamptz,
  recorded_at timestamptz not null default now(),
  recorded_by uuid not null references public.staff_profiles (id),
  -- The phone's clock at the tap, for finding faults only.
  client_recorded_at timestamptz,
  idempotency_key uuid not null,
  request_hash text not null,
  quantity_differs boolean not null default false,
  recorded_after_missed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint dr_chain_chk check (
    (entry_type = 'original' and supersedes_id is null and sequence_no = 1)
    or (entry_type in ('correction', 'void') and supersedes_id is not null
        and sequence_no > 1 and reason is not null)),
  constraint dr_void_chk check (entry_type <> 'void'
    or (outcome is null and quantity_given is null and reported_at is null)),
  constraint dr_outcome_chk check (entry_type = 'void'
    or (outcome is not null and reported_at is not null)),
  -- NULL-safe: a given dose must have a quantity greater than zero.
  constraint dr_given_chk check (outcome is distinct from 'given'
    or (quantity_given is not null and quantity_given > 0)),
  constraint dr_not_given_chk check (outcome not in ('skipped', 'refused')
    or (quantity_given is null and reason is not null)),
  constraint dr_reason_len_chk check (reason is null
    or length(btrim(reason)) between 3 and 500)
);
alter table public.dose_records enable row level security;

-- Exactly one original can exist for a dose, even under a race.
create unique index dr_one_original_per_event
  on public.dose_records (dose_event_id) where supersedes_id is null;
create unique index dr_supersedes_once
  on public.dose_records (supersedes_id) where supersedes_id is not null;
create unique index dr_idempotency on public.dose_records (idempotency_key);
create unique index dr_sequence
  on public.dose_records (dose_event_id, sequence_no);

create trigger dose_records_forbid_update_delete
  before update or delete on public.dose_records
  for each row execute function public.forbid_update_delete();

-- Read only for signed-in staff; nothing for anyone else (D-037).
revoke all on table public.dose_records
  from public, anon, authenticated, service_role;
grant select on table public.dose_records to authenticated;

create policy dose_records_select on public.dose_records
  for select to authenticated
  using (public.is_active_staff());

alter table public.dose_events
  add foreign key (current_record_id) references public.dose_records (id);

-- ---------------------------------------------------------------------------
-- m05_attach_record: the single write path that puts a record onto its event.
-- p_stamp_missed is true only when record_dose records a dose that is already
-- Missed. A stamp is never cleared. The void case comes with T-027; until then
-- a void is refused here.
-- ---------------------------------------------------------------------------

create function public.m05_attach_record(
  p_dose_event_id uuid,
  p_record_id uuid,
  p_stamp_missed boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One update, so state and current_record_id never disagree.
  update public.dose_events as e
  set current_record_id = r.id,
      state = 'recorded',
      recorded_at = r.recorded_at,
      missed_marked_at = case
        when p_stamp_missed then coalesce(e.missed_marked_at, now())
        else e.missed_marked_at
      end,
      updated_at = now()
  from public.dose_records as r
  where e.id = p_dose_event_id
    and r.id = p_record_id
    and r.dose_event_id = e.id
    and r.entry_type <> 'void'
    and e.state <> 'cancelled';

  if not found then
    raise exception 'm05_attach_record: no such record for this live event';
  end if;
end;
$$;

revoke execute on function public.m05_attach_record(uuid, uuid, boolean)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- record_dose: the first and only original record of a dose.
-- Order: signed in, active caregiver or supervisor, lock the event, replay of
-- the idempotency key, then everything else (API_DOCUMENTATION 1.1).
-- It does not take the dose-events lock: the event's row lock is the one that
-- cancelling also takes (DATABASE_SCHEMA 5.3).
-- ---------------------------------------------------------------------------

create function public.record_dose(
  p_dose_event_id uuid,
  -- Text, not the enum: a bad value must give VALIDATION_FAILED, not a raw error.
  p_outcome text,
  p_quantity_given numeric,
  p_reason text,
  p_reported_at timestamptz,
  p_client_recorded_at timestamptz,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_role public.user_role;
  v_reason text := nullif(btrim(p_reason, E' \t\r\n'), '');
  v_event record;
  v_event_found boolean;
  v_hash text;
  v_previous record;
  v_head record;
  v_state public.dose_event_state;
  v_late_limit_hours integer;
  v_after_missed boolean;
  v_differs boolean;
  v_record_id uuid;
  v_constraint text;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  -- The role is null for anyone who is not active staff.
  v_role := public.current_staff_role();
  if v_role is null or v_role not in
     ('caregiver'::public.user_role, 'supervisor'::public.user_role) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active caregiver or supervisor can record a dose.';
  end if;
  v_caller := public.current_staff_id();

  -- A second call for this dose waits here until the first has finished.
  select e.resident_id, e.state, e.opens_at, e.overdue_at, e.missed_at,
         e.missed_marked_at, e.planned_quantity
    into v_event
  from public.dose_events as e
  where e.id = p_dose_event_id
  for update;
  v_event_found := found;

  if p_idempotency_key is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_idempotency_key: a key is required.';
  end if;

  -- Everything that means something. The time goes in as a number, so that the
  -- session's time zone cannot change the hash. The phone's clock is left out.
  v_hash := encode(sha256(convert_to(jsonb_build_object(
    'function', 'record_dose',
    'caller', v_caller,
    'dose_event_id', p_dose_event_id,
    'outcome', p_outcome,
    'quantity_given', trim_scale(p_quantity_given)::text,
    'reason', v_reason,
    'reported_at', extract(epoch from p_reported_at)::text
  )::text, 'UTF8')), 'hex');

  -- The hash holds the caller and the event, so either one differing conflicts.
  select r.id, r.request_hash into v_previous
  from public.dose_records as r
  where r.idempotency_key = p_idempotency_key;

  if found then
    if v_previous.request_hash <> v_hash then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
        detail = 'This key was already used for something else.';
    end if;
    return jsonb_build_object(
      'ok', true, 'record_id', v_previous.id, 'state', 'recorded',
      'replayed', true);
  end if;

  if not v_event_found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No dose has this id.';
  end if;

  -- Only a dose with no record at all. The newest row is the head of a chain.
  select r.id, r.entry_type into v_head
  from public.dose_records as r
  where r.dose_event_id = p_dose_event_id
  order by r.sequence_no desc
  limit 1;

  if found then
    if v_head.entry_type = 'void' then
      raise exception using errcode = 'P0001', message = 'RECORD_VOIDED',
        detail = 'The record was voided. A supervisor must enter this dose.';
    end if;
    raise exception using errcode = 'P0001', message = 'DOSE_ALREADY_RECORDED',
      detail = 'This dose was already recorded.',
      hint = jsonb_build_object('record_id', v_head.id)::text;
  end if;

  -- Who may record, by the one formula and the times stored on the event
  -- (DATABASE_SCHEMA 5.2).
  v_state := public.dose_effective_state(
    v_event.state, false, v_event.opens_at, v_event.overdue_at,
    v_event.missed_at, v_event.missed_marked_at);

  if v_state = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'STALE_EVENT',
      detail = 'This dose was cancelled.';
  end if;
  if v_state = 'scheduled' then
    raise exception using errcode = 'P0001', message = 'DOSE_NOT_YET_DUE',
      detail = 'Recording has not opened for this dose.';
  end if;

  v_after_missed := v_state = 'missed';
  if v_after_missed then
    -- The limit is read now; it runs from this dose's own missed time (D-036).
    select s.late_entry_limit_hours into strict v_late_limit_hours
    from public.app_settings as s
    where s.id = 1;

    if v_role <> 'supervisor'::public.user_role
       or now() > v_event.missed_at
            + make_interval(hours => v_late_limit_hours) then
      raise exception using errcode = 'P0001',
        message = 'LATE_ENTRY_NOT_ALLOWED',
        detail = 'This dose is Missed and cannot be entered by you now.';
    end if;
  end if;

  if p_outcome is null or not exists (
       select 1 from unnest(enum_range(null::public.record_outcome)) as o (value)
        where o.value::text = p_outcome) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_outcome: given, skipped or refused.';
  end if;

  if p_outcome = 'given' then
    -- Checked before the insert: numeric(8,2) would silently round a third
    -- decimal and so change what was reported.
    if p_quantity_given is null
       or not (p_quantity_given > 0 and p_quantity_given <= 999)
       or p_quantity_given <> round(p_quantity_given, 2) then
      raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
        detail = 'p_quantity_given: above 0, at most 999, at most 2 decimals.';
    end if;
  elsif p_quantity_given is not null then
    -- Refused, not dropped: nothing a person entered is silently thrown away.
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_quantity_given: leave empty unless the dose was given.';
  end if;

  if p_reported_at is null
     or p_reported_at > now() + interval '5 minutes'
     or p_reported_at < v_event.opens_at then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_reported_at: from when recording opened to now.';
  end if;

  v_differs := p_outcome = 'given'
    and p_quantity_given <> v_event.planned_quantity;

  if v_reason is null
     and (p_outcome <> 'given' or v_differs or v_after_missed) then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED',
      detail = 'p_reason: a reason is required.';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_reason: use 3 to 500 characters.';
  end if;

  insert into public.dose_records (
    dose_event_id, resident_id, sequence_no, entry_type, outcome,
    quantity_given, reason, reported_at, recorded_by, client_recorded_at,
    idempotency_key, request_hash, quantity_differs, recorded_after_missed)
  values (
    p_dose_event_id, v_event.resident_id, 1, 'original',
    p_outcome::public.record_outcome, p_quantity_given, v_reason,
    p_reported_at, v_caller, p_client_recorded_at, p_idempotency_key, v_hash,
    v_differs, v_after_missed)
  returning id into v_record_id;

  -- A dose already Missed by time is stamped now, so it stays marked as Missed.
  perform public.m05_attach_record(
    p_dose_event_id, v_record_id, v_after_missed);

  if v_after_missed and v_event.missed_marked_at is null then
    -- Missed is set by the system, so the row names no person.
    perform public.write_audit(
      null, 'dose.missed', 'dose_event', p_dose_event_id);
  end if;

  -- Ids and codes only: the reason stays on the record.
  perform public.write_audit(
    v_caller, 'dose.recorded', 'dose_record', v_record_id,
    jsonb_build_object(
      'dose_event_id', p_dose_event_id, 'outcome', p_outcome));

  return jsonb_build_object(
    'ok', true, 'record_id', v_record_id, 'state', 'recorded',
    'replayed', false);
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    -- The same key used for another dose at the same moment.
    if v_constraint = 'dr_idempotency' then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
        detail = 'This key was already used for something else.';
    end if;
    -- The unique indexes behind the row lock: another record got there first.
    raise exception using errcode = 'P0001', message = 'DOSE_ALREADY_RECORDED',
      detail = 'This dose was already recorded.',
      hint = jsonb_build_object('record_id', (
        select r.id from public.dose_records as r
         where r.dose_event_id = p_dose_event_id
         order by r.sequence_no desc limit 1))::text;
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The record is not valid.';
end;
$$;

-- Callable by signed-in users only; the function checks role and activity.
revoke execute on function
  public.record_dose(uuid, text, numeric, text, timestamptz, timestamptz, uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.record_dose(uuid, text, numeric, text, timestamptz, timestamptz, uuid)
  to authenticated;
