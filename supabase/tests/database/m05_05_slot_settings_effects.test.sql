-- What a round time change and a settings change do to doses (T-031): TC-E-07,
-- TC-E-08, TC-E-10, TC-A-09, D-066 and D-080.
-- The doses are written by hand with their own date and times, so most checks
-- do not depend on the time of day. Where a new dose can only fall today before
-- midnight, the expected number says so.
-- Everything is rolled back. All people, medicines and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor'),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin');

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');
update public.round_slots set active = false;

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m05e-' || p_name)::uuid $f$;

create function pg_temp.today() returns date
language sql as $f$ select (now() at time zone 'Asia/Kolkata')::date $f$;

-- A whole minute p_hours from now, as India reads the clock.
create function pg_temp.clock(p_hours integer) returns time
language sql as $f$
  select date_trunc('minute',
    (now() at time zone 'Asia/Kolkata') + make_interval(hours => p_hours))::time
$f$;

-- The date on which the new time (three hours from now) next falls.
create function pg_temp.next_day() returns date
language sql as $f$
  select ((now() at time zone 'Asia/Kolkata') + interval '3 hours')::date
$f$;

insert into public.residents (id, display_name, created_by)
values (pg_temp.id('resident'), 'DEMO pgTAP One',
        '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time) values
  (pg_temp.id('slot'), 'DEMO round', pg_temp.clock(5)),
  (pg_temp.id('off'), 'DEMO off', pg_temp.clock(7));

create function pg_temp.rx(p_name text, p_slot text default 'slot')
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), pg_temp.id('resident'), 'DEMO med', 1,
    'tablet', 'DEMO doctor', pg_temp.today() - 5, pg_temp.today() - 5,
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.prescription_slots (prescription_id, round_slot_id)
  values (pg_temp.id('rx-' || p_name), pg_temp.id(p_slot));
$f$;

-- One dose by hand: dated today + p_day, with its time p_ahead from now and the
-- default windows.
create function pg_temp.dose(
  p_name text, p_rx text, p_day integer, p_ahead interval,
  p_slot text default 'slot', p_cancelled boolean default false)
returns void
language sql as $f$
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit,
    state, cancelled_at, cancel_reason)
  select pg_temp.id(p_name), pg_temp.id('resident'), pg_temp.id('rx-' || p_rx),
         pg_temp.id(p_slot), 'DEMO round', pg_temp.today() + p_day, x.at,
         x.at - interval '60 minutes', x.at + interval '30 minutes',
         x.at + interval '120 minutes', 1, 'tablet',
         case when p_cancelled then 'cancelled' else 'scheduled' end::
           public.dose_event_state,
         case when p_cancelled then now() end,
         case when p_cancelled then 'resident_inactive' end
    from (select now() + p_ahead as at) as x;
$f$;

-- Live doses of one prescription for a round time on a date.
create function pg_temp.live(p_rx text, p_day date, p_slot text default 'slot')
returns integer
language sql stable as $f$
  select count(*)::integer from public.dose_events
   where prescription_id = pg_temp.id('rx-' || p_rx)
     and round_slot_id = pg_temp.id(p_slot)
     and local_date = p_day and state <> 'cancelled'
$f$;

create function pg_temp.state(p_name text) returns text
language sql stable as $f$
  select state::text from public.dose_events where id = pg_temp.id(p_name)
$f$;

create function pg_temp.times(p_name text) returns text
language sql stable as $f$
  select concat_ws('|', scheduled_at, opens_at, overdue_at, missed_at)
    from public.dose_events where id = pg_temp.id(p_name)
$f$;

create function pg_temp.gaps(p_name text) returns integer[]
language sql stable as $f$
  select array[
    (extract(epoch from scheduled_at - opens_at) / 60)::integer,
    (extract(epoch from overdue_at - scheduled_at) / 60)::integer,
    (extract(epoch from missed_at - scheduled_at) / 60)::integer]
    from public.dose_events where id = pg_temp.id(p_name)
$f$;

create function pg_temp.save(p_overdue integer, p_missed integer)
returns jsonb
language sql as $f$
  select public.update_settings(
    'DEMO Home', 60, 10, p_overdue, p_missed, 12, 48, true)
$f$;

grant execute on function
  pg_temp.id(text), pg_temp.clock(integer), pg_temp.save(integer, integer)
  to authenticated;

select pg_temp.rx(x) from unnest(array[
  'has', 'open', 'recorded', 'none', 'again']) as x;
-- A prescription that has the round today, and one tomorrow not yet open.
select pg_temp.dose('today', 'has', 0, interval '5 hours');
select pg_temp.dose('tomorrow', 'has', 1, interval '29 hours');
-- Dated tomorrow and already open for recording.
select pg_temp.dose('open', 'open', 1, interval '30 minutes');
-- Dated tomorrow with a record.
select pg_temp.dose('recorded', 'recorded', 1, interval '20 minutes');
-- One that had the round today, cancelled by a deactivation.
select pg_temp.dose('again', 'again', 0, interval '5 hours', 'slot', true);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select public.record_dose(
  pg_temp.id('recorded'), 'given', 1, null, now(), null, gen_random_uuid());

