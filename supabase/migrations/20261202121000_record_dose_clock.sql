-- record_dose judges a dose by the server's clock at the moment of the call,
-- read after the row lock, as m05_cancel_events does (D-059 answer 4, D-070).
-- A dose that turned Missed while the caller waited needs a supervisor, a
-- reason and the Missed mark. Everything else in the function is unchanged.
-- Replacing a function keeps its grants.

create or replace function public.record_dose(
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
  v_now timestamptz;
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

  -- The server's clock now, after any wait for the row. now() is when the call
  -- began, so a dose that turned Missed during the wait would pass as Overdue.
  v_now := clock_timestamp();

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
    v_event.missed_at, v_event.missed_marked_at, v_now);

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
       or v_now > v_event.missed_at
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
