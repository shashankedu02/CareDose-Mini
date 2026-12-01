-- v_dose_board (T-019): who reads it, which doses it holds and what each row
-- says. TC-V-10, the database part of TC-V-06 and TC-V-08.
-- m02_01 and m02_02 also pick the view up from the catalogue.
-- Everything is rolled back. All people, medicines and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(17);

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
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'caregiver', false);

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

create function pg_temp.t(p_minutes integer) returns timestamptz
language sql as $f$
  select date_trunc('minute', now()) + make_interval(mins => p_minutes)
$f$;

create function pg_temp.d(p_days integer) returns date
language sql as $f$
  select (now() at time zone 'Asia/Kolkata')::date + p_days
$f$;

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m07a-' || p_name)::uuid $f$;

insert into public.residents (id, display_name, room, allergy_note, created_by)
values (pg_temp.id('resident'), 'DEMO pgTAP One', 'DEMO-7',
        'DEMO allergy note', '00000000-0000-4000-a000-000000000051');

-- As the owner: one dose with its own prescription and round time. The round
-- time is switched off, and its live label differs from the dose's.
create function pg_temp.dose(
  p_name text, p_at timestamptz, p_day integer default 0,
  p_state public.dose_event_state default 'scheduled',
  p_stop integer default null)
returns void
language sql as $f$
  insert into public.round_slots (id, label, slot_time, active)
  values (pg_temp.id('slot-' || p_name), 'DEMO live label', '06:00', false);
  insert into public.prescriptions (
    id, resident_id, medicine_name, strength_text, dose_quantity, dose_unit,
    instruction_note, doctor_name, prescribed_on, start_date, status,
    stopped_at, stopped_by, stop_reason, stop_effective_on, idempotency_key,
    request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), pg_temp.id('resident'), 'DEMO ' || p_name,
    'DEMO 5 mg', 2, 'tablet', 'DEMO instruction', 'DEMO doctor',
    pg_temp.d(-5), pg_temp.d(-5),
    case when p_stop is null then 'active' else 'stopped' end::
      public.prescription_status,
    case when p_stop is not null then now() end,
    case when p_stop is not null
      then '00000000-0000-4000-a000-000000000051'::uuid end,
    case when p_stop is not null then 'DEMO stop' end, pg_temp.d(p_stop),
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit,
    state, cancelled_at, cancel_reason)
  values (
    pg_temp.id(p_name), pg_temp.id('resident'), pg_temp.id('rx-' || p_name),
    pg_temp.id('slot-' || p_name), 'DEMO round', pg_temp.d(p_day), p_at,
    p_at - interval '60 minutes', p_at + interval '30 minutes',
    p_at + interval '120 minutes', 2, 'tablet', p_state,
    case when p_state = 'cancelled' then now() end,
    case when p_state = 'cancelled' then 'slot_changed' end);
$f$;

create function pg_temp.take(p_name text, p_quantity numeric, p_reason text)
returns jsonb
language sql as $f$
  select public.record_dose(
    pg_temp.id(p_name), 'given', p_quantity, p_reason, now(), null,
    gen_random_uuid())
$f$;

grant execute on function
  pg_temp.t(integer), pg_temp.d(integer), pg_temp.id(text),
  pg_temp.take(text, numeric, text)
  to authenticated;

select pg_temp.dose('scheduled', pg_temp.t(120));
select pg_temp.dose('due', pg_temp.t(30));
select pg_temp.dose('overdue', pg_temp.t(-40));
select pg_temp.dose('missed', pg_temp.t(-130));
-- Stored as stamped Missed although its times say due (a stamp is sticky).
select pg_temp.dose('stamped', pg_temp.t(30));
update public.dose_events set missed_marked_at = now()
  where id = pg_temp.id('stamped');
-- Yesterday's date, still open for recording.
select pg_temp.dose('yesterday_due', pg_temp.t(20), -1);
select pg_temp.dose('kept', pg_temp.t(30), 0, 'scheduled', 0);
select pg_temp.dose('cancelled', pg_temp.t(30), 0, 'cancelled');
select pg_temp.dose('recorded', pg_temp.t(30));
select pg_temp.dose('voided', pg_temp.t(30));

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.take('recorded', 1.5, 'DEMO took less');
set local role postgres;
-- A voided dose, by hand until void_dose_record exists (T-027).
insert into public.dose_records (
  id, dose_event_id, resident_id, sequence_no, entry_type, supersedes_id,
  outcome, quantity_given, reason, reported_at, recorded_by, idempotency_key,
  request_hash)
values
  (pg_temp.id('v1'), pg_temp.id('voided'), pg_temp.id('resident'), 1,
   'original', null, 'given', 2, null, now(),
   '00000000-0000-4000-a000-000000000051', gen_random_uuid(), 'raw'),
  (pg_temp.id('v2'), pg_temp.id('voided'), pg_temp.id('resident'), 2,
   'void', pg_temp.id('v1'), null, null, 'DEMO void', null,
   '00000000-0000-4000-a000-000000000051', gen_random_uuid(), 'raw');

-- Every read below is straight from the view, so that nothing stands between the
-- caller and its permission checks. Only this test's resident is counted.

