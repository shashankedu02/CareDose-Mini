-- Dose events (T-016): TC-E-01 to TC-E-03, and the events part of TC-P-01.
-- Everything is rolled back. All people, medicines and values are made up.
--
-- The round times are set relative to now(): 2 hours ahead, 10 hours ahead and
-- 2 hours ago (to the minute). So within 48 hours exactly these are due, at any
-- time of day: +2, +10, +22, +26, +34 and +46 hours.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor');

-- The documented default settings, whatever was there before.
delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

-- ---------------------------------------------------------------------------
-- Helpers.
-- ---------------------------------------------------------------------------

-- This many hours from the current minute.
create function pg_temp.t(p_hours integer) returns timestamptz
language sql as $f$
  select date_trunc('minute', now()) + make_interval(hours => p_hours)
$f$;

-- A date this many days from today in Asia/Kolkata.
create function pg_temp.d(p_days integer) returns date
language sql as $f$
  select (now() at time zone 'Asia/Kolkata')::date + p_days
$f$;

-- Round time n: 21, 22, 23 are the three in use; 24 is inactive.
create function pg_temp.slot(p_n integer) returns uuid
language sql as $f$
  select ('00000000-0000-4000-b000-0000000000' || p_n)::uuid
$f$;

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m05-' || p_name)::uuid $f$;

-- The six expected events whose local date lies in this range of days.
create function pg_temp.expected(p_from integer, p_to integer)
returns table (scheduled_at timestamptz, round_slot_id uuid)
language sql as $f$
  select pg_temp.t(e.hours), pg_temp.slot(e.n)
    from (values (2, 21), (10, 22), (22, 23), (26, 21), (34, 22), (46, 23))
      as e (hours, n)
   where (pg_temp.t(e.hours) at time zone 'Asia/Kolkata')::date
         between pg_temp.d(p_from) and pg_temp.d(p_to)
   order by 1
$f$;

-- Calls create_prescription for the first resident with the three round times,
-- and remembers the new id under p_name.
create function pg_temp.make(
  p_name text, p_start integer, p_end integer default null,
  p_replaces uuid default null)
returns void
language plpgsql as $f$
begin
  perform set_config('pgtap.' || p_name, public.create_prescription(
    '00000000-0000-4000-b000-000000000001', 'DEMO med', null, 1.5, 'tablet',
    null, 'DEMO doctor', pg_temp.d(0), pg_temp.d(p_start), pg_temp.d(p_end),
    array[pg_temp.slot(21), pg_temp.slot(22), pg_temp.slot(23)], p_replaces,
    gen_random_uuid()) ->> 'prescription_id', true);
end
$f$;

create function pg_temp.made(p_name text) returns uuid
language sql as $f$ select current_setting('pgtap.' || p_name)::uuid $f$;

grant execute on function
  pg_temp.t(integer), pg_temp.d(integer), pg_temp.slot(integer),
  pg_temp.id(text), pg_temp.expected(integer, integer),
  pg_temp.make(text, integer, integer, uuid), pg_temp.made(text)
  to authenticated;

-- As the owner: a prescription put straight into the table, so that nothing is
-- generated until the generator is called. A stop day makes it stopped.
create function pg_temp.raw(
  p_name text, p_resident integer default 1, p_stop integer default null,
  p_replaces text default null, p_slots integer[] default array[21, 22, 23])
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, status, stopped_at, stopped_by, stop_reason,
    stop_effective_on, idempotency_key, request_hash,
    replaces_prescription_id, created_by)
  values (
    pg_temp.id(p_name),
    ('00000000-0000-4000-b000-00000000000' || p_resident)::uuid,
    'DEMO raw', 1, 'tablet', 'DEMO raw', pg_temp.d(-1), pg_temp.d(-1),
    (case when p_stop is null then 'active' else 'stopped' end)
      ::public.prescription_status,
    case when p_stop is not null then now() end,
    case when p_stop is not null
      then '00000000-0000-4000-a000-000000000051'::uuid end,
    case when p_stop is not null then 'DEMO reason' end,
    pg_temp.d(p_stop), gen_random_uuid(), 'raw',
    case when p_replaces is not null then pg_temp.id(p_replaces) end,
    '00000000-0000-4000-a000-000000000051');
  insert into public.prescription_slots (prescription_id, round_slot_id)
  select pg_temp.id(p_name), pg_temp.slot(s.n)
    from unnest(p_slots) as s (n);
$f$;

-- As the owner: one event put straight into the table.
create function pg_temp.event(
  p_prescription text, p_slot integer, p_at timestamptz,
  p_cancelled boolean default false)
