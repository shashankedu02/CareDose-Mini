# Module breakdown

Each module has an objective, dependencies, owned data, deliverables and acceptance criteria (AC). A module is done only when all its ACs pass and its tests exist. Work is gated by **tasks**, not whole modules: a task may start when the tasks it depends on in [TASK_TRACKER.md](TASK_TRACKER.md) are done. Some ACs belong to an integration task that runs after another module exists; those are marked. Test case IDs (TC-...) are in [TEST_CASES.md](TEST_CASES.md).

Cross-module rule: a module changes another module's tables only through that module's functions listed here. In particular **only M05 writes `dose_events`**, through `m05_generate_events`, `m05_cancel_events`, `m05_attach_record` and `m05_recompute_event`; M03, M04 and M06 call these functions and never write the table.

## M01 Foundation

- **Objective:** a repeatable project skeleton and a proven push route, so every later module can be built and tested.
- **Depends on:** nothing.
- **Deliverables:** Vite + React + TypeScript project with PWA plugin; Tailwind; ESLint and Prettier; Vitest; Playwright config; Supabase CLI project (`supabase/`); a CI workflow for the database tests; npm scripts from [CONFIGURATION.md](CONFIGURATION.md); `.env.local` from `.env.example`; generated DB types script; push spike result recorded in DECISIONS D-008.
- **AC:**
  - AC-M01-1: `npm run lint`, `typecheck`, `test` run on a fresh clone and pass (TC-F-01).
  - AC-M01-2: `supabase/config.toml` is committed, and the CI database job starts a local stack, applies the migrations and passes the pgTAP tests, including the trivial one (D-035).
  - AC-M01-3: the app builds and installs as a PWA on Android Chrome (TC-F-02).
  - AC-M01-4: a test push from an Edge Function reaches an Android phone and an iPhone Home Screen app, or the fallback is chosen and recorded (TC-F-03).

## M02 Access and admin

- **Objective:** staff sign in with roles; admin manages staff, round slots and thresholds.
- **Depends on:** M01.
- **Owns:** `staff_profiles`, `app_settings`, `round_slots`, `audit_log`; helpers `current_staff_id`, `current_staff_role`, `is_active_staff` (security definer, executable by `authenticated`); `v_staff_names`; `write_audit`; `create_staff_profile`, `set_staff_active`, `complete_password_change`, `create_round_slot`, `update_round_slot`, `update_settings`; Edge Function `admin-create-staff`.
- **Covers:** FR-01 to FR-04, FR-13, FR-31, FR-32.
- **AC:**
  - AC-M02-1: sign in and sign out work; session persists after reload (TC-A-01).
  - AC-M02-2: navigation shows only role-allowed screens; direct URL to a forbidden screen shows "Not allowed" (TC-A-02).
  - AC-M02-3: RLS: an inactive or anonymous user reads nothing; every role can read every table and view it should, with no "permission denied for function" (TC-A-03, TC-A-07).
  - AC-M02-4: admin creates a staff account; the temporary password is shown once; first sign-in shows the password-change screen; if the profile step fails, the auth user is removed and a retry works; a duplicate email gives `EMAIL_EXISTS` (TC-A-04, TC-A-10).
  - AC-M02-5: admin creates and edits slots and thresholds with validation (missed > overdue, minutes at least 1); `SLOT_IN_USE` works; changes are audited (TC-A-05, TC-A-09). The effect on dose events is tested in M05 (AC-M05-6, AC-M05-7).
  - AC-M02-6: no table accepts a client insert, update or delete (TC-A-06).
  - AC-M02-7: a deactivated staff member reads and writes nothing and gets no notifications (TC-A-08).
  - AC-M02-8: every write function writes one audit row with ids only (one exception, D-050), checked by a sweep once all functions exist (TC-A-11, task T-037).

## M03 Residents

- **Objective:** supervisors maintain the list of residents.
- **Depends on:** M02.
- **Owns:** `residents`; functions `create_resident`, `update_resident`.
- **Covers:** FR-05, FR-06.
- **AC:**
  - AC-M03-1: supervisor adds and edits a resident; caregiver cannot (TC-R-01, TC-R-02).
  - AC-M03-2: validation messages appear for bad names (TC-R-03).
  - AC-M03-3: the allergy note is shown as text on the resident and record screens and is never used in logic (TC-R-05).
  - Integration (task T-022, after M05): deactivating a resident cancels future scheduled or due unrecorded events and keeps history (TC-R-04).

## M04 Prescriptions

