-- Recording a dose (T-017): TC-D-01 to TC-D-04, the database part of TC-D-05,
-- TC-D-07, TC-D-10, TC-D-14 and TC-D-15 (without was_missed, which is a view).
-- Everything is rolled back. All people, medicines and values are made up.
-- Reasons carry "zz" markers, so the audit log can be searched for them.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver'),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor');

-- The documented default settings: a late entry is open for 12 hours.
delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

insert into public.residents (id, display_name, created_by) values
  ('00000000-0000-4000-b000-000000000001', 'DEMO pgTAP One',
   '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time, active) values
  ('00000000-0000-4000-b000-000000000031', 'DEMO pgTAP d', '05:31', false);

-- ---------------------------------------------------------------------------
-- Helpers.
-- ---------------------------------------------------------------------------

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m06-' || p_name)::uuid $f$;

-- As the owner: a dose this many minutes from now, with the default times and a
-- planned quantity of 1. Each has its own prescription.
create function pg_temp.dose(p_name text, p_minutes integer)
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), '00000000-0000-4000-b000-000000000001',
    'DEMO zzmed', 1, 'tablet', 'DEMO zzdoc',
    (now() at time zone 'Asia/Kolkata')::date,
    (now() at time zone 'Asia/Kolkata')::date,
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
  select pg_temp.id(p_name), '00000000-0000-4000-b000-000000000001',
         pg_temp.id('rx-' || p_name),
         '00000000-0000-4000-b000-000000000031', 'DEMO pgTAP d',
         (x.at at time zone 'Asia/Kolkata')::date, x.at,
         x.at - interval '60 minutes', x.at + interval '30 minutes',
         x.at + interval '120 minutes', 1, 'tablet'
    from (select now() + make_interval(mins => p_minutes) as at) as x;
$f$;

-- Calls record_dose. Without changes: Given, quantity 1, reported now, new key.
-- A key name in p_change gives the same key each time.
create function pg_temp.rec(p_name text, p_change jsonb default '{}')
returns jsonb
language plpgsql as $f$
declare
  a jsonb := jsonb_build_object(
    'outcome', 'given', 'qty', 1, 'reason', null, 'client', null) || p_change;
begin
  return public.record_dose(
    pg_temp.id(p_name),
    a ->> 'outcome',
    (a ->> 'qty')::numeric,
    a ->> 'reason',
    now(),
    (a ->> 'client')::timestamptz,
    case
      when not a ? 'key' then gen_random_uuid()
      else pg_temp.id('key-' || (a ->> 'key'))
    end);
end
$f$;

-- The refusal's code and hint, which throws_ok cannot show together.
create function pg_temp.refusal(p_name text, p_change jsonb default '{}')
returns jsonb
language plpgsql as $f$
declare
  v_message text;
  v_hint text;
begin
  perform pg_temp.rec(p_name, p_change);
  return null;
exception
  when sqlstate 'P0001' then
    get stacked diagnostics
      v_message = message_text, v_hint = pg_exception_hint;
    return jsonb_build_object(
      'code', v_message, 'hint', nullif(v_hint, '')::jsonb);
end
$f$;

-- The id of the one record of a dose.
create function pg_temp.record_of(p_name text) returns uuid
language sql as $f$
  select r.id from public.dose_records as r
   where r.dose_event_id = pg_temp.id(p_name)
$f$;

grant execute on function
  pg_temp.id(text), pg_temp.rec(text, jsonb), pg_temp.refusal(text, jsonb),
  pg_temp.record_of(text)
  to authenticated;

select pg_temp.dose('given', 30);
select pg_temp.dose('reasons_skip', 30);
select pg_temp.dose('reasons_refuse', 30);
select pg_temp.dose('quantity', 30);
select pg_temp.dose('early', 61);
select pg_temp.dose('twice', 30);
select pg_temp.dose('retry', 30);
select pg_temp.dose('other', 30);
select pg_temp.dose('direct', 30);
select pg_temp.dose('late', -121);

-- ---------------------------------------------------------------------------
-- TC-D-01: a caregiver records Given on a due dose, as planned. (4)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';

select results_eq(
  $$ select (r ->> 'ok')::boolean, r ->> 'state', (r ->> 'replayed')::boolean,
            (r ->> 'record_id') is not null
       from pg_temp.rec('given') as r $$,
  $$ values (true, 'recorded'::text, false, true) $$,
  'Given on a due dose is accepted');
