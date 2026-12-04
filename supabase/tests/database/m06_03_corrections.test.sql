-- Corrections, voids and re-entry (T-027): TC-D-09, TC-D-12, TC-D-13 (one
-- session), TC-D-16, the refusals of correct_dose_record and void_dose_record,
-- the D-070 clock rule for a re-entry, voided doses against cancelling, audit
-- rows and v_dose_record_chain (D-077).
-- Everything is rolled back. All people, medicines and values are made up.
-- Reasons carry "zz" markers, so the audit log can be searched for them.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(78);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com'),
  ('00000000-0000-4000-a000-0000000000d1', 'pgtap-deactivated@example.com');
insert into public.staff_profiles (id, full_name, role, active) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver', true),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor', true),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin', true),
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'supervisor',
   false);

-- The documented default settings: a late entry is open for 12 hours.
delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m06c-' || p_name)::uuid $f$;

insert into public.residents (id, display_name, created_by)
values (pg_temp.id('resident'), 'DEMO pgTAP One',
        '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time, active)
values (pg_temp.id('slot'), 'DEMO pgTAP round', '06:00', false);

-- As the owner: a dose whose time was p_ago before now, with the default
-- windows and a planned quantity of 1. Each has its own prescription.
create function pg_temp.dose(p_name text, p_ago interval)
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), pg_temp.id('resident'), 'DEMO zzmed', 1,
    'tablet', 'DEMO zzdoc',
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
    from (select now() - p_ago as at) as x;
$f$;

-- As the owner: a record and its void written by hand, as a void long after the
-- dose time would leave it (the dose has no current record).
create function pg_temp.voided(p_name text)
returns void
language sql as $f$
  insert into public.dose_records (
    id, dose_event_id, resident_id, sequence_no, entry_type, supersedes_id,
    outcome, quantity_given, reason, reported_at, recorded_by,
    idempotency_key, request_hash)
  values
    (pg_temp.id(p_name || '-1'), pg_temp.id(p_name), pg_temp.id('resident'), 1,
     'original', null, 'given', 1, null, now(),
     '00000000-0000-4000-a000-0000000000c1', gen_random_uuid(), 'raw'),
    (pg_temp.id(p_name || '-2'), pg_temp.id(p_name), pg_temp.id('resident'), 2,
     'void', pg_temp.id(p_name || '-1'), null, null, 'DEMO zzvoid', null,
     '00000000-0000-4000-a000-000000000051', gen_random_uuid(), 'raw');
$f$;

create function pg_temp.rec(p_name text, p_reason text default null)
returns jsonb
language sql as $f$
  select public.record_dose(
    pg_temp.id(p_name), 'given', 1, p_reason, clock_timestamp(), null,
    gen_random_uuid())
$f$;

-- The newest row of a dose's chain, and the row at one place in it.
create function pg_temp.head(p_name text) returns uuid
language sql stable as $f$
  select r.id from public.dose_records as r
   where r.dose_event_id = pg_temp.id(p_name)
   order by r.sequence_no desc limit 1
$f$;

create function pg_temp.at_place(p_name text, p_place integer) returns uuid
language sql stable as $f$
  select r.id from public.dose_records as r
   where r.dose_event_id = pg_temp.id(p_name) and r.sequence_no = p_place
$f$;

create function pg_temp.fix(
  p_name text, p_head uuid, p_outcome text default 'given',
  p_quantity numeric default 1, p_reason text default 'DEMO zzfix',
  p_at timestamptz default now(), p_key uuid default gen_random_uuid())
returns jsonb
language sql as $f$
  select public.correct_dose_record(
    pg_temp.id(p_name), p_head, p_outcome, p_quantity, p_reason, p_at, p_key)
$f$;

create function pg_temp.undo(
  p_name text, p_head uuid, p_reason text default 'DEMO zzundo',
  p_key uuid default gen_random_uuid())
returns jsonb
language sql as $f$
  select public.void_dose_record(pg_temp.id(p_name), p_head, p_reason, p_key)
$f$;

grant execute on function
  pg_temp.id(text), pg_temp.rec(text, text), pg_temp.head(text),
  pg_temp.at_place(text, integer),
  pg_temp.fix(text, uuid, text, numeric, text, timestamptz, uuid),
  pg_temp.undo(text, uuid, text, uuid)
  to authenticated;

