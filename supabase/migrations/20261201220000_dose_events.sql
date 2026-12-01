-- Dose events (T-016): the table, the one state formula, generation, the cron
-- job, and the generation call in create_prescription.
-- Contract: docs/DATABASE_SCHEMA.md 3.7, 5.1, 5.3 and 5.4. Choices: D-056.
-- Nothing here cancels an event. The stop, replace and deactivation hooks are
-- T-022 (D-021); until then those changes leave generated events in place.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.dose_event_state as enum
  ('scheduled', 'due', 'overdue', 'missed', 'recorded', 'cancelled');

-- ---------------------------------------------------------------------------
-- Table. One row per expected dose. Only the m05_ functions write it (and
-- advance_dose_states, a later task).
-- ---------------------------------------------------------------------------

create table public.dose_events (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents (id),
  prescription_id uuid not null references public.prescriptions (id),
  round_slot_id uuid not null references public.round_slots (id),
  -- The label at generation, so renaming a round time changes no event.
  slot_label text not null,
  -- The Asia/Kolkata date of the dose.
  local_date date not null,
  scheduled_at timestamptz not null,
  opens_at timestamptz not null,
  overdue_at timestamptz not null,
  missed_at timestamptz not null,
  planned_quantity numeric(8,2) not null,
  dose_unit public.dose_unit not null,
  state public.dose_event_state not null default 'scheduled',
  overdue_marked_at timestamptz,
  missed_marked_at timestamptz,
  -- The foreign key comes with dose_records.
  current_record_id uuid,
  recorded_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text
    constraint dose_events_cancel_reason_chk check (cancel_reason in
      ('prescription_stopped', 'resident_inactive', 'slot_changed')),
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint dose_events_cancel_chk
    check ((state = 'cancelled') = (cancelled_at is not null)),
  constraint dose_events_recorded_chk
    check ((state = 'recorded') = (current_record_id is not null)),
  constraint dose_events_times_chk check (opens_at <= scheduled_at
    and scheduled_at < overdue_at and overdue_at < missed_at)
);
alter table public.dose_events enable row level security;

-- One live event per prescription, round time and local date.
create unique index dose_events_one_live_per_slot_day
  on public.dose_events (prescription_id, round_slot_id, local_date)
  where state <> 'cancelled';
create index dose_events_time_idx on public.dose_events (scheduled_at);
create index dose_events_resident_idx
  on public.dose_events (resident_id, scheduled_at desc);
create index dose_events_open_idx on public.dose_events (scheduled_at)
  where state in ('scheduled', 'due', 'overdue');

-- Read only for signed-in staff; nothing for anyone else (D-037).
revoke all on table public.dose_events
  from public, anon, authenticated, service_role;
grant select on table public.dose_events to authenticated;

create policy dose_events_select on public.dose_events
  for select to authenticated
  using (public.is_active_staff());

-- ---------------------------------------------------------------------------
-- The one formula for a dose's state (DATABASE_SCHEMA 5.1). Not security
-- definer: it reads nothing. Signed-in users may call it, because views run it
-- as the caller.
-- ---------------------------------------------------------------------------

create function public.dose_effective_state(
  p_state public.dose_event_state, p_has_record boolean,
  p_opens_at timestamptz, p_overdue_at timestamptz, p_missed_at timestamptz,
  p_missed_marked_at timestamptz, p_now timestamptz default now())
returns public.dose_event_state
language sql
stable
set search_path = ''
as $$
  select case
    when p_state = 'cancelled' then 'cancelled'
    when p_has_record then 'recorded'
    when p_missed_marked_at is not null or p_now >= p_missed_at then 'missed'
    when p_now >= p_overdue_at then 'overdue'
    when p_now >= p_opens_at then 'due'
    else 'scheduled' end::public.dose_event_state
$$;

