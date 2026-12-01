-- The settings row exists after the migrations alone, with the documented
-- defaults (D-038). Run again here to show the insert changes nothing twice.
-- Everything is rolled back.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(4);

select results_eq(
  $$ select id::integer, home_name, is_demo, early_record_minutes,
            notify_before_minutes, overdue_after_minutes, missed_after_minutes,
            late_entry_limit_hours, event_horizon_hours, updated_by
       from public.app_settings $$,
  $$ values (1, 'DEMO Home'::text, true, 60, 10, 30, 120, 12, 48, null::uuid) $$,
  'there is exactly one settings row, with the documented defaults');

-- The same statement as the migration must leave a changed row alone.
update public.app_settings set home_name = 'DEMO Changed' where id = 1;
select lives_ok(
  $$ insert into public.app_settings (id, home_name) values (1, 'DEMO Home')
     on conflict (id) do nothing $$,
  'inserting the default row again is not an error');
select is(
  (select home_name from public.app_settings where id = 1), 'DEMO Changed',
  'an existing row is not overwritten');
select is((select count(*) from public.app_settings), 1::bigint,
  'there is still one row');

select * from finish();
rollback;