select pg_temp.dose('chain', interval '10 minutes');
select pg_temp.dose('empty', interval '10 minutes');
select pg_temp.dose('overdue', interval '40 minutes');
select pg_temp.dose('missed', interval '180 minutes');
select pg_temp.dose('latevoid', interval '180 minutes');
select pg_temp.dose('old', interval '22 hours');
select pg_temp.dose('turns', interval '120 minutes' - interval '1 microsecond');
select pg_temp.dose('stopped', interval '-30 minutes');
select pg_temp.dose('inactive', interval '-30 minutes');
select pg_temp.voided('latevoid');
select pg_temp.voided('old');
select pg_temp.voided('turns');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';

select lives_ok($$ select pg_temp.rec('chain') $$,
  'a caregiver records the dose first');

-- ---------------------------------------------------------------------------
-- Who may correct or remove. (9)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.fix('chain', pg_temp.head('chain')) $$,
  'P0001', 'FORBIDDEN', 'a caregiver may not correct');
select throws_ok($$ select pg_temp.undo('chain', pg_temp.head('chain')) $$,
  'P0001', 'FORBIDDEN', 'a caregiver may not remove');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok($$ select pg_temp.fix('chain', pg_temp.head('chain')) $$,
  'P0001', 'FORBIDDEN', 'an admin may not correct');
select throws_ok($$ select pg_temp.undo('chain', pg_temp.head('chain')) $$,
  'P0001', 'FORBIDDEN', 'an admin may not remove');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok($$ select pg_temp.fix('chain', pg_temp.id('x')) $$,
  'P0001', 'FORBIDDEN', 'a deactivated supervisor may not correct');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select pg_temp.fix('chain', pg_temp.id('x')) $$,
  'P0001', 'NOT_AUTHENTICATED', 'nobody signed in may not correct');
select throws_ok($$ select pg_temp.undo('chain', pg_temp.id('x')) $$,
  'P0001', 'NOT_AUTHENTICATED', 'nobody signed in may not remove');
set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.correct_dose_record(
       gen_random_uuid(), null, 'given', 1, 'DEMO', now(),
       gen_random_uuid()) $$,
  '42501', 'permission denied for function correct_dose_record',
  'anon cannot call correct_dose_record');
select throws_ok(
  $$ select public.void_dose_record(
       gen_random_uuid(), null, 'DEMO', gen_random_uuid()) $$,
  '42501', 'permission denied for function void_dose_record',
  'anon cannot call void_dose_record');

-- ---------------------------------------------------------------------------
-- Refusals, as the supervisor. (16)
-- ---------------------------------------------------------------------------
set local role postgres;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';

select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), p_reason => null) $$,
  'P0001', 'REASON_REQUIRED', 'a correction needs a reason');
select throws_ok(
  $$ select pg_temp.undo('chain', pg_temp.head('chain'), '   ') $$,
  'P0001', 'REASON_REQUIRED', 'a removal needs a reason');
select throws_ok(
  $$ select pg_temp.undo('chain', pg_temp.head('chain'), 'ab') $$,
  'P0001', 'VALIDATION_FAILED', 'a reason of 2 characters is too short');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), 'missed', null) $$,
  'P0001', 'VALIDATION_FAILED', 'Missed cannot be entered');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), 'given', null) $$,
  'P0001', 'VALIDATION_FAILED', 'Given needs a quantity');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), 'skipped', 1) $$,
  'P0001', 'VALIDATION_FAILED', 'Skipped takes no quantity');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), 'given', 0.125) $$,
  'P0001', 'VALIDATION_FAILED', 'three decimals are refused, not rounded');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'),
       p_at => now() + interval '1 hour') $$,
  'P0001', 'VALIDATION_FAILED', 'a time that has not happened');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'),
       p_at => now() - interval '3 hours') $$,
  'P0001', 'VALIDATION_FAILED', 'a time before recording opened');
select throws_ok($$ select pg_temp.fix('chain', pg_temp.id('x')) $$,
  'P0001', 'STALE_RECORD', 'a head that is not the current one');
select throws_ok($$ select pg_temp.fix('chain', null) $$,
  'P0001', 'STALE_RECORD', 'no expected head');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), p_key => null) $$,
  'P0001', 'VALIDATION_FAILED', 'no key');
select throws_ok($$ select pg_temp.fix('no_such', null) $$,
  'P0001', 'NOT_FOUND', 'correcting an unknown dose');
select throws_ok($$ select pg_temp.undo('no_such', null) $$,
  'P0001', 'NOT_FOUND', 'removing from an unknown dose');
