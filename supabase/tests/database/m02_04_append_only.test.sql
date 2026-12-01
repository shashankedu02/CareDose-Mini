-- audit_log is append-only (NFR-06). Even the owner is stopped by the triggers.
-- Everything is rolled back, including the attempted truncate.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(5);

select public.write_audit(null, 'events.generated', 'pgtap_append_only', null);

select throws_ok(
  $$ update public.audit_log set action = 'settings.updated'
      where entity = 'pgtap_append_only' $$,
  'P0001', 'APPEND_ONLY', 'the owner cannot update an audit row');
select throws_ok(
  $$ delete from public.audit_log where entity = 'pgtap_append_only' $$,
  'P0001', 'APPEND_ONLY', 'the owner cannot delete an audit row');
select throws_ok(
  'truncate public.audit_log',
  'P0001', 'APPEND_ONLY', 'the owner cannot truncate the audit log');
select ok(
  not has_table_privilege('service_role', 'public.audit_log', 'INSERT, UPDATE, DELETE, TRUNCATE'),
  'service_role has no insert, update, delete or truncate on audit_log');
select results_eq(
  $$ select action from public.audit_log where entity = 'pgtap_append_only' $$,
  $$ values ('events.generated'::text) $$,
  'the audit row is unchanged');

select * from finish();
rollback;
