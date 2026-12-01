-- Prescriptions (T-014): the two tables and the two functions that write them.
-- Contract: docs/DATABASE_SCHEMA.md 3.5 and 3.6, docs/API_DOCUMENTATION.md
-- section 3. Choices: DECISIONS D-048 to D-050 and D-054.
-- No dose event is created or cancelled here (D-021).

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.dose_unit as enum
  ('tablet', 'capsule', 'ml', 'drops', 'puff', 'sachet', 'other');

create type public.prescription_status as enum ('active', 'stopped');

-- ---------------------------------------------------------------------------
-- Tables. A prescription is stored as the supervisor enters it, and is never
-- changed except to stop it (D-009). Text rules are enforced by the function,
-- the only writer. No check uses today's date (D-027).
-- ---------------------------------------------------------------------------

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.residents (id),
  medicine_name text not null,
  strength_text text,
  dose_quantity numeric(8,2) not null
    constraint prescriptions_dose_quantity_positive check (dose_quantity > 0),
  dose_unit public.dose_unit not null,
  instruction_note text,
  doctor_name text not null,
  prescribed_on date not null,
  start_date date not null,
  end_date date,
  status public.prescription_status not null default 'active',
  stopped_at timestamptz,
  stopped_by uuid references public.staff_profiles (id),
  stop_reason text,
  stop_effective_on date,
  idempotency_key uuid not null,
  request_hash text not null,
  replaces_prescription_id uuid references public.prescriptions (id),
  created_at timestamptz not null default now(),
  created_by uuid not null references public.staff_profiles (id),
  constraint prescriptions_dates_in_order
    check (end_date is null or end_date >= start_date),
  -- All four are empty while active and all are set when stopped.
  constraint prescriptions_stop_fields check (
    (status = 'active' and num_nonnulls(
      stopped_at, stopped_by, stop_reason, stop_effective_on) = 0)
    or (status = 'stopped' and num_nonnulls(
      stopped_at, stopped_by, stop_reason, stop_effective_on) = 4)),
  constraint prescriptions_idempotency unique (idempotency_key, created_by)
);
alter table public.prescriptions enable row level security;

create table public.prescription_slots (
  prescription_id uuid not null references public.prescriptions (id),
  round_slot_id uuid not null references public.round_slots (id),
  primary key (prescription_id, round_slot_id)
);
alter table public.prescription_slots enable row level security;

-- Read only for signed-in staff; nothing for anyone else (D-037).
revoke all on table public.prescriptions, public.prescription_slots
  from public, anon, authenticated, service_role;
grant select on table public.prescriptions, public.prescription_slots
  to authenticated;

create policy prescriptions_select on public.prescriptions
  for select to authenticated
  using (public.is_active_staff());

create policy prescription_slots_select on public.prescription_slots
  for select to authenticated
  using (public.is_active_staff());

-- ---------------------------------------------------------------------------
-- create_prescription: adds one, and with p_replaces_id stops the old one in
-- the same transaction. Order: signed in, active supervisor, dose-events lock,
-- replay of the idempotency key, then everything else.
-- Code holding that lock never locks a resident row (D-039).
-- ---------------------------------------------------------------------------

create function public.create_prescription(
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

  -- T-016 adds the call to m05_generate_events HERE, under the same lock.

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
-- stop_prescription: stops an active one, or moves a stop that is still in the
-- future to an EARLIER date, also a stop made by a replacement (D-054).
-- ---------------------------------------------------------------------------

create function public.stop_prescription(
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

  -- T-022 adds the stop hook HERE: m05_cancel_events for events from
  -- p_effective_on with no record whose effective state is scheduled or due.

  -- The row keeps the latest stop; the audit row keeps the one before (D-050).
  perform public.write_audit(
    v_caller, 'prescription.stopped', 'prescription', p_prescription_id,
    jsonb_build_object(
      'previous_stopped_by', v_old.stopped_by,
      'previous_stop_reason', v_old.stop_reason,
      'previous_stopped_at', v_old.stopped_at,
      'old_stop_effective_on', v_old.stop_effective_on,
      'new_stop_effective_on', p_effective_on));

  return jsonb_build_object('ok', true, 'prescription_id', p_prescription_id);
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The stop is not valid.';
end;
$$;

-- Callable by signed-in users only; the functions check role and activity.
revoke execute on function
  public.create_prescription(
    uuid, text, text, numeric, text, text, text, date, date, date, uuid[],
    uuid, uuid),
  public.stop_prescription(uuid, date, text)
  from public, anon, authenticated, service_role;
grant execute on function
  public.create_prescription(
    uuid, text, text, numeric, text, text, text, date, date, date, uuid[],
    uuid, uuid),
  public.stop_prescription(uuid, date, text)
  to authenticated;