select results_eq(
  $$ select entry_type::text, sequence_no::integer, outcome::text,
            quantity_given, reason, quantity_differs, recorded_after_missed,
            recorded_by, resident_id
       from public.dose_records where dose_event_id = pg_temp.id('given') $$,
  $$ values ('original'::text, 1, 'given'::text, 1.00::numeric, null::text,
             false, false, '00000000-0000-4000-a000-0000000000c1'::uuid,
             '00000000-0000-4000-b000-000000000001'::uuid) $$,
  'the record is saved as reported');
select results_eq(
  $$ select state::text, current_record_id = pg_temp.record_of('given'),
            recorded_at = now(), missed_marked_at is null
       from public.dose_events where id = pg_temp.id('given') $$,
  $$ values ('recorded'::text, true, true, true) $$,
  'the dose is recorded and not marked Missed');

set local role postgres;
select results_eq(
  $$ select action, actor_id, entity, entity_id = pg_temp.record_of('given'),
            details
       from public.audit_log
      where entity_id in (pg_temp.record_of('given'), pg_temp.id('given')) $$,
  $$ select 'dose.recorded'::text,
            '00000000-0000-4000-a000-0000000000c1'::uuid, 'dose_record'::text,
            true,
            jsonb_build_object(
              'dose_event_id', pg_temp.id('given'), 'outcome', 'given') $$,
  'one audit row, with ids and codes only');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- TC-D-02: Skipped and Refused need a reason. (5)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select pg_temp.rec('reasons_skip', '{"outcome":"skipped","qty":null}') $$,
  'P0001', 'REASON_REQUIRED', 'Skipped without a reason');
select throws_ok(
  $$ select pg_temp.rec('reasons_refuse',
       '{"outcome":"refused","qty":null,"reason":" \n "}') $$,
  'P0001', 'REASON_REQUIRED', 'Refused with a blank reason');
select lives_ok(
  $$ select pg_temp.rec('reasons_skip',
       '{"outcome":"skipped","qty":null,"reason":"  zzreason asleep \n"}') $$,
  'Skipped with a reason');
select lives_ok(
  $$ select pg_temp.rec('reasons_refuse',
       '{"outcome":"refused","qty":null,"reason":"zzreason said no"}') $$,
  'Refused with a reason');
select results_eq(
  $$ select outcome::text, quantity_given, reason from public.dose_records
      where dose_event_id in
        (pg_temp.id('reasons_skip'), pg_temp.id('reasons_refuse'))
      order by reason $$,
  $$ values ('skipped'::text, null::numeric, 'zzreason asleep'::text),
            ('refused', null, 'zzreason said no') $$,
  'both are saved with the reason and no quantity');

-- ---------------------------------------------------------------------------
-- TC-D-03: a quantity other than planned needs a reason. (3)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.rec('quantity', '{"qty":0.5}') $$,
  'P0001', 'REASON_REQUIRED', 'another quantity without a reason');
select lives_ok(
  $$ select pg_temp.rec('quantity', '{"qty":0.5,"reason":"zzreason half"}') $$,
  'another quantity with a reason');
select results_eq(
  $$ select quantity_given, quantity_differs, reason from public.dose_records
      where dose_event_id = pg_temp.id('quantity') $$,
  $$ values (0.50::numeric, true, 'zzreason half'::text) $$,
  'it is saved as given and marked as different');

-- ---------------------------------------------------------------------------
-- TC-D-04: 61 minutes before the time. (2)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.rec('early') $$,
  'P0001', 'DOSE_NOT_YET_DUE', 'recording has not opened');
select is_empty(
  $$ select id from public.dose_records
      where dose_event_id = pg_temp.id('early') $$,
  'nothing was saved');

-- ---------------------------------------------------------------------------
-- TC-D-05, database part: a second record with another key. (3)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.rec('twice') $$, 'the first record');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select is(
  pg_temp.refusal('twice'),
  jsonb_build_object(
    'code', 'DOSE_ALREADY_RECORDED',
    'hint', jsonb_build_object('record_id', pg_temp.record_of('twice'))),
  'the second is refused and names the saved record');
