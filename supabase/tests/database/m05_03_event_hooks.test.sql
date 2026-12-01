-- Cancel hooks (T-022): TC-R-04, TC-P-04, TC-P-06, TC-P-08 to TC-P-10,
-- TC-E-11 (as changed by D-065), the one-session part of TC-E-06 for stop and deactivation, and the
-- rule of D-059 that the time is read again after the locks.
-- Everything is rolled back. All people, medicines and values are made up.
-- Round times are set relative to now(), so the results do not depend on the
-- time of day. Two sessions at once cannot be shown here.
begin;
-- Name the owner role: the CLI may sign in with a different login role.
set local role postgres;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(26);

insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-000000000051', 'pgtap-supervisor@example.com');
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-000000000051', 'DEMO Supervisor', 'supervisor');

delete from public.app_settings;
insert into public.app_settings (id, home_name) values (1, 'DEMO Home');

-- ---------------------------------------------------------------------------
-- Helpers.
-- ---------------------------------------------------------------------------

-- This many minutes from the current minute.
create function pg_temp.t(p_minutes integer) returns timestamptz
language sql as $f$
  select date_trunc('minute', now()) + make_interval(mins => p_minutes)
$f$;

-- A date this many days from today in Asia/Kolkata.
create function pg_temp.d(p_days integer) returns date
language sql as $f$
  select (now() at time zone 'Asia/Kolkata')::date + p_days
$f$;

create function pg_temp.id(p_name text) returns uuid
language sql as $f$ select md5('pgtap-m05c-' || p_name)::uuid $f$;

create function pg_temp.resident(p_n integer) returns uuid
language sql as $f$
  select ('00000000-0000-4000-b000-00000000000' || p_n)::uuid
$f$;

create function pg_temp.slot(p_n integer) returns uuid
language sql as $f$
  select ('00000000-0000-4000-b000-0000000000' || p_n)::uuid
$f$;

-- As the owner: an active prescription put straight into the table. With round
-- times it generates when the generator next runs; without, never.
create function pg_temp.raw(
  p_name text, p_resident integer, p_slots integer[] default '{}')
returns void
language sql as $f$
  insert into public.prescriptions (
    id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
    prescribed_on, start_date, idempotency_key, request_hash, created_by)
  values (
    pg_temp.id(p_name), pg_temp.resident(p_resident), 'DEMO raw', 1, 'tablet',
    'DEMO raw', pg_temp.d(-1), pg_temp.d(-1), gen_random_uuid(), 'raw',
    '00000000-0000-4000-a000-000000000051');
  insert into public.prescription_slots (prescription_id, round_slot_id)
  select pg_temp.id(p_name), pg_temp.slot(s.n)
    from unnest(p_slots) as s (n);
$f$;

-- As the owner: one dose at a chosen time, dated a chosen number of days from
-- today, on a round time of its own that is switched off.
create function pg_temp.dose(
  p_name text, p_prescription text, p_at timestamptz, p_day integer default 0)
