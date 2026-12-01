-- get_server_time (T-011): what it returns and who may call it.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(13);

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

-- Caregiver: the shape and the values. (4)
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select set_eq(
  'select jsonb_object_keys(public.get_server_time())',
  $$ values ('now'), ('timezone') $$,
  'it returns exactly now and timezone');
select is(public.get_server_time() ->> 'timezone', 'Asia/Kolkata',
  'the time zone is Asia/Kolkata');
select is((public.get_server_time() ->> 'now')::timestamptz, now(),
  'now is the database time');
select ok(
  public.get_server_time() ->> 'now'
    ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?[+-]\d{2}:\d{2}$',
  'now is ISO 8601 with an offset');

-- The other two roles. (2)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is(public.get_server_time() ->> 'timezone', 'Asia/Kolkata',
  'supervisor may call it');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select is(public.get_server_time() ->> 'timezone', 'Asia/Kolkata',
  'admin may call it');

-- Deactivation takes effect for the next call of the same session. (1)
set local role postgres;
update public.staff_profiles set active = false
  where id = '00000000-0000-4000-a000-0000000000a1';
set local role authenticated;
select throws_ok('select public.get_server_time()', 'P0001', 'FORBIDDEN',
  'staff deactivated while signed in are refused');

-- Everyone else. (3)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok('select public.get_server_time()', 'P0001', 'FORBIDDEN',
  'deactivated staff are refused');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select throws_ok('select public.get_server_time()', 'P0001', 'FORBIDDEN',
  'a signed-in non-staff user is refused');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok('select public.get_server_time()', 'P0001',
  'NOT_AUTHENTICATED', 'a token with no user is refused');

-- Roles without EXECUTE. (2)
set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select public.get_server_time()', '42501',
  'permission denied for function get_server_time', 'anon cannot call it');
set local role postgres;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select throws_ok('select public.get_server_time()', '42501',
  'permission denied for function get_server_time',
  'service_role cannot call it');

-- Rows written in this transaction would carry this exact time. (1)
set local role postgres;
select is((select count(*) from public.audit_log where at = now()), 0::bigint,
  'calling it writes no audit row');

select * from finish();
rollback;