select is(
  (select count(*) from public.dose_records
    where dose_event_id = pg_temp.id('twice')),
  1::bigint, 'there is still one record');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- TC-D-07: retries and a reused key. (5)
-- ---------------------------------------------------------------------------
select pg_temp.rec('retry',
  '{"outcome":"skipped","qty":null,"reason":"zzreason out","key":"k"}');

-- The same request: padding and the phone's clock are not part of it.
select results_eq(
  $$ select (r ->> 'replayed')::boolean, r ->> 'state',
            (r ->> 'record_id')::uuid = pg_temp.record_of('retry')
       from pg_temp.rec('retry', '{"outcome":"skipped","qty":null,
         "reason":" zzreason out ","key":"k",
         "client":"2000-01-01T00:00:00Z"}') as r $$,
  $$ values (true, 'recorded'::text, true) $$,
  'a retry returns the first result as replayed');
select throws_ok(
  $$ select pg_temp.rec('retry',
       '{"outcome":"refused","qty":null,"reason":"zzreason out","key":"k"}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key with another outcome');
select throws_ok(
  $$ select pg_temp.rec('other',
       '{"outcome":"skipped","qty":null,"reason":"zzreason out","key":"k"}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key for another dose');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select throws_ok(
  $$ select pg_temp.rec('retry',
       '{"outcome":"skipped","qty":null,"reason":"zzreason out","key":"k"}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key from another person');
set local role postgres;
select results_eq(
  $$ select
       (select count(*) from public.dose_records
         where dose_event_id in (pg_temp.id('retry'), pg_temp.id('other'))),
       (select count(*) from public.audit_log
         where action = 'dose.recorded'
           and entity_id = pg_temp.record_of('retry')) $$,
  $$ values (1::bigint, 1::bigint) $$,
  'one record and one audit row came of it all');

-- ---------------------------------------------------------------------------
-- TC-D-10: records cannot be changed or removed, even by the owner. (3)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ update public.dose_records set reason = 'zzreason changed'
      where id = pg_temp.record_of('given') $$,
  'P0001', 'APPEND_ONLY', 'the owner cannot update a record');
select throws_ok(
  $$ delete from public.dose_records
      where id = pg_temp.record_of('given') $$,
  'P0001', 'APPEND_ONLY', 'the owner cannot delete a record');
-- With CASCADE, because dose_events points here: without it Postgres refuses
-- for that reason before any trigger runs (D-058).
select throws_ok('truncate public.dose_records cascade',
  'P0001', 'APPEND_ONLY', 'the owner cannot truncate the records');

-- ---------------------------------------------------------------------------
-- TC-D-14: the table itself refuses Given without a quantity. (1)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.dose_records (
       dose_event_id, resident_id, sequence_no, entry_type, outcome,
       quantity_given, reported_at, recorded_by, idempotency_key, request_hash)
     values (
       pg_temp.id('direct'), '00000000-0000-4000-b000-000000000001', 1,
       'original', 'given', null, now(),
       '00000000-0000-4000-a000-000000000051', gen_random_uuid(), 'raw') $$,
  '23514',
  'new row for relation "dose_records" violates check constraint "dr_given_chk"',
  'a given record with no quantity is rejected');

-- ---------------------------------------------------------------------------
-- TC-D-15: a supervisor's late entry before the job has stamped Missed. (1)
-- ---------------------------------------------------------------------------
create temporary table pgtap_late as
  select missed_marked_at from public.dose_events
   where id = pg_temp.id('late');
set local role authenticated;
select pg_temp.rec('late', '{"reason":"zzreason found later"}');
set local role postgres;

select results_eq(
  $$ select
       (select missed_marked_at is null from pgtap_late),
       (select state::text from public.dose_events
         where id = pg_temp.id('late')),
       (select missed_marked_at = now() from public.dose_events
         where id = pg_temp.id('late')),
       (select recorded_after_missed from public.dose_records
         where dose_event_id = pg_temp.id('late')),
       (select count(*) from public.audit_log
         where action = 'dose.missed' and entity_id = pg_temp.id('late')
           and actor_id is null) $$,
  $$ values (true, 'recorded'::text, true, true, 1::bigint) $$,
  'it stamps Missed, audits it once and marks the record as late');

select * from finish();
rollback;
