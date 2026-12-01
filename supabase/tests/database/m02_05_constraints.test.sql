-- Table rules for app_settings, round_slots and staff_profiles (T-007).
-- Everything is rolled back. All people and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(51);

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
select results_eq(
  $$ select early_record_minutes, notify_before_minutes,
            overdue_after_minutes, missed_after_minutes
       from public.app_settings where id = 1 $$,
  $$ values (1, 1, 1, 2) $$,
  'the short thresholds were saved');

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
select is(
  (select late_entry_limit_hours from public.app_settings where id = 1), 1,
  'late-entry limit 1 was saved');
select lives_ok(
  'update public.app_settings set late_entry_limit_hours = 72',
  'late-entry limit 72 is allowed');
select is(
  (select late_entry_limit_hours from public.app_settings where id = 1), 72,
  'late-entry limit 72 was saved');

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
select is(
  (select event_horizon_hours from public.app_settings where id = 1), 24,
  'horizon 24 was saved');
select lives_ok(
  'update public.app_settings set event_horizon_hours = 96',
  'horizon 96 is allowed');
select is(
  (select event_horizon_hours from public.app_settings where id = 1), 96,
  'horizon 96 was saved');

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

-- round_slots.slot_time: before 24:00, whole minutes only. Inactive rows, so the
-- one-active-slot-per-time index plays no part. (5)
select throws_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values ('DEMO late', '24:00', false) $$,
  '23514',
  'new row for relation "round_slots" violates check constraint "round_slots_slot_time_whole_minute"',
  '24:00 is refused');
select throws_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values ('DEMO seconds', '08:00:30', false) $$,
  '23514',
  'new row for relation "round_slots" violates check constraint "round_slots_slot_time_whole_minute"',
  'a time with seconds is refused');
select throws_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values ('DEMO fraction', '08:00:00.5', false) $$,
  '23514',
  'new row for relation "round_slots" violates check constraint "round_slots_slot_time_whole_minute"',
  'a time with a fraction of a second is refused');
select lives_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values ('DEMO midnight', '00:00', false) $$,
  '00:00 is allowed');
select lives_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values ('DEMO last minute', '23:59', false) $$,
  '23:59 is allowed');

-- Name rules: not blank once spaces, tabs and line breaks are trimmed, and at
-- most 200 characters as stored.

-- round_slots.label (3)
select throws_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values (E' \t\r\n ', '04:11', false) $$,
  '23514',
  'new row for relation "round_slots" violates check constraint "round_slots_label_valid"',
  'a blank slot label is refused');
select throws_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values (repeat('x', 201), '04:11', false) $$,
  '23514',
  'new row for relation "round_slots" violates check constraint "round_slots_label_valid"',
  'a 201 character slot label is refused');
select lives_ok(
  $$ insert into public.round_slots (label, slot_time, active)
     values (repeat('x', 200), '04:11', false) $$,
  'a 200 character slot label is allowed');

-- app_settings.home_name (4)
select throws_ok(
  $$ update public.app_settings set home_name = E' \t\r\n ' $$,
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_home_name_valid"',
  'a blank home name is refused');
select throws_ok(
  $$ update public.app_settings set home_name = repeat('h', 201) $$,
  '23514',
  'new row for relation "app_settings" violates check constraint "app_settings_home_name_valid"',
  'a 201 character home name is refused');
select lives_ok(
  $$ update public.app_settings set home_name = repeat('h', 200) $$,
  'a 200 character home name is allowed');
select is(
  (select home_name from public.app_settings where id = 1), repeat('h', 200),
  'the 200 character home name was saved');

-- staff_profiles.full_name (4)
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000f3', 'pgtap-name-three@example.com');

select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f3', E'\t\r\n\t', 'caregiver') $$,
  '23514',
  'new row for relation "staff_profiles" violates check constraint "staff_profiles_full_name_length"',
  'a name of only tabs and line breaks is refused');
select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f3', E'\tA\r\n', 'caregiver') $$,
  '23514',
  'new row for relation "staff_profiles" violates check constraint "staff_profiles_full_name_length"',
  'tabs and line breaks do not make a name long enough');
select throws_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f3', 'Al' || repeat(' ', 199), 'caregiver') $$,
  '23514',
  'new row for relation "staff_profiles" violates check constraint "staff_profiles_full_name_length"',
  'padding cannot take the stored name past 200 characters');
select lives_ok(
  $$ insert into public.staff_profiles (id, full_name, role)
     values ('00000000-0000-4000-a000-0000000000f3', 'Al' || repeat(' ', 198), 'caregiver') $$,
  'a stored name of exactly 200 characters is allowed');

select * from finish();
rollback;
