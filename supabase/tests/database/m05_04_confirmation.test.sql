-- Awaiting confirmation (D-065, D-067): what deactivating marks, that no dose
-- restarts on its own, and confirm_prescription. TC-P-12 to TC-P-14, TC-E-12.
-- Two sessions at once cannot be shown here.
-- Everything is rolled back. All people, medicines and values are made up.
-- Round times are set relative to now(), so the results do not depend on the
-- time of day.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(32);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor'),
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver'),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin');

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

-- ---------------------------------------------------------------------------
-- Helpers.
-- ---------------------------------------------------------------------------

-- This many minutes from the current minute.
create function pg_temp.t(p_minutes integer) returns timestamptz
language sql as $f$
  select date_trunc('minute', now()) + make_interval(mins => p_minutes)
$f$;

-- A date this many days from today in Asia/Kolkata.
create function pg_temp.d(p_days integer) returns date
language sql as $f$
  select (now() at time zone 'Asia/Kolkata')::date + p_days
$f$;

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m05d-' || p_name)::uuid $f$;

create function pg_temp.resident(p_n integer) returns uuid
language sql as $f$
  select ('00000000-0000-4000-b000-00000000010' || p_n)::uuid
$f$;

create function pg_temp.slot(p_n integer) returns uuid
language sql as $f$
  select ('00000000-0000-4000-b000-0000000001' || p_n)::uuid
$f$;

-- As the owner: a prescription put straight into the table. It is stopped when
-- a stop date is given.
create function pg_temp.raw(
  p_name text, p_resident integer, p_slots integer[] default '{}',
  p_stop integer default null, p_end integer default null)
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, end_date, status, stopped_at, stopped_by,
    stop_reason, stop_effective_on, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id(p_name), pg_temp.resident(p_resident), 'DEMO raw', 1, 'tablet',
    'DEMO raw', pg_temp.d(-5), pg_temp.d(-5), pg_temp.d(p_end),
    case when p_stop is null then 'active' else 'stopped' end::
      public.prescription_status,
    case when p_stop is not null then now() end,
    case when p_stop is not null
      then '00000000-0000-4000-a000-000000000051'::uuid end,
    case when p_stop is not null then 'DEMO stop' end, pg_temp.d(p_stop),
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.prescription_slots (prescription_id, round_slot_id)
  select pg_temp.id(p_name), pg_temp.slot(s.n)
    from unnest(p_slots) as s (n);
$f$;

create function pg_temp.set_active(p_resident integer, p_active boolean)
returns jsonb
language sql as $f$
  select public.update_resident(
    pg_temp.resident(p_resident), 'DEMO pgTAP', null, null, p_active)
$f$;

-- create_prescription, remembering the new id under p_name.
create function pg_temp.make(
  p_name text, p_resident integer, p_slots integer[],
  p_start integer default 0, p_replaces uuid default null)
returns void
language plpgsql as $f$
begin
  perform set_config('pgtap.' || p_name, public.create_prescription(
    pg_temp.resident(p_resident), 'DEMO med', null, 1, 'tablet', null,
    'DEMO doctor', pg_temp.d(0), pg_temp.d(p_start), null,
    array(select pg_temp.slot(s.n) from unnest(p_slots) as s (n)),
    p_replaces, gen_random_uuid()) ->> 'prescription_id', true);
end
$f$;

create function pg_temp.made(p_name text) returns uuid
language sql as $f$ select current_setting('pgtap.' || p_name)::uuid $f$;

-- Doses still to come, not cancelled, of one prescription.
create function pg_temp.ahead(p_prescription uuid)
returns table (scheduled_at timestamptz)
language sql as $f$
  select e.scheduled_at from public.dose_events as e
   where e.prescription_id = p_prescription and e.state <> 'cancelled'
     and e.scheduled_at >= now()
   order by 1
$f$;

