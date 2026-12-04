-- Settings and round times (T-031): update_settings, create_round_slot,
-- update_round_slot and their effect on doses.
-- Contract: docs/DATABASE_SCHEMA.md 3.1, 3.2 and 5.3; docs/API_DOCUMENTATION.md
-- sections 3 and 4.2. Choices: D-018, D-026, D-066, D-080.

-- ---------------------------------------------------------------------------
-- What the last change of a round time must remember, so that it adds no dose
-- on the day it was made: that day, and the prescriptions that used it then.
-- ---------------------------------------------------------------------------

alter table public.round_slots
  add column time_changed_on date,
  add column time_changed_for uuid[] not null default '{}';

-- ---------------------------------------------------------------------------
-- m05_cancel_events, as before except for a round time change: a dose already
-- open for recording is no longer cancelled (D-066). Replacing a function keeps
-- its grants.
-- ---------------------------------------------------------------------------

create or replace function public.m05_cancel_events(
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
      -- From the next local day; today is never touched. A dose already open
      -- for recording keeps its old times (D-066).
      when 'slot_changed' then e.local_date > v_today
        and public.dose_effective_state(
          e.state, false, e.opens_at, e.overdue_at, e.missed_at,
          e.missed_marked_at, v_clock) = 'scheduled'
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

-- ---------------------------------------------------------------------------
-- m05_generate_events, as before except for the day a round time was moved.
-- ---------------------------------------------------------------------------

create or replace function public.m05_generate_events()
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
   -- Never for one waiting for a supervisor after a reactivation (D-065).
   and p.awaiting_confirmation_since is null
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
    -- A round time moved today starts tomorrow for the prescriptions that used
    -- it then: the move adds no dose on that day. One that had a dose for the
    -- round that day, even a cancelled one, is not held back (D-080).
    and not (
      r.time_changed_on is not null
      and d.local_date <= r.time_changed_on
      and p.id = any (r.time_changed_for)
      and not exists (
        select 1 from public.dose_events as had
         where had.prescription_id = p.id
           and had.round_slot_id = r.id
           and had.local_date = d.local_date))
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

-- ---------------------------------------------------------------------------
-- m05_update_thresholds: after the early, overdue or missed minutes changed,
-- rewrites the three stored times of doses that have not started, in place,
-- from each dose's own time. Nothing is cancelled or created (D-026).
-- ---------------------------------------------------------------------------

create function public.m05_update_thresholds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings record;
  v_ids uuid[];
  v_clock timestamptz;
  v_count integer;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  select s.early_record_minutes, s.overdue_after_minutes,
         s.missed_after_minutes
    into strict v_settings
  from public.app_settings as s
  where s.id = 1;

  -- Lock every dose that had not opened when the call began, in id order.
  select array_agg(c.id) into v_ids
  from (
    select e.id
    from public.dose_events as e
    where e.state <> 'cancelled'
      and e.current_record_id is null
      and e.opens_at > now()
    order by e.id
    for update
  ) as c;

  -- The clock now, after any wait. A dose that opened meanwhile has started.
  v_clock := clock_timestamp();

  update public.dose_events as e
  set opens_at = e.scheduled_at
        - make_interval(mins => v_settings.early_record_minutes),
      overdue_at = e.scheduled_at
        + make_interval(mins => v_settings.overdue_after_minutes),
      missed_at = e.scheduled_at
        + make_interval(mins => v_settings.missed_after_minutes),
      updated_at = now()
  where e.id = any (v_ids)
    and e.current_record_id is null
    and not exists (
      select 1 from public.dose_records as r where r.dose_event_id = e.id)
    and public.dose_effective_state(
          e.state, false, e.opens_at, e.overdue_at, e.missed_at,
          e.missed_marked_at, v_clock) = 'scheduled';

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.m05_update_thresholds()
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- update_settings: the one settings row, by an admin.
-- ---------------------------------------------------------------------------

create function public.update_settings(
  p_home_name text,
  p_early_record_minutes integer,
  p_notify_before_minutes integer,
  p_overdue_after_minutes integer,
  p_missed_after_minutes integer,
  p_late_entry_limit_hours integer,
  p_event_horizon_hours integer,
  p_is_demo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_name text := btrim(p_home_name, E' \t\r\n');
  v_old record;
  v_times_change boolean;
  v_updated integer;
  v_details jsonb;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'admin'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active admin can change the settings.';
  end if;
  v_caller := public.current_staff_id();

  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  if v_name is null or v_name = '' or char_length(v_name) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_home_name: use 1 to 200 characters.';
  end if;
  -- The upper limit of one day keeps a typing slip from opening every dose at
  -- once or stopping generation (D-080).
  if p_early_record_minutes is null
     or p_early_record_minutes not between 1 and 1440 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_early_record_minutes: from 1 to 1440.';
  end if;
  if p_notify_before_minutes is null
     or p_notify_before_minutes not between 1 and 1440 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_notify_before_minutes: from 1 to 1440.';
  end if;
  if p_overdue_after_minutes is null
     or p_overdue_after_minutes not between 1 and 1440 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_overdue_after_minutes: from 1 to 1440.';
  end if;
  if p_missed_after_minutes is null
     or p_missed_after_minutes not between 1 and 1440
     or p_missed_after_minutes <= p_overdue_after_minutes then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_missed_after_minutes: more than overdue, at most 1440.';
  end if;
  if p_late_entry_limit_hours is null
     or p_late_entry_limit_hours not between 1 and 72 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_late_entry_limit_hours: from 1 to 72.';
  end if;
  if p_event_horizon_hours is null
     or p_event_horizon_hours not between 24 and 96 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_event_horizon_hours: from 24 to 96.';
  end if;
  if p_is_demo is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_is_demo: say whether this is demo data.';
  end if;

  select s.early_record_minutes, s.overdue_after_minutes,
         s.missed_after_minutes
    into strict v_old
  from public.app_settings as s
  where s.id = 1
  for update;

  v_times_change :=
    v_old.early_record_minutes <> p_early_record_minutes
    or v_old.overdue_after_minutes <> p_overdue_after_minutes
    or v_old.missed_after_minutes <> p_missed_after_minutes;

  update public.app_settings as s
  set home_name = v_name,
      early_record_minutes = p_early_record_minutes,
      notify_before_minutes = p_notify_before_minutes,
      overdue_after_minutes = p_overdue_after_minutes,
      missed_after_minutes = p_missed_after_minutes,
      late_entry_limit_hours = p_late_entry_limit_hours,
      event_horizon_hours = p_event_horizon_hours,
      is_demo = p_is_demo,
      updated_at = now(),
      updated_by = v_caller
  where s.id = 1;

  v_details := jsonb_build_object('times_changed', v_times_change);
  -- Only a change of those three times touches doses.
  if v_times_change then
    v_updated := public.m05_update_thresholds();
    v_details := v_details || jsonb_build_object('events_updated', v_updated);
  end if;

  -- No home name: audit details hold no names.
  perform public.write_audit(
    v_caller, 'settings.updated', 'app_settings', null, v_details);

  return jsonb_build_object(
    'ok', true, 'events_updated', coalesce(v_updated, 0));
exception
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The settings are not valid.';
end;
$$;

revoke execute on function public.update_settings(
  text, integer, integer, integer, integer, integer, integer, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.update_settings(
  text, integer, integer, integer, integer, integer, integer, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- create_round_slot: a new round time. No dose exists for it until a
-- prescription uses it.
-- ---------------------------------------------------------------------------

create function public.create_round_slot(
  p_label text,
  p_slot_time time,
  p_sort_order integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_label text := btrim(p_label, E' \t\r\n');
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'admin'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active admin can add a round time.';
  end if;
  v_caller := public.current_staff_id();

  if v_label is null or v_label = '' or char_length(v_label) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_label: use 1 to 200 characters.';
  end if;
  if p_slot_time is null or p_slot_time >= time '24:00'
     or extract(second from p_slot_time) <> 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_slot_time: a time of day in whole minutes.';
  end if;
  if p_sort_order is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_sort_order: a whole number.';
  end if;

  insert into public.round_slots (label, slot_time, sort_order)
  values (v_label, p_slot_time, p_sort_order)
  returning id into v_id;

  perform public.write_audit(v_caller, 'slot.created', 'round_slot', v_id);

  return jsonb_build_object('ok', true, 'slot_id', v_id);
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_slot_time: another round time in use has this time.';
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The round time is not valid.';
end;
$$;

revoke execute on function public.create_round_slot(text, time, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.create_round_slot(text, time, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- update_round_slot: renames, reorders, moves or switches a round time. A new
-- time or switching off applies from the next local day (D-018): today's doses
-- are untouched, and so is a later dose already open for recording (D-066).
-- ---------------------------------------------------------------------------

create function public.update_round_slot(
  p_slot_id uuid,
  p_label text,
  p_slot_time time,
  p_sort_order integer,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid;
  v_label text := btrim(p_label, E' \t\r\n');
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_old record;
  v_moves boolean;
  v_off boolean;
  v_users uuid[];
  v_cancelled integer;
  v_details jsonb;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED',
      detail = 'Sign in to continue.';
  end if;

  if public.current_staff_role()
     is distinct from 'admin'::public.user_role then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN',
      detail = 'Only an active admin can change a round time.';
  end if;
  v_caller := public.current_staff_id();

  -- Before any round time or prescription is read.
  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  if v_label is null or v_label = '' or char_length(v_label) > 200 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_label: use 1 to 200 characters.';
  end if;
  if p_slot_time is null or p_slot_time >= time '24:00'
     or extract(second from p_slot_time) <> 0 then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_slot_time: a time of day in whole minutes.';
  end if;
  if p_sort_order is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_sort_order: a whole number.';
  end if;
  if p_active is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_active: say whether the round time is in use.';
  end if;

  select r.slot_time, r.active into v_old
  from public.round_slots as r
  where r.id = p_slot_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND',
      detail = 'No round time has this id.';
  end if;

  v_moves := v_old.slot_time <> p_slot_time;
  v_off := v_old.active and not p_active;

  if v_off and exists (
       select 1
         from public.prescription_slots as ps
         join public.prescriptions as p on p.id = ps.prescription_id
        where ps.round_slot_id = p_slot_id
          and (p.status = 'active' or p.stop_effective_on > v_today)) then
    raise exception using errcode = 'P0001', message = 'SLOT_IN_USE',
      detail = 'A prescription still uses this round time.';
  end if;

  select coalesce(array_agg(ps.prescription_id), '{}') into v_users
  from public.prescription_slots as ps
  where ps.round_slot_id = p_slot_id;

  update public.round_slots as r
  set label = v_label,
      slot_time = p_slot_time,
      sort_order = p_sort_order,
      active = p_active,
      time_changed_on = case when v_moves then v_today else r.time_changed_on end,
      time_changed_for = case when v_moves then v_users else r.time_changed_for end
  where r.id = p_slot_id;

  v_details := jsonb_build_object(
    'time_changed', v_moves, 'active_changed', v_old.active <> p_active,
    'active', p_active);

  -- A rename or a new order changes no dose: each keeps its own label and time.
  if v_moves or v_off then
    v_cancelled := public.m05_cancel_events('slot_changed', p_slot_id);
    v_details := v_details || jsonb_build_object(
      'events_cancelled', v_cancelled);
    perform public.m05_generate_events();
  end if;

  perform public.write_audit(
    v_caller, 'slot.updated', 'round_slot', p_slot_id, v_details);

  return jsonb_build_object(
    'ok', true, 'slot_id', p_slot_id,
    'events_cancelled', coalesce(v_cancelled, 0));
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'p_slot_time: another round time in use has this time.';
  when check_violation then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED',
      detail = 'The round time is not valid.';
end;
$$;

revoke execute on function
  public.update_round_slot(uuid, text, time, integer, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.update_round_slot(uuid, text, time, integer, boolean)
  to authenticated;
