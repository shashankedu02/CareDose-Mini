-- TC-A-06: client roles can only read, and the service role has nothing.
-- Every table, view and sequence in public comes from the catalogue, so a later
-- migration that forgets a revoke or row level security fails here.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

-- Tables and views in public that no extension owns.
create temporary view pgtap_relations as
  select c.oid, c.relname::text as name, c.relkind, c.relrowsecurity, c.reloptions
  from pg_catalog.pg_class as c
  join pg_catalog.pg_namespace as ns on ns.oid = c.relnamespace
  where ns.nspname = 'public'
    and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and not exists (
      select 1 from pg_catalog.pg_depend as d
      where d.classid = 'pg_catalog.pg_class'::regclass
        and d.objid = c.oid and d.deptype = 'e');

create temporary view pgtap_sequences as
  select c.oid, c.relname::text as name
  from pg_catalog.pg_class as c
  join pg_catalog.pg_namespace as ns on ns.oid = c.relnamespace
  where ns.nspname = 'public'
    and c.relkind = 'S'
    and not exists (
      select 1 from pg_catalog.pg_depend as d
      where d.classid = 'pg_catalog.pg_class'::regclass
        and d.objid = c.oid and d.deptype = 'e');

-- Documented exceptions to "authenticated: SELECT only; anon and service_role:
-- nothing". There are none. Add a row only with a DECISIONS entry that says why.
create temporary table pgtap_exceptions (
  name text not null, role_name text not null, privilege text not null);

-- Every privilege each of these roles really holds. MAINTAIN needs Postgres 17,
-- which config.toml sets.
create temporary view pgtap_held as
  select r.name, who.role_name, what.privilege
  from pgtap_relations as r
  cross join (values ('anon'), ('authenticated'), ('service_role'))
    as who (role_name)
  cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),
                     ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN'))
    as what (privilege)
  where has_table_privilege(who.role_name, r.oid, what.privilege)
    and not exists (
      select 1 from pgtap_exceptions as e
      where e.name = r.name and e.role_name = who.role_name
        and e.privilege = what.privilege);

-- Write attempts on every table, and on every view Postgres could write through.
-- A view that cannot be written at all is covered by the privilege checks.
create temporary table pgtap_writes as
  select row_number() over (order by r.name, w.stmt) as n,
         w.stmt,
         format('permission denied for %s %s',
           case r.relkind
             when 'v' then 'view'
             when 'f' then 'foreign table'
             else 'table'
           end, r.name) as refusal
  from pgtap_relations as r
  cross join lateral (
    select a.attname
    from pg_catalog.pg_attribute as a
    where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
      and a.attidentity = '' and a.attgenerated = ''
    order by a.attnum
    limit 1
  ) as col
  cross join lateral (
    values
      (format('insert into public.%I default values', r.name)),
      (format('update public.%I set %I = %I', r.name, col.attname, col.attname)),
      (format('delete from public.%I', r.name)),
      (case when r.relkind in ('r', 'p')
         then format('truncate public.%I cascade', r.name) end)
  ) as w (stmt)
  where w.stmt is not null
    and (r.relkind in ('r', 'p', 'f')
         or pg_relation_is_updatable(r.oid, false) <> 0);

grant select on pgtap_writes to anon, authenticated;

-- 5 kinds of caller try every write, and there are 16 other checks.
select plan((select 5 * count(*)::integer from pgtap_writes) + 16);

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

-- The catalogue queries must not come back short. (2)
select ok((select count(*) from pgtap_relations) >= 8,
  'the catalogue lists at least the eight known relations');
select ok((select count(*) from pgtap_sequences) >= 1,
  'the catalogue lists at least the audit_log sequence');

-- Privileges on every table and view. A failure lists what is held. (4)
select is_empty(
  $$ select name, privilege from pgtap_held where role_name = 'anon' $$,
  'anon holds no privilege on any table or view');
select is_empty(
  $$ select name, privilege from pgtap_held
     where role_name = 'authenticated' and privilege <> 'SELECT' $$,
  'authenticated holds nothing but SELECT');
select is_empty(
  $$ select r.name from pgtap_relations as r
     where not has_table_privilege('authenticated', r.oid, 'SELECT') $$,
  'authenticated may select from every table and view');
select is_empty(
  $$ select name, privilege from pgtap_held where role_name = 'service_role' $$,
  'service_role holds no privilege on any table or view');

-- MAINTAIN, named on its own: pgTAP's privilege helpers do not know it. (3)
select is_empty(
  $$ select name from pgtap_relations
     where has_table_privilege('anon', oid, 'MAINTAIN') $$,
  'anon has MAINTAIN nowhere');
select is_empty(
  $$ select name from pgtap_relations
     where has_table_privilege('authenticated', oid, 'MAINTAIN') $$,
  'authenticated has MAINTAIN nowhere');
select is_empty(
  $$ select name from pgtap_relations
     where has_table_privilege('service_role', oid, 'MAINTAIN') $$,
  'service_role has MAINTAIN nowhere');

-- Column grants would not show up above. (1)
select is_empty(
  $$ select name from pgtap_relations
     where has_any_column_privilege('anon', oid, 'SELECT, INSERT, UPDATE, REFERENCES')
        or has_any_column_privilege('authenticated', oid, 'INSERT, UPDATE, REFERENCES')
        or has_any_column_privilege('service_role', oid, 'SELECT, INSERT, UPDATE, REFERENCES') $$,
  'no column grant gives more than the table grants');

-- Sequences. (1)
select is_empty(
  $$ select s.name, who.role_name
     from pgtap_sequences as s
     cross join (values ('anon'), ('authenticated'), ('service_role'))
       as who (role_name)
     where has_sequence_privilege(who.role_name, s.oid, 'USAGE, SELECT, UPDATE') $$,
  'no client role or service_role can use any sequence');

-- Row level security and view ownership. (3)
select is_empty(
  $$ select name from pgtap_relations
     where relkind in ('r', 'p') and not relrowsecurity $$,
  'every table has row level security');
-- Documented exception: v_staff_names is owner-run (D-034).
select is_empty(
  $$ select name from pgtap_relations
     where relkind = 'v' and name <> 'v_staff_names'
       and not coalesce(reloptions, '{}'::text[])
         && array['security_invoker=true', 'security_invoker=on'] $$,
  'every other view runs with the caller''s rights');
select is_empty(
  $$ select name from pgtap_relations where relkind in ('m', 'f') $$,
  'there is no materialized view or foreign table, which cannot use row level security');

-- (1) Four writes for each of seven tables and three for v_staff_names today.
select ok((select count(*) from pgtap_writes) >= 31,
  'at least the 31 known write attempts were generated');

-- Each refusal must be for the missing privilege itself: a row policy or a
-- function behind a view would give the same error code with another message.

-- anon
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(stmt, '42501', refusal, 'anon: ' || stmt)
  from pgtap_writes order by n;

-- caregiver
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok(stmt, '42501', refusal, 'caregiver: ' || stmt)
  from pgtap_writes order by n;

-- supervisor
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok(stmt, '42501', refusal, 'supervisor: ' || stmt)
  from pgtap_writes order by n;

-- admin
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(stmt, '42501', refusal, 'admin: ' || stmt)
  from pgtap_writes order by n;

-- deactivated staff
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok(stmt, '42501', refusal, 'deactivated: ' || stmt)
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