grant execute on function
  pg_temp.t(integer), pg_temp.d(integer), pg_temp.id(text),
  pg_temp.resident(integer), pg_temp.slot(integer),
  pg_temp.set_active(integer, boolean),
  pg_temp.make(text, integer, integer[], integer, uuid), pg_temp.made(text)
  to authenticated;

insert into public.residents (id, display_name, created_by)
select pg_temp.resident(n), 'DEMO pgTAP',
       '00000000-0000-4000-a000-000000000051'
  from generate_series(1, 3) as g (n);

-- Seeded round times are switched off here, so that no time can collide.
-- Number 62 is the current minute: it has just passed, and unlike an earlier
-- time it is dated today also just after midnight.
update public.round_slots set active = false;
insert into public.round_slots (id, label, slot_time)
select pg_temp.slot(s.n), 'DEMO pgTAP ' || s.n,
       (pg_temp.t(s.minutes) at time zone 'Asia/Kolkata')::time
  from (values (61, 30), (62, 0), (63, 600)) as s (n, minutes);

-- Resident 1: three that can still create doses, two that cannot.
select pg_temp.raw('active', 1, array[63]);
select pg_temp.raw('stop_ahead', 1, array[61], p_stop => 2);
select pg_temp.raw('ends_today', 1, array[62], p_end => 0);
select pg_temp.raw('stop_arrived', 1, array[63], p_stop => 0);
select pg_temp.raw('ended', 1, array[63], p_end => -1);
-- Resident 2 stays active throughout.
select pg_temp.raw('other', 2, array[63]);
select public.m05_generate_events();

-- ---------------------------------------------------------------------------
-- TC-P-12: deactivating marks every prescription that could still create
-- doses. (5)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.set_active(1, false);
set local role postgres;

select set_eq(
  $$ select n.name
       from (values ('active'), ('stop_ahead'), ('ends_today'),
                    ('stop_arrived'), ('ended'), ('other')) as n (name)
       join public.prescriptions as p on p.id = pg_temp.id(n.name)
      where p.awaiting_confirmation_since = now() $$,
  $$ values ('active'), ('stop_ahead'), ('ends_today') $$,
  'active, stop still ahead and ending today wait; no other one does');
select is(
  (select count(*) from public.prescriptions
    where resident_id in (pg_temp.resident(1), pg_temp.resident(2))
      and awaiting_confirmation_since is not null),
  3::bigint, 'nothing else is marked');
select results_eq(
  $$ select details -> 'prescriptions_awaiting' from public.audit_log
      where entity_id = pg_temp.resident(1) and action = 'resident.updated' $$,
  $$ values ('3'::jsonb) $$,
  'the resident''s audit row holds the count');

-- A value of its own shows whether a later deactivation overwrites it.
update public.prescriptions
  set awaiting_confirmation_since = '2000-01-01T00:00:00Z'
  where id = pg_temp.id('active');
set local role authenticated;
select pg_temp.set_active(1, true);
select pg_temp.set_active(1, false);
set local role postgres;
select results_eq(
  $$ select awaiting_confirmation_since from public.prescriptions
      where id = pg_temp.id('active') $$,
  $$ values ('2000-01-01T00:00:00Z'::timestamptz) $$,
  'a later deactivation keeps the earlier mark');
select results_eq(
  $$ select count(*) from public.audit_log
      where entity_id = pg_temp.resident(1) and action = 'resident.updated'
        and details -> 'prescriptions_awaiting' = '0' $$,
  $$ values (1::bigint) $$,
  'and counts none anew');

-- ---------------------------------------------------------------------------
-- TC-E-12: no dose restarts on its own. (3)
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.set_active(1, true);
set local role postgres;
select is_empty(
  $$ select id from public.dose_events
      where resident_id = pg_temp.resident(1) and state <> 'cancelled'
        and scheduled_at >= now() $$,
  'reactivating creates no dose');
