-- TC-A-07, for what exists so far: who may execute which function, and what the
-- helpers answer. The Edge Function calls come later.
-- Later migration tasks add their functions to the lists below.
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(32);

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

-- Every function in public that no extension owns. Event trigger functions are
-- left out: they cannot be called, and a project may add one to switch row level
-- security on automatically. Any other unexpected function still fails the list
-- below: find out what it is before changing this test.
create temporary view pgtap_functions as
  select p.oid, p.proname::text as name, p.prosecdef, p.proconfig
  from pg_catalog.pg_proc as p
  join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prorettype <> 'pg_catalog.event_trigger'::pg_catalog.regtype
    and not exists (
      select 1 from pg_catalog.pg_depend as d
      where d.classid = 'pg_catalog.pg_proc'::regclass
        and d.objid = p.oid and d.deptype = 'e');

-- Catalogue checks. (6)
select set_eq(
  'select name from pgtap_functions',
  $$ values ('current_staff_id'), ('current_staff_role'), ('is_active_staff'),
            ('write_audit'), ('forbid_update_delete'),
            ('create_resident'), ('update_resident'), ('get_server_time'),
            ('create_prescription'), ('stop_prescription'),
            ('dose_effective_state'), ('m05_generate_events'),
            ('m05_attach_record'), ('record_dose'),
            ('advance_dose_states'), ('m05_cancel_events'),
            ('m05_recompute_event'), ('confirm_prescription'),
            ('correct_dose_record'), ('void_dose_record'),
            ('create_round_slot'), ('update_round_slot'), ('update_settings'),
            ('m05_update_thresholds'), ('create_staff_profile'),
            ('set_staff_active'), ('complete_password_change'),
            ('save_push_subscription'), ('remove_push_subscription') $$,
  'public holds exactly the expected functions');
select is_empty(
  $$ select name from pgtap_functions
     where has_function_privilege('anon', oid, 'EXECUTE') $$,
  'anon can execute none of them');
select set_eq(
  $$ select name from pgtap_functions
     where has_function_privilege('authenticated', oid, 'EXECUTE') $$,
  $$ values ('current_staff_id'), ('current_staff_role'), ('is_active_staff'),
            ('create_resident'), ('update_resident'), ('get_server_time'),
            ('create_prescription'), ('stop_prescription'),
            ('dose_effective_state'), ('record_dose'),
            ('confirm_prescription'), ('correct_dose_record'),
            ('void_dose_record'), ('create_round_slot'),
            ('update_round_slot'), ('update_settings'), ('set_staff_active'),
            ('complete_password_change'), ('save_push_subscription'),
            ('remove_push_subscription') $$,
  'authenticated can execute only the helpers, dose_effective_state, the client functions and get_server_time');
-- D-037: only the functions Edge Functions call. Later migrations add theirs.
select set_eq(
  $$ select name from pgtap_functions
     where has_function_privilege('service_role', oid, 'EXECUTE') $$,
  $$ values ('create_staff_profile') $$,
  'service_role can execute only create_staff_profile');
select set_eq(
  'select name from pgtap_functions where prosecdef',
  $$ values ('current_staff_id'), ('current_staff_role'), ('is_active_staff'),
            ('write_audit'), ('create_resident'), ('update_resident'),
            ('get_server_time'), ('create_prescription'),
            ('stop_prescription'), ('m05_generate_events'),
            ('m05_attach_record'), ('record_dose'),
            ('advance_dose_states'), ('m05_cancel_events'),
            ('m05_recompute_event'), ('confirm_prescription'),
            ('correct_dose_record'), ('void_dose_record'),
            ('create_round_slot'), ('update_round_slot'), ('update_settings'),
            ('m05_update_thresholds'), ('create_staff_profile'),
            ('set_staff_active'), ('complete_password_change'),
            ('save_push_subscription'), ('remove_push_subscription') $$,
  'every function but the trigger function and dose_effective_state is security definer');
select is_empty(
  $$ select name from pgtap_functions
     where not coalesce(proconfig, '{}'::text[]) @> array['search_path=""'] $$,
  'every function sets an empty search_path');

-- The view runs as its owner, behind a security barrier. (1)
select ok(
  (select c.reloptions @> array['security_invoker=false', 'security_barrier=true']
     from pg_catalog.pg_class as c
    where c.oid = 'public.v_staff_names'::regclass),
  'v_staff_names is owner-run with a security barrier');

-- anon cannot call anything. (4)
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select public.current_staff_id()', '42501', null::text,
  'anon cannot call current_staff_id');
select throws_ok('select public.current_staff_role()', '42501', null::text,
  'anon cannot call current_staff_role');
select throws_ok('select public.is_active_staff()', '42501', null::text,
  'anon cannot call is_active_staff');
select throws_ok(
  $$ select public.write_audit(null, 'settings.updated', 'pgtap', null) $$,
  '42501', null::text, 'anon cannot call write_audit');

-- Helpers answer about the caller only. (18)
set local role postgres;
set local role authenticated;

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is(public.current_staff_id(),
  '00000000-0000-4000-a000-0000000000c1'::uuid, 'caregiver: own id');
select is(public.current_staff_role(), 'caregiver'::public.user_role,
  'caregiver: own role');
select is(public.is_active_staff(), true, 'caregiver: active');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is(public.current_staff_id(),
  '00000000-0000-4000-a000-000000000051'::uuid, 'supervisor: own id');
select is(public.current_staff_role(), 'supervisor'::public.user_role,
  'supervisor: own role');
select is(public.is_active_staff(), true, 'supervisor: active');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select is(public.current_staff_id(),
  '00000000-0000-4000-a000-0000000000a1'::uuid, 'admin: own id');
select is(public.current_staff_role(), 'admin'::public.user_role,
  'admin: own role');
select is(public.is_active_staff(), true, 'admin: active');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select is(public.current_staff_id(), null::uuid, 'deactivated: no id');
select is(public.current_staff_role(), null::public.user_role,
  'deactivated: no role');
select is(public.is_active_staff(), false, 'deactivated: not active');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select is(public.current_staff_id(), null::uuid, 'not staff: no id');
select is(public.current_staff_role(), null::public.user_role,
  'not staff: no role');
select is(public.is_active_staff(), false, 'not staff: not active');

set local request.jwt.claims = '{"role":"authenticated"}';
select is(public.current_staff_id(), null::uuid, 'no user in token: no id');
select is(public.current_staff_role(), null::public.user_role,
  'no user in token: no role');
select is(public.is_active_staff(), false, 'no user in token: not active');

-- Not even an admin can write the audit log directly. (1)
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$ select public.write_audit(null, 'settings.updated', 'pgtap', null) $$,
  '42501', null::text, 'authenticated cannot call write_audit');

-- Called by the owner, as the write functions will, it records the row. (2)
set local role postgres;
select lives_ok(
  $$ select public.write_audit(
       '00000000-0000-4000-a000-0000000000a1', 'settings.updated',
       'pgtap_functions', null, null) $$,
  'write_audit works for the owner');
select results_eq(
  $$ select actor_id, action, details, at is not null
       from public.audit_log where entity = 'pgtap_functions' $$,
  $$ values ('00000000-0000-4000-a000-0000000000a1'::uuid,
             'settings.updated'::text, '{}'::jsonb, true) $$,
  'the row has the actor, the action, empty details and a time');

select * from finish();
rollback;
