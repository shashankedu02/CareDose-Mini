-- =============================================================================
-- DEMO DATA FOR THE HOSTED DEV PROJECT.
--
-- Not a migration, not run by CI, not part of `supabase db` commands. The owner
-- pastes the whole file into the Supabase SQL editor of the DEV project.
--
-- Everything here is made up. It creates no sign-in account and holds no
-- password or key. It refuses to run unless the home is marked demo, and unless
-- an active supervisor and an active caregiver already exist.
--
-- SAFE TO RUN AGAIN. It never deletes or changes a dose record: they are
-- append-only (CLAUDE.md section 3), also demo ones. A second run keeps what is
-- there, takes a leading "Room " off a demo resident's room, and otherwise only
-- adds what is missing: doses for the new "today" and
-- "yesterday", and records for those that have none. A dose the system has
-- already marked Missed is left Missed, except the one that is meant to be
-- entered late.
--
-- Best time for a demo at 9:00 AM: run it between 8:20 and 8:40 AM that day.
-- Round times used (India time): 7:00 AM, 8:15 AM and 8:00 PM.
-- =============================================================================

do $seed$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_supervisor uuid;
  v_caregiver uuid;
  v_settings record;
  v_supervisor_claims text;
  v_item record;
  v_slot_ids uuid[];
  v_slot_id uuid;
  v_time time;
  v_plan record;
  v_event record;
  v_outcome text;
  v_reason text;
  v_quantity numeric;
  v_reported timestamptz;
  v_entered timestamptz;
  v_after_missed boolean;
  v_record_id uuid;