returns void
language sql as $f$
  insert into public.round_slots (id, label, slot_time, active)
  values (pg_temp.id('slot-' || p_name), 'DEMO by hand', '06:00', false);
  insert into public.dose_events (
    id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
    scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
  select pg_temp.id(p_name), p.resident_id, p.id,
         pg_temp.id('slot-' || p_name), 'DEMO by hand', pg_temp.d(p_day), p_at,
         p_at - interval '60 minutes', p_at + interval '30 minutes',
         p_at + interval '120 minutes', 1, 'tablet'
    from public.prescriptions as p where p.id = pg_temp.id(p_prescription);
$f$;

create function pg_temp.take(p_event uuid) returns jsonb
language sql as $f$
  select public.record_dose(
    p_event, 'given', 1, null, now(), null, gen_random_uuid())
$f$;

-- create_prescription, remembering the new id under p_name.
create function pg_temp.make(
  p_name text, p_resident integer, p_slots integer[],
  p_replaces uuid default null)
returns void
language plpgsql as $f$
begin
  perform set_config('pgtap.' || p_name, public.create_prescription(
    pg_temp.resident(p_resident), 'DEMO med', null, 1, 'tablet', null,
    'DEMO doctor', pg_temp.d(0), pg_temp.d(0), null,
    array(select pg_temp.slot(s.n) from unnest(p_slots) as s (n)),
    p_replaces, gen_random_uuid()) ->> 'prescription_id', true);
end
$f$;

create function pg_temp.made(p_name text) returns uuid
language sql as $f$ select current_setting('pgtap.' || p_name)::uuid $f$;

create function pg_temp.set_active(p_resident integer, p_active boolean)
returns jsonb
language sql as $f$
  select public.update_resident(
    pg_temp.resident(p_resident), 'DEMO pgTAP', null, null, p_active)
$f$;

grant execute on function
  pg_temp.t(integer), pg_temp.d(integer), pg_temp.id(text),
  pg_temp.resident(integer), pg_temp.slot(integer), pg_temp.take(uuid),
  pg_temp.make(text, integer, integer[], uuid), pg_temp.made(text),
  pg_temp.set_active(integer, boolean)
  to authenticated;

insert into public.residents (id, display_name, active, created_by)
select pg_temp.resident(n), 'DEMO pgTAP', true,
       '00000000-0000-4000-a000-000000000051'
  from generate_series(1, 8) as g (n);

-- Seeded round times are switched off here, so that no time can collide.
update public.round_slots set active = false;
insert into public.round_slots (id, label, slot_time)
select pg_temp.slot(s.n), 'DEMO pgTAP ' || s.n,
       (pg_temp.t(s.minutes) at time zone 'Asia/Kolkata')::time
  from (values (51, 120), (52, 600), (53, -120), (54, 45), (55, 1),
               (56, -10), (57, 180)) as s (n, minutes);

-- ---------------------------------------------------------------------------
-- TC-P-04: a stop cancels only scheduled or due unrecorded doses from its
-- date. (4)
-- ---------------------------------------------------------------------------
select pg_temp.raw('p04', 1);
select pg_temp.dose('a_scheduled', 'p04', pg_temp.t(120));
select pg_temp.dose('b_due', 'p04', pg_temp.t(30));
select pg_temp.dose('c_overdue', 'p04', pg_temp.t(-40));
select pg_temp.dose('d_missed', 'p04', pg_temp.t(-130));
select pg_temp.dose('e_recorded', 'p04', pg_temp.t(30));
select pg_temp.dose('f_voided', 'p04', pg_temp.t(30));
select pg_temp.dose('g_day_before', 'p04', pg_temp.t(30), -1);
-- A voided dose, by hand until void_dose_record exists (T-027).
insert into public.dose_records (
  id, dose_event_id, resident_id, sequence_no, entry_type, supersedes_id,
  outcome, quantity_given, reason, reported_at, recorded_by, idempotency_key,
  request_hash)
values
  (pg_temp.id('void-1'), pg_temp.id('f_voided'), pg_temp.resident(1), 1,
   'original', null, 'given', 1, null, now(),
   '00000000-0000-4000-a000-000000000051', gen_random_uuid(), 'raw'),
  (pg_temp.id('void-2'), pg_temp.id('f_voided'), pg_temp.resident(1), 2,
   'void', pg_temp.id('void-1'), null, null, 'DEMO void', null,
   '00000000-0000-4000-a000-000000000051', gen_random_uuid(), 'raw');

create temporary view pgtap_p04 as
  select n.name, e.cancelled_at = now() as cancelled, e.cancel_reason
    from (values ('a_scheduled'), ('b_due'), ('c_overdue'), ('d_missed'),
                 ('e_recorded'), ('f_voided'), ('g_day_before')) as n (name)
    join public.dose_events as e on e.id = pg_temp.id(n.name);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"00000000-0000-4000-a000-000000000051","role":"authenticated"}';
select pg_temp.take(pg_temp.id('e_recorded'));
select public.stop_prescription(pg_temp.id('p04'), pg_temp.d(0), 'DEMO stop');
set local role postgres;

select results_eq(
  'select * from pgtap_p04 order by name',
  $$ values ('a_scheduled'::text, true, 'prescription_stopped'::text),
            ('b_due', true, 'prescription_stopped'),
            ('c_overdue', null, null), ('d_missed', null, null),
            ('e_recorded', null, null), ('f_voided', null, null),
            ('g_day_before', null, null) $$,
  'only the scheduled and due unrecorded doses from the date are cancelled');
select results_eq(
  $$ select state::text, current_record_id is not null from public.dose_events
      where id = pg_temp.id('e_recorded') $$,
  $$ values ('recorded'::text, true) $$,
  'the recorded dose keeps its record');
select results_eq(
  $$ select details -> 'events_cancelled' from public.audit_log
      where entity_id = pg_temp.id('p04')
        and action = 'prescription.stopped' $$,
  $$ values ('2'::jsonb) $$,
  'the stop''s audit row holds the count');

