#!/usr/bin/env bash
# TC-D-06: two record_dose calls for one dose at the same time give exactly one
# record, and the other caller gets DOSE_ALREADY_RECORDED (FR-16, AC-M06-3).
#
# Session A calls record_dose and then sleeps inside its transaction, so it
# holds the dose's row lock. Session B calls record_dose with another key. It
# has to wait for the lock. When A commits, B reads the record A made.

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

echo "== TC-D-06 two record_dose calls for one dose"

{
  fixtures
  resident_sql d06
  slot_sql d06 0 false
  prescription_sql d06
  dose_sql d06 10
} >"$WORK/setup.sql"
owner_file "$WORK/setup.sql" >/dev/null || { fail "the fixtures could not be made"; done_checks; }

DOSE="$(id dose-d06)"

cat >"$WORK/a.sql" <<SQL
begin;
set local role authenticated;
set local request.jwt.claims = '$(claims "$CAREGIVER")';
select public.record_dose('$DOSE', 'given', 1, null, clock_timestamp(), null,
                          'aaaaaaaa-0000-4000-a000-000000000001');
select pg_sleep(8);
commit;
SQL
sed 's/aaaaaaaa-0000-4000-a000-000000000001/bbbbbbbb-0000-4000-a000-000000000002/; /pg_sleep/d' \
  "$WORK/a.sql" >"$WORK/b.sql"

session race-a "$WORK/a.sql" 1
wait_asleep race-a
# B goes on after its call fails, so that its transaction ends cleanly.
session race-b "$WORK/b.sql" 0
wait_blocked race-b
finish_sessions

check "exactly one record for the dose" \
  "$(owner "select count(*) from public.dose_records where dose_event_id = '$DOSE'")" "1"
check_has "the first caller recorded it" "$WORK/race-a.out" '"ok": true'
check_has "the second caller was told it was already recorded" \
  "$WORK/race-b.err" 'DOSE_ALREADY_RECORDED'
check "the dose is recorded" \
  "$(owner "select state from public.dose_events where id = '$DOSE'")" "recorded"

done_checks
