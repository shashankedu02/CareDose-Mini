-- The demo seed (T-009). These checks need a stack that ran supabase/seed.sql,
-- which only local and CI stacks do (D-038). CI also runs the seed a second time
-- before the tests, so the counts here show that running it twice adds nothing.
-- Read only, and rolled back like every test.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

select results_eq(
  $$ select u.email::text, s.full_name, s.role::text, s.active
       from public.staff_profiles as s
       join auth.users as u on u.id = s.id
      order by u.email $$,
  $$ values ('admin@example.test'::text, 'DEMO Admin'::text, 'admin'::text, true),
            ('caregiver@example.test', 'DEMO Caregiver', 'caregiver', true),
            ('supervisor@example.test', 'DEMO Supervisor', 'supervisor', true) $$,
  'three active demo staff, one per role');

select is_empty(
  $$ select id from auth.users
      where email is null or email not like '%@example.test' $$,
  'every account is on the reserved test domain');

select is(
  (select count(*) from auth.identities
    where provider = 'email'
      and user_id::text like '00000000-0000-4000-9000-%'),
  3::bigint, 'each demo account has one email identity');

select is(
  (select count(*) from auth.users
    where (email = 'caregiver@example.test'
           and encrypted_password
             = extensions.crypt('demo-only-caregiver', encrypted_password))
       or (email = 'supervisor@example.test'
           and encrypted_password
             = extensions.crypt('demo-only-supervisor', encrypted_password))
       or (email = 'admin@example.test'
           and encrypted_password
             = extensions.crypt('demo-only-admin', encrypted_password))),
  3::bigint, 'the demo passwords are stored hashed and match');

select results_eq(
  $$ select slot_time::text, label, active from public.round_slots
      order by sort_order $$,
  $$ values ('08:00:00'::text, 'Morning (DEMO)'::text, true),
            ('13:00:00', 'Afternoon (DEMO)', true),
            ('20:00:00', 'Evening (DEMO)', true) $$,
  'three demo round times: 8:00 AM, 1:00 PM and 8:00 PM');

select is((select count(*) from public.app_settings where is_demo), 1::bigint,
  'the settings row is marked as demo');

select * from finish();
rollback;
