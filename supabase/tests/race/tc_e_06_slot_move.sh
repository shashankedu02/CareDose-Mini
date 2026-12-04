#!/usr/bin/env bash
# TC-E-06, the round time part: the generator runs while update_round_slot moves
# a round time. No live dose may be left at the old time on a later day.
#
# Session A moves the time and sleeps, holding the dose-events lock. Session B
# is the generator, which has to wait for it.

here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

echo "== TC-E-06 the generator while a round time is moved"

ADMIN=00000000-0000-4000-a000-0000000000d3

{
  fixtures
  cat <<SQL
insert into auth.users (id, email) values ('$ADMIN', 'race-admin@example.com')
on conflict do nothing;
insert into public.staff_profiles (id, full_name, role)
values ('$ADMIN', 'DEMO Race Admin', 'admin')
on conflict do nothing;
SQL
  resident_sql m1
  slot_sql m1 11 true
  prescription_sql m1
} >"$WORK/setup.sql"
owner_file "$WORK/setup.sql" >/dev/null || { fail "the fixtures could not be made"; done_checks; }
owner "select public.m05_generate_events()" >/dev/null

OLD="$(owner "select slot_time from public.round_slots where id = '$(id slot-m1)'")"
LATER="select count(*) from public.dose_events where prescription_id = '$(id rx-m1)' and state <> 'cancelled' and local_date > (now() at time zone 'Asia/Kolkata')::date and (scheduled_at at time zone 'Asia/Kolkata')::time = '$OLD'"
[ "$(owner "$LATER")" -gt 0 ] && pass "the generator made later doses first" || fail "no later dose to start with"

cat >"$WORK/a.sql" <<SQL
begin;
set local role authenticated;
set local request.jwt.claims = '$(claims "$ADMIN")';
select public.update_round_slot('$(id slot-m1)', 'DEMO Race m1',
  date_trunc('minute', (now() at time zone 'Asia/Kolkata')
    + interval '5 hours 23 minutes')::time, 0, true);
select pg_sleep(8);
commit;
SQL
session race-a "$WORK/a.sql" 1
wait_asleep race-a
echo "select public.m05_generate_events();" >"$WORK/b.sql"
session race-b "$WORK/b.sql" 1
wait_blocked race-b
finish_sessions

check "no later dose is left at the old time" "$(owner "$LATER")" "0"

done_checks