revoke execute on function public.dose_effective_state(
    public.dose_event_state, boolean, timestamptz, timestamptz, timestamptz,
    timestamptz, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.dose_effective_state(
    public.dose_event_state, boolean, timestamptz, timestamptz, timestamptz,
    timestamptz, timestamptz)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Generation (DATABASE_SCHEMA 5.3). Safe to run again. It returns how many
-- events it added. It reads residents without locking them (D-039).
-- ---------------------------------------------------------------------------

create function public.m05_generate_events()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings record;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_until timestamptz;
  v_last_date date;
  v_count integer;
begin
  -- Before any prescription, resident or round time is read. A caller that
  -- already holds it takes it again at no cost.
  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  -- STRICT: without the settings row this fails loudly, never adds nothing.
  select s.early_record_minutes, s.overdue_after_minutes,
         s.missed_after_minutes, s.event_horizon_hours
    into strict v_settings
  from public.app_settings as s
  where s.id = 1;

  v_until := now() + make_interval(hours => v_settings.event_horizon_hours);
  v_last_date := (v_until at time zone 'Asia/Kolkata')::date;

  -- Every earlier prescription in the replacement chain of each one that can
  -- still have events. A chain ends, because a prescription can only replace
  -- one that already existed.
  with recursive earlier (prescription_id, earlier_id) as (
    select p.id, p.replaces_prescription_id
      from public.prescriptions as p
     where p.replaces_prescription_id is not null
       and (p.stop_effective_on is null or p.stop_effective_on > v_today)
    union all
    select e.prescription_id, p.replaces_prescription_id
      from earlier as e
      join public.prescriptions as p on p.id = e.earlier_id
     where p.replaces_prescription_id is not null
  )
  insert into public.dose_events (
    resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
  select
    p.resident_id, p.id, r.id, r.label, d.local_date,
    t.scheduled_at,
    t.scheduled_at
      - make_interval(mins => v_settings.early_record_minutes),
    t.scheduled_at
      + make_interval(mins => v_settings.overdue_after_minutes),
    t.scheduled_at
      + make_interval(mins => v_settings.missed_after_minutes),
    p.dose_quantity, p.dose_unit
  from (
    -- At most five dates: the horizon is at most 96 hours.
    select v_today + g.n as local_date
      from generate_series(0, v_last_date - v_today) as g (n)
  ) as d
  join public.prescriptions as p
    on p.start_date <= d.local_date
   and d.local_date <= coalesce(p.end_date, d.local_date)
   -- A stop that is still ahead keeps generating until its date.
   and (p.status = 'active' or p.stop_effective_on > d.local_date)
   and (p.stop_effective_on is null or d.local_date < p.stop_effective_on)
  join public.residents as res on res.id = p.resident_id and res.active
  join public.prescription_slots as ps on ps.prescription_id = p.id
  join public.round_slots as r on r.id = ps.round_slot_id and r.active
  cross join lateral (
    select (d.local_date + r.slot_time) at time zone 'Asia/Kolkata'
      as scheduled_at
  ) as t
  -- Never in the past, and no further ahead than the horizon.
  where t.scheduled_at >= now()
    and t.scheduled_at <= v_until
    -- Nobody is prompted twice for one round along a replacement chain.
    and not exists (
      select 1
        from earlier as e
        join public.dose_events as live on live.prescription_id = e.earlier_id
       where e.prescription_id = p.id
         and live.round_slot_id = r.id
         and live.local_date = d.local_date
         and live.state <> 'cancelled')
  on conflict (prescription_id, round_slot_id, local_date)
    where state <> 'cancelled'
    do nothing;

  get diagnostics v_count = row_count;

  -- The system generates events, so the row names no person.
  perform public.write_audit(
    null, 'events.generated', 'dose_event', null,
    jsonb_build_object('count', v_count));

  return v_count;
end;
$$;

revoke execute on function public.m05_generate_events()
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- create_prescription, as in 20261201210000 with one change: it now calls
-- m05_generate_events. Replacing a function keeps its grants.
-- ---------------------------------------------------------------------------

create or replace function public.create_prescription(
  p_resident_id uuid,
  p_medicine_name text,
  p_strength_text text,
  p_dose_quantity numeric,
  -- Text, not the enum: a bad value must give VALIDATION_FAILED, not a raw error.
  p_dose_unit text,
  p_instruction_note text,
  p_doctor_name text,
  p_prescribed_on date,
  p_start_date date,
  p_end_date date,
  p_slot_ids uuid[],
  p_replaces_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  -- Only the ends are trimmed; a blank optional text becomes null.
  v_medicine text := btrim(p_medicine_name, E' \t\r\n');
  v_strength text := nullif(btrim(p_strength_text, E' \t\r\n'), '');
  v_note text := nullif(btrim(p_instruction_note, E' \t\r\n'), '');
  v_doctor text := btrim(p_doctor_name, E' \t\r\n');
  v_hash text;
  v_previous record;
  v_old record;
  v_resident_active boolean;
  v_slot_count integer := cardinality(p_slot_ids);
  v_prescription_id uuid;
  v_details jsonb;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can add a prescription.';
  end if;
  v_caller := public.current_staff_id();

  -- Taken before any prescription, resident or slot row is read
  -- (DATABASE_SCHEMA 5.3). It also makes two uses of one key wait their turn.
  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  if p_idempotency_key is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_idempotency_key: a key is required.';
  end if;

  -- Everything that means something, in the form it would be stored, so that a
  -- retry matches whatever order the times or padding arrive in.
  v_hash := encode(sha256(convert_to(jsonb_build_object(
    'function', 'create_prescription',
    'caller', v_caller,
    'resident_id', p_resident_id,
    'medicine_name', v_medicine,
    'strength_text', v_strength,
    'dose_quantity', trim_scale(p_dose_quantity)::text,
    'dose_unit', p_dose_unit,
    'instruction_note', v_note,
    'doctor_name', v_doctor,
    'prescribed_on', p_prescribed_on,
    'start_date', p_start_date,
    'end_date', p_end_date,
    'slot_ids', (select jsonb_agg(s.id order by s.id)
                   from unnest(p_slot_ids) as s (id)),
    'replaces_id', p_replaces_id
  )::text, 'UTF8')), 'hex');

  -- The key is looked up across all callers, and before the old prescription:
  -- a retried replacement gets its first result, not PRESCRIPTION_INACTIVE.
  select p.id, p.created_by, p.request_hash into v_previous
  from public.prescriptions as p
  where p.idempotency_key = p_idempotency_key
  limit 1;

  if found then
    if v_previous.created_by <> v_caller
       or v_previous.request_hash <> v_hash then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
        detail = 'This key was already used for something else.';
    end if;
    return jsonb_build_object(
      'ok', true, 'prescription_id', v_previous.id, 'replayed', true);
  end if;

  -- Input rules (API_DOCUMENTATION 3.1, D-048).
  if v_medicine is null or char_length(v_medicine) not between 2 and 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_medicine_name: use 2 to 100 characters.';
  end if;
  if char_length(v_strength) > 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_strength_text: use at most 100 characters.';
  end if;
  -- Checked before the insert: numeric(8,2) would silently round a third
  -- decimal and so change the dose.
  if p_dose_quantity is null
     or not (p_dose_quantity > 0 and p_dose_quantity <= 999)
     or p_dose_quantity <> round(p_dose_quantity, 2) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_dose_quantity: above 0, at most 999, at most 2 decimals.';
  end if;
  if p_dose_unit is null or not exists (
       select 1 from unnest(enum_range(null::public.dose_unit)) as u (value)
        where u.value::text = p_dose_unit) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_dose_unit: choose one of the units.';
  end if;
  if char_length(v_note) > 500 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_instruction_note: use at most 500 characters.';
  end if;
  if p_dose_unit = 'other' and v_note is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_instruction_note: required when the unit is other.';
  end if;
  if v_doctor is null or char_length(v_doctor) not between 2 and 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_doctor_name: use 2 to 100 characters.';
  end if;
  if p_prescribed_on is null or not isfinite(p_prescribed_on)
     or p_prescribed_on > v_today then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_prescribed_on: a date that is not in the future.';
  end if;
  if p_start_date is null or not isfinite(p_start_date) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_start_date: a date is required.';
  end if;
  if p_end_date is not null
     and (not isfinite(p_end_date) or p_end_date < p_start_date) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_end_date: not before the start date.';
  end if;
  -- An end date in the past would never prompt anyone.
  if p_end_date < v_today then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_end_date: not before today.';
  end if;
  -- A nested list is refused first: array_position raises a raw error for one.
  if v_slot_count is null or v_slot_count < 1
     or array_ndims(p_slot_ids) <> 1 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_slot_ids: at least one active round time, each once.';
  end if;
  if array_position(p_slot_ids, null) is not null
     or (select count(distinct s.id)
           from unnest(p_slot_ids) as s (id)) <> v_slot_count
     or (select count(*) from public.round_slots as r
          where r.id = any (p_slot_ids) and r.active) <> v_slot_count then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_slot_ids: at least one active round time, each once.';
  end if;

  -- A plain read: this transaction holds the dose-events lock (D-039).
  select r.active into v_resident_active
  from public.residents as r
  where r.id = p_resident_id;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No resident has this id.';
  end if;
  if not v_resident_active then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_resident_id: the resident is inactive.';
  end if;

  if p_replaces_id is not null then
    -- The first dose date is the supervisor's, never calculated (D-019).
    if p_start_date < v_today then
      raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
        detail = 'p_start_date: today or later for a replacement.';
    end if;

    select p.resident_id, p.status, p.stopped_at, p.stopped_by, p.stop_reason,
           p.stop_effective_on
      into v_old
    from public.prescriptions as p
    where p.id = p_replaces_id
    for update;

    if not found then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND',
        detail = 'No prescription has this id.';
    end if;
    if v_old.resident_id <> p_resident_id then
      raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
        detail = 'p_replaces_id: it belongs to another resident.';
    end if;
    -- One replacement each, so a chain never branches (D-054). Otherwise two
    -- successors would both be active.
    if exists (select 1 from public.prescriptions as p
                where p.replaces_prescription_id = p_replaces_id) then
      raise exception using errcode = 'P0001', message = 'PRESCRIPTION_INACTIVE',
        detail = 'This prescription already has a replacement.';
    end if;
    -- A stop still in the future may be kept or moved earlier (D-049).
    if v_old.status = 'stopped'
       and (v_old.stop_effective_on <= v_today
            or p_start_date > v_old.stop_effective_on) then
      raise exception using errcode = 'P0001', message = 'PRESCRIPTION_INACTIVE',
        detail = 'This prescription is already stopped.';
    end if;
    -- Nothing may start while an earlier prescription in the chain still runs
    -- (D-054). The whole chain, because a stop in the middle can be earlier.
    if exists (
      with recursive earlier (id) as (
        select p.replaces_prescription_id
          from public.prescriptions as p
         where p.id = p_replaces_id
        union all
        select p.replaces_prescription_id
          from public.prescriptions as p
          join earlier as e on p.id = e.id
      )
      select 1
        from earlier as e
        join public.prescriptions as p on p.id = e.id
       where p.stop_effective_on > p_start_date
    ) then
      raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
        detail = 'p_start_date: an earlier prescription is still running then.';
    end if;
  end if;

  insert into public.prescriptions (
    resident_id, medicine_name, strength_text, dose_quantity, dose_unit,
    instruction_note, doctor_name, prescribed_on, start_date, end_date,
    idempotency_key, request_hash, replaces_prescription_id, created_by)
  values (
    p_resident_id, v_medicine, v_strength, p_dose_quantity,
    p_dose_unit::public.dose_unit, v_note, v_doctor, p_prescribed_on,
    p_start_date, p_end_date, p_idempotency_key, v_hash, p_replaces_id,
    v_caller)
  returning id into v_prescription_id;

  insert into public.prescription_slots (prescription_id, round_slot_id)
  select v_prescription_id, s.id from unnest(p_slot_ids) as s (id);

  v_details := jsonb_build_object('resident_id', p_resident_id);

  if p_replaces_id is not null then
    update public.prescriptions as p
    set status = 'stopped',
        stopped_at = now(),
        stopped_by = v_caller,
        stop_reason = 'Replaced by a new prescription',
        stop_effective_on = p_start_date
    where p.id = p_replaces_id;

    -- The stop that was overwritten, if there was one (D-050). The reason is
    -- the one free text an audit row may hold.
    v_details := v_details || jsonb_build_object(
      'replaces_prescription_id', p_replaces_id,
      'previous_stopped_by', v_old.stopped_by,
      'previous_stop_reason', v_old.stop_reason,
      'previous_stopped_at', v_old.stopped_at,
      'old_stop_effective_on', v_old.stop_effective_on,
      'new_stop_effective_on', p_start_date);
    -- T-022 adds the replacement hook HERE: m05_cancel_events for the old
    -- prescription's unrecorded events from p_start_date still in the future.
  end if;

  -- Events for the new prescription exist at once. Same transaction, and the
  -- lock is already held (DATABASE_SCHEMA 5.3). Nothing is cancelled here, so
  -- where an earlier prescription in the chain has a live event, the new one
  -- gets none for that round time and date.
  perform public.m05_generate_events();

  perform public.write_audit(
    v_caller, 'prescription.created', 'prescription', v_prescription_id,
    v_details);

  return jsonb_build_object(
    'ok', true, 'prescription_id', v_prescription_id, 'replayed', false);
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
      detail = 'This key was already used for something else.';
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The prescription details are not valid.';
end;
$$;

-- ---------------------------------------------------------------------------
-- Every 30 minutes (DATABASE_SCHEMA 5.4). Cron schedules are read as UTC.
-- ---------------------------------------------------------------------------

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'generate_events', '*/30 * * * *',
  'select public.m05_generate_events()');