select throws_ok($$ select pg_temp.undo('empty', null) $$,
  'P0001', 'NOT_RECORDED', 'there is nothing to remove');
select throws_ok($$ select pg_temp.fix('empty', null) $$,
  'P0001', 'STALE_RECORD', 'there is nothing to correct');

-- ---------------------------------------------------------------------------
-- TC-D-09 correct, TC-D-16 retry, TC-D-13 a stale screen. (9)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select (r ->> 'ok')::boolean, r ->> 'state', (r ->> 'replayed')::boolean
       from pg_temp.fix('chain', pg_temp.head('chain'), 'given', 0.5,
              'DEMO zzfix half', now() - interval '1 minute',
              pg_temp.id('key-fix')) as r $$,
  $$ values (true, 'recorded'::text, false) $$,
  'a supervisor corrects the record');
select results_eq(
  $$ select entry_type::text, sequence_no::integer, outcome::text,
            quantity_given, quantity_differs, recorded_after_missed
       from public.dose_records
      where dose_event_id = pg_temp.id('chain') order by sequence_no $$,
  $$ values ('original'::text, 1, 'given'::text, 1.00::numeric, false, false),
            ('correction', 2, 'given', 0.50, true, false) $$,
  'the correction is a new row; the original stays as it was');
select results_eq(
  $$ select r.supersedes_id = pg_temp.at_place('chain', 1),
            e.current_record_id = r.id, e.state::text, e.missed_marked_at is null
       from public.dose_records as r
       join public.dose_events as e on e.id = r.dose_event_id
      where r.id = pg_temp.at_place('chain', 2) $$,
  $$ values (true, true, 'recorded'::text, true) $$,
  'it points to the original and is the current record');
-- The same call again, with the head the first call replaced.
select results_eq(
  $$ select (r ->> 'replayed')::boolean,
            (r ->> 'record_id')::uuid = pg_temp.at_place('chain', 2)
       from pg_temp.fix('chain', pg_temp.at_place('chain', 1), 'given', 0.5,
              'DEMO zzfix half', now() - interval '1 minute',
              pg_temp.id('key-fix')) as r $$,
  $$ values (true, true) $$,
  'a retry returns the first result, not STALE_RECORD');
