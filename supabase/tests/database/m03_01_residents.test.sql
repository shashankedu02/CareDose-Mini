-- Residents (T-012): TC-R-01 to TC-R-03 and who may do what.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(55);

-- c1 caregiver, 51 supervisor, a1 admin, d1 deactivated supervisor, e1 not staff.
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
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'supervisor', false);

-- Table rules, checked as the owner. (4)
select throws_ok(
  $$ insert into public.residents (display_name, created_by)
     values ('A', '00000000-0000-4000-a000-000000000051') $$,
  '23514',
  'new row for relation "residents" violates check constraint "residents_display_name_length"',
  'the table refuses a 1 character name');
select throws_ok(
  $$ insert into public.residents (display_name, created_by)
     values (repeat('a', 101), '00000000-0000-4000-a000-000000000051') $$,
  '23514',
  'new row for relation "residents" violates check constraint "residents_display_name_length"',
  'the table refuses a 101 character name');
select throws_ok(
  $$ insert into public.residents (display_name, created_by)
     values (E'\tA\r\n  ', '00000000-0000-4000-a000-000000000051') $$,
  '23514',
  'new row for relation "residents" violates check constraint "residents_display_name_length"',
  'padding does not make a name long enough');
select throws_ok(
  $$ insert into public.residents (display_name, created_by)
     values ('Al' || repeat(' ', 99), '00000000-0000-4000-a000-000000000051') $$,
  '23514',
  'new row for relation "residents" violates check constraint "residents_display_name_length"',
  'padding cannot take the stored name past 100 characters');

-- ---------------------------------------------------------------------------
-- TC-R-01: a supervisor creates and edits a resident.
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';

select results_eq(
  $$ select (r ->> 'ok')::boolean, (r ->> 'resident_id') is not null
       from public.create_resident(
         E'  DEMO Resident Zed \n', '  DEMO-R7 ', E'DEMO allergy zzz\n  second line') as r $$,
  $$ values (true, true) $$,
  'a supervisor creates a resident and gets its id');
select results_eq(
  $$ select display_name, room, allergy_note, active, created_by
       from public.residents
      where created_by = '00000000-0000-4000-a000-000000000051' $$,
  $$ values ('DEMO Resident Zed'::text, 'DEMO-R7'::text,
             E'DEMO allergy zzz\n  second line'::text, true,
             '00000000-0000-4000-a000-000000000051'::uuid) $$,
  'name and room are trimmed, the allergy note is stored exactly as written');

set local role postgres;
-- Remember the id for later calls, including calls that must be refused.
create temporary table pgtap_ids as
  select id from public.residents where display_name = 'DEMO Resident Zed'
    and created_by = '00000000-0000-4000-a000-000000000051';
grant select on pgtap_ids to anon, authenticated, service_role;

select results_eq(
  $$ select action, entity, actor_id, entity_id = (select id from pgtap_ids),
            details
       from public.audit_log
      where actor_id = '00000000-0000-4000-a000-000000000051' $$,
  $$ values ('resident.created'::text, 'resident'::text,
             '00000000-0000-4000-a000-000000000051'::uuid, true, '{}'::jsonb) $$,
  'creating writes one audit row with ids only');
select is(
  (select count(*) from pg_catalog.pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()),
  0::bigint, 'creating a resident takes no dose-events lock');

set local role authenticated;
select lives_ok(
  $$ select public.create_resident('Al', '   ', E' \t\n ') $$,
  'a 2 character name is accepted');
select results_eq(
  $$ select room, allergy_note from public.residents
      where display_name = 'Al'
        and created_by = '00000000-0000-4000-a000-000000000051' $$,
  $$ values (null::text, null::text) $$,
  'a blank room and a blank note are stored as null');
select lives_ok(
  $$ select public.create_resident(repeat('b', 100), null, null) $$,
  'a 100 character name is accepted');

-- Make the old update time visible, because now() is fixed inside a test.
set local role postgres;
update public.residents set updated_at = now() - interval '1 day'
  where id = (select id from pgtap_ids);
set local role authenticated;

select is(
  (select public.update_resident(
     (select id from pgtap_ids), 'DEMO Resident Zed', 'DEMO-R8',
     'DEMO allergy zzz changed', true) ->> 'ok'),
  'true', 'a supervisor edits a resident');
select results_eq(
  $$ select display_name, room, allergy_note, active, updated_at = now()
       from public.residents where id = (select id from pgtap_ids) $$,
  $$ values ('DEMO Resident Zed'::text, 'DEMO-R8'::text,
             'DEMO allergy zzz changed'::text, true, true) $$,
  'the edit and the update time are saved');
select is(
  (select count(*) from pg_catalog.pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()),
  0::bigint, 'an edit that keeps the active flag takes no dose-events lock');
select lives_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Resident Zed', 'DEMO-R8', null, false) $$,
  'a supervisor makes a resident inactive');
select is(
  (select count(*) from pg_catalog.pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()),
  1::bigint, 'changing the active flag takes the dose-events lock');
select is(
  (select active from public.residents where id = (select id from pgtap_ids)),
  false, 'the resident is saved as inactive');
select lives_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Resident Zed', 'DEMO-R8', null, true) $$,
  'a supervisor makes the resident active again');

set local role postgres;
select results_eq(
  $$ select action, details from public.audit_log
      where actor_id = '00000000-0000-4000-a000-000000000051'
        and entity_id = (select id from pgtap_ids)
        and action = 'resident.updated'
      order by id $$,
  $$ values
       ('resident.updated'::text, '{"active": true, "active_changed": false}'::jsonb),
       ('resident.updated',
        '{"active": false, "active_changed": true, "events_cancelled": 0, "prescriptions_awaiting": 0}'::jsonb),
       ('resident.updated', '{"active": true, "active_changed": true}'::jsonb) $$,
  'each edit writes one audit row with the flags, and a deactivation the count too');

