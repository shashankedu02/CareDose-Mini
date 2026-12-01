-- Prescriptions (T-014): TC-P-01 (without dose events), the database part of
-- TC-P-02, TC-P-03, TC-P-07, TC-P-11, and the rules of D-048 to D-050 and D-054.
-- Everything is rolled back. All people, medicines and values are made up.
-- Made-up texts carry "zz" markers, so the audit log can be searched for them.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(168);

-- c1 caregiver, 51 and 52 supervisors, a1 admin, d1 deactivated supervisor,
-- e1 not staff.
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-000000000052', 'pgtap-supervisor2@example.com'),
  ('00000000-0000-4000-a000-0000000000a1', 'pgtap-admin@example.com'),
  ('00000000-0000-4000-a000-0000000000d1', 'pgtap-deactivated@example.com'),
  ('00000000-0000-4000-a000-0000000000e1', 'pgtap-nobody@example.com');

insert into public.staff_profiles (id, full_name, role, active) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver', true),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor', true),
  ('00000000-0000-4000-a000-000000000052', 'DEMO Supervisor Two', 'supervisor', true),
  ('00000000-0000-4000-a000-0000000000a1', 'DEMO Admin', 'admin', true),
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'supervisor', false);

-- Residents: ...0001 and ...0002 active, ...0003 inactive.
insert into public.residents (id, display_name, active, created_by) values
  ('00000000-0000-4000-b000-000000000001', 'DEMO pgTAP One', true,
   '00000000-0000-4000-a000-000000000051'),
  ('00000000-0000-4000-b000-000000000002', 'DEMO pgTAP Two', true,
   '00000000-0000-4000-a000-000000000051'),
  ('00000000-0000-4000-b000-000000000003', 'DEMO pgTAP Three', false,
   '00000000-0000-4000-a000-000000000051');

-- Round times nobody else uses: ...0011 and ...0012 active, ...0013 not.
insert into public.round_slots (id, label, slot_time, active) values
  ('00000000-0000-4000-b000-000000000011', 'DEMO pgTAP a', '05:11', true),
  ('00000000-0000-4000-b000-000000000012', 'DEMO pgTAP b', '05:12', true),
  ('00000000-0000-4000-b000-000000000013', 'DEMO pgTAP c', '05:13', false);

-- ---------------------------------------------------------------------------
-- Helpers. They run as the caller, so the role and claims in force apply.
-- ---------------------------------------------------------------------------

-- A date this many days from today in Asia/Kolkata.
create function pg_temp.d(p_days integer) returns date
language sql as $f$
  select (now() at time zone 'Asia/Kolkata')::date + p_days
$f$;

-- The id remembered under a name by pg_temp.make.
create function pg_temp.id(p_name text) returns uuid
language sql as $f$
  select nullif(current_setting('pgtap.' || p_name, true), '')::uuid
$f$;

-- The same value for one made-up key name.
create function pg_temp.key(p_name text) returns uuid
language sql as $f$ select md5('pgtap-key-' || p_name)::uuid $f$;

-- Calls create_prescription. A key in p_change replaces that argument; a JSON
-- null passes null. Dates are given as days from today.
create function pg_temp.rx(p_change jsonb default '{}') returns jsonb
language plpgsql as $f$
declare
  a jsonb := jsonb_build_object(
    'resident', '00000000-0000-4000-b000-000000000001',
    'medicine', 'DEMO zzmed', 'strength', null, 'qty', 1, 'unit', 'tablet',
    'note', null, 'doctor', 'DEMO zzdoc', 'noted', 0, 'start', 0, 'end', null,
    'slots', jsonb_build_array('00000000-0000-4000-b000-000000000011',
                               '00000000-0000-4000-b000-000000000012'),
    'replaces', null) || p_change;
begin
  return public.create_prescription(
    (a ->> 'resident')::uuid,
    a ->> 'medicine',
    a ->> 'strength',
    (a ->> 'qty')::numeric,
    a ->> 'unit',
    a ->> 'note',
    a ->> 'doctor',
    pg_temp.d((a ->> 'noted')::integer),
    pg_temp.d((a ->> 'start')::integer),
    pg_temp.d((a ->> 'end')::integer),
    case when jsonb_typeof(a -> 'slots') = 'array' then
      array(select v::uuid from jsonb_array_elements_text(a -> 'slots') as t (v))
    end,
    pg_temp.id(a ->> 'replaces'),
    case
      when not a ? 'key' then gen_random_uuid()
      else pg_temp.key(a ->> 'key')
    end);
end
$f$;

-- Creates, and remembers the id under p_name.
create function pg_temp.make(p_name text, p_change jsonb default '{}')
returns jsonb
language plpgsql as $f$
declare
  v_result jsonb := pg_temp.rx(p_change);
begin
  perform set_config('pgtap.' || p_name, v_result ->> 'prescription_id', true);
  return v_result;
end
$f$;

create function pg_temp.stop(p_name text, p_days integer, p_reason text)
returns jsonb
language sql as $f$
  select public.stop_prescription(pg_temp.id(p_name), pg_temp.d(p_days), p_reason)
$f$;