set local role postgres;
create temporary table pgtap_before as
  select pg_temp.times('today') as today, pg_temp.times('open') as open,
         pg_temp.times('recorded') as recorded;

-- ---------------------------------------------------------------------------
-- The round time is moved. (12)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$ select public.update_round_slot(
       pg_temp.id('slot'), 'DEMO moved', pg_temp.clock(3), 0, true) $$,
  'an admin moves the round time');
set local role postgres;

select is(pg_temp.times('today'), (select today from pgtap_before),
  'today''s dose is untouched (TC-E-07)');
select is(pg_temp.state('tomorrow'), 'cancelled',
  'tomorrow''s dose, not yet open, is cancelled');
select is(pg_temp.times('open'), (select open from pgtap_before),
  'a dose already open keeps its old times (D-066)');
select is(pg_temp.state('open'), 'scheduled', 'and is not cancelled');
select is(pg_temp.times('recorded'), (select recorded from pgtap_before),
  'a recorded dose is untouched');
select results_eq(
  $$ select (scheduled_at at time zone 'Asia/Kolkata')::time
       from public.dose_events
      where prescription_id = pg_temp.id('rx-has')
        and local_date = pg_temp.today() + 1 and state <> 'cancelled' $$,
  $$ select pg_temp.clock(3) $$,
  'tomorrow is made again at the new time');
select is(pg_temp.live('open', pg_temp.today() + 1), 1,
  'beside a kept dose no second one is made');
select is(pg_temp.live('none', pg_temp.today()), 0,
  'the move adds no dose today (D-080)');
select is(pg_temp.live('none', pg_temp.today() + 1), 1,
  'it starts tomorrow');
select is(pg_temp.live('again', pg_temp.next_day()), 1,
  'one that had the round today is not held back');
select results_eq(
  $$ select details from public.audit_log
      where action = 'slot.updated' and entity_id = pg_temp.id('slot') $$,
  $$ values ('{"time_changed": true, "active_changed": false, "active": true,
              "events_cancelled": 1}'::jsonb) $$,
  'the audit row counts what was cancelled');

-- ---------------------------------------------------------------------------
-- A prescription made after the move, and the 30-minute generator. (2)
-- ---------------------------------------------------------------------------
select pg_temp.rx('new');
select public.m05_generate_events();
select is(pg_temp.live('new', pg_temp.next_day()), 1,
  'a prescription made after the move gets the new time at once');
select is(
  pg_temp.live('none', pg_temp.next_day()),
  case when pg_temp.next_day() = pg_temp.today() then 0 else 1 end,
  'the generator still adds nothing today for an earlier one');

-- ---------------------------------------------------------------------------
-- Switching a round time off. (3)
-- ---------------------------------------------------------------------------
select pg_temp.rx('stopped', 'off');
update public.prescriptions
   set status = 'stopped', stopped_at = now(),
       stopped_by = '00000000-0000-4000-a000-000000000051',
       stop_reason = 'DEMO stop', stop_effective_on = pg_temp.today()
 where id = pg_temp.id('rx-stopped');
select pg_temp.dose('off-open', 'stopped', 1, interval '45 minutes', 'off');
select pg_temp.dose('off-later', 'stopped', 2, interval '50 hours', 'off');
set local role authenticated;
select lives_ok(
  $$ select public.update_round_slot(
       pg_temp.id('off'), 'DEMO off', pg_temp.clock(7), 0, false) $$,
  'switched off once no prescription uses it');
set local role postgres;
select is(pg_temp.state('off-later'), 'cancelled',
  'its later dose is cancelled');
select is(pg_temp.state('off-open'), 'scheduled',
  'one already open stays (D-066)');

-- ---------------------------------------------------------------------------
-- Settings (TC-E-08, TC-E-10). (5)
-- ---------------------------------------------------------------------------
select pg_temp.rx('t');
select pg_temp.dose('started', 't', -1, interval '-20 minutes');
select pg_temp.dose('waiting', 't', 3, interval '75 hours');
create temporary table pgtap_started as
  select pg_temp.times('started') as t,
         (select scheduled_at from public.dose_events
           where id = pg_temp.id('waiting')) as at;
set local role authenticated;
select pg_temp.save(2, 4);
set local role postgres;
select is(pg_temp.times('started'), (select t from pgtap_started),
  'a started dose keeps its stored times');
select is(pg_temp.gaps('waiting'), array[60, 2, 4],
  'one not yet open gets the new times');
select is(
  (select scheduled_at from public.dose_events where id = pg_temp.id('waiting')),
  (select at from pgtap_started), 'with the same id and time');
set local role authenticated;
select is((pg_temp.save(2, 4) ->> 'events_updated')::integer, 0,
  'saving the same times again rewrites nothing');
select pg_temp.save(30, 120);
set local role postgres;
select is(pg_temp.gaps('waiting'), array[60, 30, 120], 'and back again');

select * from finish();
rollback;