begin
  if not exists (
    select 1 from public.app_settings where id = 1 and is_demo) then
    raise exception 'demo_seed: this home is not marked demo. Nothing was done.';
  end if;

  -- People are found by role. No id is written here.
  select s.id into v_supervisor from public.staff_profiles as s
   where s.role = 'supervisor' and s.active
   order by s.created_at, s.id limit 1;
  select s.id into v_caregiver from public.staff_profiles as s
   where s.role = 'caregiver' and s.active
   order by s.created_at, s.id limit 1;
  if v_supervisor is null or v_caregiver is null then
    raise exception
      'demo_seed: create one active supervisor and one active caregiver first.';
  end if;

  select s.early_record_minutes, s.overdue_after_minutes,
         s.missed_after_minutes, s.late_entry_limit_hours
    into strict v_settings
  from public.app_settings as s where s.id = 1;

  -- The same lock the app takes before it changes who has doses, so the cron
  -- jobs and this script never work on the doses at the same moment.
  perform pg_advisory_xact_lock(
    hashtextextended('dose_events_maintenance', 0));

  -- The functions read the caller from this setting, as the database tests do.
  v_supervisor_claims := jsonb_build_object(
    'sub', v_supervisor, 'role', 'authenticated')::text;
  perform set_config('request.jwt.claims', v_supervisor_claims, true);

  -- --------------------------------------------------------------------------
  -- Round times. One already in use at the same time is reused.
  -- --------------------------------------------------------------------------
  for v_item in
    select * from (values
      (time '07:00', 'Early morning (DEMO)', 1),
      (time '08:15', 'Breakfast (DEMO)', 2),
      (time '20:00', 'Night (DEMO)', 3)
    ) as t (slot_time, label, sort_order)
  loop
    if not exists (
      select 1 from public.round_slots as r
       where r.slot_time = v_item.slot_time and r.active) then
      insert into public.round_slots (label, slot_time, sort_order)
      values (v_item.label, v_item.slot_time, v_item.sort_order);
    end if;
  end loop;

  -- --------------------------------------------------------------------------
  -- Six invented residents. Their ids are fixed, so a second run finds them.
  -- --------------------------------------------------------------------------
  insert into public.residents (id, display_name, room, allergy_note, created_by)
  select md5('caredose-demo-resident-' || t.n)::uuid, t.name, t.room, t.note,
         v_supervisor
  from (values
    (1, 'DEMO Savitramma', '1',
     'DEMO note: penicillin allergy written on the doctor''s card.'),
    (2, 'DEMO Basavaraju', '2', null),
    (3, 'DEMO Parvathamma', '3', null),
    (4, 'DEMO Ibrahim', '4', null),
    (5, 'DEMO Philomena', '5', null),
    (6, 'DEMO Narasimhaiah', '6', null)
  ) as t (n, name, room, note)
  on conflict (id) do nothing;

  -- The app writes "Room" itself. An earlier run stored it in the value too:
  -- only that prefix is taken off. Any other room is left as it is.
  update public.residents as r
     set room = substr(r.room, char_length('Room ') + 1), updated_at = now()
   where r.id in (
           select md5('caredose-demo-resident-' || n)::uuid
             from generate_series(1, 6) as n)
     and r.room like 'Room %';

  -- --------------------------------------------------------------------------
  -- Eight prescriptions with invented medicine names, through
  -- create_prescription, which also creates the doses still ahead. One that
  -- exists already (by its key) is left as it is.
  -- --------------------------------------------------------------------------
  for v_item in
    select * from (values
      (1, 1, 'DEMO Amlora', '5 mg', 1, 'tablet', array['07:00']),
      (2, 1, 'DEMO Calvit', '500 mg', 1, 'tablet', array['20:00']),
      (3, 2, 'DEMO Metora', '500 mg', 1, 'tablet', array['08:15', '20:00']),
      (4, 3, 'DEMO Thyrona', '50 mcg', 1, 'tablet', array['07:00']),
      (5, 4, 'DEMO Cardivel', '75 mg', 1, 'tablet', array['08:15']),
      (6, 5, 'DEMO Soothex syrup', null, 5, 'ml', array['08:15', '20:00']),
      (7, 6, 'DEMO Clearin eye drops', null, 2, 'drops',
       array['07:00', '20:00']),
      (8, 6, 'DEMO Vitaplus', null, 1, 'capsule', array['08:15'])
    ) as t (n, resident, medicine, strength, quantity, unit, times)
  loop
    continue when exists (
      select 1 from public.prescriptions as p
       where p.idempotency_key = md5('caredose-demo-rx-' || v_item.n)::uuid);

    v_slot_ids := '{}';
    foreach v_time in array v_item.times::time[] loop
      select r.id into strict v_slot_id from public.round_slots as r
       where r.slot_time = v_time and r.active;
      v_slot_ids := v_slot_ids || v_slot_id;
    end loop;

    perform public.create_prescription(
      md5('caredose-demo-resident-' || v_item.resident)::uuid,
      v_item.medicine, v_item.strength, v_item.quantity, v_item.unit,
      'DEMO: as written on the doctor''s note.', 'DEMO Dr. Meera',
      v_today - 2, v_today - 2, null, v_slot_ids, null,
      md5('caredose-demo-rx-' || v_item.n)::uuid);
  end loop;

  perform public.m05_generate_events();

  -- --------------------------------------------------------------------------
  -- Doses whose time has already passed, yesterday and today. The generator
  -- never creates a dose in the past, so these go into the table directly, with
  -- the same times it would have stored. One that exists is left alone.
  -- --------------------------------------------------------------------------
  insert into public.dose_events (
    resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
  select
    p.resident_id, p.id, r.id, r.label, d.local_date, t.at,
    t.at - make_interval(mins => v_settings.early_record_minutes),
    t.at + make_interval(mins => v_settings.overdue_after_minutes),
    t.at + make_interval(mins => v_settings.missed_after_minutes),
    p.dose_quantity, p.dose_unit
  from generate_series(1, 8) as n
  join public.prescriptions as p
    on p.idempotency_key = md5('caredose-demo-rx-' || n)::uuid
   and p.status = 'active'
  join public.residents as res on res.id = p.resident_id and res.active
  join public.prescription_slots as ps on ps.prescription_id = p.id
  join public.round_slots as r on r.id = ps.round_slot_id and r.active
  cross join (values (v_today - 1), (v_today)) as d (local_date)
  cross join lateral (
    select (d.local_date + r.slot_time) at time zone 'Asia/Kolkata' as at
  ) as t
  where p.start_date <= d.local_date
    and t.at < now()
    and not exists (
      select 1 from public.dose_events as e
       where e.prescription_id = p.id and e.round_slot_id = r.id
         and e.local_date = d.local_date);

  -- --------------------------------------------------------------------------
  -- What was reported. 'open' means nobody records it: it turns Overdue, then
  -- Missed. 'late' is entered after it was Missed. 'corrected' gets a first
  -- entry and then a supervisor's correction beside it.
  -- --------------------------------------------------------------------------
  for v_plan in
    select * from (values
      -- rx, round time, days ago, what happens
      (1, time '07:00', 1, 'given'),
      (4, time '07:00', 1, 'given'),
      (7, time '07:00', 1, 'given'),
      (3, time '08:15', 1, 'given'),
      (5, time '08:15', 1, 'given'),
      (6, time '08:15', 1, 'refused'),
      (8, time '08:15', 1, 'skipped'),
      (2, time '20:00', 1, 'late'),
      (3, time '20:00', 1, 'corrected'),
      (6, time '20:00', 1, 'given'),
      (7, time '20:00', 1, 'open'),
      (1, time '07:00', 0, 'given'),
      (4, time '07:00', 0, 'refused'),
      (7, time '07:00', 0, 'open'),
      (3, time '08:15', 0, 'given'),
      (5, time '08:15', 0, 'skipped'),
      (6, time '08:15', 0, 'open'),
      (8, time '08:15', 0, 'open')
    ) as t (rx, slot_time, days_ago, what)
  loop
    continue when v_plan.what = 'open';

    select e.id, e.resident_id, e.scheduled_at, e.opens_at, e.missed_at,
           e.missed_marked_at, e.planned_quantity
      into v_event
    from public.dose_events as e
    join public.prescriptions as p on p.id = e.prescription_id
    join public.round_slots as r on r.id = e.round_slot_id
    where p.idempotency_key = md5('caredose-demo-rx-' || v_plan.rx)::uuid
      and r.slot_time = v_plan.slot_time
      and e.local_date = v_today - v_plan.days_ago
      and e.state <> 'cancelled'
      and e.opens_at <= now()
      -- Only a dose with no entry at all, so nothing anyone did is touched.
      and not exists (
        select 1 from public.dose_records as x where x.dose_event_id = e.id)
    for update of e;
    continue when not found;

    v_after_missed := v_plan.what = 'late';
    -- Missed is sticky: an ordinary entry is never put back over the mark.
    continue when not v_after_missed and v_event.missed_marked_at is not null;
    -- A late entry only once the dose really is Missed.
    continue when v_after_missed and now() < v_event.missed_at;

    v_outcome := case
      when v_plan.what in ('skipped', 'refused') then v_plan.what
      else 'given' end;
    v_quantity := case
      when v_outcome = 'given' then v_event.planned_quantity end;
    v_reason := case v_plan.what
      when 'skipped' then 'DEMO: out at a clinic visit at this time.'
      when 'refused' then 'DEMO: said no and asked to be left alone.'
      when 'late' then 'DEMO: given on time, entered late by the supervisor.'
    end;

    if v_after_missed and clock_timestamp() <= v_event.missed_at
         + make_interval(hours => v_settings.late_entry_limit_hours) then
      -- Inside the limit: the app's own function does it.
      perform public.record_dose(
        v_event.id, v_outcome, v_quantity, v_reason,
        v_event.scheduled_at + interval '15 minutes', null,
        gen_random_uuid());
      continue;
    end if;

    -- Entries in the past cannot be made through record_dose, which judges by
    -- the clock now. They go into the table, then onto the dose by the one path
    -- that attaches a record.
    v_reported := greatest(v_event.opens_at, least(now(),
      v_event.scheduled_at + case when v_after_missed
        then interval '15 minutes' else interval '5 minutes' end));
    v_entered := case when v_after_missed
      then least(now(), v_event.missed_at + interval '30 minutes')
      else v_reported end;

    insert into public.dose_records (
      dose_event_id, resident_id, sequence_no, entry_type, outcome,
      quantity_given, reason, reported_at, recorded_at, recorded_by,
      idempotency_key, request_hash, quantity_differs, recorded_after_missed,
      created_at)
    values (
      v_event.id, v_event.resident_id, 1, 'original',
      v_outcome::public.record_outcome, v_quantity, v_reason, v_reported,
      v_entered,
      case when v_after_missed then v_supervisor else v_caregiver end,
      gen_random_uuid(), 'demo-seed', false, v_after_missed, v_entered)
    returning id into v_record_id;

    if v_after_missed then
      update public.dose_events as e
         set missed_marked_at = coalesce(e.missed_marked_at, e.missed_at)
       where e.id = v_event.id;
    end if;
    perform public.m05_attach_record(v_event.id, v_record_id, false);

    if v_plan.what = 'corrected' then
      -- The first entry stays; the correction points to it.
      perform public.correct_dose_record(
        v_event.id, v_record_id, 'refused', null,
        'DEMO: entered as Given by mistake. The dose was refused.',
        v_reported, gen_random_uuid());
    end if;
  end loop;

  -- Doses nobody recorded take the state the clock gives them now.
  perform public.advance_dose_states();

  perform set_config('request.jwt.claims', '', true);
end
$seed$;

-- What the demo now holds, for a quick look.
select e.local_date,
       to_char(e.scheduled_at at time zone 'Asia/Kolkata', 'HH12:MI AM') as time,
       r.display_name as resident,
       p.medicine_name as medicine,
       public.dose_effective_state(
         e.state, e.current_record_id is not null, e.opens_at, e.overdue_at,
         e.missed_at, e.missed_marked_at) as state,
       d.outcome,
       d.entry_type,
       d.recorded_after_missed
from public.dose_events as e
join public.residents as r on r.id = e.resident_id
join public.prescriptions as p on p.id = e.prescription_id
left join public.dose_records as d on d.id = e.current_record_id
where r.id in (
        select md5('caredose-demo-resident-' || n)::uuid
          from generate_series(1, 6) as n)
  and e.state <> 'cancelled'
  and e.local_date >= (now() at time zone 'Asia/Kolkata')::date - 1
order by e.scheduled_at, r.display_name;