select public.m05_generate_events();
select is_empty(
  $$ select id from public.dose_events
      where resident_id = pg_temp.resident(1) and state <> 'cancelled'
        and scheduled_at >= now() $$,
  'nor does the generator, which the 30-minute job runs');
select isnt_empty(
  $$ select * from pg_temp.ahead(pg_temp.id('other')) $$,
  'another resident''s doses go on');

-- ---------------------------------------------------------------------------
-- TC-P-13: a new or replacement prescription entered after reactivation needs
-- no confirmation, and the replaced one still waits. (3)
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.make('new', 1, array[63]);
select pg_temp.make('replacement', 1, array[63], 1, pg_temp.id('active'));
set local role postgres;
select results_eq(
  $$ select p.awaiting_confirmation_since is null,
            exists (select 1 from pg_temp.ahead(p.id))
       from public.prescriptions as p
      where p.id in (pg_temp.made('new'), pg_temp.made('replacement')) $$,
  $$ values (true, true), (true, true) $$,
  'neither waits, and both have doses at once');
select results_eq(
  $$ select status::text, stop_effective_on,
            awaiting_confirmation_since is not null,
            (select count(*) from pg_temp.ahead(p.id))
       from public.prescriptions as p where p.id = pg_temp.id('active') $$,
  $$ values ('stopped'::text, pg_temp.d(1), true, 0::bigint) $$,
  'the replaced one still waits, with no dose before the new one starts');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select results_eq(
  $$ select count(*) from public.prescriptions
      where resident_id = pg_temp.resident(1)
        and awaiting_confirmation_since is not null $$,
  $$ values (3::bigint) $$,
  'a caregiver can see which ones wait');

-- ---------------------------------------------------------------------------
-- TC-P-14: confirm_prescription. Resident 3: c1 has a round ahead and one just
-- passed; c2 waits beside it; c_stop has a stop date still ahead.
-- ---------------------------------------------------------------------------
set local role postgres;
select pg_temp.raw('c1', 3, array[61, 62]);
select pg_temp.raw('c2', 3, array[63]);
select pg_temp.raw('c_stop', 3, array[61], p_stop => 1);
select pg_temp.raw('c_arrived', 3, array[63], p_stop => 0);
select pg_temp.raw('c_ended', 3, array[63], p_end => -1);
select public.m05_generate_events();
-- The dose of this minute, which the generator no longer creates.
insert into public.dose_events (
  id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
  scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
values (
  pg_temp.id('passed'), pg_temp.resident(3), pg_temp.id('c1'),
  pg_temp.slot(62), 'DEMO pgTAP 62', pg_temp.d(0), pg_temp.t(0),
  pg_temp.t(-60), pg_temp.t(30), pg_temp.t(120), 1, 'tablet');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.set_active(3, false);
-- Marks on two that can no longer create doses, as left behind by a stop or by
-- time passing after a deactivation.
set local role postgres;
update public.prescriptions set awaiting_confirmation_since = now()
  where id in (pg_temp.id('c_arrived'), pg_temp.id('c_ended'));

-- Refusals. (9)
set local role authenticated;
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c1')) $$,
  'P0001', 'VALIDATION_FAILED', 'not while the resident is inactive');
select pg_temp.set_active(3, true);

set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c1')) $$,
  'P0001', 'NOT_AUTHENTICATED', 'not without a signed-in user');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c1')) $$,
  'P0001', 'FORBIDDEN', 'not a caregiver');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c1')) $$,
  'P0001', 'FORBIDDEN', 'not an admin');
set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.confirm_prescription(gen_random_uuid()) $$,
  '42501', 'permission denied for function confirm_prescription',
  'anon may not execute it');
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok(
  $$ select public.confirm_prescription(gen_random_uuid()) $$,
  'P0001', 'NOT_FOUND', 'an unknown id');
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c_arrived')) $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'not once the stop date has arrived');
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c_ended')) $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'not once the end date has passed');
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('other')) $$,
  'P0001', 'VALIDATION_FAILED', 'not one that is not waiting');