grant execute on function
  pg_temp.d(integer), pg_temp.id(text), pg_temp.key(text), pg_temp.rx(jsonb),
  pg_temp.make(text, jsonb), pg_temp.stop(text, integer, text)
  to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Table rules, checked as the owner. (4)
-- ---------------------------------------------------------------------------
create function pg_temp.raw(
  p_qty numeric, p_end_days integer, p_status text, p_stopped_days integer)
returns void
language sql as $f$
  insert into public.prescriptions (
    resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, end_date, status, stop_effective_on,
    idempotency_key, request_hash, created_by)
  values (
    '00000000-0000-4000-b000-000000000001', 'DEMO raw', p_qty, 'tablet',
    'DEMO raw', pg_temp.d(0), pg_temp.d(0), pg_temp.d(p_end_days),
    p_status::public.prescription_status, pg_temp.d(p_stopped_days),
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051')
$f$;

select throws_ok($$ select pg_temp.raw(0, null, 'active', null) $$, '23514',
  'new row for relation "prescriptions" violates check constraint "prescriptions_dose_quantity_positive"',
  'the table refuses a quantity of 0');
select throws_ok($$ select pg_temp.raw(1, -1, 'active', null) $$, '23514',
  'new row for relation "prescriptions" violates check constraint "prescriptions_dates_in_order"',
  'the table refuses an end date before the start date');
select throws_ok($$ select pg_temp.raw(1, null, 'active', 1) $$, '23514',
  'new row for relation "prescriptions" violates check constraint "prescriptions_stop_fields"',
  'an active row may carry no stop field');
select throws_ok($$ select pg_temp.raw(1, null, 'stopped', 1) $$, '23514',
  'new row for relation "prescriptions" violates check constraint "prescriptions_stop_fields"',
  'a stopped row needs all four stop fields');

-- ---------------------------------------------------------------------------
-- TC-P-01: a prescription with two round times. (8)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';

select is(
  (select count(*) from pg_catalog.pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()),
  0::bigint, 'no dose-events lock is held before the first call');
select results_eq(
  $$ select (r ->> 'ok')::boolean, (r ->> 'replayed')::boolean,
            (r ->> 'prescription_id') is not null
       from pg_temp.make('a', '{"medicine":"  DEMO zzmed A \n",
         "strength":" 500 zzstrength ", "qty":0.5,
         "note":"  zznote after food\nsecond line  ",
         "doctor":"\tDEMO zzdoc A ", "noted":-3, "end":30}') as r $$,
  $$ values (true, false, true) $$,
  'a supervisor creates a prescription');
select is(
  (select count(*) from pg_catalog.pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()),
  1::bigint, 'creating takes the dose-events lock');
select results_eq(
  $$ select k from jsonb_object_keys(pg_temp.make('b')) as t (k) order by k $$,
  $$ values ('ok'::text), ('prescription_id'), ('replayed') $$,
  'the result holds exactly ok, prescription_id and replayed');
select results_eq(
  $$ select medicine_name, strength_text, dose_quantity, dose_unit::text,
            instruction_note, doctor_name, prescribed_on, start_date, end_date,
            status::text, replaces_prescription_id is null, created_by,
            num_nonnulls(stopped_at, stopped_by, stop_reason, stop_effective_on)
       from public.prescriptions where id = pg_temp.id('a') $$,
  $$ values ('DEMO zzmed A'::text, '500 zzstrength'::text, 0.50::numeric,
             'tablet'::text, E'zznote after food\nsecond line'::text,
             'DEMO zzdoc A'::text, pg_temp.d(-3), pg_temp.d(0), pg_temp.d(30),
             'active'::text, true,
             '00000000-0000-4000-a000-000000000051'::uuid, 0) $$,
  'it is stored as entered, with only the ends of each text trimmed');
select results_eq(
  $$ select round_slot_id from public.prescription_slots
      where prescription_id = pg_temp.id('a') order by round_slot_id $$,
  $$ values ('00000000-0000-4000-b000-000000000011'::uuid),
            ('00000000-0000-4000-b000-000000000012'::uuid) $$,
  'both round times are linked');
select ok(
  (select idempotency_key is not null and request_hash ~ '^[0-9a-f]{64}$'
     from public.prescriptions where id = pg_temp.id('a')),
  'the idempotency key and a request hash are stored');

set local role postgres;
select results_eq(
  $$ select action, entity, actor_id, details from public.audit_log
      where entity_id = pg_temp.id('a') $$,
  $$ values ('prescription.created'::text, 'prescription'::text,
             '00000000-0000-4000-a000-000000000051'::uuid,
             '{"resident_id":"00000000-0000-4000-b000-000000000001"}'::jsonb) $$,
  'creating writes one audit row with ids only');

-- ---------------------------------------------------------------------------
-- TC-P-11: "today" is the Asia/Kolkata date whatever the session says. (4)
-- Behind Kolkata, a check on the session date would refuse today before about
-- 5.30 pm; ahead of it, it would accept tomorrow after about 3.30 pm. So at
-- any hour at least one of the two would fail.
-- ---------------------------------------------------------------------------
set local role authenticated;

set local time zone 'UTC';
select lives_ok($$ select pg_temp.rx('{"noted":0}') $$,
  'dated today is accepted with the session in UTC');
set local time zone 'Etc/GMT+12';
select lives_ok($$ select pg_temp.rx('{"noted":0}') $$,
  'dated today is accepted with the session far behind');
set local time zone 'Etc/GMT-14';
select throws_ok($$ select pg_temp.rx('{"noted":1}') $$,
  'P0001', 'VALIDATION_FAILED',
  'dated tomorrow is refused with the session far ahead');
set local time zone 'UTC';

set local role postgres;
select is_empty(
  $$ select proname from pg_catalog.pg_proc
      where oid in ('public.create_prescription'::regproc,
                    'public.stop_prescription'::regproc)
        and prosrc ~* 'current_date' $$,
  'neither function reads the session date');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- TC-P-02 and D-048: input rules. Refused (36)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.rx('{"qty":0}') $$,
  'P0001', 'VALIDATION_FAILED', 'quantity 0');
