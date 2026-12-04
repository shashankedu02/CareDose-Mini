# Test cases

Level: DB = pgTAP, UT = Vitest, E2E = Playwright, MAN = manual on a device, INT = integration (Vitest against a local Supabase stack in CI). Status column is updated as tests are written and pass (use: todo, written, passing).

## 1. Foundation and access

| ID | Covers | Case | Expected | Level | Status |
|---|---|---|---|---|---|
| TC-F-01 | AC-M01-1 | Fresh clone, `npm install`, `npm run check` | All pass | MAN | todo |
| TC-F-02 | AC-M01-3 | Build, deploy preview, install on Android Chrome | Installs; opens standalone | MAN | todo |
| TC-F-03 | AC-M01-4 | Send test push from an Edge Function to Android and iPhone Home Screen app | Notification appears with app closed; decision recorded in D-008 | MAN | todo |
| TC-A-01 | FR-01 | Sign in, reload, sign out | Session persists; sign-out returns to sign-in | E2E | written |
| TC-A-02 | FR-02 | Each role opens the menu and tries a forbidden URL | Only allowed items shown; forbidden URL shows "Not allowed" | E2E | written |
| TC-A-03 | NFR-06 | Anonymous and inactive user select from every table | Anonymous: permission denied. Inactive: zero rows (D-034) | DB | passing |
| TC-A-04 | FR-03, FR-04 | Admin creates a caregiver; first sign-in | Temporary password shown once; password change forced | E2E | written |
| TC-A-05 | FR-13, FR-31 | Admin sets missed <= overdue; admin edits a slot | Validation error; valid change saved and audited | DB, E2E | written |
| TC-A-06 | NFR-06 | As authenticated, attempt insert, update, delete on each table **and every view** (including `v_staff_names`) | Permission denied on all; views grant `select` only | DB | passing |
| TC-A-07 | AC-M02-3 | List `EXECUTE` privileges per role; read every table and view as caregiver, supervisor and admin; call the five Edge Function functions as `service_role` once they exist | Helpers and `dose_effective_state` executable by `authenticated`; internal functions not; `claim_notifications`, `complete_notification`, `create_staff_profile`, `list_push_subscriptions` and `disable_push_subscription` executable by `service_role` only, which has no other privilege; every permitted read works, none fails with "permission denied for function" | DB | written |
| TC-A-08 | FR-03 | Deactivate a staff member who is signed in | All reads return nothing, all writes give `FORBIDDEN`, no new notification rows are claimed for them (the notification part is not written: T-023's log does not exist) | DB | written |
| TC-A-09 | FR-31 | Create a slot; deactivate a slot used by an active prescription; change a slot time | Created; `SLOT_IN_USE`; today's events untouched and later unrecorded events regenerated at the new time | DB | written |
| TC-A-10 | FR-03 | `admin-create-staff` with a taken email; with `create_staff_profile` forced to fail | `EMAIL_EXISTS`; no orphan auth user is left and a retry succeeds | INT (written as a unit test of the steps only) | written |
| TC-A-11 | FR-32 | Call every write function once as an allowed role | One audit row per call with ids and codes only; no resident or medicine names in `details` (one exception: the previous stop reason of a prescription, D-050) | DB | todo |

## 2. Residents and prescriptions

| ID | Covers | Case | Expected | Level | Status |
|---|---|---|---|---|---|
| TC-R-01 | FR-05 | Supervisor creates and edits a resident | Saved; audit rows written | DB, E2E | written |
| TC-R-02 | FR-05 | Caregiver calls `create_resident` | `FORBIDDEN` | DB | passing |
| TC-R-03 | FR-05 | Name of 1 character; name of 101 characters | `VALIDATION_FAILED`; message shown | DB, UT | passing |
| TC-R-04 | FR-06 | Deactivate a resident with scheduled, due, overdue, missed and recorded events (after T-022) | Scheduled and due unrecorded events cancelled; overdue, missed, recorded and history stay | DB | written |
| TC-R-05 | FR-05 | Resident with an allergy note | Note shown as text on resident and record screens; no code reads it | E2E | written |
| TC-P-01 | FR-07 | Create a valid prescription with two slots | Prescription and two slot links saved; idempotency key and request hash stored; events are generated once T-016 exists | DB | written |
| TC-P-02 | FR-07 | Quantity 0, end before start, no slot, prescribed-on after today's local date | Each gives `VALIDATION_FAILED` | DB, UT | written |
| TC-P-03 | FR-08 | Replace a prescription with a chosen first dose date | Old stopped from that date, new active, in one transaction; both visible | DB | written |
| TC-P-04 | FR-09 | Stop from a date with scheduled, due, overdue, missed and recorded events (after T-022) | Only scheduled or due unrecorded events from that date are cancelled | DB | written |
| TC-P-05 | FR-10, FR-21 | Scan all UI strings and screens for dose suggestions or forbidden words | None found | UT | passing |
| TC-P-06 | FR-08 | Old dose recorded early at 07:15 for the 08:00 slot; replacement entered at 07:30 starting today | No new event for that slot and date; no second prompt | DB | written |
| TC-P-07 | FR-08 | Retry `create_prescription` for a replacement with the same key | First result returned with `replayed: true`, not `PRESCRIPTION_INACTIVE`; a different payload gives `IDEMPOTENCY_CONFLICT` | DB | written |
| TC-P-08 | FR-08 | A replaced by B, B replaced by C, with A's 08:00 dose recorded early | No second 08:00 event is created for B or C | DB | written |
| TC-P-09 | FR-09 | Stop effective seven days ahead; run generation | Events keep appearing before that date and stop from it; the slot still counts as in use; moving the date earlier works, later does not | DB | todo |
| TC-P-10 | FR-08 | At 08:10 replace a prescription starting today while its 08:00 dose is unrecorded | The 08:00 event is kept with the stopped notice and goes Overdue and Missed by time; later events move to the new prescription | DB | written |
| TC-P-11 | FR-07 | Create a prescription dated today at 00:30 IST with the database session in UTC | Accepted | DB | written |
| TC-P-12 | FR-11 | Deactivate a resident with active, stop-ahead, ending-today, stopped and ended prescriptions; then reactivate and deactivate again | Only those that can still create doses wait; the audit row counts them; an earlier mark is kept | DB | written |
| TC-P-13 | FR-07, FR-08 | After reactivation, enter a new prescription and replace a waiting one from tomorrow | Neither new one waits; both generate; the replaced one still waits | DB | written |
| TC-P-14 | FR-11 | `confirm_prescription` by each role and in each refused state; then confirm one with a round ahead and one just passed, and one with a stop date ahead | Supervisor only; one at a time; doses still ahead created again, passed ones stay cancelled, none after the stop date; one audit row; a repeat is refused | DB | written |

## 3. Events, recording, views, notifications, shell, demo

| ID | Covers | Case | Expected | Level | Status |
|---|---|---|---|---|---|
| TC-E-01 | FR-11 | Generate for 48 h with start and end dates and 3 slots | Exactly the expected events | DB | written |
| TC-E-02 | FR-11 | Run generation twice | No duplicates | DB | written |
| TC-E-03 | FR-12 | Effective state at -61, -60, 29, 30, 119, 120 minutes, using the event's stored times | scheduled, due, due, overdue, overdue, missed | DB | written |
| TC-E-04 | FR-14 | Run `advance_dose_states` repeatedly | Stamps set once; `dose.overdue` and `dose.missed` audited once each | DB | written |
| TC-E-05 | FR-14 | Try to set state `missed` through any function or client write | Not possible; permission denied or no such path | DB | written |
| TC-E-06 | FR-11 | Two sessions: the generator runs while `stop_prescription` or `update_resident` (deactivate) runs (task T-022), and while `update_round_slot` runs (task T-031) | No live event remains for a stopped prescription, inactive resident or old slot time; a record committed during a stop is never cancelled **The slot part is `tc_e_06_slot_move.sh` (D-080).** | INT | written |
| TC-E-07 | FR-31 | Move 08:00 to 07:00 at 07:30; 08:00 to 09:00 at 08:30; 08:00 to 09:00 after an early record at 07:45 | Today's events untouched, no duplicate and no lost dose; later days regenerated at the new time | DB | written |
| TC-E-08 | FR-13, FR-14 | Set demo thresholds (2 and 4 minutes) while a 20-minute-old unrecorded dose and a not-yet-started dose exist; then restore 30 and 120 | The started dose keeps its stored times and a stamped Missed stays Missed; the not-yet-started dose gets the new times in place (same id and `scheduled_at`) | DB | written |
| TC-E-09 | FR-14 | `advance_dose_states` runs while a record is being committed for the same event | The record is never overwritten; `dose_events_recorded_chk` never fails | INT | written |
| TC-E-10 | FR-13, FR-31 | Move 20:00 to 21:00 at 10:00 for later days, then save settings at 11:00 with unchanged thresholds, then with changed thresholds | Today's events and the next-day change are untouched; only the stored times of unstarted events change | DB | written |
| TC-E-11 | FR-11 | Reactivate a resident one minute before a slot, then run generation | No event is created (D-065) | DB | written |
| TC-E-12 | FR-11 | Deactivate and reactivate a resident with prescriptions; run generation | Nothing restarts for any of them; other residents' doses go on | DB | written |
| TC-D-01 | FR-15 | Record Given on a due dose with planned quantity | Record saved; event recorded | DB, E2E | written |
| TC-D-02 | FR-15 | Skipped and Refused without a reason; with a reason | `REASON_REQUIRED`; saved with reason | DB | written |
| TC-D-03 | FR-17 | Given with a different quantity, no reason; with a reason | `REASON_REQUIRED`; saved with `quantity_differs` | DB | written |
| TC-D-04 | FR-18 | Record 61 minutes before the time | `DOSE_NOT_YET_DUE` | DB | written |
| TC-D-05 | FR-16 | Record the same dose twice with different keys | Second gives `DOSE_ALREADY_RECORDED` with the saved record id (database part, task T-017); the screen shows the saved record (task T-020) | DB, E2E | written |
| TC-D-06 | FR-16 | Two parallel `record_dose` calls | Exactly one record; the other gets `DOSE_ALREADY_RECORDED` | INT | written |
| TC-D-07 | NFR-07 | Retry with the same key and data; same key different data | First result with `replayed: true`; `IDEMPOTENCY_CONFLICT` | DB | written |
| TC-D-08 | FR-19 | Missed dose: caregiver tries; supervisor adds a late entry just before and just after `missed_at` + the limit, including a dose whose stored `missed_at` is later than the limit counted from `scheduled_at` | Caregiver `LATE_ENTRY_NOT_ALLOWED`; supervisor saved with reason and `recorded_after_missed` up to `missed_at` + the limit; after that refused | DB | written |
| TC-D-09 | FR-20 | Correct then void a record | New rows appended; original unchanged; head moves; event state recomputed after void | DB | written |
| TC-D-10 | NFR-06 | Update or delete a `dose_records` row as superuser through SQL | `APPEND_ONLY` | DB | written |
| TC-D-11 | FR-21 | Open the record sheet | Required sentence visible | E2E | written |
| TC-D-12 | FR-20 | Record, void, then try to record again as caregiver and as supervisor | Caregiver gets `RECORD_VOIDED`; supervisor re-enters with `correct_dose_record` superseding the void; chain shows all rows | DB | written |
| TC-D-13 | FR-20 | Two supervisors open the same record; one corrects; the other voids using the old head id | Second gets `STALE_RECORD`; nothing is changed | DB, INT (the two-session part is not written) | written |
| TC-D-14 | NFR-06 | Insert a `given` record with a null quantity directly in SQL | Rejected by `dr_given_chk` | DB | written |
| TC-D-15 | FR-14 | Supervisor late entry after the Missed time but before the next tick | `missed_marked_at` stamped, `dose.missed` audited, `recorded_after_missed` true (task T-017); `was_missed` true in history (task T-028) | DB | written |
| TC-D-16 | NFR-07 | `correct_dose_record` and `void_dose_record` succeed, the response is lost, the same call is retried | The retry returns the first result with `replayed: true`, never `STALE_RECORD` or `NOT_RECORDED`; a different payload with the same key gives `IDEMPOTENCY_CONFLICT` | DB | written |
| TC-D-17 | FR-14, FR-19 | A dose turns Missed after the call began but before it is judged | A caregiver is refused; a supervisor needs a reason and the dose is stamped Missed; the late-entry limit is judged the same way | DB | written |
| TC-V-01 | FR-22 | Open Today with mixed states; record a dose | Grouped by slot; action-needed first; list refreshes | E2E | written |
| TC-V-02 | FR-23 | Open Handover with due, overdue, missed and recorded-after-missed doses, including a due dose before its scheduled time | All with recording open and `scheduled_at` in the last 24 h are listed; older items absent; a supervisor can open the record sheet from a row | DB, E2E | written |
| TC-V-03 | FR-24 | Open a resident's history with a correction and a missed dose | Chain, who, when and "was missed" shown; date filter works | E2E | written |
| TC-V-04 | NFR-05 | axe on Today, Handover, History; check states without colour | No violations; text plus icon on every state | E2E | todo |
| TC-V-05 | NFR-02 | Inspect the build for the doses feature chunk | No animation or chart library; size within budget | UT | todo |
| TC-V-06 | FR-22, FR-24 | A caregiver views a record made by another person; open the record sheet of a resident with allergy and instruction notes | Recorder's name is shown; both notes are shown as text | E2E, DB | written |
| TC-V-07 | FR-22 | Open Today at 00:30 with an unrecorded 8 PM dose from the previous day | The dose appears in the "Earlier" group | E2E | written |
| TC-V-08 | FR-22 | At 00:05 with an unrecorded 23:45 dose due; at 23:30 with a 00:15 dose whose recording is open | Both appear in Today (open for recording, whatever the date) | DB, E2E | written |
| TC-V-09 | FR-22 | Open Today and the record sheet for a kept event of a stopped prescription | The "Prescription stopped on <date>. Confirm with the supervisor before giving" notice shows on the row and the sheet | E2E | written |
| TC-V-10 | FR-22, NFR-06 | Read `v_dose_board` as each role with doses in every state, one voided, one cancelled and one of a stopped prescription | Active staff read all but cancelled; others read nothing; each row has the state by time, the notes, the stop date and the valid record only | DB | written |
| TC-N-01 | FR-26 | Enable and disable push on a device | Subscription saved and removed | MAN, DB (the DB part is written; the device part is not) | todo |
| TC-N-02 | FR-27 | A round with unrecorded doses reaches T minus 10 minutes | One reminder row per active caregiver; push arrives | DB, MAN | todo |
| TC-N-03 | FR-28 | Leave the round unrecorded to +30 min and +2 h | One overdue alert and one missed alert per supervisor | DB, MAN | todo |
| TC-N-04 | FR-29 | Inspect planned payloads and the received notification | No resident or medicine names | DB, MAN | todo |
| TC-N-05 | FR-30 | Run `plan_notifications` repeatedly | No second row for a dedupe key | DB | todo |
| TC-N-06 | FR-30 | Subscription returns 410; no subscription; transient failure | Disabled; `no_subscription`; retried up to 3 times | INT, DB | todo |
| TC-N-07 | FR-29 | Tap a notification | App opens on Today for that round | MAN | todo |
| TC-N-08 | FR-30 | Two workers call `claim_notifications` at once; crash after claiming | Each row claimed once; stale lease reclaimed after expiry; attempts counted at claim | DB, INT | todo |
| TC-N-09 | FR-28, FR-30 | Rows past `expires_at`; recipient deactivated before sending | Rows become `expired` and are never sent; inactive recipient skipped | DB | todo |
| TC-N-10 | FR-30 | Planner across midnight and after a retention purge with an old Missed dose | Key uses the dose's local date; no alert for old doses; no repeat after purge | DB | todo |
| TC-N-11 | FR-30 | Run `retention` with old and recent rows | Only finished rows older than 30 days are purged | DB | todo |
| TC-N-12 | FR-30 | Crash repeatedly after claiming the same row | After 3 attempts the row is not claimed again, even when its lease has expired | DB | todo |
| TC-S-01 | NFR-01 | Render all screens at 360 px | No overflow; targets at least 48 px | E2E | todo |
| TC-S-02 | NFR-03 | Go offline on Today and the record sheet | Banner shown; record buttons disabled | E2E | written |
| TC-S-03 | FR-16 | Trigger every error code from API_DOCUMENTATION 1.2 | A catalogue message is shown; no internal text | UT | passing |
| TC-S-04 | NFR-04 | Check times near midnight and across the UTC day | Asia/Kolkata, 12-hour | UT | passing |
| TC-S-05 | NFR-12 | Install on Android; follow iPhone steps | Installs; steps are clear | MAN | todo |
| TC-S-06 | NFR-04 | Phone clock 10 minutes wrong; call `get_server_time` at session start | A clock warning is shown | UT, E2E | written |
| TC-X-01 | AC-M10-1 | Apply the migrations and seed to the CI local stack | Demo staff, residents, slots, prescriptions loaded and marked DEMO | DB | todo |
| TC-X-02 | AC-M10-2 | Run the demo script (section 4) on a phone | Every step works | MAN, E2E | todo |
| TC-X-03 | AC-M10-3 | Run the pre-demo checklist in DEPLOYMENT | All items pass | MAN | todo |
| TC-X-04 | NFR-08 | Search the repository and build for secrets and real personal data | None | UT, MAN | todo |

## 4. Demo script (about 10 minutes, including waiting for Missed)

**Setup (before the demo, as admin, with synthetic data; do it in this order):**

1. Set short thresholds in settings: Overdue after 2 minutes, Missed after 4 minutes. (Events that have not started are updated in place.)
2. Create a fresh demo slot a few minutes ahead, for example **4 minutes from now** (a new slot time for every rehearsal, so no earlier event or notification key is reused). Overdue and Missed count from the slot time: with 2 and 4 minutes, Missed arrives about 4 minutes after the slot time, so roughly 8 to 9 minutes after setup, plus up to a minute of job delay. The reminder window (10 minutes before) is already open, so the reminder arrives within a minute of creating the prescriptions.
3. As supervisor, create **two** prescriptions on the demo slot for two synthetic residents (so there are two events before the live step). Finish steps 1 to 3 before the slot time.
4. Check the demo staff phones are signed in and notifications are enabled.

**Script:**

1. As the **supervisor**, show the resident list and add a **third** prescription on the demo slot (events are generated at once).
2. On the **caregiver** phone the reminder arrives; open Today from it.
3. When the round is due, record the first dose as **Given** and the second as **Refused** with a reason; show that a second tap cannot create a second record. Leave the third unrecorded.
4. The third dose becomes **Overdue** after 2 minutes and **Missed** after 4; the supervisor phone gets the overdue and missed alerts. Say that the real defaults are 30 minutes and 2 hours.
5. Open **Handover** (as supervisor); show the Missed dose; record a **late entry** with a reason.
6. Open the first resident's history, **correct** the Given dose (for example the quantity, with a reason) and show the correction chain beside the original entry.
7. Close with the safety boundary: the app records what staff report and cannot prove a medicine was swallowed.

**After the demo:** restore the defaults (30 and 120 minutes). Started events keep their stored times and a stamped Missed stays Missed.
