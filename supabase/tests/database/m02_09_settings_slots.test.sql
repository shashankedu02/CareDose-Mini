-- update_settings, create_round_slot and update_round_slot (T-031): who may call
-- them, what they refuse, SLOT_IN_USE and the audit rows (TC-A-05 and the first
-- parts of TC-A-09). What they do to doses is in m05_05.
-- Everything is rolled back. All people, medicines and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(34);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com'),
  ('00000000-0000-4000-a000-0000000000d1', 'pgtap-deactivated@example.com');
insert into public.staff_profiles (id, full_name, role, active) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver', true),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor', true),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin', true),
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'admin', false);

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');
-- Seeded round times would collide with the ones made here.
update public.round_slots set active = false;

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m02i-' || p_name)::uuid $f$;

insert into public.residents (id, display_name, created_by)
values (pg_temp.id('resident'), 'DEMO pgTAP One',
        '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time) values
  (pg_temp.id('used'), 'DEMO zzused', '03:01'),
  (pg_temp.id('ahead'), 'DEMO zzahead', '03:02'),
  (pg_temp.id('free'), 'DEMO zzfree', '03:03');

-- As the owner: a prescription using one round time. p_stop is its stop date in
-- days from today, or null for an active one.
create function pg_temp.rx(p_slot text, p_stop integer)
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, status, stopped_at, stopped_by, stop_reason,
    stop_effective_on, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_slot), pg_temp.id('resident'), 'DEMO zzmed', 1,
    'tablet', 'DEMO zzdoc',
    (now() at time zone 'Asia/Kolkata')::date - 5,
    (now() at time zone 'Asia/Kolkata')::date - 5,
    case when p_stop is null then 'active' else 'stopped' end::
      public.prescription_status,
    case when p_stop is not null then now() end,
    case when p_stop is not null
      then '00000000-0000-4000-a000-000000000051'::uuid end,
    case when p_stop is not null then 'DEMO stop' end,
    (now() at time zone 'Asia/Kolkata')::date + p_stop,
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.prescription_slots (prescription_id, round_slot_id)
  values (pg_temp.id('rx-' || p_slot), pg_temp.id(p_slot));
$f$;

select pg_temp.rx('used', null);
select pg_temp.rx('ahead', 3);
select pg_temp.rx('free', 0);

create function pg_temp.save(
  p_early integer default 60, p_overdue integer default 30,
  p_missed integer default 120, p_notify integer default 10,
  p_limit integer default 12, p_horizon integer default 48,
  p_name text default 'DEMO zzhome', p_demo boolean default true)
returns jsonb
language sql as $f$
  select public.update_settings(
    p_name, p_early, p_notify, p_overdue, p_missed, p_limit, p_horizon, p_demo)
$f$;

create function pg_temp.move(
  p_slot text, p_time time, p_active boolean default true,
  p_label text default 'DEMO zzlabel', p_order integer default 0)
returns jsonb
language sql as $f$
  select public.update_round_slot(
    pg_temp.id(p_slot), p_label, p_time, p_order, p_active)
$f$;

grant execute on function
  pg_temp.id(text),
  pg_temp.save(integer, integer, integer, integer, integer, integer, text, boolean),
  pg_temp.move(text, time, boolean, text, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Who may call them. (12)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.create_round_slot('DEMO', '03:09', 0) $$,
  '42501', 'permission denied for function create_round_slot',
  'anon cannot add a round time');
select throws_ok(
  $$ select public.update_round_slot(gen_random_uuid(), 'DEMO', '03:09', 0, true) $$,
  '42501', 'permission denied for function update_round_slot',
  'anon cannot change a round time');
select throws_ok(
  $$ select public.update_settings('DEMO', 60, 10, 30, 120, 12, 48, true) $$,
  '42501', 'permission denied for function update_settings',
  'anon cannot change the settings');
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select public.create_round_slot('DEMO', '03:09', 0) $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot add a round time');
select throws_ok($$ select pg_temp.move('used', '03:09') $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot change one');
select throws_ok($$ select pg_temp.save() $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot change the settings');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok($$ select public.create_round_slot('DEMO', '03:09', 0) $$,
  'P0001', 'FORBIDDEN', 'a supervisor cannot add a round time');
select throws_ok($$ select pg_temp.move('used', '03:09') $$,
  'P0001', 'FORBIDDEN', 'a supervisor cannot change one');
select throws_ok($$ select pg_temp.save() $$,
  'P0001', 'FORBIDDEN', 'a supervisor cannot change the settings');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok($$ select pg_temp.save() $$,
  'P0001', 'FORBIDDEN', 'a deactivated admin cannot');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select pg_temp.save() $$,
  'P0001', 'NOT_AUTHENTICATED', 'nobody signed in cannot');