select pg_temp.raw('p04b', 1);
select pg_temp.dose('today', 'p04b', pg_temp.t(120));
select pg_temp.dose('tomorrow', 'p04b', pg_temp.t(121), 1);
set local role authenticated;
select public.stop_prescription(pg_temp.id('p04b'), pg_temp.d(1), 'DEMO stop');
set local role postgres;
select results_eq(
  $$ select n.name, e.cancelled_at is not null
       from (values ('today'), ('tomorrow')) as n (name)
       join public.dose_events as e on e.id = pg_temp.id(n.name)
      order by n.name $$,
  $$ values ('today'::text, false), ('tomorrow', true) $$,
  'a stop from tomorrow leaves today''s dose');

-- ---------------------------------------------------------------------------
-- D-059, answer 4: the time is read again after the locks. now() is when the
-- transaction began. These two doses turn a moment after it. (2)
-- ---------------------------------------------------------------------------
-- Due by now(), Overdue by the clock.
select pg_temp.raw('turned', 8);
select pg_temp.dose('turned_dose', 'turned',
  now() - interval '30 minutes' + interval '1 microsecond');
set local role authenticated;
select public.stop_prescription(pg_temp.id('turned'), pg_temp.d(0), 'DEMO stop');
set local role postgres;
select results_eq(
  $$ select public.dose_effective_state(
              state, false, opens_at, overdue_at, missed_at,
              missed_marked_at)::text,
            cancelled_at is null
       from public.dose_events where id = pg_temp.id('turned_dose') $$,
  $$ values ('due'::text, true) $$,
  'a dose that has become Overdue by the clock is not cancelled');

-- Still ahead by now(), passed by the clock.
select pg_temp.raw('passing', 8);
select pg_temp.dose('passing_dose', 'passing',
  now() + interval '1 microsecond');
set local role authenticated;
select pg_temp.make('passing_new', 8, array[51], pg_temp.id('passing'));
set local role postgres;
select results_eq(
  $$ select scheduled_at > now(), cancelled_at is null
       from public.dose_events where id = pg_temp.id('passing_dose') $$,
  $$ values (true, true) $$,
  'a replacement keeps a dose whose time has passed by the clock');

-- ---------------------------------------------------------------------------
-- TC-R-04: deactivating a resident. (3)
-- ---------------------------------------------------------------------------
select pg_temp.raw('r04', 2);
select pg_temp.dose('r_scheduled', 'r04', pg_temp.t(120));
select pg_temp.dose('r_due', 'r04', pg_temp.t(30));
select pg_temp.dose('r_overdue', 'r04', pg_temp.t(-40));
select pg_temp.dose('r_missed', 'r04', pg_temp.t(-130));
select pg_temp.dose('r_recorded', 'r04', pg_temp.t(30));
set local role authenticated;
select pg_temp.take(pg_temp.id('r_recorded'));
select pg_temp.set_active(2, false);
set local role postgres;

select results_eq(
  $$ select n.name, e.cancelled_at = now(), e.cancel_reason
       from (values ('r_due'), ('r_missed'), ('r_overdue'), ('r_recorded'),
                    ('r_scheduled')) as n (name)
       join public.dose_events as e on e.id = pg_temp.id(n.name)
      order by n.name $$,
  $$ values ('r_due'::text, true, 'resident_inactive'::text),
            ('r_missed', null, null), ('r_overdue', null, null),
            ('r_recorded', null, null),
            ('r_scheduled', true, 'resident_inactive') $$,
  'scheduled and due unrecorded doses go; overdue, missed and recorded stay');
select results_eq(
  $$ select e.state::text, r.outcome::text
       from public.dose_events as e
       join public.dose_records as r on r.id = e.current_record_id
      where e.id = pg_temp.id('r_recorded') $$,
  $$ values ('recorded'::text, 'given'::text) $$,
  'the history is kept');
select results_eq(
  $$ select details from public.audit_log
      where entity_id = pg_temp.resident(2) and action = 'resident.updated' $$,
  $$ values (
       '{"active":false,"active_changed":true,"events_cancelled":2,"prescriptions_awaiting":1}'::jsonb) $$,
  'the resident''s audit row holds the count');

-- ---------------------------------------------------------------------------
-- TC-P-06: a dose recorded early, 45 minutes ahead, then a replacement from
-- today. (4)
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.make('p06', 3, array[54]);
select pg_temp.take(e.id) from public.dose_events as e
  where e.prescription_id = pg_temp.made('p06')
    and e.scheduled_at = pg_temp.t(45);
