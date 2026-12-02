#!/usr/bin/env bash
# Helpers for the two-session race tests (TESTING_STRATEGY section 1).
#
# pgTAP has one session, so these tests start real psql sessions against the
# temporary local stack that CI starts (D-035). One session takes a lock and
# holds it with pg_sleep; the other is started while it holds, and the script
# waits until the second is really blocked before it lets the first finish.
#
# The stack is thrown away after the run, so fixtures are never cleaned up.
# Never point these scripts at a hosted project. All data is made up.

set -u

export PGHOST=127.0.0.1
export PGPORT=54322
export PGUSER=postgres
export PGDATABASE=postgres
# The built-in password of the temporary local stack, not a secret.
export PGPASSWORD=postgres

WORK="$(mktemp -d)"
FAILED=0
PIDS=()

# One query as the owner; prints the bare result.
owner() { psql -X -At -v ON_ERROR_STOP=1 -c "$1"; }

# A script of SQL as the owner.
owner_file() { psql -X -At -v ON_ERROR_STOP=1 -f "$1"; }

fail() {
  echo "FAIL: $1"
  FAILED=1
}

pass() { echo "ok: $1"; }

# check "what" "got" "wanted"
check() {
  if [ "$2" = "$3" ]; then pass "$1"; else fail "$1 (got '$2', wanted '$3')"; fi
}

# check_has "what" file "text"
check_has() {
  if grep -q -- "$3" "$2"; then pass "$1"; else
    fail "$1 (no '$3' in $2)"
    sed 's/^/    /' "$2"
  fi
}

# The claims of one person, for a session that acts as that person.
claims() { printf '{"sub":"%s","role":"authenticated"}' "$1"; }

# session NAME FILE [STOP]: runs a SQL file in the background as its own
# connection called NAME. STOP is 1 (default) to stop at the first error, or 0
# to let the script go on, so that a refused call still ends the transaction.
session() {
  local name="$1" file="$2" stop="${3:-1}"
  PGAPPNAME="$name" psql -X -At -v ON_ERROR_STOP="$stop" -f "$file" \
    >"$WORK/$name.out" 2>"$WORK/$name.err" &
  PIDS+=("$!")
}

# wait_for "what" "SQL returning t": polls up to 30 seconds.
wait_for() {
  local i
  for i in $(seq 1 60); do
    if [ "$(owner "$2")" = "t" ]; then return 0; fi
    sleep 0.5
  done
  fail "timed out waiting for: $1"
  return 1
}

# The session NAME is asleep in pg_sleep, holding what it took.
wait_asleep() {
  wait_for "$1 asleep" \
    "select exists (select 1 from pg_stat_activity where application_name = '$1' and wait_event = 'PgSleep')"
}

# The session NAME is blocked on a lock held by another session.
wait_blocked() {
  wait_for "$1 blocked" \
    "select exists (select 1 from pg_stat_activity where application_name = '$1' and wait_event_type = 'Lock')"
}

# The latest session is blocked on a lock, or has already ended: some calls
# wait for the other session's row and some skip it, and both are right.
wait_blocked_or_ended() {
  local name="$1" pid="${PIDS[${#PIDS[@]}-1]}" i
  for i in $(seq 1 60); do
    if ! kill -0 "$pid" 2>/dev/null; then return 0; fi
    if [ "$(owner "select exists (select 1 from pg_stat_activity where application_name = '$name' and wait_event_type = 'Lock')")" = "t" ]; then
      return 0
    fi
    sleep 0.5
  done
  fail "timed out waiting for $name to block or end"
  return 1
}

# Waits for every session started so far.
finish_sessions() {
  local pid
  for pid in "${PIDS[@]}"; do wait "$pid" || fail "a session ended with an error"; done
  PIDS=()
}