- **Objective:** supervisors enter prescriptions from the doctor's paper note; changes are stop-and-replace with an explicit first dose date.
- **Depends on:** M02, M03.
- **Owns:** `prescriptions`, `prescription_slots`; functions `create_prescription`, `stop_prescription`.
- **Covers:** FR-07 to FR-10.
- **AC:**
  - AC-M04-1: create a prescription with times chosen from slots; validation rules hold (TC-P-01, TC-P-02).
  - AC-M04-2: "Replace" stops the old and creates the new in one transaction with a supervisor-chosen first dose date; both are visible; a retried replacement returns the first result (TC-P-03, TC-P-07).
  - AC-M04-3: no screen or function suggests, checks or alters a dose (TC-P-05, wording check).
  - Integration (task T-022, after M05): stopping cancels only scheduled or due unrecorded events from the effective date (TC-P-04); a replacement never prompts twice for the same slot and date (TC-P-06).

## M05 Dose events

- **Objective:** the system always knows which doses are expected and what state each is in, and is the only writer of `dose_events`.
- **Depends on:** M04.
- **Owns:** `dose_events`; functions `m05_generate_events`, `m05_cancel_events`, `m05_attach_record`, `m05_recompute_event`, `advance_dose_states`, `dose_effective_state`; the shared advisory lock; cron jobs `generate_events`, `tick_minute` (state part).
- **Covers:** FR-11, FR-12, FR-14, FR-13 and FR-31 (effects on events).
- **AC:**
  - AC-M05-1: generation creates the right events for 48 hours across slots, start and end dates, never in the past (TC-E-01).
  - AC-M05-2: running generation twice creates no duplicates; one live event per prescription, slot and date (TC-E-02).
  - AC-M05-3: effective state matches the formula at each boundary using the event's stored times (59 and 60 minutes early; 29, 30, 119, 120 minutes late) (TC-E-03).
  - AC-M05-4: `advance_dose_states` stamps once, audits once, locks rows and never overwrites a record made just before (TC-E-04, TC-E-09).
  - AC-M05-5: no function or client path can set Missed manually (TC-E-05).
  - AC-M05-6: a slot change applies from the next local day and leaves today's events alone, including the 07:30, 08:30 and early-recorded cases (TC-E-07).
  - AC-M05-7: a settings change rewrites the stored times of events not yet started in place, never cancelling or regenerating; started events keep their times; Missed stays Missed after thresholds are restored; a slot edit followed by a settings save keeps the slot change (TC-E-08, TC-E-10).
  - AC-M05-8: a two-session test shows the generator cannot leave live events behind a concurrent stop, deactivation (task T-022) or slot edit (task T-031) (TC-E-06). Reactivating a resident generates no events; each prescription waits for a supervisor's confirmation (TC-E-11, TC-E-12, D-065).

## M06 Recording

- **Objective:** one-tap, duplicate-proof, honest records with corrections and re-entry.
- **Depends on:** M05.
- **Owns:** `dose_records`; functions `record_dose`, `correct_dose_record`, `void_dose_record`; the record sheet screen.
- **Covers:** FR-15 to FR-21.
- **AC:**
  - AC-M06-1: Given, Skipped, Refused succeed in due and overdue states; reasons required where stated (TC-D-01 to TC-D-03).
  - AC-M06-2: blocked before the early window with `DOSE_NOT_YET_DUE` (TC-D-04).
  - AC-M06-3: a second record on the same event fails with `DOSE_ALREADY_RECORDED` and shows the saved record; two parallel calls give exactly one record (TC-D-05, TC-D-06).
  - AC-M06-4: a retry with the same key returns the first result (`replayed: true`); same key with different data, caller or target gives `IDEMPOTENCY_CONFLICT` (TC-D-07).
  - AC-M06-5: after Missed, a caregiver is refused; a supervisor can add a late entry with a reason within the limit, and a late entry made before the next tick still stamps Missed and sets `was_missed` (TC-D-08, TC-D-15).
  - AC-M06-6: correction and void append rows; the original stays; history shows the chain; update or delete on `dose_records` raises `APPEND_ONLY` (TC-D-09, TC-D-10).
  - AC-M06-7: the sheet shows the "cannot check the medicine was taken" sentence (TC-D-11).
  - AC-M06-8: record, void, then re-enter works for a supervisor through a correction superseding the void; a caregiver gets `RECORD_VOIDED` (TC-D-12).
  - AC-M06-9: two supervisors acting on the same old view: the second gets `STALE_RECORD` (TC-D-13).
  - AC-M06-10: a `given` record with no quantity is rejected by the database (TC-D-14).

## M07 Views: Today, Handover, History

