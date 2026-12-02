#!/usr/bin/env bash
# TC-E-06: the generator runs while a prescription is stopped, while a resident
# is deactivated, and a record is committed while a stop runs (FR-11, AC-M05-8).
# Each case starts with one session that holds what it took and sleeps.
#
# 1. Stop and generator: no live dose may be left for the stopped prescription.
# 2. Deactivation and generator: none for the inactive resident.
# 3. Record and stop: the record is never cancelled.

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

echo "== TC-E-06 the generator against a stop, a deactivation and a record"

live() { owner "select count(*) from public.dose_events where prescription_id = '$(id "rx-$1")' and state <> 'cancelled'"; }

# A supervisor's call, held open for a while.
held_call() { # NAME SQL
  cat >"$WORK/$1.sql" <<SQL
begin;
set local role authenticated;
set local request.jwt.claims = '$(claims "$SUPERVISOR")';
$2
select pg_sleep(8);
commit;
SQL
}

# --- 1. Stop and generator ---------------------------------------------------
{
  fixtures
  resident_sql s1
  slot_sql s1 1 true
  prescription_sql s1
} >"$WORK/s1.sql"
owner_file "$WORK/s1.sql" >/dev/null || { fail "the fixtures could not be made"; done_checks; }
owner "select public.m05_generate_events()" >/dev/null
[ "$(live s1)" -gt 0 ] && pass "1: the generator made doses first" || fail "1: no dose was generated to start with"

held_call stop1 "select public.stop_prescription('$(id rx-s1)', (now() at time zone 'Asia/Kolkata')::date, 'DEMO race stop');"
session race-a "$WORK/stop1.sql" 1
wait_asleep race-a
echo "select public.m05_generate_events();" >"$WORK/gen1.sql"
session race-b "$WORK/gen1.sql" 1
wait_blocked race-b
finish_sessions
check "1: no live dose is left for the stopped prescription" "$(live s1)" "0"
check "1: the prescription is stopped" \
  "$(owner "select status from public.prescriptions where id = '$(id rx-s1)'")" "stopped"

# --- 2. Deactivation and generator ------------------------------------------
{
  resident_sql s2
  slot_sql s2 2 true
  prescription_sql s2
} >"$WORK/s2.sql"
owner_file "$WORK/s2.sql" >/dev/null || { fail "the fixtures could not be made"; done_checks; }
owner "select public.m05_generate_events()" >/dev/null
[ "$(live s2)" -gt 0 ] && pass "2: the generator made doses first" || fail "2: no dose was generated to start with"

held_call off2 "select public.update_resident('$(id res-s2)', 'DEMO Race s2', null, null, false);"
session race-a "$WORK/off2.sql" 1
wait_asleep race-a
session race-b "$WORK/gen1.sql" 1
wait_blocked race-b
finish_sessions
check "2: no live dose is left for the inactive resident" "$(live s2)" "0"
check "2: the resident is inactive" \
  "$(owner "select active from public.residents where id = '$(id res-s2)'")" "f"

# --- 3. Record and stop -----------------------------------------------------
{
  resident_sql s3
  slot_sql s3 3 false
  prescription_sql s3
  dose_sql s3 10
} >"$WORK/s3.sql"
owner_file "$WORK/s3.sql" >/dev/null || { fail "the fixtures could not be made"; done_checks; }

cat >"$WORK/rec3.sql" <<SQL
begin;
set local role authenticated;
set local request.jwt.claims = '$(claims "$CAREGIVER")';
select public.record_dose('$(id dose-s3)', 'given', 1, null, clock_timestamp(), null,
                          'dddddddd-0000-4000-a000-000000000004');
select pg_sleep(8);
commit;
SQL
session race-a "$WORK/rec3.sql" 1
wait_asleep race-a
cat >"$WORK/stop3.sql" <<SQL
set role authenticated;
set request.jwt.claims = '$(claims "$SUPERVISOR")';
select public.stop_prescription('$(id rx-s3)', (now() at time zone 'Asia/Kolkata')::date, 'DEMO race stop');
SQL
session race-b "$WORK/stop3.sql" 1
wait_blocked_or_ended race-b
finish_sessions
check "3: the record made during the stop was not cancelled" \
  "$(owner "select state from public.dose_events where id = '$(id dose-s3)'")" "recorded"
check "3: its record is there" \
  "$(owner "select count(*) from public.dose_records where dose_event_id = '$(id dose-s3)'")" "1"
check "3: the prescription is stopped" \
  "$(owner "select status from public.prescriptions where id = '$(id rx-s3)'")" "stopped"

done_checks
