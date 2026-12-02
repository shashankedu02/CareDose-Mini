#!/usr/bin/env bash
# TC-E-09: advance_dose_states runs while a record is being committed for the
# same dose. The record is never overwritten, the dose ends as recorded, and
# the Missed mark is audited once (FR-14, AC-M05-4).
#
# Session A is a supervisor's late entry for a dose past its Missed time that
# the job has not yet marked. It holds the dose's row lock and sleeps. The job
# runs meanwhile; it must leave the locked row alone.

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

echo "== TC-E-09 the job while a record is committed"

{
  fixtures
  resident_sql e09
  slot_sql e09 0 false
  prescription_sql e09
  dose_sql e09 180
} >"$WORK/setup.sql"
owner_file "$WORK/setup.sql" >/dev/null || { fail "the fixtures could not be made"; done_checks; }

DOSE="$(id dose-e09)"

cat >"$WORK/a.sql" <<SQL
begin;
set local role authenticated;
set local request.jwt.claims = '$(claims "$SUPERVISOR")';
select public.record_dose('$DOSE', 'given', 1, 'DEMO late entry', clock_timestamp(),
                          null, 'cccccccc-0000-4000-a000-000000000003');
select pg_sleep(8);
commit;
SQL

session race-a "$WORK/a.sql" 1
wait_asleep race-a
# The job, as the owner, while A holds the row. It skips locked rows.
owner "select public.advance_dose_states()" >/dev/null || fail "the job failed"
finish_sessions

check_has "the late entry was recorded" "$WORK/race-a.out" '"ok": true'
check "the dose is recorded, not Missed" \
  "$(owner "select state from public.dose_events where id = '$DOSE'")" "recorded"
check "one record, and it is the late entry" \
  "$(owner "select count(*) from public.dose_records where dose_event_id = '$DOSE' and outcome = 'given' and recorded_after_missed")" "1"
check "the Missed mark was audited once" \
  "$(owner "select count(*) from public.audit_log where action = 'dose.missed' and entity_id = '$DOSE'")" "1"

done_checks
