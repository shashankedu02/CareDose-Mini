-- TC-A-03: who can read what. Also the "permitted reads work" part of TC-A-07.
-- Which relations are read comes from the catalogue, so new ones are included.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

-- One read per table or view in public that no extension owns, with the exact
-- refusal Postgres gives a caller who has no privilege on it.
create temporary table pgtap_reads as
  select row_number() over (order by c.relname) as n,
         c.relname::text as name,
         format('select * from public.%I', c.relname) as stmt,
         format('permission denied for %s %s',
           case c.relkind
             when 'v' then 'view'
             when 'm' then 'materialized view'
             when 'f' then 'foreign table'
             else 'table'
           end, c.relname) as refusal
  from pg_catalog.pg_class as c
  join pg_catalog.pg_namespace as ns on ns.oid = c.relnamespace
  where ns.nspname = 'public'
    and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and not exists (
      select 1 from pg_catalog.pg_depend as d
      where d.classid = 'pg_catalog.pg_class'::regclass
        and d.objid = c.oid and d.deptype = 'e');

grant select on pgtap_reads to anon, authenticated;

-- 6 checks for every relation, and 17 others.
select plan((select 6 * count(*)::integer from pgtap_reads) + 17);

-- (1) The catalogue query must not come back short.
select ok((select count(*) from pgtap_reads) >= 13,
  'the catalogue lists at least the thirteen known relations');

-- Fixtures.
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

-- Anonymous: no privilege at all, so every read is refused, and for exactly
-- that reason (not because some function behind a view refused). (per relation)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(stmt, '42501', refusal, 'anon cannot read ' || name)
  from pgtap_reads order by n;

-- A deactivated admin reads nothing, not even their own row. (per relation)
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select is_empty(stmt, 'deactivated staff read nothing from ' || name)
  from pgtap_reads order by n;

-- Signed in without a staff profile: nothing. (per relation)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select is_empty(stmt, 'a signed-in non-staff user reads nothing from ' || name)
  from pgtap_reads order by n;

-- Caregiver. (per relation, then 5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select lives_ok(stmt, 'caregiver may query ' || name)
  from pgtap_reads order by n;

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

-- Supervisor. (per relation, then 5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select lives_ok(stmt, 'supervisor may query ' || name)
  from pgtap_reads order by n;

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

-- Admin. (per relation, then 5)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select lives_ok(stmt, 'admin may query ' || name)
  from pgtap_reads order by n;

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