select throws_ok(
  $$ select pg_temp.fix('chain', pg_temp.at_place('chain', 1), 'given', 2,
       'DEMO zzfix half', now() - interval '1 minute', pg_temp.id('key-fix')) $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key with another quantity');
select throws_ok(
  $$ select pg_temp.undo('chain', pg_temp.head('chain'), 'DEMO zzundo',
       pg_temp.id('key-fix')) $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key for a removal');
select throws_ok($$ select pg_temp.undo('chain', pg_temp.at_place('chain', 1)) $$,
  'P0001', 'STALE_RECORD', 'a second supervisor with the old record is refused');
select is(
  (select count(*) from public.dose_records
    where dose_event_id = pg_temp.id('chain')),
  2::bigint, 'and nothing was added');
select throws_ok($$ select pg_temp.rec('chain') $$,
  'P0001', 'DOSE_ALREADY_RECORDED', 'record_dose cannot enter it again');

-- ---------------------------------------------------------------------------
-- TC-D-09 void, TC-D-16 retry. (8)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select (r ->> 'ok')::boolean, (r ->> 'replayed')::boolean
       from pg_temp.undo('chain', pg_temp.head('chain'), 'DEMO zzundo wrong',
              pg_temp.id('key-undo')) as r $$,
  $$ values (true, false) $$,
  'a supervisor removes the record');
select results_eq(
  $$ select entry_type::text, outcome is null, quantity_given is null,
            reported_at is null, reason,
            supersedes_id = pg_temp.at_place('chain', 2)
       from public.dose_records where id = pg_temp.at_place('chain', 3) $$,
  $$ values ('void'::text, true, true, true, 'DEMO zzundo wrong'::text, true) $$,
  'the void is a new row that points to the correction');
select results_eq(
  $$ select current_record_id is null, recorded_at is null, state::text,
            missed_marked_at is null
       from public.dose_events where id = pg_temp.id('chain') $$,
  $$ values (true, true, 'due'::text, true) $$,
  'the dose has no record and is back to what the time says');
select results_eq(
  $$ select (r ->> 'replayed')::boolean,
            (r ->> 'record_id')::uuid = pg_temp.at_place('chain', 3)
       from pg_temp.undo('chain', pg_temp.at_place('chain', 2),
              'DEMO zzundo wrong', pg_temp.id('key-undo')) as r $$,
  $$ values (true, true) $$,
  'a retry returns the first result, not NOT_RECORDED');
select throws_ok(
  $$ select pg_temp.undo('chain', pg_temp.at_place('chain', 2), 'DEMO other',
       pg_temp.id('key-undo')) $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key with another reason');
select throws_ok($$ select pg_temp.undo('chain', pg_temp.head('chain')) $$,
  'P0001', 'NOT_RECORDED', 'a removed record cannot be removed again');
select throws_ok($$ select pg_temp.undo('chain', pg_temp.at_place('chain', 2)) $$,
  'P0001', 'STALE_RECORD', 'nor with the record as it was before');
select is(
  (select count(*) from public.dose_records
    where dose_event_id = pg_temp.id('chain')),
  3::bigint, 'three rows, none changed or deleted');

-- ---------------------------------------------------------------------------
-- TC-D-12: only a supervisor enters it again. (6)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select pg_temp.rec('chain') $$,
  'P0001', 'RECORD_VOIDED', 'a caregiver cannot record it');
select throws_ok($$ select pg_temp.fix('chain', pg_temp.head('chain')) $$,
  'P0001', 'FORBIDDEN', 'nor correct the void');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok($$ select pg_temp.rec('chain') $$,
  'P0001', 'RECORD_VOIDED', 'record_dose refuses the supervisor too');
select lives_ok(
  $$ select pg_temp.fix('chain', pg_temp.head('chain'), 'refused', null,
       'DEMO zzagain') $$,
  'the supervisor enters it again as a correction of the void');
select results_eq(
  $$ select entry_type::text from public.dose_records
      where dose_event_id = pg_temp.id('chain') order by sequence_no $$,
  $$ values ('original'::text), ('correction'), ('void'), ('correction') $$,
  'the whole chain is kept');
select results_eq(
  $$ select effective_state::text, head_entry_type::text, has_voided_record,
            outcome::text, recorded_after_missed
       from public.v_dose_board where dose_event_id = pg_temp.id('chain') $$,
  $$ values ('recorded'::text, 'correction'::text, true, 'refused'::text,
             false) $$,
  'the board shows the new record and that one was removed');

-- ---------------------------------------------------------------------------
-- Missed. (11)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.rec('missed', 'DEMO zzlate') $$,
  'a late entry for a Missed dose');
select lives_ok(
  $$ select pg_temp.fix('missed', pg_temp.head('missed'), 'skipped', null) $$,
  'which is then corrected');
select results_eq(
  $$ select r.recorded_after_missed, e.missed_marked_at is not null,
            e.state::text
       from public.dose_events as e
       join public.dose_records as r on r.id = e.current_record_id
      where e.id = pg_temp.id('missed') $$,
  $$ values (false, true, 'recorded'::text) $$,
  'the correction is not itself a late entry; the Missed mark stays');
select lives_ok($$ select pg_temp.undo('missed', pg_temp.head('missed')) $$,
  'and then removed');
select results_eq(
  $$ select state::text, missed_marked_at is not null
       from public.dose_events where id = pg_temp.id('missed') $$,
  $$ values ('missed'::text, true) $$,
  'Missed stays Missed after a removal');
select lives_ok(
  $$ select pg_temp.fix('latevoid', pg_temp.head('latevoid')) $$,
  'a removed dose that time has made Missed is entered again');
select results_eq(
  $$ select r.recorded_after_missed, e.missed_marked_at is not null
       from public.dose_events as e
       join public.dose_records as r on r.id = e.current_record_id
      where e.id = pg_temp.id('latevoid') $$,
  $$ values (true, true) $$,
  'it is recorded after being Missed, and marked so');
select lives_ok($$ select pg_temp.fix('old', pg_temp.head('old')) $$,
  'a re-entry has no time limit');
select lives_ok($$ select pg_temp.fix('turns', pg_temp.head('turns')) $$,
  'a re-entry of a dose that turned Missed a moment after now()');
select is(
  (select recorded_after_missed from public.dose_records
    where id = pg_temp.head('turns')),
  true, 'is judged by the clock at the call (D-070)');
select lives_ok($$ select pg_temp.rec('overdue') $$,
  'an Overdue dose is recorded');

-- ---------------------------------------------------------------------------
-- A removed record's dose is never cancelled. (11)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.undo('overdue', pg_temp.head('overdue')) $$,
  'and removed');