-- ---------------------------------------------------------------------------
-- TC-R-03: bad input is refused with VALIDATION_FAILED.
-- ---------------------------------------------------------------------------
set local role authenticated;

select throws_ok($$ select public.create_resident('A', null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'create: 1 character');
select throws_ok($$ select public.create_resident(repeat('a', 101), null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'create: 101 characters');
select throws_ok($$ select public.create_resident(E' \t\r\n ', null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'create: only spaces and line breaks');
select throws_ok($$ select public.create_resident(E'  A\t ', null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'create: one padded character');
select throws_ok($$ select public.create_resident(null, null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'create: no name');

select throws_ok(
  $$ select public.update_resident((select id from pgtap_ids), 'A', null, null, true) $$,
  'P0001', 'VALIDATION_FAILED', 'update: 1 character');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), repeat('a', 101), null, null, true) $$,
  'P0001', 'VALIDATION_FAILED', 'update: 101 characters');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'update: no active flag');
select throws_ok(
  $$ select public.update_resident(
       '00000000-0000-4000-b000-0000000000ff', 'DEMO Other', null, null, true) $$,
  'P0001', 'NOT_FOUND', 'update: unknown resident');
select throws_ok(
  $$ select public.update_resident(null, 'DEMO Other', null, null, true) $$,
  'P0001', 'NOT_FOUND', 'update: no resident id');

-- The detail must name the field. This helper returns the detail of a refusal.
set local role postgres;
create function pg_temp.pgtap_detail(p_sql text) returns text
language plpgsql as $f$
declare
  v_detail text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return v_detail;
end
$f$;
grant execute on function pg_temp.pgtap_detail(text) to authenticated;
set local role authenticated;

select is(
  pg_temp.pgtap_detail($$ select public.create_resident('A', null, null) $$),
  'p_display_name: use 2 to 100 characters.',
  'the detail names the field that failed');
select is(
  (select count(*) from public.residents
    where created_by = '00000000-0000-4000-a000-000000000051'),
  3::bigint, 'refused calls added no resident');

set local role postgres;
select is(
  (select count(*) from public.audit_log
    where actor_id = '00000000-0000-4000-a000-000000000051'),
  6::bigint, 'refused calls wrote no audit row: 3 creations and 3 edits');

-- No audit row anywhere in the row holds a name, a room or a note. (1)
select is_empty(
  $$ select a.id from public.audit_log as a
      where a::text ~* '(zed|zzz|DEMO-R[0-9]|DEMO Resident|DEMO Other|bbbbb)' $$,
  'audit rows contain no resident name, room or note');

-- ---------------------------------------------------------------------------
-- TC-R-02: everyone else is refused.
-- ---------------------------------------------------------------------------
set local role authenticated;

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot create');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot update');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  'P0001', 'FORBIDDEN', 'an admin cannot create');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  'P0001', 'FORBIDDEN', 'an admin cannot update');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  'P0001', 'FORBIDDEN', 'a deactivated supervisor cannot create');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  'P0001', 'FORBIDDEN', 'a deactivated supervisor cannot update');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  'P0001', 'FORBIDDEN', 'a signed-in non-staff user cannot create');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  'P0001', 'FORBIDDEN', 'a signed-in non-staff user cannot update');

set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  'P0001', 'NOT_AUTHENTICATED', 'a token without a user cannot create');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  'P0001', 'NOT_AUTHENTICATED', 'a token without a user cannot update');

set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  '42501', 'permission denied for function create_resident',
  'anon may not execute create_resident');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  '42501', 'permission denied for function update_resident',
  'anon may not execute update_resident');

set local role postgres;
set local role service_role;
select throws_ok($$ select public.create_resident('DEMO Other', null, null) $$,
  '42501', 'permission denied for function create_resident',
  'service_role may not execute create_resident');
select throws_ok(
  $$ select public.update_resident(
       (select id from pgtap_ids), 'DEMO Other', null, null, false) $$,
  '42501', 'permission denied for function update_resident',
  'service_role may not execute update_resident');

-- Nothing was changed by any of those calls. (2)
set local role postgres;
select results_eq(
  $$ select display_name, active,
            (select count(*) from public.residents
              where created_by = '00000000-0000-4000-a000-000000000051')
       from public.residents where id = (select id from pgtap_ids) $$,
  $$ values ('DEMO Resident Zed'::text, true, 3::bigint) $$,
  'the resident is unchanged and none was added');
select is(
  (select count(*) from public.audit_log
    where entity = 'resident'
      and entity_id in (select id from public.residents
        where created_by = '00000000-0000-4000-a000-000000000051')),
  6::bigint, 'no further audit row was written');

-- ---------------------------------------------------------------------------
-- Reading, with rows present, so an empty answer means something. (6)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*) from public.residents
    where created_by = '00000000-0000-4000-a000-000000000051'),
  3::bigint, 'a caregiver reads residents');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is(
  (select count(*) from public.residents
    where created_by = '00000000-0000-4000-a000-000000000051'),
  3::bigint, 'a supervisor reads residents');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*) from public.residents
    where created_by = '00000000-0000-4000-a000-000000000051'),
  3::bigint, 'an admin reads residents');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select is_empty('select * from public.residents',
  'deactivated staff read no resident');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select is_empty('select * from public.residents',
  'a signed-in non-staff user reads no resident');

set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.residents',
  '42501', 'permission denied for table residents',
  'anon cannot read residents');

set local role postgres;
select * from finish();
rollback;