returns void
language sql as $f$
  insert into public.dose_events (
    resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit,
    state, cancelled_at, cancel_reason)
  values (
    '00000000-0000-4000-b000-000000000001', pg_temp.id(p_prescription),
    pg_temp.slot(p_slot), 'DEMO by hand',
    (p_at at time zone 'Asia/Kolkata')::date, p_at,
    p_at - interval '60 minutes', p_at + interval '30 minutes',
    p_at + interval '120 minutes', 1, 'tablet',
    (case when p_cancelled then 'cancelled' else 'scheduled' end)
      ::public.dose_event_state,
    case when p_cancelled then now() end,
    case when p_cancelled then 'slot_changed' end)
$f$;

-- The time on a given day at which round time n falls.
create function pg_temp.on_day(p_days integer, p_slot integer)
returns timestamptz
language sql as $f$
  select (pg_temp.d(p_days) + r.slot_time) at time zone 'Asia/Kolkata'
    from public.round_slots as r where r.id = pg_temp.slot(p_slot)
$f$;

-- Residents 1 and 2 are active, 3 is not.
insert into public.residents (id, display_name, active, created_by) values
  ('00000000-0000-4000-b000-000000000001', 'DEMO pgTAP One', true,
   '00000000-0000-4000-a000-000000000051'),
  ('00000000-0000-4000-b000-000000000002', 'DEMO pgTAP Two', true,
   '00000000-0000-4000-a000-000000000051'),
  ('00000000-0000-4000-b000-000000000003', 'DEMO pgTAP Three', false,
   '00000000-0000-4000-a000-000000000051');

-- Seeded round times are switched off here, so that no time can collide.
update public.round_slots set active = false;
insert into public.round_slots (id, label, slot_time, active)
select pg_temp.slot(s.n), 'DEMO pgTAP ' || s.n,
       (pg_temp.t(s.hours) at time zone 'Asia/Kolkata')::time, s.in_use
  from (values (21, 2, true), (22, 10, true), (23, -2, true), (24, 5, false))
    as s (n, hours, in_use);

-- ---------------------------------------------------------------------------
-- TC-E-01 and TC-P-01: events exist at once after create_prescription. (2)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.make('p1', -1);

select results_eq(
  $$ select scheduled_at, round_slot_id from public.dose_events
      where prescription_id = pg_temp.made('p1') order by scheduled_at $$,
  'select * from pg_temp.expected(0, 2)',
  'three round times over 48 hours give exactly six events, none in the past');
select is_empty(
  $$ select e.id
       from public.dose_events as e
       join public.round_slots as r on r.id = e.round_slot_id
      where e.prescription_id = pg_temp.made('p1')
        and (e.resident_id <> '00000000-0000-4000-b000-000000000001'
          or e.slot_label <> r.label
          or e.local_date <> (e.scheduled_at at time zone 'Asia/Kolkata')::date
          or e.opens_at <> e.scheduled_at - interval '60 minutes'
          or e.overdue_at <> e.scheduled_at + interval '30 minutes'
          or e.missed_at <> e.scheduled_at + interval '120 minutes'
          or e.planned_quantity <> 1.5
          or e.dose_unit <> 'tablet'
          or e.state <> 'scheduled'
          or num_nonnulls(e.overdue_marked_at, e.missed_marked_at,
               e.current_record_id, e.recorded_at, e.cancelled_at,
               e.cancel_reason) <> 0) $$,
  'each stores its label, local date, times, quantity and unit');

-- ---------------------------------------------------------------------------
-- TC-E-01: start and end dates. (4)
-- ---------------------------------------------------------------------------
select pg_temp.make('tomorrow', 1, 1);
select pg_temp.make('today', -1, 0);
select pg_temp.make('far', 3);

select results_eq(
  $$ select scheduled_at, round_slot_id from public.dose_events
      where prescription_id = pg_temp.made('tomorrow') order by scheduled_at $$,
  'select * from pg_temp.expected(1, 1)',
  'starting and ending tomorrow gives tomorrow''s events only');
select is(
  (select count(*) from public.dose_events
    where prescription_id = pg_temp.made('tomorrow')),
  3::bigint, 'one for each round time');
select results_eq(
  $$ select scheduled_at, round_slot_id from public.dose_events
      where prescription_id = pg_temp.made('today') order by scheduled_at $$,
  'select * from pg_temp.expected(0, 0)',
  'ending today gives nothing after today');
select is_empty(
  $$ select id from public.dose_events
      where prescription_id = pg_temp.made('far') $$,
  'nothing before a start date beyond the horizon');

-- ---------------------------------------------------------------------------
-- TC-E-01: stopped prescriptions, inactive residents and round times. (4)
-- ---------------------------------------------------------------------------
set local role postgres;
select pg_temp.raw('stop_ahead', 1, 1);
select pg_temp.raw('stop_now', 1, 0);
select pg_temp.raw('inactive_resident', 3);
select pg_temp.raw('inactive_slot', 2, null, null, array[24]);
select public.m05_generate_events();