select pg_temp.make('p06_new', 3, array[54], pg_temp.made('p06'));

select results_eq(
  $$ select scheduled_at, state::text, cancel_reason from public.dose_events
      where prescription_id = pg_temp.made('p06') order by scheduled_at $$,
  $$ values (pg_temp.t(45), 'recorded'::text, null::text),
            (pg_temp.t(1485), 'cancelled', 'prescription_stopped') $$,
  'the recorded dose stays; the old one for tomorrow is cancelled');
select results_eq(
  $$ select scheduled_at from public.dose_events
      where prescription_id = pg_temp.made('p06_new')
        and state <> 'cancelled' order by scheduled_at $$,
  $$ values (pg_temp.t(1485)) $$,
  'the new one starts with the next round, not the recorded one');
select is(
  (select count(*) from public.dose_events
    where resident_id = pg_temp.resident(3) and scheduled_at = pg_temp.t(45)
      and state <> 'cancelled'),
  1::bigint, 'nobody is prompted twice for that round');
set local role postgres;
select results_eq(
  $$ select details -> 'events_cancelled' from public.audit_log
      where entity_id = pg_temp.made('p06_new') $$,
  $$ values ('1'::jsonb) $$,
  'the replacement''s audit row holds the count');

-- ---------------------------------------------------------------------------
-- TC-P-08: a replaced by b, b by c, with a's dose recorded early. (2)
-- ---------------------------------------------------------------------------
set local role authenticated;
select pg_temp.make('p08_a', 4, array[54]);
select pg_temp.take(e.id) from public.dose_events as e
  where e.prescription_id = pg_temp.made('p08_a')
    and e.scheduled_at = pg_temp.t(45);
select pg_temp.make('p08_b', 4, array[54], pg_temp.made('p08_a'));
select pg_temp.make('p08_c', 4, array[54], pg_temp.made('p08_b'));

select results_eq(
  $$ select case prescription_id
              when pg_temp.made('p08_a') then 'a'
              when pg_temp.made('p08_b') then 'b'
              else 'c' end,
            scheduled_at, state::text
       from public.dose_events
      where resident_id = pg_temp.resident(4) and state <> 'cancelled'
      order by scheduled_at $$,
  $$ values ('a'::text, pg_temp.t(45), 'recorded'::text),
            ('c', pg_temp.t(1485), 'scheduled') $$,
  'one live dose for each round: a''s recorded one, then c''s');
set local role postgres;
select is(public.m05_generate_events(), 0, 'the generator adds no second one');

-- ---------------------------------------------------------------------------
-- TC-P-09: a stop seven days ahead, then moved. The round time "in use" part
-- needs update_round_slot (T-031). (3)
-- ---------------------------------------------------------------------------
create function pg_temp.expected(p_from integer, p_to integer)
returns table (scheduled_at timestamptz)
language sql as $f$
  select pg_temp.t(e.minutes)
    from (values (120), (600), (1320), (1560), (2040), (2760)) as e (minutes)
   where (pg_temp.t(e.minutes) at time zone 'Asia/Kolkata')::date
         between pg_temp.d(p_from) and pg_temp.d(p_to)
   order by 1
$f$;
create temporary view pgtap_p09 as
  select e.scheduled_at from public.dose_events as e
   where e.prescription_id = pg_temp.id('p09') and e.state <> 'cancelled';
grant select on pgtap_p09 to authenticated;
grant execute on function pg_temp.expected(integer, integer) to authenticated;

select pg_temp.raw('p09', 5, array[51, 52, 53]);
set local role authenticated;
select public.stop_prescription(pg_temp.id('p09'), pg_temp.d(7), 'DEMO stop');
set local role postgres;
select public.m05_generate_events();
select results_eq(
  'select scheduled_at from pgtap_p09 order by scheduled_at',
  'select * from pg_temp.expected(0, 2)',
  'doses keep appearing before the stop date');

set local role authenticated;
select public.stop_prescription(pg_temp.id('p09'), pg_temp.d(1), 'DEMO sooner');
set local role postgres;
select public.m05_generate_events();
select results_eq(
  'select scheduled_at from pgtap_p09 order by scheduled_at',
  'select * from pg_temp.expected(0, 0)',
  'moved earlier: none from the new date, also after the generator runs');
set local role authenticated;
select throws_ok(
  $$ select public.stop_prescription(
       pg_temp.id('p09'), pg_temp.d(3), 'DEMO later') $$,
  'P0001', 'VALIDATION_FAILED', 'it cannot be moved later');

