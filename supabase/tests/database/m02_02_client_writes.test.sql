-- TC-A-06: no client role can write any table or view that exists so far.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

-- 19 statements x 5 kinds of caller = 95, plus 10 privilege lists,
-- 2 sequence checks and 1 check that nothing changed.
select plan(108);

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

create temporary table pgtap_writes (n integer primary key, stmt text not null);

insert into pgtap_writes (n, stmt) values
  (1, $$insert into public.app_settings (id, home_name) values (1, 'DEMO x')$$),
  (2, $$update public.app_settings set home_name = 'DEMO x'$$),
  (3, $$delete from public.app_settings$$),
  (4, $$insert into public.round_slots (label, slot_time) values ('DEMO x', '03:11')$$),
  (5, $$update public.round_slots set label = 'DEMO x'$$),
  (6, $$delete from public.round_slots$$),
  (7, $$insert into public.staff_profiles (id, full_name, role) values ('00000000-0000-4000-a000-0000000000e1', 'DEMO x', 'admin')$$),
  (8, $$update public.staff_profiles set role = 'admin'$$),
  (9, $$delete from public.staff_profiles$$),
  (10, $$insert into public.audit_log (action, entity) values ('settings.updated', 'pgtap')$$),
  (11, $$update public.audit_log set entity = 'pgtap'$$),
  (12, $$delete from public.audit_log$$),
  (13, $$insert into public.v_staff_names (id, full_name) values ('00000000-0000-4000-a000-0000000000e1', 'DEMO x')$$),
  (14, $$update public.v_staff_names set full_name = 'DEMO Renamed'$$),
  (15, $$delete from public.v_staff_names$$),
  (16, $$truncate public.app_settings$$),
  (17, $$truncate public.round_slots$$),
  (18, $$truncate public.staff_profiles cascade$$),
  (19, $$truncate public.audit_log$$);

grant select on pgtap_writes to anon, authenticated;

-- 42501 is also what a row policy raises on insert, so these privilege lists
-- prove that the grant itself is missing. (10)
select table_privs_are('public', 'app_settings', 'anon', array[]::text[],
  'anon has no privilege on app_settings');
select table_privs_are('public', 'round_slots', 'anon', array[]::text[],
  'anon has no privilege on round_slots');
select table_privs_are('public', 'staff_profiles', 'anon', array[]::text[],
  'anon has no privilege on staff_profiles');
select table_privs_are('public', 'audit_log', 'anon', array[]::text[],
  'anon has no privilege on audit_log');
select table_privs_are('public', 'v_staff_names', 'anon', array[]::text[],
  'anon has no privilege on v_staff_names');
select table_privs_are('public', 'app_settings', 'authenticated', array['SELECT'],
  'authenticated may only select app_settings');
select table_privs_are('public', 'round_slots', 'authenticated', array['SELECT'],
  'authenticated may only select round_slots');
select table_privs_are('public', 'staff_profiles', 'authenticated', array['SELECT'],
  'authenticated may only select staff_profiles');
select table_privs_are('public', 'audit_log', 'authenticated', array['SELECT'],
  'authenticated may only select audit_log');
select table_privs_are('public', 'v_staff_names', 'authenticated', array['SELECT'],
  'authenticated may only select v_staff_names');

-- (2)
select ok(
  not has_sequence_privilege('anon', 'public.audit_log_id_seq', 'USAGE, SELECT, UPDATE'),
  'anon cannot use the audit_log sequence');
select ok(
  not has_sequence_privilege('authenticated', 'public.audit_log_id_seq', 'USAGE, SELECT, UPDATE'),
  'authenticated cannot use the audit_log sequence');

-- anon (19)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(stmt, '42501', null::text, 'anon: ' || stmt)
  from pgtap_writes order by n;

-- caregiver (19)
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok(stmt, '42501', null::text, 'caregiver: ' || stmt)
  from pgtap_writes order by n;

-- supervisor (19)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok(stmt, '42501', null::text, 'supervisor: ' || stmt)
  from pgtap_writes order by n;

-- admin (19)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(stmt, '42501', null::text, 'admin: ' || stmt)
  from pgtap_writes order by n;

-- deactivated staff (19)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok(stmt, '42501', null::text, 'deactivated: ' || stmt)
  from pgtap_writes order by n;

-- (1)
set local role postgres;
select is(
  (select count(*) from public.staff_profiles
    where id::text like '00000000-0000-4000-a000-%'
      and full_name in
        ('DEMO Caregiver', 'DEMO Supervisor', 'DEMO Admin', 'DEMO Deactivated')),
  4::bigint, 'no staff name was changed or removed');

select * from finish();
rollback;