select throws_ok($$ select pg_temp.rx('{"qty":-1}') $$,
  'P0001', 'VALIDATION_FAILED', 'a negative quantity');
select throws_ok($$ select pg_temp.rx('{"qty":999.01}') $$,
  'P0001', 'VALIDATION_FAILED', 'a quantity above 999');
select throws_ok($$ select pg_temp.rx('{"qty":0.333}') $$,
  'P0001', 'VALIDATION_FAILED', 'three decimals are refused, not rounded');
select throws_ok($$ select pg_temp.rx('{"qty":"NaN"}') $$,
  'P0001', 'VALIDATION_FAILED', 'a quantity that is not a number');
select throws_ok($$ select pg_temp.rx('{"qty":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no quantity');
select throws_ok($$ select pg_temp.rx('{"unit":"cup"}') $$,
  'P0001', 'VALIDATION_FAILED', 'an unknown unit gives no raw error');
select throws_ok($$ select pg_temp.rx('{"unit":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no unit');
select throws_ok($$ select pg_temp.rx('{"unit":"other"}') $$,
  'P0001', 'VALIDATION_FAILED', 'unit other without an instruction note');
select throws_ok($$ select pg_temp.rx('{"unit":"other","note":" \n "}') $$,
  'P0001', 'VALIDATION_FAILED', 'unit other with a blank note');

select throws_ok($$ select pg_temp.rx('{"medicine":" x "}') $$,
  'P0001', 'VALIDATION_FAILED', 'a 1 character medicine name');
select throws_ok(
  $$ select pg_temp.rx(jsonb_build_object('medicine', repeat('m', 101))) $$,
  'P0001', 'VALIDATION_FAILED', 'a 101 character medicine name');
select throws_ok($$ select pg_temp.rx('{"medicine":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no medicine name');
select throws_ok($$ select pg_temp.rx('{"doctor":"x"}') $$,
  'P0001', 'VALIDATION_FAILED', 'a 1 character doctor name');
select throws_ok(
  $$ select pg_temp.rx(jsonb_build_object('doctor', repeat('d', 101))) $$,
  'P0001', 'VALIDATION_FAILED', 'a 101 character doctor name');
select throws_ok($$ select pg_temp.rx('{"doctor":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no doctor name');
select throws_ok(
  $$ select pg_temp.rx(jsonb_build_object('strength', repeat('s', 101))) $$,
  'P0001', 'VALIDATION_FAILED', 'a 101 character strength');
select throws_ok(
  $$ select pg_temp.rx(jsonb_build_object('note', repeat('n', 501))) $$,
  'P0001', 'VALIDATION_FAILED', 'a 501 character instruction note');

select throws_ok($$ select pg_temp.rx('{"noted":1}') $$,
  'P0001', 'VALIDATION_FAILED', 'dated after today');
select throws_ok($$ select pg_temp.rx('{"noted":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no date on the note');
select throws_ok($$ select pg_temp.rx('{"start":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no start date');
select throws_ok($$ select pg_temp.rx('{"start":5,"end":4}') $$,
  'P0001', 'VALIDATION_FAILED', 'end before start');
select throws_ok($$ select pg_temp.rx('{"start":-10,"end":-1}') $$,
  'P0001', 'VALIDATION_FAILED', 'an end date before today');

select throws_ok($$ select pg_temp.rx('{"slots":[]}') $$,
  'P0001', 'VALIDATION_FAILED', 'no round time');
select throws_ok($$ select pg_temp.rx('{"slots":null}') $$,
  'P0001', 'VALIDATION_FAILED', 'no list of round times');
select throws_ok(
  $$ select pg_temp.rx(
       '{"slots":["00000000-0000-4000-b000-0000000000ff"]}') $$,
  'P0001', 'VALIDATION_FAILED', 'an unknown round time');
select throws_ok(
  $$ select pg_temp.rx(
       '{"slots":["00000000-0000-4000-b000-000000000013"]}') $$,
  'P0001', 'VALIDATION_FAILED', 'a round time that is not active');
select throws_ok(
  $$ select pg_temp.rx('{"slots":["00000000-0000-4000-b000-000000000011",
       "00000000-0000-4000-b000-000000000011"]}') $$,
  'P0001', 'VALIDATION_FAILED', 'the same round time twice');
select throws_ok(
  $$ select public.create_prescription(
       '00000000-0000-4000-b000-000000000001', 'DEMO zzmed', null, 1, 'tablet',
       null, 'DEMO zzdoc', pg_temp.d(0), pg_temp.d(0), null,
       array['00000000-0000-4000-b000-000000000011', null]::uuid[], null,
       gen_random_uuid()) $$,
  'P0001', 'VALIDATION_FAILED', 'an empty entry among the round times');
select throws_ok(
  $$ select public.create_prescription(
       '00000000-0000-4000-b000-000000000001', 'DEMO zzmed', null, 1, 'tablet',
       null, 'DEMO zzdoc', pg_temp.d(0), pg_temp.d(0), null,
       array[array['00000000-0000-4000-b000-000000000011']]::uuid[], null,
       gen_random_uuid()) $$,
  'P0001', 'VALIDATION_FAILED', 'a nested list of round times gives no raw error');
select throws_ok(
  $$ select public.create_prescription(
       '00000000-0000-4000-b000-000000000001', 'DEMO zzmed', null, 1, 'tablet',
       null, 'DEMO zzdoc', pg_temp.d(0), 'infinity', null,
       array['00000000-0000-4000-b000-000000000011']::uuid[], null,
       gen_random_uuid()) $$,
  'P0001', 'VALIDATION_FAILED', 'a start date that is not a real date');
select throws_ok(
  $$ select public.create_prescription(
       '00000000-0000-4000-b000-000000000001', 'DEMO zzmed', null, 1, 'tablet',
       null, 'DEMO zzdoc', pg_temp.d(0), pg_temp.d(0), null,
       array['00000000-0000-4000-b000-000000000011']::uuid[], null, null) $$,
  'P0001', 'VALIDATION_FAILED', 'no idempotency key');

select throws_ok(
  $$ select pg_temp.rx('{"resident":"00000000-0000-4000-b000-000000000003"}') $$,
  'P0001', 'VALIDATION_FAILED', 'an inactive resident');
select throws_ok(
  $$ select pg_temp.rx('{"resident":"00000000-0000-4000-b000-0000000000ff"}') $$,
  'P0001', 'NOT_FOUND', 'an unknown resident');
select throws_ok($$ select pg_temp.rx('{"resident":null}') $$,
  'P0001', 'NOT_FOUND', 'no resident');
select throws_ok(
  $$ select public.create_prescription(
       '00000000-0000-4000-b000-000000000001', 'DEMO zzmed', null, 1, 'tablet',
       null, 'DEMO zzdoc', pg_temp.d(0), pg_temp.d(1), null,
       array['00000000-0000-4000-b000-000000000011']::uuid[],
       '00000000-0000-4000-b000-0000000000ff', gen_random_uuid()) $$,
  'P0001', 'NOT_FOUND', 'replacing a prescription that does not exist');

-- Accepted at the edges. (8)
select lives_ok($$ select pg_temp.rx('{"qty":999}') $$, 'quantity 999');
select lives_ok($$ select pg_temp.rx('{"qty":0.01}') $$, 'quantity 0.01');
select lives_ok($$ select pg_temp.rx('{"medicine":"B6","doctor":"Om"}') $$,
  '2 character names');
select lives_ok(
  $$ select pg_temp.rx(jsonb_build_object(
       'medicine', repeat('m', 100), 'doctor', repeat('d', 100),
       'strength', repeat('s', 100), 'note', repeat('n', 500))) $$,
  'the longest texts');
select lives_ok($$ select pg_temp.rx('{"unit":"other","note":"zznote unit"}') $$,
  'unit other with an instruction note');
select lives_ok($$ select pg_temp.rx('{"start":-20,"noted":-1,"end":0}') $$,
  'a past start, before the date on the note, ending today');
select lives_ok($$ select pg_temp.make('blank',
  '{"strength":" \t ","note":"\n\n","start":3}') $$,
  'blank optional texts are accepted');
select results_eq(
  $$ select strength_text, instruction_note from public.prescriptions
      where id = pg_temp.id('blank') $$,
  $$ values (null::text, null::text) $$,
  'and stored empty');

-- ---------------------------------------------------------------------------
-- TC-P-07 and the idempotency key across all callers. (10)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.make('k', '{"key":"k","qty":1}') $$,
  'a prescription with a known key');
select results_eq(
  $$ select (r ->> 'replayed')::boolean,
            (r ->> 'prescription_id')::uuid = pg_temp.id('k')
       from pg_temp.rx('{"key":"k","qty":1}') as r $$,
  $$ values (true, true) $$,
  'a retry returns the first result as replayed');
select results_eq(
  $$ select (r ->> 'replayed')::boolean,
            (r ->> 'prescription_id')::uuid = pg_temp.id('k')
       from pg_temp.rx('{"key":"k","qty":1.00,"medicine":" DEMO zzmed ",
         "slots":["00000000-0000-4000-b000-000000000012",
                  "00000000-0000-4000-b000-000000000011"]}') as r $$,
  $$ values (true, true) $$,
  'padding, 1.00 for 1 and another order of times are the same request');
select is(
  (select count(*) from public.prescriptions
    where idempotency_key = pg_temp.key('k')),
  1::bigint, 'retries add no second prescription');
select throws_ok($$ select pg_temp.rx('{"key":"k","qty":2}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key with another quantity');
select throws_ok(
  $$ select pg_temp.rx(
       '{"key":"k","slots":["00000000-0000-4000-b000-000000000011"]}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key with other round times');
select throws_ok(
  $$ select pg_temp.rx(
       '{"key":"k","resident":"00000000-0000-4000-b000-000000000002"}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key for another resident');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000052","role":"authenticated"}';
select throws_ok($$ select pg_temp.rx('{"key":"k"}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key from another supervisor');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select pg_temp.rx('{"key":"k"}') $$,
  'P0001', 'FORBIDDEN', 'the role is checked before the replay');

set local role postgres;
select is(
  (select count(*) from public.audit_log where entity_id = pg_temp.id('k')),
  1::bigint, 'retries write no second audit row');
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- TC-P-03: replacing stops the old one in the same transaction. (10)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.make('old', '{"start":-10}') $$,
  'a running prescription');
select throws_ok(
  $$ select pg_temp.rx('{"replaces":"old","start":-1}') $$,
  'P0001', 'VALIDATION_FAILED', 'a first dose date before today');
select throws_ok(
  $$ select pg_temp.rx('{"replaces":"old","start":7,
       "resident":"00000000-0000-4000-b000-000000000002"}') $$,
  'P0001', 'VALIDATION_FAILED', 'a replacement for another resident');
select results_eq(
  $$ select (r ->> 'ok')::boolean, (r ->> 'replayed')::boolean
       from pg_temp.make('new', '{"replaces":"old","start":7,"key":"swap",
         "medicine":"DEMO zzmed other"}') as r $$,
  $$ values (true, false) $$,
  'a replacement, with another medicine');
select results_eq(
  $$ select status::text, stop_effective_on, stop_reason, stopped_by,
            stopped_at = now()
       from public.prescriptions where id = pg_temp.id('old') $$,
  $$ values ('stopped'::text, pg_temp.d(7),
             'Replaced by a new prescription'::text,
             '00000000-0000-4000-a000-000000000051'::uuid, true) $$,
  'the old one is stopped from the first dose date, with the fixed reason');
select results_eq(
  $$ select status::text, start_date, replaces_prescription_id = pg_temp.id('old')
       from public.prescriptions where id = pg_temp.id('new') $$,
  $$ values ('active'::text, pg_temp.d(7), true) $$,
  'the new one is active and points to the old one');
select results_eq(
  $$ select (r ->> 'replayed')::boolean,
            (r ->> 'prescription_id')::uuid = pg_temp.id('new')
       from pg_temp.rx('{"replaces":"old","start":7,"key":"swap",
         "medicine":"DEMO zzmed other"}') as r $$,
  $$ values (true, true) $$,
  'a retried replacement returns the first result, not PRESCRIPTION_INACTIVE');
select throws_ok(
  $$ select pg_temp.rx('{"replaces":"old","start":6,"key":"swap",
       "medicine":"DEMO zzmed other"}') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'the same key with another first dose date');
select throws_ok(
  $$ select pg_temp.rx('{"replaces":"old","start":3}') $$,
  'P0001', 'PRESCRIPTION_INACTIVE',
  'an already replaced prescription cannot be replaced again');

set local role postgres;
select results_eq(
  $$ select action, details from public.audit_log
      where entity_id = pg_temp.id('new') $$,
  $$ select 'prescription.created'::text, jsonb_build_object(
       'resident_id', '00000000-0000-4000-b000-000000000001',
       'replaces_prescription_id', pg_temp.id('old'),
       'previous_stopped_by', null, 'previous_stop_reason', null,
       'previous_stopped_at', null, 'old_stop_effective_on', null,
       'new_stop_effective_on', pg_temp.d(7), 'events_cancelled', 0) $$,
  'one audit row, with the old and new stop dates');
set local role authenticated;

-- ---------------------------------------------------------------------------
-- D-054: nothing starts while an earlier prescription still runs. (12)
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.rx('{"replaces":"new","start":3}') $$,
  'P0001', 'VALIDATION_FAILED',
  'a waiting replacement cannot be replaced before the earlier one stops');
select throws_ok($$ select pg_temp.rx('{"replaces":"new","start":6}') $$,
  'P0001', 'VALIDATION_FAILED', 'not even one day early');
select lives_ok($$ select pg_temp.make('newer', '{"replaces":"new","start":7}') $$,
  'from the date the earlier one stops it can');

-- A chain x, y from day 10, z from day 15; then y's stop is moved to day 5.
select lives_ok($$ select pg_temp.make('x') $$, 'chain: x');
select lives_ok($$ select pg_temp.make('y', '{"replaces":"x","start":10}') $$,
  'chain: y replaces x from day 10');
select lives_ok($$ select pg_temp.make('z', '{"replaces":"y","start":15}') $$,
  'chain: z replaces y from day 15');
select lives_ok($$ select pg_temp.stop('y', 5, 'zzreason earlier y') $$,
  'a stop made by a replacement can be moved earlier');
select throws_ok($$ select pg_temp.rx('{"replaces":"z","start":7}') $$,
  'P0001', 'VALIDATION_FAILED',
  'the whole chain is checked: x still runs on day 7');
select lives_ok($$ select pg_temp.rx('{"replaces":"z","start":10}') $$,
  'from the date x stops it is accepted');
select throws_ok($$ select pg_temp.stop('x', 10, 'zzreason same day') $$,
  'P0001', 'VALIDATION_FAILED', 'a replacement stop cannot be repeated');
select throws_ok($$ select pg_temp.stop('x', 11, 'zzreason later') $$,
  'P0001', 'VALIDATION_FAILED', 'a replacement stop cannot be moved later');
select results_eq(
  $$ select x.status::text, x.stop_effective_on, y.start_date
       from public.prescriptions as x, public.prescriptions as y
      where x.id = pg_temp.id('x') and y.id = pg_temp.id('y') $$,
  $$ values ('stopped'::text, pg_temp.d(10), pg_temp.d(10)) $$,
  'refused changes moved nothing');

-- ---------------------------------------------------------------------------
-- D-049: replacing a prescription whose stop is still in the future. (10)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.make('p') $$, 'p');
select lives_ok($$ select pg_temp.stop('p', 10, 'zzreason p first') $$,
  'p is stopped from day 10');
select throws_ok($$ select pg_temp.rx('{"replaces":"p","start":11}') $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'a first dose after the stop date');
select lives_ok($$ select pg_temp.make('p2', '{"replaces":"p","start":4}') $$,
  'a first dose before the stop date moves the stop earlier');
select results_eq(
  $$ select stop_effective_on, stop_reason from public.prescriptions
      where id = pg_temp.id('p') $$,
  $$ values (pg_temp.d(4), 'Replaced by a new prescription'::text) $$,
  'the row keeps the latest stop');

set local role postgres;
select results_eq(
  $$ select details ->> 'previous_stopped_by',
            details ->> 'previous_stop_reason',
            (details ->> 'previous_stopped_at')::timestamptz = now(),
            (details ->> 'old_stop_effective_on')::date,
            (details ->> 'new_stop_effective_on')::date
       from public.audit_log where entity_id = pg_temp.id('p2') $$,
  $$ values ('00000000-0000-4000-a000-000000000051'::text,
             'zzreason p first'::text, true, pg_temp.d(10), pg_temp.d(4)) $$,
  'the audit row keeps the stop that was overwritten');
set local role authenticated;

select lives_ok($$ select pg_temp.make('q') $$, 'q');
select lives_ok($$ select pg_temp.stop('q', 10, 'zzreason q') $$,
  'q is stopped from day 10');
select lives_ok($$ select pg_temp.rx('{"replaces":"q","start":10}') $$,
  'a first dose on the stop date keeps the date');
select throws_ok($$ select pg_temp.rx('{"replaces":"q","start":2}') $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'and then q cannot be replaced again');

-- ---------------------------------------------------------------------------
-- D-048 (Q16): dates around the old prescription. (9)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.make('later', '{"start":10}') $$,
  'one that has not started');
select lives_ok($$ select pg_temp.rx('{"replaces":"later","start":2}') $$,
  'replaced from before it would have started');
select lives_ok($$ select pg_temp.make('short', '{"end":3}') $$,
  'one that ends on day 3');
select lives_ok($$ select pg_temp.rx('{"replaces":"short","start":20}') $$,
  'replaced from after it ends');
select lives_ok($$ select pg_temp.make('ended', '{"start":-20}') $$,
  'one that will be made to have ended');
select lives_ok($$ select pg_temp.make('ended2', '{"start":-20}') $$,
  'and another');
set local role postgres;
-- Time passing: ended on day -5 but still marked active.
update public.prescriptions set end_date = pg_temp.d(-5)
  where id in (pg_temp.id('ended'), pg_temp.id('ended2'));
set local role authenticated;
select lives_ok($$ select pg_temp.rx('{"replaces":"ended","start":0}') $$,
  'an ended prescription still marked active can be replaced');
select lives_ok($$ select pg_temp.stop('ended2', 5, 'zzreason ended') $$,
  'or stopped, from a date after its end');
select lives_ok($$ select pg_temp.stop('blank', 1, 'zzreason early') $$,
  'a stop date before the start date is accepted');

-- A replacement from today: the old stop has arrived. (4)
select lives_ok($$ select pg_temp.make('now_old') $$, 'one more');
select lives_ok($$ select pg_temp.make('now_new', '{"replaces":"now_old"}') $$,
  'replaced from today');
select throws_ok($$ select pg_temp.stop('now_old', 0, 'zzreason arrived') $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'once the stop date arrives it is fixed');
select throws_ok($$ select pg_temp.rx('{"replaces":"now_old"}') $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'and it cannot be replaced');

-- ---------------------------------------------------------------------------
-- stop_prescription. (24)
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.make('s') $$, 's');
select throws_ok($$ select pg_temp.stop('s', 5, null) $$,
  'P0001', 'REASON_REQUIRED', 'no reason');
select throws_ok($$ select pg_temp.stop('s', 5, E' \t\r\n ') $$,
  'P0001', 'REASON_REQUIRED', 'a blank reason');
select throws_ok($$ select pg_temp.stop('s', 5, '  ab ') $$,
  'P0001', 'VALIDATION_FAILED', 'a 2 character reason');
select throws_ok($$ select pg_temp.stop('s', 5, repeat('r', 501)) $$,
  'P0001', 'VALIDATION_FAILED', 'a 501 character reason');
select throws_ok($$ select pg_temp.stop('s', -1, 'zzreason past') $$,
  'P0001', 'VALIDATION_FAILED', 'a past stop date');
select throws_ok($$ select pg_temp.stop('s', null, 'zzreason no date') $$,
  'P0001', 'VALIDATION_FAILED', 'no stop date');
select throws_ok(
  $$ select public.stop_prescription(
       '00000000-0000-4000-b000-0000000000ff', pg_temp.d(1), 'zzreason') $$,
  'P0001', 'NOT_FOUND', 'an unknown prescription');
select throws_ok(
  $$ select public.stop_prescription(null, pg_temp.d(1), 'zzreason') $$,
  'P0001', 'NOT_FOUND', 'no prescription id');
select results_eq(
  $$ select k from jsonb_object_keys(
       pg_temp.stop('s', 5, E'  zzreason s first \n')) as t (k) order by k $$,
  $$ values ('ok'::text), ('prescription_id') $$,
  'a stop returns exactly ok and prescription_id');
select results_eq(
  $$ select status::text, stop_effective_on, stop_reason, stopped_by,
            stopped_at = now()
       from public.prescriptions where id = pg_temp.id('s') $$,
  $$ values ('stopped'::text, pg_temp.d(5), 'zzreason s first'::text,
             '00000000-0000-4000-a000-000000000051'::uuid, true) $$,
  'the stop is stored with the reason trimmed');
set local role postgres;
select results_eq(
  $$ select action, details from public.audit_log
      where entity_id = pg_temp.id('s') and action = 'prescription.stopped' $$,
  $$ select 'prescription.stopped'::text, jsonb_build_object(
       'previous_stopped_by', null, 'previous_stop_reason', null,
       'previous_stopped_at', null, 'old_stop_effective_on', null,
       'new_stop_effective_on', pg_temp.d(5), 'events_cancelled', 0) $$,
  'a first stop has nothing before it');
set local role authenticated;
select throws_ok($$ select pg_temp.stop('s', 5, 'zzreason again') $$,
  'P0001', 'VALIDATION_FAILED', 'the same date again');
select throws_ok($$ select pg_temp.stop('s', 6, 'zzreason later') $$,
  'P0001', 'VALIDATION_FAILED', 'a later date');

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000052","role":"authenticated"}';
select lives_ok($$ select pg_temp.stop('s', 2, 'zzreason s second') $$,
  'another supervisor moves the stop earlier');
select results_eq(
  $$ select stop_effective_on, stop_reason, stopped_by
       from public.prescriptions where id = pg_temp.id('s') $$,
  $$ values (pg_temp.d(2), 'zzreason s second'::text,
             '00000000-0000-4000-a000-000000000052'::uuid) $$,
  'the row holds the latest stop');
set local role postgres;
select results_eq(
  $$ select details ->> 'previous_stopped_by',
            details ->> 'previous_stop_reason',
            (details ->> 'previous_stopped_at')::timestamptz = now(),
            (details ->> 'old_stop_effective_on')::date,
            (details ->> 'new_stop_effective_on')::date,
            actor_id
       from public.audit_log
      where entity_id = pg_temp.id('s') and action = 'prescription.stopped'
      order by id desc limit 1 $$,
  $$ values ('00000000-0000-4000-a000-000000000051'::text,
             'zzreason s first'::text, true, pg_temp.d(5), pg_temp.d(2),
             '00000000-0000-4000-a000-000000000052'::uuid) $$,
  'the audit row keeps who, why and when it was stopped before');
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';

select lives_ok($$ select pg_temp.stop('s', 0, 'zzreason s today') $$,
  'the stop can be moved to today');
select throws_ok($$ select pg_temp.stop('s', 0, 'zzreason s after') $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'after that it is fixed');
select throws_ok($$ select pg_temp.rx('{"replaces":"s"}') $$,
  'P0001', 'PRESCRIPTION_INACTIVE', 'and it cannot be replaced');

select lives_ok($$ select pg_temp.make('r3') $$, 'for a 3 character reason');
select lives_ok($$ select pg_temp.stop('r3', 0, 'abc') $$,
  'a 3 character reason');
select lives_ok($$ select pg_temp.make('r500') $$,
  'for a 500 character reason');
select lives_ok($$ select pg_temp.stop('r500', 1, repeat('r', 500)) $$,
  'a 500 character reason');

-- Stopping stays allowed after a resident becomes inactive. (4)
select lives_ok(
  $$ select pg_temp.make('two',
       '{"resident":"00000000-0000-4000-b000-000000000002"}') $$,
  'a prescription for the second resident');
set local role postgres;
update public.residents set active = false
  where id = '00000000-0000-4000-b000-000000000002';
set local role authenticated;
select throws_ok(
  $$ select pg_temp.rx('{"replaces":"two","start":3,
       "resident":"00000000-0000-4000-b000-000000000002"}') $$,
  'P0001', 'VALIDATION_FAILED', 'no replacement for an inactive resident');
select lives_ok($$ select pg_temp.stop('two', 4, 'zzreason inactive') $$,
  'but it can be stopped');
select lives_ok($$ select pg_temp.make('open') $$,
  'a prescription left active for the refusal checks');

-- ---------------------------------------------------------------------------
-- Everyone else is refused. (14)
-- ---------------------------------------------------------------------------
set local role postgres;
-- Audit rows tied to this test's prescriptions only. The half-hourly
-- generation job commits its own audit row, which must not be counted.
create temporary view pgtap_audit as
  select a.id from public.audit_log as a
   where a.entity = 'prescription'
     and a.entity_id in (
       select p.id from public.prescriptions as p
        where p.resident_id in (
          '00000000-0000-4000-b000-000000000001',
          '00000000-0000-4000-b000-000000000002',
          '00000000-0000-4000-b000-000000000003'));
create temporary table pgtap_before as
  select (select count(*) from public.prescriptions) as prescriptions,
         (select count(*) from pgtap_audit) as audit_rows;
set local role authenticated;

set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select throws_ok($$ select pg_temp.rx() $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot create');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  'P0001', 'FORBIDDEN', 'a caregiver cannot stop');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select throws_ok($$ select pg_temp.rx() $$,
  'P0001', 'FORBIDDEN', 'an admin cannot create');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  'P0001', 'FORBIDDEN', 'an admin cannot stop');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select throws_ok($$ select pg_temp.rx() $$,
  'P0001', 'FORBIDDEN', 'a deactivated supervisor cannot create');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  'P0001', 'FORBIDDEN', 'a deactivated supervisor cannot stop');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select throws_ok($$ select pg_temp.rx() $$,
  'P0001', 'FORBIDDEN', 'a signed-in non-staff user cannot create');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  'P0001', 'FORBIDDEN', 'a signed-in non-staff user cannot stop');