select results_eq(
  $$ select scheduled_at, round_slot_id from public.dose_events
      where prescription_id = pg_temp.id('stop_ahead') order by scheduled_at $$,
  'select * from pg_temp.expected(0, 0)',
  'a stop from tomorrow keeps generating until then');
select is_empty(
  $$ select id from public.dose_events
      where prescription_id = pg_temp.id('stop_now') $$,
  'a stop from today generates nothing');
select is_empty(
  $$ select id from public.dose_events
      where prescription_id = pg_temp.id('inactive_resident') $$,
  'an inactive resident gets nothing');
select is_empty(
  $$ select id from public.dose_events
      where prescription_id = pg_temp.id('inactive_slot') $$,
  'an inactive round time gets nothing');

-- ---------------------------------------------------------------------------
-- TC-E-01: along a replacement chain a, b, c, a live event of any earlier one
-- takes the round. A cancelled one does not. (1)
-- ---------------------------------------------------------------------------
select pg_temp.raw('chain_a', 2, 0);
select pg_temp.raw('chain_b', 2, 0, 'chain_a');
select pg_temp.raw('chain_c', 2, null, 'chain_b');
select pg_temp.event('chain_a', 21, pg_temp.on_day(1, 21));
select pg_temp.event('chain_b', 22, pg_temp.on_day(1, 22));
select pg_temp.event('chain_a', 23, pg_temp.on_day(1, 23), true);
select public.m05_generate_events();

select results_eq(
  $$ select scheduled_at, round_slot_id from public.dose_events
      where prescription_id = pg_temp.id('chain_c') order by scheduled_at $$,
  $$ select * from pg_temp.expected(0, 2) as x
      where (x.scheduled_at, x.round_slot_id) not in
        (values (pg_temp.on_day(1, 21), pg_temp.slot(21)),
                (pg_temp.on_day(1, 22), pg_temp.slot(22))) $$,
  'c gets every round but the two that a and b already hold');

-- ---------------------------------------------------------------------------
-- A replacement leaves the old event whose time has passed as it was. (1)
-- ---------------------------------------------------------------------------
select pg_temp.raw('passed');
select pg_temp.event('passed', 23, pg_temp.t(-2));
set local role authenticated;
select pg_temp.make('passed_new', 0, null, pg_temp.id('passed'));

select results_eq(
  $$ select state::text, cancelled_at is null, scheduled_at
       from public.dose_events where prescription_id = pg_temp.id('passed') $$,
  $$ values ('scheduled'::text, true, pg_temp.t(-2)) $$,
  'the passed, unrecorded dose is still there');

-- ---------------------------------------------------------------------------
-- TC-E-02: running it again adds nothing. (4)
-- ---------------------------------------------------------------------------
set local role postgres;
create temporary table pgtap_before as
  select count(*) as events from public.dose_events;

select is(public.m05_generate_events(), 0, 'a second run adds nothing');
select is((select count(*) from public.dose_events),
  (select events from pgtap_before), 'the number of events is unchanged');
select results_eq(
  $$ select actor_id, entity, details from public.audit_log
      where action = 'events.generated' and at = now()
      order by id desc limit 1 $$,
  $$ values (null::uuid, 'dose_event'::text, '{"count":0}'::jsonb) $$,
  'each run is audited with its count and no person');
select throws_ok(
  $$ select pg_temp.event('chain_b', 22, pg_temp.on_day(1, 22)) $$,
  '23505',
  'duplicate key value violates unique constraint "dose_events_one_live_per_slot_day"',
  'a second live event for a prescription, round time and date is refused');

-- ---------------------------------------------------------------------------
-- TC-E-03: the state at each boundary, from the event's stored times. (6)
-- ---------------------------------------------------------------------------
create temporary view pgtap_one as
  select e.* from public.dose_events as e
   where e.prescription_id = pg_temp.made('p1')
   order by e.scheduled_at limit 1;

create function pg_temp.state_at(p_minutes integer) returns text
language sql as $f$
  select public.dose_effective_state(
    o.state, o.current_record_id is not null, o.opens_at, o.overdue_at,
    o.missed_at, o.missed_marked_at,
    o.scheduled_at + make_interval(mins => p_minutes))::text
    from pgtap_one as o
$f$;

select is(pg_temp.state_at(-61), 'scheduled', '61 minutes before: scheduled');
select is(pg_temp.state_at(-60), 'due', '60 minutes before: due');
select is(pg_temp.state_at(29), 'due', '29 minutes after: due');
select is(pg_temp.state_at(30), 'overdue', '30 minutes after: overdue');
select is(pg_temp.state_at(119), 'overdue', '119 minutes after: overdue');
select is(pg_temp.state_at(120), 'missed', '120 minutes after: missed');

select * from finish();
rollback;
