-- TC-A-03: who can read what. Also the "permitted reads work" part of TC-A-07.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(31);

-- Fixtures (as the connecting owner role).
-- c1 caregiver, 51 supervisor, a1 admin, d1 deactivated admin, e1 not staff.
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com'),
  ('00000000-0000-4000-a000-0000000000d1', 'pgtap-deactivated@example.com'),
  ('00000000-0000-4000-a000-0000000000e1', 'pgtap-nobody@example.com');

insert into public.staff_profiles (id, full_name, role, active) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver', true),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor', true),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin', true),
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'admin', false);

-- Replace any settings row so the test does not depend on seed data.
delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

insert into public.round_slots (id, label, slot_time) values
  ('00000000-0000-4000-b000-000000000001', 'DEMO pgTAP round', '03:07');

select public.write_audit(
  null, 'settings.updated', 'pgtap_fixture',
  '00000000-0000-4000-b000-000000000002');

-- Anonymous: no privilege at all, so every read is refused. (5)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok('select * from public.app_settings', '42501', null::text,
  'anon cannot read app_settings');
select throws_ok('select * from public.round_slots', '42501', null::text,
  'anon cannot read round_slots');
select throws_ok('select * from public.staff_profiles', '42501', null::text,
  'anon cannot read staff_profiles');
select throws_ok('select * from public.audit_log', '42501', null::text,
  'anon cannot read audit_log');
select throws_ok('select * from public.v_staff_names', '42501', null::text,
  'anon cannot read v_staff_names');

-- A deactivated admin reads nothing, not even their own row. (5)
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';

select is_empty('select * from public.app_settings',
  'deactivated staff: no app_settings');
select is_empty('select * from public.round_slots',
  'deactivated staff: no round_slots');
select is_empty('select * from public.staff_profiles',
  'deactivated staff: no staff_profiles');
select is_empty('select * from public.audit_log',
  'deactivated staff: no audit_log');
select is_empty('select * from public.v_staff_names',
  'deactivated staff: no v_staff_names');

-- Signed in without a staff profile: nothing. (5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';

select is_empty('select * from public.app_settings',
  'not staff: no app_settings');
select is_empty('select * from public.round_slots',
  'not staff: no round_slots');
select is_empty('select * from public.staff_profiles',
  'not staff: no staff_profiles');
select is_empty('select * from public.audit_log',
  'not staff: no audit_log');
select is_empty('select * from public.v_staff_names',
  'not staff: no v_staff_names');

-- Caregiver. (5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';

select is((select count(*) from public.app_settings), 1::bigint,
  'caregiver reads app_settings');
select is(
  (select count(*) from public.round_slots
    where id = '00000000-0000-4000-b000-000000000001'),
  1::bigint, 'caregiver reads round_slots');
select results_eq(
  'select id from public.staff_profiles',
  $$ values ('00000000-0000-4000-a000-0000000000c1'::uuid) $$,
  'caregiver reads only their own staff profile');
select is_empty('select * from public.audit_log',
  'caregiver reads no audit_log');
select is(
  (select count(*) from public.v_staff_names
    where id::text like '00000000-0000-4000-a000-%'),
  4::bigint, 'caregiver sees every staff name, including a deactivated one');

-- Supervisor. (5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';

select is((select count(*) from public.app_settings), 1::bigint,
  'supervisor reads app_settings');
select is(
  (select count(*) from public.round_slots
    where id = '00000000-0000-4000-b000-000000000001'),
  1::bigint, 'supervisor reads round_slots');
select is(
  (select count(*) from public.staff_profiles
    where id::text like '00000000-0000-4000-a000-%'),
  4::bigint, 'supervisor reads all staff profiles');
select is_empty('select * from public.audit_log',
  'supervisor reads no audit_log');
select is(
  (select count(*) from public.v_staff_names
    where id::text like '00000000-0000-4000-a000-%'),
  4::bigint, 'supervisor reads v_staff_names');

-- Admin. (5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';

select is((select count(*) from public.app_settings), 1::bigint,
  'admin reads app_settings');
select is(
  (select count(*) from public.round_slots
    where id = '00000000-0000-4000-b000-000000000001'),
  1::bigint, 'admin reads round_slots');
select is(
  (select count(*) from public.staff_profiles
    where id::text like '00000000-0000-4000-a000-%'),
  4::bigint, 'admin reads all staff profiles');
select is(
  (select count(*) from public.audit_log where entity = 'pgtap_fixture'),
  1::bigint, 'admin reads audit_log');
select is(
  (select count(*) from public.v_staff_names
    where id::text like '00000000-0000-4000-a000-%'),
  4::bigint, 'admin reads v_staff_names');

-- Deactivation takes effect for the very next read of the same session. (1)
set local role postgres;
update public.staff_profiles set active = false
  where id = '00000000-0000-4000-a000-0000000000a1';
set local role authenticated;

select is_empty('select * from public.staff_profiles',
  'a staff member deactivated while signed in reads nothing');

set local role postgres;
select * from finish();
rollback;