set local role postgres;
select results_eq(
  $$ select awaiting_confirmation_since is not null,
            (select count(*) from pg_temp.ahead(p.id)),
            (select count(*) from public.audit_log
              where action = 'prescription.confirmed')
       from public.prescriptions as p where p.id = pg_temp.id('c1') $$,
  $$ values (true, 0::bigint, 0::bigint) $$,
  'no refusal changed or audited anything');

-- Confirming. (11)
set local role authenticated;
select results_eq(
  $$ select public.confirm_prescription(pg_temp.id('c1')) $$,
  $$ select jsonb_build_object(
       'ok', true, 'prescription_id', pg_temp.id('c1'), 'events_created', 4) $$,
  'a supervisor confirms one, and is told how many doses it made');
set local role postgres;
select results_eq(
  $$ select scheduled_at from pg_temp.ahead(pg_temp.id('c1')) $$,
  $$ values (pg_temp.t(30)), (pg_temp.t(1440)), (pg_temp.t(1470)),
            (pg_temp.t(2880)) $$,
  'every round still ahead exists again, also the one that was already open');
select results_eq(
  $$ select state::text from public.dose_events
      where prescription_id = pg_temp.id('c1')
        and round_slot_id = pg_temp.slot(62)
        and local_date = pg_temp.d(0) $$,
  $$ values ('cancelled'::text) $$,
  'the dose whose time has passed stays cancelled and is not made again');
select is(
  (select count(*) from public.dose_events
    where prescription_id = pg_temp.id('c1') and state = 'cancelled'
      and cancel_reason = 'resident_inactive'),
  5::bigint, 'the cancelled rows are kept as they were');
select is(
  (select awaiting_confirmation_since from public.prescriptions
    where id = pg_temp.id('c1')),
  null::timestamptz, 'it no longer waits');
select results_eq(
  $$ select awaiting_confirmation_since is not null,
            (select count(*) from pg_temp.ahead(p.id))
       from public.prescriptions as p where p.id = pg_temp.id('c2') $$,
  $$ values (true, 0::bigint) $$,
  'the other one of this resident still waits, with no dose');
select results_eq(
  $$ select actor_id, entity, entity_id, details from public.audit_log
      where action = 'prescription.confirmed' $$,
  $$ select '00000000-0000-4000-a000-000000000051'::uuid,
            'prescription'::text, pg_temp.id('c1'),
            jsonb_build_object('resident_id', pg_temp.resident(3),
              'awaiting_since', now(), 'events_created', 4) $$,
  'one audit row: who, which one, since when and how many, with no names');

set local role authenticated;
select throws_ok(
  $$ select public.confirm_prescription(pg_temp.id('c1')) $$,
  'P0001', 'VALIDATION_FAILED', 'a second call is refused');
set local role postgres;
select public.m05_generate_events();
select results_eq(
  $$ select (select count(*) from pg_temp.ahead(pg_temp.id('c1'))),
            (select count(*) from pg_temp.ahead(pg_temp.id('c2'))),
            (select count(*) from public.audit_log
              where action = 'prescription.confirmed') $$,
  $$ values (4::bigint, 0::bigint, 1::bigint) $$,
  'no duplicate and no second audit row; the unconfirmed one gets nothing');

set local role authenticated;
select lives_ok(
  $$ select public.confirm_prescription(pg_temp.id('c_stop')) $$,
  'one with a stop date still ahead can be confirmed');
set local role postgres;
select results_eq(
  $$ select scheduled_at from pg_temp.ahead(pg_temp.id('c_stop')) $$,
  $$ select x.at from (values (pg_temp.t(30)), (pg_temp.t(1470))) as x (at)
      where (x.at at time zone 'Asia/Kolkata')::date < pg_temp.d(1)
      order by x.at $$,
  'and gets doses only before its stop date');

select * from finish();
rollback;