-- ---------------------------------------------------------------------------
-- TC-E-06, stop, one session: after a stop the generator leaves no live dose
-- behind. (1)
-- ---------------------------------------------------------------------------
select public.stop_prescription(pg_temp.id('p09'), pg_temp.d(0), 'DEMO today');
set local role postgres;
select public.m05_generate_events();
select is_empty('select * from pgtap_p09',
  'a stopped prescription has no live dose still ahead');

-- ---------------------------------------------------------------------------
-- TC-P-10: replaced from today while a dose whose time has passed is not
-- recorded. (4)
-- ---------------------------------------------------------------------------
select pg_temp.raw('p10', 6, array[56, 57]);
select public.m05_generate_events();
-- The dose of ten minutes ago, which the generator no longer creates.
insert into public.dose_events (
  id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
  scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
values (
  pg_temp.id('p10_passed'), pg_temp.resident(6), pg_temp.id('p10'),
  pg_temp.slot(56), 'DEMO pgTAP 56',
  (pg_temp.t(-10) at time zone 'Asia/Kolkata')::date, pg_temp.t(-10),
  pg_temp.t(-70), pg_temp.t(20), pg_temp.t(110), 1, 'tablet');
set local role authenticated;
select pg_temp.make('p10_new', 6, array[56, 57], pg_temp.id('p10'));
set local role postgres;

select results_eq(
  $$ select cancelled_at is null,
            public.dose_effective_state(state, false, opens_at, overdue_at,
              missed_at, missed_marked_at, now())::text,
            public.dose_effective_state(state, false, opens_at, overdue_at,
              missed_at, missed_marked_at, now() + interval '25 minutes')::text,
            public.dose_effective_state(state, false, opens_at, overdue_at,
              missed_at, missed_marked_at, now() + interval '111 minutes')::text
       from public.dose_events where id = pg_temp.id('p10_passed') $$,
  $$ values (true, 'due'::text, 'overdue'::text, 'missed'::text) $$,
  'the passed dose is kept and goes Overdue and Missed by time');
select results_eq(
  $$ select id from public.dose_events
      where prescription_id = pg_temp.id('p10') and state <> 'cancelled' $$,
  $$ values (pg_temp.id('p10_passed')) $$,
  'it is the old one''s only live dose');
select results_eq(
  $$ select scheduled_at from public.dose_events
      where prescription_id = pg_temp.made('p10_new')
        and state <> 'cancelled' order by scheduled_at $$,
  $$ values (pg_temp.t(180)), (pg_temp.t(1430)), (pg_temp.t(1620)),
            (pg_temp.t(2870)) $$,
  'every later round belongs to the new one');
select results_eq(
  $$ select status::text, stop_effective_on from public.prescriptions
      where id = pg_temp.id('p10') $$,
  $$ values ('stopped'::text, pg_temp.d(0)) $$,
  'the old one carries the stop date that the notice shows');

-- ---------------------------------------------------------------------------
-- TC-E-11: reactivating a resident creates no dose (D-065). (2)
-- ---------------------------------------------------------------------------
select pg_temp.raw('e11', 7, array[55]);
set local role authenticated;
select pg_temp.set_active(7, false);
select pg_temp.set_active(7, true);
set local role postgres;
select public.m05_generate_events();
select is_empty(
  $$ select id from public.dose_events
      where resident_id = pg_temp.resident(7) $$,
  'no dose exists after reactivating, also after the generator runs');
select results_eq(
  $$ select details from public.audit_log
      where entity_id = pg_temp.resident(7) and action = 'resident.updated'
        and details -> 'active' = 'true' $$,
  $$ values ('{"active":true,"active_changed":true}'::jsonb) $$,
  'reactivating cancels and holds nothing, so its audit row has no count');

-- ---------------------------------------------------------------------------
-- TC-E-06, deactivation, one session. (1)
-- ---------------------------------------------------------------------------
-- As the owner, so that there are live doses to cancel.
update public.prescriptions set awaiting_confirmation_since = null
  where id = pg_temp.id('e11');
select public.m05_generate_events();
set local role authenticated;
select pg_temp.set_active(7, false);
set local role postgres;
select public.m05_generate_events();
select is_empty(
  $$ select id from public.dose_events
      where resident_id = pg_temp.resident(7) and state <> 'cancelled' $$,
  'an inactive resident has no live dose still ahead');

select * from finish();
rollback;