select results_eq(
  $$ select state::text, missed_marked_at is null
       from public.dose_events where id = pg_temp.id('overdue') $$,
  $$ values ('overdue'::text, true) $$,
  'it is Overdue again');
select lives_ok($$ select pg_temp.rec('stopped') $$, 'a dose ahead is recorded');
select lives_ok($$ select pg_temp.undo('stopped', pg_temp.head('stopped')) $$,
  'and removed');
select lives_ok(
  $$ select public.stop_prescription(
       pg_temp.id('rx-stopped'),
       (now() at time zone 'Asia/Kolkata')::date, 'DEMO zzstop') $$,
  'its prescription is stopped from today');
select is(
  (select state::text from public.dose_events where id = pg_temp.id('stopped')),
  'due', 'the removed dose is not cancelled by the stop');
select lives_ok(
  $$ select pg_temp.fix('stopped', pg_temp.head('stopped'), 'skipped', null,
       'DEMO zzstopped') $$,
  'and a supervisor can still enter it again');
select lives_ok($$ select pg_temp.rec('inactive') $$, 'another is recorded');
select lives_ok($$ select pg_temp.undo('inactive', pg_temp.head('inactive')) $$,
  'and removed');
select lives_ok(
  $$ select public.update_resident(
       pg_temp.id('resident'), 'DEMO pgTAP One', null, null, false) $$,
  'the resident is deactivated');
select is(
  (select state::text from public.dose_events
    where id = pg_temp.id('inactive')),
  'due', 'the removed dose is not cancelled by the deactivation');

-- ---------------------------------------------------------------------------
-- The chain view. (3)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select sequence_no::integer, entry_type::text, outcome::text,
            quantity_given, reason, recorded_by_name
       from public.v_dose_record_chain
      where dose_event_id = pg_temp.id('chain') order by sequence_no $$,
  $$ values
       (1, 'original'::text, 'given'::text, 1.00::numeric, null::text,
        'DEMO Caregiver'::text),
       (2, 'correction', 'given', 0.50, 'DEMO zzfix half', 'DEMO Supervisor'),
       (3, 'void', null, null, 'DEMO zzundo wrong', 'DEMO Supervisor'),
       (4, 'correction', 'refused', null, 'DEMO zzagain', 'DEMO Supervisor') $$,
  'the chain lists every row, the original first, with who and why');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*) from public.v_dose_record_chain
    where dose_event_id = pg_temp.id('chain')),
  4::bigint, 'a caregiver reads the same chain');
set local role postgres;
select results_eq(
  $$ select a.attname::text collate "default" from pg_catalog.pg_attribute as a
      where a.attrelid = 'public.v_dose_record_chain'::regclass and a.attnum > 0
      order by a.attnum $$,
  $$ values ('record_id'::text), ('dose_event_id'), ('sequence_no'),
            ('entry_type'), ('outcome'), ('quantity_given'), ('reason'),
            ('reported_at'), ('recorded_at'), ('recorded_by_name'),
            ('recorded_after_missed') $$,
  'the view has exactly the documented columns');

-- ---------------------------------------------------------------------------
-- Audit rows: ids and codes only. (4)
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select action, count(*)
       from public.audit_log
      where details ->> 'dose_event_id' = pg_temp.id('chain')::text
      group by action order by action $$,
  $$ values ('dose.corrected'::text, 2::bigint), ('dose.recorded', 1),
            ('dose.voided', 1) $$,
  'one audit row for each call that wrote, none for retries or refusals');
select results_eq(
  $$ select actor_id, entity, entity_id = pg_temp.at_place('chain', 3), details
       from public.audit_log
      where action = 'dose.voided'
        and details ->> 'dose_event_id' = pg_temp.id('chain')::text $$,
  $$ select '00000000-0000-4000-a000-000000000051'::uuid, 'dose_record'::text,
            true,
            jsonb_build_object(
              'dose_event_id', pg_temp.id('chain'),
              'supersedes_id', pg_temp.at_place('chain', 2)) $$,
  'the removal names the supervisor, the rows and nothing else');
select results_eq(
  $$ select actor_id is null from public.audit_log
      where action = 'dose.missed' and entity_id = pg_temp.id('latevoid') $$,
  $$ values (true) $$,
  'the re-entry of a Missed dose audits the mark once, as the system');
select is_empty(
  $$ select 1 from public.audit_log
      where action like 'dose.%' and details::text like '%zz%' $$,
  'no reason reaches the audit log');

select * from finish();
rollback;