-- ---------------------------------------------------------------------------
-- Shape. (2)
-- ---------------------------------------------------------------------------
-- attname is a "name", which has the "C" collation even after ::text. The
-- literals below have the database default, and results_eq cannot compare two
-- collations, so the default is named here.
select results_eq(
  $$ select a.attname::text collate "default" from pg_catalog.pg_attribute as a
      where a.attrelid = 'public.v_dose_board'::regclass and a.attnum > 0
      order by a.attnum $$,
  $$ values ('dose_event_id'::text), ('local_date'), ('scheduled_at'),
            ('opens_at'), ('round_slot_id'), ('slot_label'), ('resident_id'),
            ('display_name'), ('room'), ('allergy_note'), ('prescription_id'),
            ('prescription_status'), ('prescription_stop_effective_on'),
            ('medicine_name'), ('strength_text'), ('instruction_note'),
            ('planned_quantity'), ('dose_unit'), ('effective_state'),
            ('head_record_id'), ('head_entry_type'), ('has_voided_record'),
            ('outcome'), ('quantity_given'), ('quantity_differs'),
            ('recorded_by_name'), ('recorded_at'), ('recorded_after_missed'),
            ('missed_marked_at') $$,
  'the view has exactly the documented columns');
select ok(
  (select c.reloptions @> array['security_invoker=true']
     from pg_catalog.pg_class as c
    where c.oid = 'public.v_dose_board'::regclass),
  'it runs with the caller''s rights');

-- ---------------------------------------------------------------------------
-- Who reads it, with doses present. (6)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.v_dose_board', '42501',
  'permission denied for view v_dose_board', 'anon is refused');
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.v_dose_board
      where resident_id = pg_temp.id('resident') $$,
  'a deactivated caregiver reads no dose');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.v_dose_board
      where resident_id = pg_temp.id('resident') $$,
  'a signed-in non-staff user reads no dose');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*) from public.v_dose_board
    where resident_id = pg_temp.id('resident')),
  9::bigint, 'a caregiver reads every dose that is not cancelled');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is(
  (select count(*) from public.v_dose_board
    where resident_id = pg_temp.id('resident')),
  9::bigint, 'a supervisor reads them');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select is(
  (select count(*) from public.v_dose_board
    where resident_id = pg_temp.id('resident')),
  9::bigint, 'an admin reads them (DATABASE_SCHEMA 7)');

-- ---------------------------------------------------------------------------
-- What the rows say, read as a caregiver. (9)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is_empty(
  $$ select 1 from public.v_dose_board
      where dose_event_id = pg_temp.id('cancelled') $$,
  'a cancelled dose is not there');
select results_eq(
  $$ select n.name, b.effective_state::text
       from (values (1, 'scheduled'), (2, 'due'), (3, 'overdue'),
                    (4, 'missed'), (5, 'stamped'), (6, 'recorded'))
              as n (k, name)
       join public.v_dose_board as b on b.dose_event_id = pg_temp.id(n.name)
      order by n.k $$,
  $$ values ('scheduled'::text, 'scheduled'::text), ('due', 'due'),
            ('overdue', 'overdue'), ('missed', 'missed'),
            ('stamped', 'missed'), ('recorded', 'recorded') $$,
  'the state is the one formula at the time of the read');
select results_eq(
  $$ select effective_state::text, local_date from public.v_dose_board
      where dose_event_id = pg_temp.id('yesterday_due') $$,
  $$ values ('due'::text, pg_temp.d(-1)) $$,
  'a dose of another date that is open for recording says due');
select results_eq(
  $$ select display_name, room, allergy_note, medicine_name, strength_text,
            instruction_note, planned_quantity, dose_unit::text, slot_label
       from public.v_dose_board where dose_event_id = pg_temp.id('due') $$,
  $$ values ('DEMO pgTAP One'::text, 'DEMO-7'::text,
             'DEMO allergy note'::text, 'DEMO due'::text, 'DEMO 5 mg'::text,
             'DEMO instruction'::text, 2::numeric(8,2), 'tablet'::text,
             'DEMO round'::text) $$,
  'it carries the notes, and the label stored on the dose');
select results_eq(
  $$ select prescription_status::text, prescription_stop_effective_on,
            effective_state::text
       from public.v_dose_board where dose_event_id = pg_temp.id('kept') $$,
  $$ values ('stopped'::text, pg_temp.d(0), 'due'::text) $$,
  'a kept dose of a stopped prescription carries its stop date');
select results_eq(
  $$ select outcome::text, quantity_given, quantity_differs, recorded_by_name,
            recorded_at = now(), recorded_after_missed,
            head_entry_type::text, has_voided_record, head_record_id is not null
       from public.v_dose_board where dose_event_id = pg_temp.id('recorded') $$,
  $$ values ('given'::text, 1.5::numeric(8,2), true, 'DEMO Supervisor'::text,
             true, false, 'original'::text, false, true) $$,
  'a caregiver sees who recorded another''s dose, and the different quantity');
select results_eq(
  $$ select head_record_id = pg_temp.id('v2'), head_entry_type::text,
            has_voided_record, outcome, quantity_given, recorded_by_name,
            effective_state::text
       from public.v_dose_board where dose_event_id = pg_temp.id('voided') $$,
  $$ values (true, 'void'::text, true, null::public.record_outcome,
             null::numeric(8,2), null::text, 'due'::text) $$,
  'a voided dose shows the void as its head and no outcome');
select results_eq(
  $$ select count(*), count(distinct dose_event_id)
       from public.v_dose_board where resident_id = pg_temp.id('resident') $$,
  $$ values (9::bigint, 9::bigint) $$,
  'each dose has one row, also with two records');
-- A joined view cannot be written at all, so the privileges are what is checked.
select results_eq(
  $$ select x.privilege
       from (values (1, 'SELECT'), (2, 'INSERT'), (3, 'UPDATE'),
                    (4, 'DELETE'), (5, 'TRUNCATE')) as x (k, privilege)
      where has_table_privilege('public.v_dose_board', x.privilege)
      order by x.k $$,
  $$ values ('SELECT'::text) $$,
  'a signed-in user holds SELECT on it and nothing else');

set local role postgres;
select * from finish();
rollback;