# The SQL that makes one resident, one slot, one prescription and, with an
# event, one dose that is due now. $1 is a short name that makes the ids.
# Ids come from md5, so the same name always gives the same id.
fixtures() {
  cat <<SQL
insert into auth.users (id, email) values
  ('00000000-0000-4000-a000-0000000000d1', 'race-caregiver@example.com'),
  ('00000000-0000-4000-a000-0000000000d2', 'race-supervisor@example.com')
on conflict do nothing;
insert into public.staff_profiles (id, full_name, role) values
  ('00000000-0000-4000-a000-0000000000d1', 'DEMO Race Caregiver', 'caregiver'),
  ('00000000-0000-4000-a000-0000000000d2', 'DEMO Race Supervisor', 'supervisor')
on conflict do nothing;
SQL
}

CAREGIVER=00000000-0000-4000-a000-0000000000d1
SUPERVISOR=00000000-0000-4000-a000-0000000000d2

# id NAME: the same id as md5 gives inside SQL.
id() { printf '%s' "$1" | md5sum | awk '{print substr($1,1,8) "-" substr($1,9,4) "-" substr($1,13,4) "-" substr($1,17,4) "-" substr($1,21,12)}'; }

# resident_sql NAME: one active resident.
resident_sql() {
  cat <<SQL
insert into public.residents (id, display_name, created_by)
values ('$(id "res-$1")', 'DEMO Race $1', '$SUPERVISOR')
on conflict do nothing;
SQL
}

# slot_sql NAME OFFSET ACTIVE: one round slot ahead of now, in India time. Only
# one active slot can have a given time, so each active one gets its own OFFSET
# (a number of minutes). An inactive slot is only there to satisfy a key.
slot_sql() {
  cat <<SQL
insert into public.round_slots (id, label, slot_time, active)
values ('$(id "slot-$1")', 'DEMO Race $1',
        date_trunc('minute', (now() at time zone 'Asia/Kolkata')
          + interval '3 hours' + ($2 + 7) * interval '1 minute')::time,
        $3)
on conflict do nothing;
SQL
}

# prescription_sql NAME: one active prescription for resident NAME with slot NAME.
prescription_sql() {
  cat <<SQL
insert into public.prescriptions (
  id, resident_id, medicine_name, dose_quantity, dose_unit, doctor_name,
  prescribed_on, start_date, idempotency_key, request_hash, created_by)
values (
  '$(id "rx-$1")', '$(id "res-$1")', 'DEMO med', 1, 'tablet', 'DEMO doctor',
  (now() at time zone 'Asia/Kolkata')::date - 1,
  (now() at time zone 'Asia/Kolkata')::date - 1,
  gen_random_uuid(), 'raw', '$SUPERVISOR')
on conflict do nothing;
insert into public.prescription_slots (prescription_id, round_slot_id)
values ('$(id "rx-$1")', '$(id "slot-$1")')
on conflict do nothing;
SQL
}

# dose_sql NAME MINUTES: one event of prescription NAME that was scheduled
# MINUTES minutes ago. With the default windows, 10 is Due, 40 is Overdue and
# 180 is past the Missed time but not marked Missed.
dose_sql() {
  cat <<SQL
insert into public.dose_events (
  id, resident_id, prescription_id, round_slot_id, slot_label, local_date,
  scheduled_at, opens_at, overdue_at, missed_at, planned_quantity, dose_unit)
select '$(id "dose-$1")', '$(id "res-$1")', '$(id "rx-$1")',
       '$(id "slot-$1")', 'DEMO Race $1',
       (x.at at time zone 'Asia/Kolkata')::date, x.at,
       x.at - interval '60 minutes', x.at + interval '30 minutes',
       x.at + interval '120 minutes', 1, 'tablet'
  from (select now() - interval '$2 minutes' as at) as x
on conflict do nothing;
SQL
}

# Prints the result and sets the exit code.
done_checks() {
  rm -rf "$WORK"
  if [ "$FAILED" -ne 0 ]; then
    echo "RACE TESTS FAILED"
    exit 1
  fi
  echo "race tests passed"
}
