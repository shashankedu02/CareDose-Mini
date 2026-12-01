-- record_dose judges a dose by the clock at the moment of the call (D-070).
-- TC-D-17. now() is when the transaction began and stays fixed, while the
-- clock moves on. So a dose that turns a microsecond after now() stands for one
-- that turned while a caller waited. Two real sessions cannot be shown here.
-- Everything is rolled back. All people, medicines and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver'),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor');

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m06b-' || p_name)::uuid $f$;

insert into public.residents (id, display_name, created_by)
values (pg_temp.id('resident'), 'DEMO pgTAP One',
        '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time, active)
values (pg_temp.id('slot'), 'DEMO pgTAP round', '06:00', false);

-- As the owner: one dose with the default windows, placed so that the given
-- boundary is p_turns. 'opens', 'missed' or 'limit' (12 hours after missed_at).
create function pg_temp.dose(
  p_name text, p_boundary text, p_turns timestamptz)
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), pg_temp.id('resident'), 'DEMO med', 1,
    'tablet', 'DEMO doctor',
    (now() at time zone 'Asia/Kolkata')::date - 5,
    (now() at time zone 'Asia/Kolkata')::date - 5,
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
  select pg_temp.id(p_name), pg_temp.id('resident'),
         pg_temp.id('rx-' || p_name), pg_temp.id('slot'), 'DEMO pgTAP round',
         (x.at at time zone 'Asia/Kolkata')::date, x.at,
         x.at - interval '60 minutes', x.at + interval '30 minutes',
         x.at + interval '120 minutes', 1, 'tablet'
    from (select p_turns - case p_boundary
            when 'opens' then interval '-60 minutes'
            when 'missed' then interval '120 minutes'
            else interval '14 hours' end as at) as x;
$f$;

-- clock_timestamp: the reported time must not be before opens_at.
create function pg_temp.take(p_name text, p_reason text default null)
returns jsonb
language sql as $f$
  select public.record_dose(
    pg_temp.id(p_name), 'given', 1, p_reason, clock_timestamp(), null,
    gen_random_uuid())
$f$;

grant execute on function pg_temp.id(text), pg_temp.take(text, text)
  to authenticated;

-- Each turns a moment after now(): by now() it has not, by the clock it has.
select pg_temp.dose('turns_missed', 'missed', now() + interval '1 microsecond');
select pg_temp.dose('turns_open', 'opens', now() + interval '1 microsecond');
select pg_temp.dose('limit_ends', 'limit', now() + interval '1 microsecond');
-- Controls, well away from any boundary.
select pg_temp.dose('still_overdue', 'missed', now() + interval '60 minutes');
select pg_temp.dose('not_open', 'opens', now() + interval '60 minutes');

select is(
  (select public.dose_effective_state(
            state, false, opens_at, overdue_at, missed_at, missed_marked_at,
            now())::text
     from public.dose_events where id = pg_temp.id('turns_missed')),
  'overdue', 'by the time the call began, the dose was only Overdue');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select pg_temp.take('turns_missed') $$,
  'P0001', 'LATE_ENTRY_NOT_ALLOWED',
  'a caregiver cannot record one that has turned Missed');
select throws_ok(
  $$ select pg_temp.take('turns_missed', 'DEMO a reason') $$,
  'P0001', 'LATE_ENTRY_NOT_ALLOWED', 'not even with a reason');
select lives_ok($$ select pg_temp.take('still_overdue') $$,
  'one that is still Overdue is recorded as before, with no reason');
select lives_ok($$ select pg_temp.take('turns_open') $$,
  'one whose recording has just opened can be recorded');
select throws_ok($$ select pg_temp.take('not_open') $$,
  'P0001', 'DOSE_NOT_YET_DUE', 'one not yet open is still refused');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok($$ select pg_temp.take('turns_missed') $$,
  'P0001', 'REASON_REQUIRED', 'a supervisor needs the Missed reason');
select lives_ok(
  $$ select pg_temp.take('turns_missed', 'DEMO late entry') $$,
  'and with it can record');
select throws_ok(
  $$ select pg_temp.take('limit_ends', 'DEMO late entry') $$,
  'P0001', 'LATE_ENTRY_NOT_ALLOWED',
  'the late-entry limit is also judged by the clock');

set local role postgres;
select results_eq(
  $$ select r.recorded_after_missed, r.reason, e.missed_marked_at is not null
       from public.dose_events as e
       join public.dose_records as r on r.id = e.current_record_id
      where e.id = pg_temp.id('turns_missed') $$,
  $$ values (true, 'DEMO late entry'::text, true) $$,
  'the record says it was after Missed, and the dose carries the Missed mark');
select results_eq(
  $$ select count(*) from public.audit_log
      where entity_id = pg_temp.id('turns_missed')
        and action = 'dose.missed' and actor_id is null $$,
  $$ values (1::bigint) $$,
  'with one audit row for the mark, naming no person');

select * from finish();
rollback;
