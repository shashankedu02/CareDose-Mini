-- Cancel and recompute (T-022): m05_cancel_events, m05_recompute_event, and the
-- hooks in update_resident, stop_prescription and create_prescription.
-- Contract: docs/DATABASE_SCHEMA.md 5.3; parameters and rules exactly as D-059.
-- Questions 1 and 2 of D-059, D-060 and D-061 are provisional until the medical
-- reviewer confirms them.

-- ---------------------------------------------------------------------------
-- The one path that cancels doses. It cancels only a dose with no record at
-- all, so never a recorded or a voided one, and no cause reaches an Overdue or
-- Missed dose. The current time is read again AFTER the locks: a dose that
-- became Overdue while this call waited is kept.
-- ---------------------------------------------------------------------------

create function public.m05_cancel_events(
  p_cause text,
  p_target_id uuid,
  p_from date default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- The date the transaction began, which is what the callers checked against.
  v_started date := (now() at time zone 'Asia/Kolkata')::date;
  v_ids uuid[];
  v_clock timestamptz;
  v_today date;
  v_count integer;
begin
  -- Faults in the calling code, not user errors: no client error code.
  if p_cause is null or p_cause not in (
       'prescription_stopped', 'prescription_replaced', 'resident_inactive',
       'slot_changed')
     or p_target_id is null then
    raise exception 'm05_cancel_events: unknown cause or no target';
  end if;
  if p_cause in ('prescription_stopped', 'prescription_replaced') then
    if p_from is null or p_from < v_started then
      raise exception 'm05_cancel_events: p_from must be today or later';
    end if;
  elsif p_from is not null then
    raise exception 'm05_cancel_events: p_from must be empty for this cause';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  -- Step 1: lock every row that could qualify, in id order. record_dose takes
  -- the same row lock, so a record in progress finishes first. The date limits
  -- here are the widest that can apply; step 2 judges exactly.
  select array_agg(c.id) into v_ids
  from (
    select e.id
    from public.dose_events as e
    where e.state <> 'cancelled'
      and e.current_record_id is null
      and case p_cause
        when 'resident_inactive' then
          e.resident_id = p_target_id and e.local_date >= v_started
        when 'slot_changed' then
          e.round_slot_id = p_target_id and e.local_date > v_started
        else e.prescription_id = p_target_id and e.local_date >= p_from
      end
    order by e.id
    for update
  ) as c;

  -- The clock now, after any wait. now() would be the time before it.
  v_clock := clock_timestamp();
  v_today := (v_clock at time zone 'Asia/Kolkata')::date;

  -- Step 2: a new statement, which sees any record committed during the wait.
  update public.dose_events as e
  set state = 'cancelled',
      cancelled_at = now(),
      cancel_reason = case p_cause
        when 'prescription_replaced' then 'prescription_stopped'
        else p_cause
      end,
      updated_at = now()
  where e.id = any (v_ids)
    and e.state <> 'cancelled'
    and e.current_record_id is null
    -- No row at all: a voided dose is never cancelled.
    and not exists (
      select 1 from public.dose_records as r where r.dose_event_id = e.id)
    and case p_cause
      -- Only times still ahead. An old dose whose time has passed stays.
      when 'prescription_replaced' then e.scheduled_at > v_clock
      -- From the next local day; today is never touched.
      when 'slot_changed' then e.local_date > v_today
      else
        (p_cause <> 'resident_inactive' or e.local_date >= v_today)
        and public.dose_effective_state(
          e.state, false, e.opens_at, e.overdue_at, e.missed_at,
          e.missed_marked_at, v_clock) in ('scheduled', 'due')
    end;

  get diagnostics v_count = row_count;

  -- No audit row here: the caller's row records the action and this count.
  return v_count;
end;
$$;

revoke execute on function public.m05_cancel_events(text, uuid, date)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- What a dose's state is with no valid record, for a void (T-027). It reads
-- one row, writes nothing and takes no lock: the caller holds the row lock.
-- ---------------------------------------------------------------------------

create function public.m05_recompute_event(p_dose_event_id uuid)
returns public.dose_event_state
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_state public.dose_event_state;
begin
  select public.dose_effective_state(
    e.state, false, e.opens_at, e.overdue_at, e.missed_at, e.missed_marked_at)
    into v_state
  from public.dose_events as e
  where e.id = p_dose_event_id;

  if not found then
    raise exception 'm05_recompute_event: no such dose';
  end if;
  return v_state;
end;
$$;

revoke execute on function public.m05_recompute_event(uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The hooks. Each function is as before except for its dose events and the
-- count on its audit row. Replacing a function keeps its grants.
-- ---------------------------------------------------------------------------

create or replace function public.update_resident(
  p_resident_id uuid,
  p_display_name text,
  p_room text,
  p_allergy_note text,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_name text := btrim(p_display_name, E' \t\r\n');
  v_was_active boolean;
  v_active_changes boolean;
  v_details jsonb;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can change a resident.';
  end if;
  v_caller := public.current_staff_id();

  if v_name is null or char_length(v_name) not between 2 and 100 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_display_name: use 2 to 100 characters.';
  end if;
  if p_active is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_active: say whether the resident is active.';
  end if;

  -- FOR NO KEY UPDATE, not FOR UPDATE: it still makes two updates of one
  -- resident wait for each other, but it does not block the foreign key check
  -- of a row that refers to this resident. So whoever holds the dose-events
  -- lock and inserts such rows never waits for us while we wait for that lock.
  select r.active into v_was_active
  from public.residents as r
  where r.id = p_resident_id
  for no key update;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No resident has this id.';
  end if;

  -- The shared dose-events lock (DATABASE_SCHEMA 5.3) is needed only when this
  -- call changes who has events.
  v_active_changes := v_was_active <> p_active;
  if v_active_changes then
    perform pg_advisory_xact_lock(
      hashtextextended('dose_events_maintenance', 0));
  end if;

  update public.residents as r
  set display_name = v_name,
      room = nullif(btrim(p_room, E' \t\r\n'), ''),
      allergy_note = case when btrim(p_allergy_note, E' \t\r\n') = '' then null
                          else p_allergy_note end,
      active = p_active,
      updated_at = now()
  where r.id = p_resident_id;

  v_details := jsonb_build_object(
    'active_changed', v_active_changes, 'active', p_active);

  -- The dose events, in this transaction and under the lock taken above.
  -- Deactivating cancels the scheduled and due unrecorded doses from today;
  -- reactivating creates doses again at once (D-059, D-061).
  if v_active_changes then
    if p_active then
      perform public.m05_generate_events();
    else
      v_details := v_details || jsonb_build_object(
        'events_cancelled',
        public.m05_cancel_events('resident_inactive', p_resident_id));
    end if;
  end if;

  perform public.write_audit(
    v_caller, 'resident.updated', 'resident', p_resident_id, v_details);

  return jsonb_build_object('ok', true, 'resident_id', p_resident_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The resident details are not valid.';
end;
$$;

create or replace function public.stop_prescription(
  p_prescription_id uuid,
  p_effective_on date,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_reason text := nullif(btrim(p_reason, E' \t\r\n'), '');
  v_old record;
  v_cancelled integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'supervisor'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active supervisor can stop a prescription.';
  end if;
  v_caller := public.current_staff_id();

  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  select p.status, p.stopped_at, p.stopped_by, p.stop_reason,
         p.stop_effective_on
    into v_old
  from public.prescriptions as p
  where p.id = p_prescription_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No prescription has this id.';
  end if;
  -- Once the stop date has arrived, nothing about it changes.
  if v_old.status = 'stopped' and v_old.stop_effective_on <= v_today then
    raise exception using errcode = 'P0001', message = 'PRESCRIPTION_INACTIVE',
      detail = 'This prescription is already stopped.';
  end if;
  if v_reason is null then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED',
      detail = 'p_reason: a reason is required.';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_reason: use 3 to 500 characters.';
  end if;
  if p_effective_on is null or not isfinite(p_effective_on)
     or p_effective_on < v_today then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_effective_on: today or later.';
  end if;
  if v_old.status = 'stopped'
     and p_effective_on >= v_old.stop_effective_on then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_effective_on: a stop can only be moved earlier.';
  end if;

  update public.prescriptions as p
  set status = 'stopped',
      stopped_at = now(),
      stopped_by = v_caller,
      stop_reason = v_reason,
      stop_effective_on = p_effective_on
  where p.id = p_prescription_id;

  -- From the stop date, cancels the unrecorded doses that are still scheduled
  -- or due. Overdue and missed ones stay, and earlier dates keep generating.
  v_cancelled := public.m05_cancel_events(
    'prescription_stopped', p_prescription_id, p_effective_on);

  -- The row keeps the latest stop; the audit row keeps the one before (D-050).
  perform public.write_audit(
    v_caller, 'prescription.stopped', 'prescription', p_prescription_id,
    jsonb_build_object(
      'previous_stopped_by', v_old.stopped_by,
      'previous_stop_reason', v_old.stop_reason,
      'previous_stopped_at', v_old.stopped_at,
      'old_stop_effective_on', v_old.stop_effective_on,
      'new_stop_effective_on', p_effective_on,
      'events_cancelled', v_cancelled));

  return jsonb_build_object('ok', true, 'prescription_id', p_prescription_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The stop is not valid.';
end;
$$;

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
    -- The old prescription's unrecorded doses from the first dose date whose
    -- time is still ahead are cancelled. One whose time has passed stays, so no
    -- dose vanishes between the two (D-025). This must come before generation:
    -- a live old dose would stop the new one being created for that round.
    v_details := v_details || jsonb_build_object(
      'events_cancelled',
      public.m05_cancel_events(
        'prescription_replaced', p_replaces_id, p_start_date));
  end if;

  -- Events for the new prescription exist at once. Same transaction, and the
  -- lock is already held (DATABASE_SCHEMA 5.3). Where an earlier prescription
  -- in the chain still has a live event, such as a recorded or a kept one, the
  -- new one gets none for that round time and date.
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
