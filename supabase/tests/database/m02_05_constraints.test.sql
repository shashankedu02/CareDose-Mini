-- Table rules for app_settings, round_slots and staff_profiles (T-007).
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(30);

-- Replace any settings row so the test does not depend on seed data.
delete from public.app_settings;

-- app_settings: one row, with the documented defaults. (4)
select lives_ok(
  $$ insert into public.app_settings (id, home_name) values (1, 'DEMO Home') $$,
  'the single settings row can be created');
select results_eq(
  $$ select is_demo, early_record_minutes, notify_before_minutes,
            overdue_after_minutes, missed_after_minutes,
            late_entry_limit_hours, event_horizon_hours
       from public.app_settings $$,
  $$ values (true, 60, 10, 30, 120, 12, 48) $$,
  'defaults are 60, 10, 30, 120 minutes, 12 hours and 48 hours');
select throws_ok(
  $$ insert into public.app_settings (id, home_name) values (2, 'DEMO Two') $$,
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_single_row"',
  'only id 1 is allowed');
select throws_ok(
  $$ insert into public.app_settings (id, home_name) values (1, 'DEMO Two') $$,
  '23505', null::text, 'a second row cannot be added');

-- Missed must be later than Overdue. (2)
select throws_ok(
  'update public.app_settings set missed_after_minutes = 30',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_missed_after_overdue"',
  'missed equal to overdue is refused');
select throws_ok(
  'update public.app_settings set missed_after_minutes = 29',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_missed_after_overdue"',
  'missed before overdue is refused');

-- Every minute value is at least 1. (5)
select throws_ok(
  'update public.app_settings set early_record_minutes = 0',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_early_record_minutes_min"',
  'early_record_minutes 0 is refused');
select throws_ok(
  'update public.app_settings set notify_before_minutes = 0',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_notify_before_minutes_min"',
  'notify_before_minutes 0 is refused');
select throws_ok(
  'update public.app_settings set overdue_after_minutes = 0',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_overdue_after_minutes_min"',
  'overdue_after_minutes 0 is refused');
-- Zero also breaks "missed after overdue", so only the error code is fixed.
select throws_ok(
  'update public.app_settings set missed_after_minutes = 0',
  '23514', null::text, 'missed_after_minutes 0 is refused');
select lives_ok(
  $$ update public.app_settings set early_record_minutes = 1,
       notify_before_minutes = 1, overdue_after_minutes = 1,
       missed_after_minutes = 2 $$,
  'short demo thresholds are allowed');

-- Late-entry limit: 1 to 72 hours. (4)
select throws_ok(
  'update public.app_settings set late_entry_limit_hours = 0',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_late_entry_limit_range"',
  'late-entry limit 0 is refused');
select throws_ok(
  'update public.app_settings set late_entry_limit_hours = 73',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_late_entry_limit_range"',
  'late-entry limit 73 is refused');
select lives_ok(
  'update public.app_settings set late_entry_limit_hours = 1',
  'late-entry limit 1 is allowed');
select lives_ok(
  'update public.app_settings set late_entry_limit_hours = 72',
  'late-entry limit 72 is allowed');

-- Event horizon: 24 to 96 hours. (4)
select throws_ok(
  'update public.app_settings set event_horizon_hours = 23',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_event_horizon_range"',
  'horizon 23 is refused');
select throws_ok(
  'update public.app_settings set event_horizon_hours = 97',
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_event_horizon_range"',
  'horizon 97 is refused');
select lives_ok(
  'update public.app_settings set event_horizon_hours = 24',
  'horizon 24 is allowed');
select lives_ok(
  'update public.app_settings set event_horizon_hours = 96',
  'horizon 96 is allowed');

-- round_slots: one active slot per time. 03:07 is unlikely to be in use. (5)
select lives_ok(
  $$ insert into public.round_slots (id, label, slot_time)
     values ('00000000-0000-4000-b000-000000000001', 'DEMO first', '03:07') $$,
  'a round time can be added');
select results_eq(
  $$ select sort_order, active from public.round_slots
      where id = '00000000-0000-4000-b000-000000000001' $$,
  $$ values (0, true) $$,
  'a new slot is active with sort order 0');
select throws_ok(
  $$ insert into public.round_slots (label, slot_time) values ('DEMO second', '03:07') $$,
  '23505',
  'duplicate key value violates unique constraint "round_slots_one_active_per_time"',
  'two active slots cannot share a time');
select lives_ok(
  $$ insert into public.round_slots (id, label, slot_time, active)
     values ('00000000-0000-4000-b000-000000000002', 'DEMO off', '03:07', false) $$,
  'an inactive slot may share a time');
select throws_ok(
  $$ update public.round_slots set active = true
      where id = '00000000-0000-4000-b000-000000000002' $$,
  '23505', null::text, 'it cannot be turned on while the time is taken');

-- staff_profiles: name length after trimming, and a real account. (6)
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000f1', 'pgtap-name-one@example.com'),
  ('00000000-0000-4000-a000-0000000000f2', 'pgtap-name-two@example.com');

select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f1', 'A', 'caregiver') $$,
  '23514', null::text, 'a 1 character name is refused');
select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f1', '   A   ', 'caregiver') $$,
  '23514', null::text, 'padding does not make a name long enough');
select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f1', repeat('a', 101), 'caregiver') $$,
  '23514', null::text, 'a 101 character name is refused');
select lives_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f1', 'Al', 'caregiver') $$,
  'a 2 character name is allowed');
select lives_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f2', repeat('a', 100), 'caregiver') $$,
  'a 100 character name is allowed');
select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f9', 'DEMO Ghost', 'caregiver') $$,
  '23503', null::text, 'a profile needs an existing auth user');

select * from finish();
rollback;