set local request.jwt.claims = '{"role":"authenticated"}';
select throws_ok($$ select pg_temp.rx() $$,
  'P0001', 'NOT_AUTHENTICATED', 'a token without a user cannot create');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  'P0001', 'NOT_AUTHENTICATED', 'a token without a user cannot stop');

set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select pg_temp.rx() $$,
  '42501', 'permission denied for function create_prescription',
  'anon may not execute create_prescription');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  '42501', 'permission denied for function stop_prescription',
  'anon may not execute stop_prescription');
set local role postgres;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select throws_ok($$ select pg_temp.rx() $$,
  '42501', 'permission denied for function create_prescription',
  'service_role may not execute create_prescription');
select throws_ok($$ select pg_temp.stop('open', 1, 'zzreason no') $$,
  '42501', 'permission denied for function stop_prescription',
  'service_role may not execute stop_prescription');

-- Refusals wrote nothing, and each success wrote one audit row. (3)
set local role postgres;
select results_eq(
  $$ select (select count(*) from public.prescriptions),
            (select count(*) from pgtap_audit) $$,
  'select prescriptions, audit_rows from pgtap_before',
  'the refused callers added no prescription and no audit row');
select is(
  (select count(*) from public.audit_log where action = 'prescription.created'),
  (select count(*) from public.prescriptions),
  'one created row in the audit log for each prescription');
