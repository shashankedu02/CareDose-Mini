-- Automatic state changes (T-021): TC-E-04, TC-E-05 and the one-session part of
-- TC-E-09. Two sessions at once cannot be shown here.
-- Everything is rolled back. All people, medicines and values are made up.
-- now() is fixed inside a transaction, so time passes here by moving a dose's
-- stored times, and a kept stamp is shown by giving it a value of its own.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor');

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

insert into public.residents (id, display_name, created_by) values
  ('00000000-0000-4000-b000-000000000001', 'DEMO pgTAP One',
   '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time, active) values
  ('00000000-0000-4000-b000-000000000041', 'DEMO pgTAP e', '05:41', false);

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m05b-' || p_name)::uuid $f$;

-- A dose this many minutes from now, with the default times. Each has its own
-- prescription.
create function pg_temp.dose(
  p_name text, p_minutes integer,
  p_state public.dose_event_state default 'scheduled')
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), '00000000-0000-4000-b000-000000000001',
    'DEMO med', 1, 'tablet', 'DEMO doctor',
    (now() at time zone 'Asia/Kolkata')::date,
    (now() at time zone 'Asia/Kolkata')::date,
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit,
    state, cancelled_at, cancel_reason)
  select pg_temp.id(p_name), '00000000-0000-4000-b000-000000000001',
         pg_temp.id('rx-' || p_name),
         '00000000-0000-4000-b000-000000000041', 'DEMO pgTAP e',
         (x.at at time zone 'Asia/Kolkata')::date, x.at,
         x.at - interval '60 minutes', x.at + interval '30 minutes',
         x.at + interval '120 minutes', 1, 'tablet', p_state,
         case when p_state = 'cancelled' then now() end,
         case when p_state = 'cancelled' then 'slot_changed' end
    from (select now() + make_interval(mins => p_minutes) as at) as x;
$f$;

-- As if this many minutes had passed for one dose.
create function pg_temp.pass(p_name text, p_minutes integer)
returns void
language sql as $f$
  update public.dose_events
     set scheduled_at = scheduled_at - make_interval(mins => p_minutes),
         opens_at = opens_at - make_interval(mins => p_minutes),
         overdue_at = overdue_at - make_interval(mins => p_minutes),
         missed_at = missed_at - make_interval(mins => p_minutes)
   where id = pg_temp.id(p_name)
$f$;

create function pg_temp.take(p_name text, p_outcome text default 'given')
returns jsonb
language sql as $f$
  select public.record_dose(
    pg_temp.id(p_name), p_outcome, 1, 'DEMO reason', now(), null,
    gen_random_uuid())
$f$;

grant execute on function pg_temp.id(text), pg_temp.take(text, text)
  to authenticated;

select pg_temp.dose('later', 120);
select pg_temp.dose('due', 30);
select pg_temp.dose('overdue', -40);
select pg_temp.dose('missed', -130);
-- As a void leaves it: stored as missed, with no stamp (D-059).
select pg_temp.dose('unstamped', -130, 'missed');
select pg_temp.dose('cancelled', -130, 'cancelled');
select pg_temp.dose('recorded', 30);
select pg_temp.dose('recorded_late', -130);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.take('recorded');
select pg_temp.take('recorded_late');
set local role postgres;
-- Long past its Missed time, yet recorded: the job must leave it alone.
select pg_temp.pass('recorded', 600);

create temporary table pgtap_records as
  select id, state, current_record_id, recorded_at, overdue_marked_at,
         missed_marked_at
    from public.dose_events
   where id in (pg_temp.id('recorded'), pg_temp.id('recorded_late'),
                pg_temp.id('cancelled'));

-- The audit rows of this test's doses made by the job or by a Missed stamp.
create temporary view pgtap_marks as
  select n.name, a.action, count(*) as rows,
         count(*) filter (where a.actor_id is null) as unnamed
    from (values ('later'), ('due'), ('overdue'), ('missed'), ('unstamped'),
                 ('cancelled'), ('recorded'), ('recorded_late')) as n (name)
    join public.audit_log as a on a.entity_id = pg_temp.id(n.name)
   where a.action in ('dose.overdue', 'dose.missed')
   group by n.name, a.action;

-- ---------------------------------------------------------------------------
-- TC-E-04: states are saved and each stamp is set once. (9)
-- ---------------------------------------------------------------------------
select is(public.advance_dose_states(), 4,
  'the first run changes the due, overdue, missed and unstamped doses');
