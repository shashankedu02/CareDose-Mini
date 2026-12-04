-- Corrections, voids and re-entry (T-027), and the chain view they are read by.
-- Contract: docs/DATABASE_SCHEMA.md 3.8, 5.1 to 5.3 and 6; docs/API_DOCUMENTATION.md
-- sections 1, 3 and 4.2. Choices: D-077.
-- Nothing is changed or deleted: a correction or a void is a new row that points
-- to the one it replaces. CareDose records what people report; it cannot check
-- that a medicine was taken.

-- ---------------------------------------------------------------------------
-- m05_attach_record, now also for a void. As before for an original, and for a
-- correction. For a void one UPDATE clears the current record and sets the state
-- the times give, because dose_events_recorded_chk would refuse two steps. A
-- stamp is never cleared. Replacing a function keeps its grants.
-- ---------------------------------------------------------------------------

create or replace function public.m05_attach_record(
  p_dose_event_id uuid,
  p_record_id uuid,
  p_stamp_missed boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type public.record_entry_type;
begin
  select r.entry_type into v_type
  from public.dose_records as r
  where r.id = p_record_id and r.dose_event_id = p_dose_event_id;

  if not found then
    raise exception 'm05_attach_record: no such record for this live event';
  end if;

  if v_type = 'void' then
    if p_stamp_missed then
      raise exception 'm05_attach_record: a void never stamps Missed';
    end if;
    update public.dose_events as e
    set current_record_id = null,
        state = public.m05_recompute_event(e.id),
        recorded_at = null,
        updated_at = now()
    where e.id = p_dose_event_id
      and e.state <> 'cancelled';
  else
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
      and e.state <> 'cancelled';
  end if;

  if not found then
    raise exception 'm05_attach_record: no such record for this live event';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- correct_dose_record: a supervisor replaces the head of a dose's chain, which
-- may be a record or a void (re-entry). A reason is always required.
-- Order: signed in, active supervisor, lock the event, replay of the key, then
-- everything else (API_DOCUMENTATION 1.1).
-- ---------------------------------------------------------------------------

create function public.correct_dose_record(
  p_dose_event_id uuid,
  p_expected_head_id uuid,
  -- Text, not the enum: a bad value must give VALIDATION_FAILED, not a raw error.
  p_outcome text,
  p_quantity_given numeric,
  p_reason text,
  p_reported_at timestamptz,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_reason text := nullif(btrim(p_reason, E' \t\r\n'), '');
  v_event record;
  v_event_found boolean;
  v_now timestamptz;
  v_hash text;
  v_previous record;
  v_head record;
  v_after_missed boolean;
  v_differs boolean;
  v_record_id uuid;
  v_constraint text;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can correct a record.';
  end if;
  v_caller := public.current_staff_id();

  -- The same row lock that recording and cancelling take.
  select e.resident_id, e.state, e.opens_at, e.overdue_at, e.missed_at,
         e.missed_marked_at, e.planned_quantity
    into v_event
  from public.dose_events as e
  where e.id = p_dose_event_id
  for update;
  v_event_found := found;

  -- The server's clock now, after any wait for the row (D-070).
  v_now := clock_timestamp();

  if p_idempotency_key is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_idempotency_key: a key is required.';
  end if;

  v_hash := encode(sha256(convert_to(jsonb_build_object(
    'function', 'correct_dose_record',
    'caller', v_caller,
    'dose_event_id', p_dose_event_id,
    'expected_head_id', p_expected_head_id,
    'outcome', p_outcome,
    'quantity_given', trim_scale(p_quantity_given)::text,
    'reason', v_reason,
    'reported_at', extract(epoch from p_reported_at)::text
  )::text, 'UTF8')), 'hex');

  -- Before the head check, so a retry after a lost reply is not STALE_RECORD.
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

  select r.id, r.entry_type, r.sequence_no into v_head
  from public.dose_records as r
  where r.dose_event_id = p_dose_event_id
  order by r.sequence_no desc
  limit 1;

  -- Someone else changed it, or there is nothing to correct.
  if not found or v_head.id is distinct from p_expected_head_id then
    raise exception using errcode = 'P0001', message = 'STALE_RECORD',
      detail = 'The record changed. Reload it.';
  end if;

  if p_outcome is null or not exists (
       select 1 from unnest(enum_range(null::public.record_outcome)) as o (value)
        where o.value::text = p_outcome) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_outcome: given, skipped or refused.';
  end if;

  if p_outcome = 'given' then
    -- Checked before the insert: numeric(8,2) would silently round.
    if p_quantity_given is null
       or not (p_quantity_given > 0 and p_quantity_given <= 999)
       or p_quantity_given <> round(p_quantity_given, 2) then
      raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
        detail = 'p_quantity_given: above 0, at most 999, at most 2 decimals.';
    end if;
  elsif p_quantity_given is not null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_quantity_given: leave empty unless the dose was given.';
  end if;

  if p_reported_at is null
     or p_reported_at > v_now + interval '5 minutes'
     or p_reported_at < v_event.opens_at then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_reported_at: from when recording opened to now.';
  end if;

  if v_reason is null then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED',
      detail = 'p_reason: a reason is required.';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_reason: use 3 to 500 characters.';
  end if;

  -- A re-entry after a void is a dose with no valid record. If time has made it
  -- Missed, it is recorded after being Missed. A correction of a record is not:
  -- the dose was recorded. There is no time limit for either.
  v_after_missed := v_head.entry_type = 'void'
    and public.dose_effective_state(
          v_event.state, false, v_event.opens_at, v_event.overdue_at,
          v_event.missed_at, v_event.missed_marked_at, v_now) = 'missed';

  v_differs := p_outcome = 'given'
    and p_quantity_given <> v_event.planned_quantity;

  insert into public.dose_records (
    dose_event_id, resident_id, sequence_no, entry_type, supersedes_id,
    outcome, quantity_given, reason, reported_at, recorded_by,
    idempotency_key, request_hash, quantity_differs, recorded_after_missed)
  values (
    p_dose_event_id, v_event.resident_id, v_head.sequence_no + 1,
    'correction', v_head.id, p_outcome::public.record_outcome,
    p_quantity_given, v_reason, p_reported_at, v_caller, p_idempotency_key,
    v_hash, v_differs, v_after_missed)
  returning id into v_record_id;

  perform public.m05_attach_record(
    p_dose_event_id, v_record_id, v_after_missed);

  if v_after_missed and v_event.missed_marked_at is null then
    perform public.write_audit(
      null, 'dose.missed', 'dose_event', p_dose_event_id);
  end if;

  -- Ids and codes only: the reason stays on the record.
  perform public.write_audit(
    v_caller, 'dose.corrected', 'dose_record', v_record_id,
    jsonb_build_object(
      'dose_event_id', p_dose_event_id, 'supersedes_id', v_head.id,
      'outcome', p_outcome));

  return jsonb_build_object(
    'ok', true, 'record_id', v_record_id, 'state', 'recorded',
    'replayed', false);
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'dr_idempotency' then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
        detail = 'This key was already used for something else.';
    end if;
    raise exception using errcode = 'P0001', message = 'STALE_RECORD',
      detail = 'The record changed. Reload it.';
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The record is not valid.';
end;
$$;

revoke execute on function public.correct_dose_record(
  uuid, uuid, text, numeric, text, timestamptz, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.correct_dose_record(
  uuid, uuid, text, numeric, text, timestamptz, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- void_dose_record: a supervisor removes the standing record. The rows stay;
-- the dose has no record again, in the state its times give, and only a
-- supervisor can enter it again (correct_dose_record on the void).
-- ---------------------------------------------------------------------------

create function public.void_dose_record(
  p_dose_event_id uuid,
  p_expected_head_id uuid,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_reason text := nullif(btrim(p_reason, E' \t\r\n'), '');
  v_event record;
  v_event_found boolean;
  v_hash text;
  v_previous record;
  v_head record;
  v_record_id uuid;
  v_constraint text;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can remove a record.';
  end if;
  v_caller := public.current_staff_id();

  select e.resident_id into v_event
  from public.dose_events as e
  where e.id = p_dose_event_id
  for update;
  v_event_found := found;

  if p_idempotency_key is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_idempotency_key: a key is required.';
  end if;

  v_hash := encode(sha256(convert_to(jsonb_build_object(
    'function', 'void_dose_record',
    'caller', v_caller,
    'dose_event_id', p_dose_event_id,
    'expected_head_id', p_expected_head_id,
    'reason', v_reason
  )::text, 'UTF8')), 'hex');

  -- Before the head check, so a retry after a lost reply is not NOT_RECORDED.
  select r.id, r.request_hash into v_previous
  from public.dose_records as r
  where r.idempotency_key = p_idempotency_key;

  if found then
    if v_previous.request_hash <> v_hash then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
        detail = 'This key was already used for something else.';
    end if;
    -- No state: the dose may have been entered again since.
    return jsonb_build_object(
      'ok', true, 'record_id', v_previous.id, 'replayed', true);
  end if;

  if not v_event_found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No dose has this id.';
  end if;

  select r.id, r.entry_type, r.sequence_no into v_head
  from public.dose_records as r
  where r.dose_event_id = p_dose_event_id
  order by r.sequence_no desc
  limit 1;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_RECORDED',
      detail = 'This dose has no record.';
  end if;
  if v_head.id is distinct from p_expected_head_id then
    raise exception using errcode = 'P0001', message = 'STALE_RECORD',
      detail = 'The record changed. Reload it.';
  end if;
  if v_head.entry_type = 'void' then
    raise exception using errcode = 'P0001', message = 'NOT_RECORDED',
      detail = 'The record was already removed.';
  end if;

  if v_reason is null then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED',
      detail = 'p_reason: a reason is required.';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_reason: use 3 to 500 characters.';
  end if;

  insert into public.dose_records (
    dose_event_id, resident_id, sequence_no, entry_type, supersedes_id,
    reason, recorded_by, idempotency_key, request_hash)
  values (
    p_dose_event_id, v_event.resident_id, v_head.sequence_no + 1, 'void',
    v_head.id, v_reason, v_caller, p_idempotency_key, v_hash)
  returning id into v_record_id;

  perform public.m05_attach_record(p_dose_event_id, v_record_id, false);

  perform public.write_audit(
    v_caller, 'dose.voided', 'dose_record', v_record_id,
    jsonb_build_object(
      'dose_event_id', p_dose_event_id, 'supersedes_id', v_head.id));

  return jsonb_build_object(
    'ok', true, 'record_id', v_record_id, 'replayed', false);
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'dr_idempotency' then
      raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT',
        detail = 'This key was already used for something else.';
    end if;
    raise exception using errcode = 'P0001', message = 'STALE_RECORD',
      detail = 'The record changed. Reload it.';
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The record is not valid.';
end;
$$;

revoke execute on function public.void_dose_record(uuid, uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.void_dose_record(uuid, uuid, text, uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- v_dose_record_chain: every row of a dose's chain, the original first. It runs
-- with the caller's rights; only the staff names come from v_staff_names.
-- ---------------------------------------------------------------------------

create view public.v_dose_record_chain
with (security_invoker = true)
as
select
  r.id as record_id,
  r.dose_event_id,
  r.sequence_no,
  r.entry_type,
  r.outcome,
  r.quantity_given,
  r.reason,
  r.reported_at,
  r.recorded_at,
  who.full_name as recorded_by_name,
  r.recorded_after_missed
from public.dose_records as r
left join public.v_staff_names as who on who.id = r.recorded_by;

revoke all on public.v_dose_record_chain
  from public, anon, authenticated, service_role;
grant select on public.v_dose_record_chain to authenticated;