-- The stop reason is the only free text, and only as the previous one (D-050).
select is_empty(
  $$ select id from public.audit_log
      where entity = 'prescription'
        and (concat_ws(' ', action, entity, (details - 'previous_stop_reason')::text)
             ~* 'zz(med|doc|strength|note|reason)') $$,
  'audit rows hold no medicine, doctor, strength, note or new stop reason');

-- ---------------------------------------------------------------------------
-- Reading, with rows present, so an empty answer means something. (8)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select ok(
  (select count(*) from public.prescriptions where id = pg_temp.id('a')) = 1
  and (select count(*) from public.prescription_slots
        where prescription_id = pg_temp.id('a')) = 2,
  'a caregiver reads prescriptions and their times');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select ok(
  (select count(*) from public.prescriptions where id = pg_temp.id('a')) = 1
  and (select count(*) from public.prescription_slots
        where prescription_id = pg_temp.id('a')) = 2,
  'a supervisor reads them');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000a1","role":"authenticated"}';
select ok(
  (select count(*) from public.prescriptions where id = pg_temp.id('a')) = 1
  and (select count(*) from public.prescription_slots
        where prescription_id = pg_temp.id('a')) = 2,
  'an admin reads them');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select is_empty('select * from public.prescriptions',
  'deactivated staff read no prescription');
select is_empty('select * from public.prescription_slots',
  'deactivated staff read no round time link');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000e1","role":"authenticated"}';
select is_empty('select * from public.prescriptions',
  'a signed-in non-staff user reads no prescription');
set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.prescriptions',
  '42501', 'permission denied for table prescriptions',
  'anon cannot read prescriptions');
select throws_ok('select * from public.prescription_slots',
  '42501', 'permission denied for table prescription_slots',
  'anon cannot read round time links');

set local role postgres;
select * from finish();
rollback;