- **Objective:** people see what needs doing and what happened.
- **Depends on:** M06.
- **Owns:** views `v_staff_names`, `v_dose_board`, `v_handover`, `v_dose_history`, `v_dose_record_chain`; screens SC-02, SC-05 (history part), SC-07.
- **Covers:** FR-22 to FR-24.
- **AC:**
  - AC-M07-1: Today shows today's doses grouped by slot, action-needed first, plus an "Earlier" group of overdue or missed doses from the last 24 hours; it refreshes after a record (TC-V-01, TC-V-07).
  - AC-M07-2: Handover lists due, overdue and missed unrecorded doses and recorded-after-missed doses from the last 24 hours; older items are absent; a supervisor can open the record sheet from a row (TC-V-02).
  - AC-M07-3: history shows outcome, who, when, corrections and a "was missed" marker, filtered by date (TC-V-03).
  - AC-M07-4: states always show text plus icon; axe passes on all three screens (TC-V-04).
  - AC-M07-5: the round list keeps animation and chart libraries out of its bundle (TC-V-05).
  - AC-M07-6: a caregiver sees the recorder's name on another person's record; the record sheet shows the allergy note and instruction note (TC-V-06).

## M08 Notifications

- **Objective:** the right person is told at the right time, once, without names on the lock screen.
- **Depends on:** M05, and the M01 push spike.
- **Owns:** `push_subscriptions`, `notification_log`; functions `save_push_subscription`, `remove_push_subscription`, `plan_notifications`, `claim_notifications`, `complete_notification`, `dispatch_notifications`, `list_push_subscriptions`, `disable_push_subscription`; Edge Function `send-push`; service worker handlers; SC-08; cron jobs `retry_push`, `retention`.
- **Covers:** FR-26 to FR-30.
- **AC:**
  - AC-M08-1: a staff member can enable and disable push on their device (TC-N-01).
  - AC-M08-2: a caregiver gets one reminder per round 10 minutes before the time (TC-N-02).
  - AC-M08-3: supervisors get one overdue alert and one missed alert per round (TC-N-03).
  - AC-M08-4: payloads contain no resident or medicine names (TC-N-04).
  - AC-M08-5: rerunning the planner never creates a second row for the same dedupe key, across midnight and after a retention purge; old doses never alert again (TC-N-05, TC-N-10).
  - AC-M08-6: a dead subscription is disabled; no subscription gives `no_subscription`; failures retry up to 3 times (TC-N-06).
  - AC-M08-7: tapping a notification opens Today for that round's date and time (TC-N-07).
  - AC-M08-8: two workers claiming at once never send the same row twice; stale leases are reclaimed; expired rows are never sent; inactive recipients are skipped (TC-N-08, TC-N-09).
  - AC-M08-9: the retention job purges only old finished rows (TC-N-11).

## M09 App shell

- **Objective:** a consistent, accessible, installable phone experience.
- **Depends on:** M02 (can start in parallel after M01).
- **Owns:** layout, navigation, offline banner, DEMO DATA banner, update prompt, install help, `mapRpcError`, message catalogue `src/shared/i18n/en.ts`, Asia/Kolkata formatter.
- **Covers:** NFR-01 to NFR-05, NFR-10, NFR-12.
- **AC:**
  - AC-M09-1: at 360 px width nothing overflows; touch targets are at least 48 px (TC-S-01).
  - AC-M09-2: offline shows the banner and disables record actions (TC-S-02).
  - AC-M09-3: every error code in API_DOCUMENTATION 1.2 has a user message; internal error text never shows (TC-S-03).
  - AC-M09-4: all times show in Asia/Kolkata, 12-hour (TC-S-04).
  - AC-M09-5: install works on Android; iPhone Home Screen steps are shown (TC-S-05).
  - AC-M09-6: `get_server_time` is called at session start and a wrong phone clock shows a warning (TC-S-06). The warning component is built in T-010; the real call and the browser test are in T-011.

## M10 Demo data and deployment

- **Objective:** a reliable demo on 17 Dec and a deployed state-round build.
- **Depends on:** M02 to M09.
- **Owns:** `supabase/seed.sql` (synthetic), deployment configuration, demo script.
- **AC:**
  - AC-M10-0: the demo procedure in TEST_CASES section 4 works: short thresholds are set first, a fresh future demo slot is created, Overdue and Missed appear within minutes, and the defaults are restored without changing started events.
  - AC-M10-1: applying the migrations and seed to a fresh local stack in CI loads 6 to 8 synthetic residents, a few staff of each role, slots and prescriptions, all marked DEMO (TC-X-01).
  - AC-M10-2: the demo script in TEST_CASES section 4 runs end to end on a phone (TC-X-02).
  - AC-M10-3: the hosted app and database are live on free plans; the pre-demo checklist in DEPLOYMENT.md passes (TC-X-03).
  - AC-M10-4: no real personal data and no secrets exist in the repository (TC-X-04).

## Dependency map

```
M01 -> M02 -> M03 -> M04 -> M05 -> M06 -> M07   (module order; real gates are the task dependencies)
              M05 -> M08  (and the M01 push spike)
M03, M04 core first; their event hooks (cancel, generate) are integration task T-022 after M05
M01 -> M09 (parallel with M02)
M02..M09 -> M10
```