select results_eq(
  $$ select n.name, e.state::text, e.overdue_marked_at = now(),
            e.missed_marked_at = now()
       from (values (1, 'later'), (2, 'due'), (3, 'overdue'), (4, 'missed'),
                    (5, 'unstamped')) as n (k, name)
       join public.dose_events as e on e.id = pg_temp.id(n.name)
      order by n.k $$,
  $$ values ('later'::text, 'scheduled'::text, null::boolean, null::boolean),
            ('due', 'due', null, null),
            ('overdue', 'overdue', true, null),
            ('missed', 'missed', null, true),
            ('unstamped', 'missed', null, true) $$,
  'each has its state; a dose first seen Missed is stamped Missed only');
select results_eq(
  'select name, action, rows, unnamed from pgtap_marks
    where name <> ''recorded_late'' order by name, action',
  $$ values ('missed'::text, 'dose.missed'::text, 1::bigint, 1::bigint),
            ('overdue', 'dose.overdue', 1, 1),
            ('unstamped', 'dose.missed', 1, 1) $$,
  'one audit row for each stamp, naming no person');

-- Give the stamps values of their own, to see that they are never set again.
update public.dose_events set overdue_marked_at = '2000-01-01T00:00:00Z'
  where id = pg_temp.id('overdue');
update public.dose_events set missed_marked_at = '2000-01-02T00:00:00Z'
  where id = pg_temp.id('missed');

select is(public.advance_dose_states(), 0, 'a second run changes nothing');
select is(
  (select sum(rows) from pgtap_marks where name <> 'recorded_late'),
  3::numeric, 'and writes no further audit row');

-- Two hours on, the overdue dose is Missed.
select pg_temp.pass('overdue', 120);
select is(public.advance_dose_states(), 1, 'it is changed once more');
select results_eq(
  $$ select state::text, overdue_marked_at, missed_marked_at = now()
       from public.dose_events where id = pg_temp.id('overdue') $$,
  $$ values ('missed'::text, '2000-01-01T00:00:00Z'::timestamptz, true) $$,
  'Missed is stamped and the Overdue stamp is the first one');
select results_eq(
  $$ select action, rows from pgtap_marks
      where name = 'overdue' order by action $$,
  $$ values ('dose.missed'::text, 1::bigint), ('dose.overdue', 1) $$,
  'Overdue and Missed are each audited once');
select public.advance_dose_states();
select results_eq(
  $$ select missed_marked_at from public.dose_events
      where id = pg_temp.id('missed') $$,
  $$ values ('2000-01-02T00:00:00Z'::timestamptz) $$,
  'an earlier Missed stamp is never replaced');

-- ---------------------------------------------------------------------------
-- TC-E-09, one-session part: the job never overwrites a record. (3)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select id, state, current_record_id, recorded_at, overdue_marked_at,
            missed_marked_at
       from public.dose_events
      where id in (select id from pgtap_records) order by id $$,
  'select * from pgtap_records order by id',
  'recorded and cancelled doses are exactly as before');
select results_eq(
  $$ select state::text, current_record_id is not null
       from public.dose_events where id = pg_temp.id('recorded') $$,
  $$ values ('recorded'::text, true) $$,
  'a recorded dose past its Missed time stays recorded');
select results_eq(
  $$ select name, action, rows from pgtap_marks
      where name in ('recorded', 'recorded_late', 'cancelled')
      order by name $$,
  $$ values ('recorded_late'::text, 'dose.missed'::text, 1::bigint) $$,
  'the job audited none of them');

-- ---------------------------------------------------------------------------
-- TC-E-05: nobody can set Missed by hand. (5)
-- ---------------------------------------------------------------------------
set local role authenticated;
select throws_ok(
  $$ update public.dose_events set state = 'missed' $$,
  '42501', 'permission denied for table dose_events',
  'a supervisor cannot write the state');
select throws_ok(
  $$ update public.dose_events set missed_marked_at = now() $$,
  '42501', 'permission denied for table dose_events',
  'nor the Missed stamp');
select throws_ok('select public.advance_dose_states()',
  '42501', 'permission denied for function advance_dose_states',
  'nor run the job');
select throws_ok(
  $$ select public.m05_attach_record(
       pg_temp.id('later'), gen_random_uuid(), true) $$,
  '42501', 'permission denied for function m05_attach_record',
  'nor stamp through the record path');
select throws_ok($$ select pg_temp.take('due', 'missed') $$,
  'P0001', 'VALIDATION_FAILED', 'missed is not an outcome anyone can record');

set local role postgres;
select * from finish();
rollback;