select throws_ok($$ select public.create_round_slot('DEMO', '03:09', 0) $$,
  'P0001', 'NOT_AUTHENTICATED', 'nor add a round time');

-- ---------------------------------------------------------------------------
-- Round times, as the admin. (12)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$ select public.create_round_slot('  DEMO zznew  ', '03:04', 2) $$,
  'an admin adds a round time');
select results_eq(
  $$ select label, slot_time, sort_order, active from public.round_slots
      where slot_time = '03:04' and active $$,
  $$ values ('DEMO zznew'::text, '03:04'::time, 2, true) $$,
  'it is saved with the label trimmed');
select throws_ok($$ select public.create_round_slot('DEMO', '03:04', 0) $$,
  'P0001', 'VALIDATION_FAILED', 'another one in use cannot take the same time');
select throws_ok($$ select public.create_round_slot('   ', '03:05', 0) $$,
  'P0001', 'VALIDATION_FAILED', 'a blank label');
select throws_ok($$ select public.create_round_slot('DEMO', '24:00', 0) $$,
  'P0001', 'VALIDATION_FAILED', '24:00 is not a time of day');
select throws_ok($$ select public.create_round_slot('DEMO', '03:05:30', 0) $$,
  'P0001', 'VALIDATION_FAILED', 'seconds are refused');
select throws_ok($$ select pg_temp.move('no_such', '03:09') $$,
  'P0001', 'NOT_FOUND', 'an unknown round time');
select throws_ok($$ select pg_temp.move('free', '03:04') $$,
  'P0001', 'VALIDATION_FAILED', 'moving onto a time in use');
select throws_ok($$ select pg_temp.move('used', '03:01', false) $$,
  'P0001', 'SLOT_IN_USE', 'used by an active prescription');
select throws_ok($$ select pg_temp.move('ahead', '03:02', false) $$,
  'P0001', 'SLOT_IN_USE', 'used by one whose stop is still ahead');
select lives_ok($$ select pg_temp.move('free', '03:03', false) $$,
  'one whose only prescription has stopped can be switched off');
select lives_ok($$ select pg_temp.move('used', '03:01') $$,
  'a rename is allowed while in use');

-- ---------------------------------------------------------------------------
-- Settings. (7)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.save(p_overdue => 120, p_missed => 120) $$,
  'P0001', 'VALIDATION_FAILED', 'Missed must come after Overdue (TC-A-05)');
select throws_ok($$ select pg_temp.save(p_early => 0) $$,
  'P0001', 'VALIDATION_FAILED', 'a minute value of 0');
select throws_ok($$ select pg_temp.save(p_early => 1441) $$,
  'P0001', 'VALIDATION_FAILED', 'more than a day');
select throws_ok($$ select pg_temp.save(p_limit => 73) $$,
  'P0001', 'VALIDATION_FAILED', 'a late-entry limit above 72 hours');
select throws_ok($$ select pg_temp.save(p_horizon => 23) $$,
  'P0001', 'VALIDATION_FAILED', 'a horizon below 24 hours');
select lives_ok($$ select pg_temp.save(p_notify => 15) $$, 'a valid save');
set local role postgres;
select results_eq(
  $$ select home_name, notify_before_minutes, updated_by
       from public.app_settings where id = 1 $$,
  $$ values ('DEMO zzhome'::text, 15,
             '00000000-0000-4000-a000-0000000000a1'::uuid) $$,
  'saved, with who changed it');

-- ---------------------------------------------------------------------------
-- Audit rows: ids and codes only. (3)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select action, count(*) from public.audit_log
      where actor_id = '00000000-0000-4000-a000-0000000000a1'
      group by action order by action $$,
  $$ values ('settings.updated'::text, 1::bigint), ('slot.created', 1),
            ('slot.updated', 2) $$,
  'one row for each call that wrote, none for refusals');
select is(
  (select details ? 'events_cancelled' from public.audit_log
    where action = 'slot.updated' and entity_id = pg_temp.id('used')),
  false, 'a rename cancels nothing and says nothing about doses');
select is_empty(
  $$ select 1 from public.audit_log
      where actor_id = '00000000-0000-4000-a000-0000000000a1'
        and details::text like '%zz%' $$,
  'no name or label reaches the audit log');

select * from finish();
rollback;
