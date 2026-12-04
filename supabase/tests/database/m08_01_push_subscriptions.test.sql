-- push_subscriptions (T-023, the subscription part): save_push_subscription and
-- remove_push_subscription, who reads which row, and the audit rows (TC-N-01,
-- the database part). Writes by client roles are refused in m02_02.
-- Everything is rolled back. All people, addresses and keys are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com'),
  ('00000000-0000-4000-a000-0000000000d1', 'pgtap-deactivated@example.com');
insert into public.staff_profiles (id, full_name, role, active) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver', true),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor', true),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin', true),
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'caregiver',
   false);

create function pg_temp.save(
  p_end text default 'https://push.example.invalid/zzone',
  p_key text default 'zzkey', p_secret text default 'zzauth')
returns jsonb
language sql as $f$
  select public.save_push_subscription(p_end, p_key, p_secret, 'DEMO zzagent')
$f$;
grant execute on function pg_temp.save(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Who may. (5)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.save_push_subscription('https://x', 'k', 'a', null) $$,
  '42501', 'permission denied for function save_push_subscription',
  'anon cannot register');
select throws_ok($$ select public.remove_push_subscription('https://x') $$,
  '42501', 'permission denied for function remove_push_subscription',
  'anon cannot remove');
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok($$ select pg_temp.save() $$,
  'P0001', 'FORBIDDEN', 'deactivated staff cannot register');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select pg_temp.save() $$,
  'P0001', 'NOT_AUTHENTICATED', 'nobody signed in cannot');
select throws_ok($$ select public.remove_push_subscription('https://x') $$,
  'P0001', 'NOT_AUTHENTICATED', 'nor remove');

-- ---------------------------------------------------------------------------
-- What is refused. (4)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select pg_temp.save('http://push.example.invalid/x') $$,
  'P0001', 'VALIDATION_FAILED', 'an address that is not https');
select throws_ok($$ select pg_temp.save('https://x.invalid/a b') $$,
  'P0001', 'VALIDATION_FAILED', 'an address with a space');
select throws_ok($$ select pg_temp.save(p_key => '') $$,
  'P0001', 'VALIDATION_FAILED', 'an empty key');
select throws_ok($$ select pg_temp.save(p_secret => repeat('a', 201)) $$,
  'P0001', 'VALIDATION_FAILED', 'a secret that is too long');

-- ---------------------------------------------------------------------------
-- Register, renew, move to another person. (9)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.save() $$, 'a caregiver registers');
select results_eq(
  $$ select staff_id, p256dh, disabled_at is null
       from public.push_subscriptions $$,
  $$ values ('00000000-0000-4000-a000-0000000000c1'::uuid, 'zzkey'::text,
             true) $$,
  'and sees the row');
set local role postgres;
update public.push_subscriptions
   set disabled_at = now(), last_success_at = now();
set local role authenticated;
select lives_ok($$ select pg_temp.save(p_key => 'zzkey2') $$,
  'registering the same browser again');
select results_eq(
  $$ select p256dh, disabled_at is null, last_success_at is not null
       from public.push_subscriptions $$,
  $$ values ('zzkey2'::text, true, true) $$,
  'renews the one row and switches it on again');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is_empty('select * from public.push_subscriptions',
  'a supervisor does not see another person''s row');
select lives_ok($$ select pg_temp.save() $$,
  'the supervisor registers the same shared browser');
select results_eq(
  $$ select staff_id, last_success_at is null from public.push_subscriptions $$,
  $$ values ('00000000-0000-4000-a000-000000000051'::uuid, true) $$,
  'it is now theirs, with no history from before');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is_empty('select * from public.push_subscriptions',
  'the caregiver no longer sees it');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select is_empty('select * from public.push_subscriptions',
  'nor does an admin');

-- ---------------------------------------------------------------------------
-- Remove. (4)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is(
  (public.remove_push_subscription('https://push.example.invalid/zzone')
     ->> 'removed')::boolean,
  false, 'another person cannot remove it');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is(
  (public.remove_push_subscription('https://push.example.invalid/zzone')
     ->> 'removed')::boolean,
  true, 'its owner removes it');
select is(
  (public.remove_push_subscription('https://push.example.invalid/zzone')
     ->> 'removed')::boolean,
  false, 'asking again removes nothing and is no error');
set local role postgres;
select is((select count(*) from public.push_subscriptions), 0::bigint,
  'the row is gone');

-- ---------------------------------------------------------------------------
-- Audit rows. (2)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select action, count(*) from public.audit_log
      where entity = 'push_subscription' group by action order by action $$,
  $$ values ('push.subscribed'::text, 3::bigint), ('push.unsubscribed', 1) $$,
  'one row for each change, none for refusals');
select is_empty(
  $$ select 1 from public.audit_log
      where entity = 'push_subscription' and details <> '{}'::jsonb $$,
  'no address and no key reaches the audit log');

select * from finish();
rollback;
