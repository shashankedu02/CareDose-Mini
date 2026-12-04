-- v_handover (FR-23, D-079): which doses are on the handover list, also after a
-- correction, a removal and a re-entry; the 24-hour window; who reads it.
-- Everything is rolled back. All people, medicines and values are made up.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(12);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000c1', 'pgtap-caregiver@example.com'),
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com'),
  ('00000000-0000-4000-a000-0000000000d1', 'pgtap-deactivated@example.com');
insert into public.staff_profiles (id, full_name, role, active) values
  ('00000000-0000-4000-a000-0000000000c1', 'DEMO Caregiver', 'caregiver', true),
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor', true),
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Deactivated', 'caregiver',
   false);

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m07b-' || p_name)::uuid $f$;

insert into public.residents (id, display_name, created_by)
values (pg_temp.id('resident'), 'DEMO pgTAP One',
        '00000000-0000-4000-a000-000000000051');
insert into public.round_slots (id, label, slot_time, active)
values (pg_temp.id('slot'), 'DEMO pgTAP round', '06:00', false);

-- As the owner: a dose whose time was p_ago before now, with the default
-- windows. Each has its own prescription.
create function pg_temp.dose(
  p_name text, p_ago interval,
  p_state public.dose_event_state default 'scheduled')
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id('rx-' || p_name), pg_temp.id('resident'), 'DEMO ' || p_name, 1,
    'tablet', 'DEMO doctor',
    (now() at time zone 'Asia/Kolkata')::date - 5,
    (now() at time zone 'Asia/Kolkata')::date - 5,
    gen_random_uuid(), 'raw', '00000000-0000-4000-a000-000000000051');
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit,
    state, cancelled_at, cancel_reason)
  select pg_temp.id(p_name), pg_temp.id('resident'),
         pg_temp.id('rx-' || p_name), pg_temp.id('slot'), 'DEMO pgTAP round',
         (x.at at time zone 'Asia/Kolkata')::date, x.at,
         x.at - interval '60 minutes', x.at + interval '30 minutes',
         x.at + interval '120 minutes', 1, 'tablet', p_state,
         case when p_state = 'cancelled' then now() end,
         case when p_state = 'cancelled' then 'slot_changed' end
    from (select now() - p_ago as at) as x;
$f$;

create function pg_temp.rec(
  p_name text, p_quantity numeric default 1, p_reason text default null)
returns jsonb
language sql as $f$
  select public.record_dose(
    pg_temp.id(p_name), 'given', p_quantity, p_reason, clock_timestamp(), null,
    gen_random_uuid())
$f$;

create function pg_temp.head(p_name text) returns uuid
language sql stable as $f$
  select r.id from public.dose_records as r
   where r.dose_event_id = pg_temp.id(p_name)
   order by r.sequence_no desc limit 1
$f$;

-- Whether the dose is on the list the caller reads.
create function pg_temp.listed(p_name text) returns boolean
language sql stable as $f$
  select exists (
    select 1 from public.v_handover where dose_event_id = pg_temp.id(p_name))
$f$;

grant execute on function
  pg_temp.id(text), pg_temp.rec(text, numeric, text), pg_temp.head(text),
  pg_temp.listed(text)
  to authenticated;

select pg_temp.dose('ahead', interval '-30 minutes');
select pg_temp.dose('not_open', interval '-3 hours');
select pg_temp.dose('overdue', interval '40 minutes');
select pg_temp.dose('missed', interval '3 hours');
select pg_temp.dose('edge', interval '24 hours');
select pg_temp.dose('old', interval '24 hours 1 minute');
select pg_temp.dose('cancelled', interval '40 minutes', 'cancelled');
select pg_temp.dose('in_time', interval '10 minutes');
select pg_temp.dose('differs', interval '10 minutes');
select pg_temp.dose('late', interval '3 hours');
select pg_temp.dose('removed', interval '10 minutes');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.rec('in_time');
select pg_temp.rec('differs', 0.5, 'DEMO half');
select pg_temp.rec('late', 1, 'DEMO late');
select pg_temp.rec('removed');
select public.void_dose_record(
  pg_temp.id('removed'), pg_temp.head('removed'), 'DEMO mistake',
  gen_random_uuid());

-- ---------------------------------------------------------------------------
-- What is listed. (6)
-- ---------------------------------------------------------------------------
select set_eq(
  $$ select dose_event_id from public.v_handover
      where resident_id = pg_temp.id('resident') $$,
  $$ select pg_temp.id(x) from unnest(array[
       'ahead', 'overdue', 'missed', 'edge', 'late', 'removed']) as x $$,
  'due (also before its time), overdue, missed, recorded late and removed');
select is(pg_temp.listed('old'), false, 'older than 24 hours is left out');
select is(pg_temp.listed('not_open'), false,
  'one whose recording has not opened is left out');
select is(pg_temp.listed('cancelled'), false, 'a cancelled dose is left out');
select is(pg_temp.listed('differs'), false,
  'recorded in time with another quantity is not on this view (FR-23)');
select results_eq(
  $$ select effective_state::text, head_entry_type::text
       from public.v_handover where dose_event_id = pg_temp.id('removed') $$,
  $$ values ('due'::text, 'void'::text) $$,
  'a removed record leaves the dose listed as not recorded');

-- ---------------------------------------------------------------------------
-- A corrected late entry stays (D-079). (3)
-- ---------------------------------------------------------------------------
select public.correct_dose_record(
  pg_temp.id('late'), pg_temp.head('late'), 'skipped', null, 'DEMO fix',
  now(), gen_random_uuid());
select public.correct_dose_record(
  pg_temp.id('in_time'), pg_temp.head('in_time'), 'refused', null, 'DEMO fix',
  now(), gen_random_uuid());
select results_eq(
  $$ select recorded_after_missed, missed_marked_at is not null,
            outcome::text
       from public.v_handover where dose_event_id = pg_temp.id('late') $$,
  $$ values (false, true, 'skipped'::text) $$,
  'the corrected late entry is still listed, by the Missed mark');
select is(pg_temp.listed('in_time'), false,
  'a correction of a record made in time does not list it');
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000c1","role":"authenticated"}';
select is(pg_temp.listed('late'), true, 'a caregiver reads the same list');

-- ---------------------------------------------------------------------------
-- Shape and who reads. (3)
-- ---------------------------------------------------------------------------
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-0000000000d1","role":"authenticated"}';
select is_empty('select * from public.v_handover',
  'deactivated staff read nothing');
set local role postgres;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.v_handover', '42501',
  'permission denied for view v_handover', 'anon cannot read it');
set local role postgres;
select results_eq(
  $$ select a.attname::text collate "default" from pg_catalog.pg_attribute as a
      where a.attrelid = 'public.v_handover'::regclass and a.attnum > 0
      order by a.attnum $$,
  $$ select a.attname::text collate "default" from pg_catalog.pg_attribute as a
      where a.attrelid = 'public.v_dose_board'::regclass and a.attnum > 0
      order by a.attnum $$,
  'it has the columns of v_dose_board');

select * from finish();
rollback;
