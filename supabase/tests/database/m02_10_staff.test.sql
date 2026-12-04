-- create_staff_profile, set_staff_active and complete_password_change (T-030):
-- who may call them, what they refuse, what a deactivated person can still do
-- (TC-A-08, without the notification part) and the audit rows.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com'),
  ('00000000-0000-4000-a000-0000000000a2', 'pgtap-admin-two@example.com'),
  ('00000000-0000-4000-a000-0000000000f1', 'pgtap-new@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver'),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor'),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin'),
  ('00000000-0000-4000-a000-0000000000a2', 'DEMO Admin Two', 'admin');

-- What the Edge Function calls. p_actor is the admin it has checked.
create function pg_temp.add(
  p_user uuid default '00000000-0000-4000-a000-0000000000f1',
  p_name text default '  DEMO zznew  ',
  p_role text default 'caregiver',
  p_actor uuid default '00000000-0000-4000-a000-0000000000a1')
returns jsonb
language sql as $f$
  select public.create_staff_profile(p_user, p_name, p_role, p_actor)
$f$;
grant execute on function pg_temp.add(uuid, text, text, uuid)
  to service_role, authenticated;

-- ---------------------------------------------------------------------------
-- create_staff_profile is for the service role only. (3)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.create_staff_profile(gen_random_uuid(), 'DEMO', 'admin',
       gen_random_uuid()) $$,
  '42501', 'permission denied for function create_staff_profile',
  'anon cannot call it');
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ select public.create_staff_profile(
       '00000000-0000-4000-a000-0000000000f1', 'DEMO', 'admin',
       '00000000-0000-4000-a000-0000000000a1') $$,
  '42501', 'permission denied for function create_staff_profile',
  'not even a signed-in admin can call it');
set local role postgres;
select ok(
  has_function_privilege('service_role',
    'public.create_staff_profile(uuid, text, text, uuid)', 'EXECUTE'),
  'the service role may');

-- ---------------------------------------------------------------------------
-- Its refusals and its row. (9)
-- ---------------------------------------------------------------------------
set local role service_role;
select throws_ok(
  $$ select pg_temp.add(p_actor => '00000000-0000-4000-a000-000000000051') $$,
  'P0001', 'FORBIDDEN', 'the acting person must be an admin');
select throws_ok($$ select pg_temp.add(p_actor => null) $$,
  'P0001', 'FORBIDDEN', 'and must be named');
select throws_ok($$ select pg_temp.add(p_name => ' x ') $$,
  'P0001', 'VALIDATION_FAILED', 'a name of one character');
select throws_ok($$ select pg_temp.add(p_role => 'owner') $$,
  'P0001', 'VALIDATION_FAILED', 'an unknown role');
select throws_ok(
  $$ select pg_temp.add(p_user => '00000000-0000-4000-a000-0000000000ff') $$,
  'P0001', 'VALIDATION_FAILED', 'no such sign-in account');
select throws_ok(
  $$ select pg_temp.add(p_user => '00000000-0000-4000-a000-0000000000c1') $$,
  'P0001', 'VALIDATION_FAILED', 'an account that already has a profile');
select lives_ok($$ select pg_temp.add() $$, 'a new profile is added');
set local role postgres;
select results_eq(
  $$ select full_name, role::text, active, must_change_password
       from public.staff_profiles
      where id = '00000000-0000-4000-a000-0000000000f1' $$,
  $$ values ('DEMO zznew'::text, 'caregiver'::text, true, true) $$,
  'trimmed, active, and told to change the password');
select results_eq(
  $$ select actor_id, details from public.audit_log
      where action = 'staff.created'
        and entity_id = '00000000-0000-4000-a000-0000000000f1' $$,
  $$ values ('00000000-0000-4000-a000-0000000000a1'::uuid,
             '{"role": "caregiver"}'::jsonb) $$,
  'one audit row, with the admin and the role only');

-- ---------------------------------------------------------------------------
-- set_staff_active. (10)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok(
  $$ select public.set_staff_active(
       '00000000-0000-4000-a000-0000000000c1', false) $$,
  'P0001', 'FORBIDDEN', 'a supervisor cannot');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok(
  $$ select public.set_staff_active(
       '00000000-0000-4000-a000-0000000000c1', false) $$,
  'P0001', 'NOT_AUTHENTICATED', 'nobody signed in cannot');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ select public.set_staff_active(
       '00000000-0000-4000-a000-0000000000a1', false) $$,
  'P0001', 'VALIDATION_FAILED', 'an admin cannot deactivate themselves');
select throws_ok(
  $$ select public.set_staff_active(gen_random_uuid(), false) $$,
  'P0001', 'NOT_FOUND', 'an unknown person');
select lives_ok(
  $$ select public.set_staff_active(
       '00000000-0000-4000-a000-0000000000c1', false) $$,
  'an admin deactivates a caregiver');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is_empty('select * from public.residents',
  'the deactivated person reads no resident');
select is_empty('select * from public.staff_profiles',
  'not even their own profile');
select throws_ok(
  $$ select public.record_dose(gen_random_uuid(), 'given', 1, null, now(),
       null, gen_random_uuid()) $$,
  'P0001', 'FORBIDDEN', 'and cannot record');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$ select public.set_staff_active(
       '00000000-0000-4000-a000-0000000000c1', true) $$,
  'and reactivates them');
select lives_ok(
  $$ select public.set_staff_active(
       '00000000-0000-4000-a000-0000000000a2', false) $$,
  'another admin can be deactivated');

-- ---------------------------------------------------------------------------
-- complete_password_change. (5)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a2","role":"authenticated"}';
select throws_ok($$ select public.complete_password_change() $$,
  'P0001', 'FORBIDDEN', 'a deactivated person cannot');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select public.complete_password_change() $$,
  'P0001', 'NOT_AUTHENTICATED', 'nobody signed in cannot');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select lives_ok($$ select public.complete_password_change() $$,
  'a caregiver completes their own change');
set local role postgres;
select results_eq(
  $$ select id, must_change_password from public.staff_profiles
      where id in ('00000000-0000-4000-a000-0000000000c1',
                   '00000000-0000-4000-a000-000000000051')
      order by id $$,
  $$ values ('00000000-0000-4000-a000-000000000051'::uuid, true),
            ('00000000-0000-4000-a000-0000000000c1'::uuid, false) $$,
  'only the caller''s mark is cleared');
select is(
  (select count(*) from public.audit_log
    where actor_id = '00000000-0000-4000-a000-0000000000c1'
      and details = '{"password_changed": true}'::jsonb),
  1::bigint, 'with one audit row');

-- ---------------------------------------------------------------------------
-- Nobody is ever deleted, and no name reaches the audit log. (3)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ delete from public.staff_profiles
      where id = '00000000-0000-4000-a000-0000000000c1' $$,
  '42501', 'permission denied for table staff_profiles',
  'an admin cannot delete a staff member');
set local role postgres;
select is_empty(
  $$ select 1 from pg_catalog.pg_proc as p
       join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.prosrc ilike '%delete from public.staff_profiles%' $$,
  'no function deletes one');
select is_empty(
  $$ select 1 from public.audit_log
      where action like 'staff.%' and details::text like '%zz%' $$,
  'no name reaches the audit log');

select * from finish();
rollback;
