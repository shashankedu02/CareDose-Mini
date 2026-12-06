# Development log

Newest entry first. Add an entry at the end of each working session or finished task: what changed, checks run (with real results), decisions, open points. Keep entries short. Do not paste secrets or real personal data.

Entry format:

```
## 2026-12-04 (landing page and front-end polish)

- Branch `feat/landing-and-polish`, from `origin/main` (`7d96376`).
- Changed: `FRONTEND_AUDIT.md`; public page at "/" with motion (D-087); tab icons, header, skeletons, empty states, Notifications card, cards and headings. No database change, no new dependency.
- Checks: lint, typecheck, unit tests, build and browser tests against a pretend server. Not seen on a real phone.
- Audit points left open: 11 (record sheet layout), 17 (header height), 19 stays as intended (no motion on app screens), 20 (settings grouping).

## 2026-12-04 (demo day pack, documents only)

- Branch `docs/demo-day-pack`, from `feat/design-pass` (`36f41da`).
- Changed: `SLIDES_OUTLINE.md`, `JUDGE_QA.md`, `KNOWN_LIMITATIONS.md`; tracker notes synced with the git log; D-085, D-086.
- Open: README still says the application code has not started; CI results of pull requests #15 to #22 are not recorded.

## 2026-12-04 (design pass)

- Branch `feat/design-pass`, stacked on `feat/function-origin-limit`.
- Changed: looks only, with Tailwind: shared button, field and card styles, a centred column (480 px, 720 px from the desktop breakpoint), header with app name, role and Sign out, coloured status chips that keep their word and icon. Tap targets stay at 48 px or more (NFR-01). No new dependency, logic, route or database change.
- Checks: lint, typecheck, 451 unit tests, build, 39 / 39 browser tests; no test changed. Seen in screenshots of mocked runs (360 px, and one desktop width); not on a real phone.

## 2026-12-04 (admin-create-staff origins)

- Branch `feat/function-origin-limit`, stacked on `feat/demo-seed`.
- Changed: `corsHeaders` in `handler.ts`, used by `index.ts`; one test; D-084.
- `index.ts` is still not type-checked here and has never run. Redeploy the function.

## 2026-12-04 (demo data and demo script, not run anywhere)

- Branch `feat/demo-seed`, from `origin/main` (`0b800ed`).
- Changed: `supabase/demo/demo_seed.sql` (not a migration, not in CI), `docs/DEMO_SCRIPT.md`, D-083.
- **The seed has never been run against any database.** It was checked only by reading it against the migrations.
- Not done as asked: it does not remove its own earlier rows, because dose records are append-only (D-083).

## YYYY-MM-DD (task IDs)
- Changed: ...
- Checks: lint ✓/✗, typecheck ✓/✗, test ✓/✗, db:test ✓/✗, e2e ✓/✗/not run
- Decisions: D-0xx or none
- Open: ...
```

## 2026-12-05 (T-023, subscriptions only, awaiting CI)

- Branch `feat/t-023-push-subscriptions`, stacked on `feat/t-030-staff-admin`.
- Changed: migration `20261205120000_push_subscriptions.sql`; test `m08_01_push_subscriptions` (24); `m02_01` expects fourteen relations (+6), `m02_02` gains the new table's writes (+20, from the catalogue), `m02_03` lists; D-082. No app code.
- Expected CI: `Files=24, Tests=1036`. **The SQL has never run.**
- Not built: the notification log, planner, claim and complete, service-only functions, sending, keys, Edge Function, service worker handlers, SC-08.

## 2026-12-05 (T-030: staff accounts, awaiting CI)

- Branch `feat/t-030-staff-admin`, stacked on `feat/t-031-settings-round-times`.
- Changed: migration `20261205110000_staff_functions.sql`; test `m02_10_staff` (30); `m02_03` lists, and its service-role check now allows exactly `create_staff_profile`; Edge Function `admin-create-staff` (`handler.ts`, `index.ts`); SC-09 `StaffScreen`; the forced password change; D-081.
- Existing tests changed, not weakened: the profile read now also asks `must_change_password`; one auth test counts own-profile reads only, because the Staff screen reads the whole list.
- Expected CI: `Files=23, Tests=986`.
- Checks: lint, typecheck, unit tests (450), build passed; browser tests 39/39 at 360 px, mocked network. **No SQL has run. The Edge Function has never run and is not deployed**; only its steps are tested, with a pretend gateway. `index.ts` is not type-checked here (no Deno).

## 2026-12-05 (T-031: settings and round times, awaiting CI)

- Branch `feat/t-031-settings-round-times`, stacked on `feat/handover-missed-mark`.
- Changed: migration `20261205100000_settings_and_round_times.sql` (`update_settings`, `create_round_slot`, `update_round_slot`, `m05_update_thresholds`; D-066 in `m05_cancel_events`; no new dose on the day of a move, two columns on `round_slots`); tests `m02_09_settings_slots` (34), `m05_05_slot_settings_effects` (22), `m02_03` lists; race script `tc_e_06_slot_move.sh`; SC-10 in `features/admin`; D-080.
- Expected CI: `Files=22, Tests=956`.
- Checks: lint, typecheck, unit tests (422), build passed; browser tests 38/38 at 360 px, mocked network. **No SQL has run**; the race script has never run.
- Found: the generator could add a dose on the day a time was moved (fixed, D-080).

## 2026-12-05 (`v_handover` with the Missed mark, awaiting CI)

- Branch `feat/handover-missed-mark`, from `feat/t-029-correction-ui` (`895cdeb`).
- Changed: migration `20261205090000_v_handover.sql`; test `m07_02_handover` (12); `m02_01` expects thirteen relations (+6); D-079. No app code: the screen already goes by the Missed mark.
- Expected CI: `Files=20, Tests=900`. **The SQL has never run.**

## 2026-12-04 (T-029: supervisor correction screens, written against mocks)

- Branch `feat/t-029-correction-ui`, stacked on `feat/t-027-corrections`. No migration.
- Changed: the correction panel and the entry list on the record sheet; entries beside corrections in the resident history, with "Open this dose" for supervisors; `chain.ts`, `useRecordChain.ts`, `useCorrection.ts`, `ChainList`, `CorrectionPanel`; `correctDoseRecord` and `voidDoseRecord`; "recorded after Missed" also by the dose's mark (Today, sheet, Handover and its query); D-078.
- Checks: lint, typecheck, unit tests (409) and build passed; browser tests 37/37 at 360 px with a mocked network, with axe on the correction and removal forms, the sheet and the history.
- Not done: never run against a real database or phone. The history's chain query (`in` on dose ids) has only met a mock; with a very long range it could make a long address.
- Open for the medical reviewer: D-077 and D-078.

## 2026-12-04 (T-027: corrections, voids and re-entry in the database, awaiting CI)

- Branch `feat/t-027-corrections`, stacked on `feat/t-038-replace-screen`.
- Changed: migration `20261204100000_dose_corrections.sql` (`correct_dose_record`, `void_dose_record`, `m05_attach_record` also for a void, view `v_dose_record_chain`); `m06_03_corrections.test.sql` (78); `m02_01` expects twelve relations; `m02_03` lists the two functions; D-077.
- Expected CI, `database` job: **`Files=19, Tests=882`** (script count 881, plus 1 in the smoke test): 798, +78, +6 in `m02_01`.
- Checks: **no SQL has run.** The plan-count script passed; the SQL was checked by reading. Apply the migration before releasing any screen that uses it.
- Not covered: two supervisors in two real sessions (TC-D-13's INT part).

## 2026-12-04 (T-038: replacement screen, written against mocks)

- Branch `feat/t-038-replace-screen`, stacked on `docs/tracker-sync-and-t-038-answers`. No migration.
- Changed: "Replace" on the prescription list; `ReplacePrescriptionScreen`; `replace.ts`, `replace-problem.ts`, `useOldDoses.ts`; `replacementSchema`; `createPrescription` takes the replaced id; `replaces_prescription_id` is read with prescriptions; D-076.
- Checks: lint, typecheck, unit tests (387) and build passed; all browser tests (36) passed at 360 px with a mocked network, with axe on the form and on the confirmation. No SQL changed.
- Not done: never run against a real project or phone. The dose query for the old prescription has only met a mock.
- Open for the medical reviewer: see D-075 and D-076.

## 2026-12-04 (tracker sync and the T-038 answers)

- Branch `docs/tracker-sync-and-t-038-answers`, from `origin/main` (`bb413a3`, pull requests #10 to #14 merged).
- Changed: tracker notes that were out of date (T-013 merged; T-018 and T-028 partly merged), `PROJECT_STATUS`, D-075. No status was moved to `done`.
- Not checked: CI results of those merges, in particular the `race` job. No tool here reads them.

## 2026-12-03 (overnight wrap-up)

- Branch `docs/overnight-wrap-up`, last in the stack. Documents only.
- Changed: the tracker (T-019 and T-020 were merged, not "not pushed"; T-028 `in_progress` with what is written and what is not; the two-session tests are written, never run; T-038 left for the owner), `PROJECT_STATUS` (next task), and `docs/archive/MORNING_REPORT.md` finalised.
- Difference from the prompt: it asked for the status "written, awaiting CI". The tracker's legend allows `todo`, `in_progress`, `blocked` and `done` only, so those tasks stay `in_progress` and the notes carry the words.
- No eligible task was left for the queue: see the report.

## 2026-12-03 (TC-E-06 and TC-E-09 two-session tests, written, never run)

- Built overnight on branch `test-db-race-tests`, stacked on `feat/t-018-concurrency`. Tests only: no migration, no app code.
- Changed: `tc_e_09_job_vs_record.sh` (the job runs while a supervisor's late entry holds the dose's row lock; it must skip it; the dose ends recorded and the Missed mark is audited once) and `tc_e_06_generator_vs_changes.sh` (the generator against a stop, against a deactivation, and a record made during a stop). Both use the harness of D-074.
- Checks: **none ran**; `bash -n` only. The `race` job is `continue-on-error`.
- Not covered: the generator against a slot edit (T-031); the job starting first and a record arriving mid-run (the job cannot be paused inside).

## 2026-12-03 (T-018: two-session test for record_dose, written, never run)

- Built overnight on branch `feat/t-018-concurrency`, stacked on `feat/t-029-history`. No migration, no app code.
- Changed: `supabase/tests/race/` (`lib.sh`, `run.sh`, `tc_d_06_two_records.sh`), a CI job `race`, D-074.
- Checks: **none ran.** Only `bash -n` (syntax) on the scripts and a read of the SQL they generate. No `psql`, no stack here. The `race` job has `continue-on-error: true` so a fault in the scripts cannot block a merge; `database` still counts `Files=18, Tests=798`.
- What the test does: session A calls `record_dose` and sleeps in its transaction, holding the dose's row lock; session B calls it with another key and waits; after A commits, exactly one record exists and B was told `DOSE_ALREADY_RECORDED`.
- Open: the first CI run may show a harness mistake (a column, a role, a wait that never ends: each wait times out after 30 seconds and says what it waited for).

## 2026-12-03 (resident history in SC-05: written, awaiting CI, against mocks)

- Built overnight on branch `feat/t-029-history`, stacked on `feat/t-028-handover`. Read-only: no migration, no database function, no SQL test.
- Changed: a History section on the resident page (`ResidentHistory`, `history.ts`, `useHistory.ts`) with a date filter and the last 7 days by default; D-073; the `doses.history` strings; unit tests (`history.test.ts`, `history.test.tsx`); one 360 px browser test with axe (`history.spec.ts`).
- Checks: lint, typecheck, unit tests (360) and build passed; the history browser test passed. **No SQL has run.** The query has only met a mock.
- Not done: the correction chain beside the original (nothing can write a correction before T-027), `v_dose_history` and `v_dose_record_chain` (D-073). Note: the tracker's T-029 is the correction and void screens, not this history; this history is the SC-05 part of tracker task T-028.

## 2026-12-03 (T-028: Handover screen, written, awaiting CI, against mocks)

- Built overnight on branch `feat/t-028-handover`, from `origin/main` (T-019 and T-020 were already merged there). Read-only: no migration, no database function, no SQL test.
- Changed: `HandoverScreen` at `/handover` (three parts and the waiting prescriptions), `handover.ts` (the window and the parts), `useHandover.ts` (the query); D-072; the `doses.handover` strings; unit tests (`handover.test.ts`, `handover.test.tsx`); one 360 px browser test with axe (`handover.spec.ts`).
- Checks: lint, typecheck, unit tests (346) and build passed; the browser test for Handover passed. **No SQL has run.** The query (a `lte`, a `gte` and an `or` with nested `and`) has only met a mock.
- Difference from the tracker: T-028 asks for the views `v_handover`, `v_dose_history`, `v_dose_record_chain`. They need a migration and T-027, so they are not built (D-072). The history part of SC-05 is T-029 in the overnight queue.
- Existing test changed, not weakened: the browser test TC-S-06 counts `get_server_time` calls and moved from Residents to Handover; Handover now reads the server time itself, so it moves to Notifications (the same fix as for Today).
- Open for the medical reviewer: the part "Recorded with a different quantity" is more than FR-23 lists (D-072).

## 2026-12-02 (T-019, T-020: written, awaiting CI, against mocks)

- Approved by the owner (D-068): the answers to the four blockers recorded in the entry below. Built on branch `feat/t-019-today-screen`.
- Changed: D-068 to D-071; migration `20261202120000_v_dose_board.sql` with `m07_01_dose_board` (17); migration `20261202121000_record_dose_clock.sql` (`record_dose` copied by script and compared: only the clock read after the lock and its two uses change) with `m06_02_record_clock` (11); T-014 marked `done`; the Today screen, the record sheet and the waiting-prescriptions section; `record_dose` in `rpc.ts`.
- Expected CI, `database` job: **`Files=18, Tests=798`, `Result: PASS`** (script count 797, plus 1 in the smoke test): 764, +6 in `m02_01` for the new view, +17, +11. `m02_02` is unchanged: a view with joins cannot be written through, and it skips such views.

  | At | Result |
  |---|---|
  | view (`fe0033b`) | `Files=17, Tests=787` |
  | tip of the branch | **`Files=18, Tests=798`** |

- Checks: lint, typecheck, unit tests and build after each step (327 unit tests at the end); browser tests 33/33 at 360 px with a mocked network (axe on Today, the sheet, a saved record and the offline sheet; 48 px targets); Prettier. **No SQL has run.** No Supabase command was run. A test for retries was broken on purpose and failed, then restored.
- Found while building: Today's layout was thrown away and rebuilt when the doses arrived, which would have flickered and lost the waiting section's state; it now keeps its place. Reading the clock while rendering was refused by lint; the sheet takes the date from its last reading. `reported_at` means when the dose happened, so a late entry asks the supervisor for the real time instead of using the tap.
- Existing tests changed, not weakened: three that count `get_server_time` calls now start on Residents, because Today reads the server time itself and added calls to the count (`auth.test.tsx` twice, `auth.spec.ts` once). A heading in Today was renamed so that Playwright's substring match on "Today" stays unique.
- **Never run against a real project or phone.** The board query (an `or` filter with quoted times, a count, `residents!inner`) has only met a mock. Apply both migrations before releasing the app.
- Not done: the handover list (T-028); correcting or voiding a record (T-027, T-029); notifications. A supervisor cannot enter a dose after a void yet.
- Open for the medical reviewer: see D-071. Also D-070: in the rare case of a wait, the stored Missed stamp can read a moment before `missed_at`.

## 2026-12-02 (T-019, T-020: stopped before any code)

- Changed (docs only, branch `feat/t-019-today-screen`, from `main` at `6d2c3c9`): T-016 and T-017 marked `done`; T-011 stays `in_progress` (no real sign-in yet; CI covers only its database function). CI being green is as reported by the owner.
- **T-019 and T-020 are not started.** Open, for the owner:
  1. **`v_dose_board` does not exist.** T-019 begins with it, and SC-02 and SC-03 read it (API_DOCUMENTATION sections 2 and 6, DATABASE_SCHEMA section 6). It needs a new migration and pgTAP (TC-A-06 and TC-A-07 for the new view, TC-V-08 database part), so the database test count would rise. The task allowed no migration change and expected `Files=16, Tests=764`.
  2. **Grouping.** The task says by resident. FR-22, AC-M07-1 and TC-V-01 say by round slot, with what needs action first.
  3. **Cancelled.** The task lists it as a status on Today. DATABASE_SCHEMA section 6 says `v_dose_board` excludes cancelled doses.
  4. **Stopped notice.** API_DOCUMENTATION section 2 puts it on rows of a stopped prescription; DATABASE_SCHEMA 5.3 and TC-V-09 speak of kept doses. Neither says what a stop with a date still ahead shows, when "stopped on" would name a future date.
- Also to settle with the above: the task names today's doses only. FR-22 and DATA_FLOW also require doses open for recording whatever their date, and the "Earlier" group of Overdue and Missed doses from the last 24 hours. Waiting prescriptions are not in the view (they have no new dose); they can be read from `prescriptions` without a database change.
- Checks: lint, typecheck, unit tests, build; Prettier on the changed documents.

## 2026-12-02 (docs: warnings and tracker after the engine and confirmation merges)

- Changed (docs only, branch `docs/post-engine-warnings`): the "nothing cancels a dose" warnings in PROJECT_STATUS and ENVIRONMENT_SETUP rewritten, with open items and the next task in PROJECT_STATUS (`608ee68`); in TASK_TRACKER, T-015, T-021 and T-022 marked `done`, T-039 added as `done` for the confirmation after reactivation (D-065), and the old warning line removed.
- **Replacement differs from stop and deactivation (D-025):** it keeps an unrecorded dose whose time has passed, **even while it is still due**, and that dose can still be recorded. It cancels only the old prescription's unrecorded doses whose time is still ahead. Stop and deactivation also cancel due ones.
- **All of this behaviour is provisional, pending real clinical review.**
- The merges of pull requests #5, #6 and #7 are seen in git. That CI is green on `main` is as reported by the owner; it was not checked here.
- Checks: Prettier on the changed documents. No code or `supabase/` file changed, and no other check was run.
- Open: the two-session tests (TC-E-06, TC-E-09) are still `todo`, although T-021 and T-022 are `done`. T-011, T-016 and T-017 are still `in_progress`, and T-019 depends on them. The notes for T-014, T-016 and T-017 still say "awaiting CI".

## 2026-12-02 (D-065, D-067: confirmation after reactivation, written, awaiting CI)

- Approved by the owner with four answers (D-067). This replaces "not built" in the entry below.
- Changed (branch `fix/d-053-no-auto-restart`): design file; migration `20261202100000_awaiting_confirmation.sql` (column, mark for residents already inactive, generator and `update_resident`, both copied by script and compared line by line); migration `20261202101000_confirm_prescription.sql`; new tests `m05_04_confirmation` (32 checks); TC-E-11 and the deactivation part of TC-E-06 in `m05_03`, the audit check in `m03_01` and the function lists in `m02_03` updated; waiting notice, list status, Confirm button, new reactivation question; the prescription list is now read again after deactivating or reactivating.
- Expected CI, `database` job:

  | At | Result |
  |---|---|
  | marking (`2071d1b`) | `Files=16, Tests=743` |
  | tip of the branch | **`Files=16, Tests=764`, `Result: PASS`** |

- Checks: lint, typecheck, unit tests and build after each step (230/230 up to step c, then 239/239, 240/240); browser tests 31/31 with a mocked network, Prettier. The 8 new app tests that needed the screens failed first. Planned database checks compared by script (763, plus 1 in the smoke test); the script now also counts `isnt_empty`. **No SQL has run.** No Supabase command was run.
- Found while writing: a test dose set 10 minutes in the past would have been dated yesterday if CI ran just after midnight; it now uses the current minute. The design's first reactivation wording said no dose would show as Overdue or Missed; it now says no new dose.
- **Not done: the handover list.** It does not exist (T-028), so nothing there shows waiting prescriptions.
- Not tested: the migration's marking of residents already inactive (it runs before any test data exists); two sessions at once (confirming while a deactivation or the generator runs).
- Deploy order: both migrations before the app, which now reads the new column; without it the prescription list cannot load.
- For the medical reviewer: a waiting prescription has no new dose, so nothing becomes Overdue or Missed for it and no one is alerted; today only the resident page shows it. A supervisor who reactivates and forgets to confirm leaves the resident with no prompts. A waiting prescription whose end or stop date passes drops out of the notice without ever restarting.
- Still open: D-066 against `m05_cancel_events` (before T-031).

## 2026-12-02 (D-053 change: recorded, not built)

- Seen in git: pull request #6 is merged into `main` (`ce67c3d`). Its CI run was not checked here.
- Changed (docs only, branch `fix/d-053-no-auto-restart`): D-064 to D-066; D-061 marked superseded; pointers added in D-059.
- **D-065 is not built, and reactivating still restarts doses.** Stopped under the task's own limit: the change needs more than the reactivation function, its callers and tests. The screen text is unchanged, because it describes what the code does now.
- What a design would need: (1) a stored mark on a prescription that waits for confirmation, set when the resident is deactivated; (2) `m05_generate_events` skips marked ones; (3) a new supervisor function that confirms one prescription under the dose-events lock, with a new audit action code, and then generates; (4) in the prescription list, the waiting state and a confirm button; the new reactivation text; tests, including TC-E-11, which now expects doses at once.
- To settle first: the names (DATABASE_SCHEMA and API_DOCUMENTATION own them); whether a prescription with a stop date still ahead also waits; whether a new or replacement prescription entered after reactivation needs no further confirmation; whether confirming creates again a cancelled dose whose time is still ahead (D-064).
- Safety point for the design and the medical reviewer: a waiting prescription has no dose, so nothing becomes Overdue or Missed and nobody is alerted. It must stay clearly visible until a supervisor confirms or stops it.
- D-059 question 2 now differs from the code (D-066). Reported, not changed; settle it before T-031.
- Checks: lint, typecheck, unit tests, build. No SQL or test changed, so CI should still show `Files=15, Tests=732`.

## 2026-12-01 (T-015: main merged in, stop screen sentence)

- Seen in git after `git fetch`: pull request #5 (engine) is merged into `main` (`47e6eec`). Its CI run was not checked here.
- Changed (branch `feat/t-015-prescription-screens`): `origin/main` merged in (`9ea2ade`). The conflicts in CHANGELOG, this log and TEST_CASES were resolved by keeping both sides; TC-P-05 stays `passing`. The stop screen now shows, on the form and on the confirmation, the owner's sentence on what a stop does to doses. This replaces the T-015 note below that the stop screen says nothing about doses; the list and add form still say nothing.
- Checks: lint and typecheck on the merged tree; with the sentence: lint, typecheck, unit tests 230/230, build, browser tests 30/30 with a mocked network, Prettier. The new assertions failed before the sentence was added. By script, the pgTAP files plan 732 checks in 15 files, and `supabase/` is the same as on `main`. **pgTAP was not run here.**

## 2026-12-01 (T-021, T-022: written, awaiting CI)

- Changed (branch `feat/t-021-engine`): `advance_dose_states` and the `tick_minute` job (state part); `m05_cancel_events` and `m05_recompute_event` as in D-059; the hooks in `update_resident`, `stop_prescription` and `create_prescription` (the three functions copied by script and compared line by line); `events_cancelled` added to the exact audit checks in `m03_01` and `m04_01`; the missing `NOT_AUTHENTICATED` test of `record_dose`; the two confirmation questions on the residents screens.
- Expected CI, `database` job:

  | At | Result |
  |---|---|
  | decision records (`50365a3`) | `Files=13, Tests=688` |
  | after the `record_dose` test (`bd3eeec`) | `Files=13, Tests=689` |
  | after T-021 (`88ccfda`) | `Files=14, Tests=706` |
  | tip of the branch | **`Files=15, Tests=732`, `Result: PASS`** |

- Checks: planned counts compared with the checks in each file by script (731, plus 1 in the smoke test). On this branch: lint, typecheck, unit tests 157/157, build, browser tests 29/29 with a mocked network, Prettier. **No SQL has run.** No Supabase command was run.
- My mistake, repaired with the owner's approval: after T-015 I did not switch back, so the three engine commits went onto `feat/t-015-prescription-screens`. That branch was renamed to `backup/t-015-mixed`, recreated at its last T-015 commit `ad05397`, and the three commits were cherry-picked onto this branch (`bd3eeec`, `88ccfda`, `8a25f24`). Nothing had been pushed. The database files here are identical to those in the backup branch. The owner may delete the backup.
- Decisions: D-062 (accepted by owner), D-063 (accepted by default).
- Review: no defect found in the two migrations on re-reading. That is not proof that they run.
- **The cancellation warning stays** in PROJECT_STATUS and ENVIRONMENT_SETUP. It may be rewritten only after CI has passed for T-022.
- Open, for a later two-session integration test: TC-E-06 (the generator running while a stop or a deactivation runs; a record committed during a stop), TC-E-09 (the job running while a record is committed), and a record racing a cancellation. The one-session parts are in pgTAP.
- Open: TC-P-09's "round time still counts as in use" (T-031). `m05_recompute_event` and the `slot_changed` cause have no test (T-027, T-031).
- Open question: `record_dose` judges a dose's state by the time its transaction began. If it waits for the row lock while the dose turns Missed, it still treats it as Overdue: a caregiver could record it, with no reason and no Missed stamp. The wait is normally far below a second. Should it read the clock after the lock, as D-059 answer 4 does for cancelling?
- For the medical reviewer: deactivating cancels due doses, and one whose time has passed does not come back on reactivation, so a mistaken deactivation removes it. A voided dose is never cancelled, so after a stop, replacement or deactivation it stays, and in a replacement the new prescription gets none for that round (T-027 makes voids possible). D-060, D-061 and D-059 questions 1 and 2 are still provisional.

## 2026-12-01 (T-015: in_progress, mocked backend only)

- Changed (branch `feat/t-015-prescription-screens`, from `main` at `69ebf6c`): prescription list in the resident screen (active first, then stopped with date and reason); add form with a review step; stop screen with a confirmation. New feature folder `src/features/prescriptions/`; the database text helpers moved to `src/shared/lib/`. No SQL, no packages.
- Checks: lint and typecheck before each commit; at the end unit tests 230/230, build, browser tests 30/30 at 360 px with a mocked network (one new test walks the list, form, review and stop with axe), Prettier check.
- Defect found in review and fixed, with two tests that failed first: the router keeps a screen when only an id in the address changes, so the stop screen could have kept the earlier prescription, and the add form the earlier resident with its idempotency key.
- Choices for the owner to check: the stop is its own screen; the quantity box is a text box and the value is sent as typed, so nothing is rounded; the resident's name is shown on the add, review and stop screens; "Stop earlier" is offered while a stop is still ahead (judged by the phone's date; the database decides). The list, form and stop screens say nothing about doses yet.
- Not done: never run against a real project or a phone; nobody has looked at the screens. The replacement screen is T-038. The round-time list is empty on a hosted project until round times are added (D-048, Q3).
- Open: these screens put "Stop prescription" on screen while nothing cancels doses yet (see the warning in PROJECT_STATUS). Do not release them before T-022.

## 2026-12-01 (delegated decisions)

- Seen in git: pull request #4 is merged into `main` (`69ebf6c`). Its CI run was not checked here.
- Changed (docs only, branch `feat/t-021-engine`): D-060 and D-061 (accepted by owner, delegated, provisional); D-052 and D-053 superseded; D-059 accepted with answers 3 and 4 applied, its questions 1 and 2 provisional; T-019, T-020, T-022 and T-038 unblocked.
- Checks: documents only.
- Open: medical reviewer on D-060, D-061 and D-059 questions 1 and 2.

## 2026-12-01 (T-016, T-017: hardening)

- Changed (branch `feat/t-016-dose-events`, from `9098b3a`): new migration `20261201233000_dose_records_no_truncate.sql` (D-058); `m06_01` gained a truncate check, TC-D-08 (4 checks) and the refusals of `record_dose` (12 checks), 26 to 43; in `m04_01` the before-and-after audit count now holds only rows tied to that test's prescriptions, so the half-hourly job cannot change it (this replaces the "run it again" note below); TC-D-08 moved from T-027 to T-017; D-059 proposed, nothing built; warnings in PROJECT_STATUS and ENVIRONMENT_SETUP.
- Expected CI, `database` job, tip of this branch: **`Files=13, Tests=688`, `Result: PASS`** (replaces 671 below). `feat/t-014-prescriptions-db` has the same `m04_01` count check as before and still expects `Files=11, Tests=571`.
- Checks: each file's planned count compared with its checks by script (687, plus 1 in the smoke test). No test removed or weakened. No TypeScript changed, so lint and typecheck were not run. **No SQL has run.** No Supabase command was run.
- Review: no new defect found in the migrations or tests. Correction to the report below: it named T-015 as what would put a risky flow on screen, but the Residents screen already has Deactivate.
- Note: the `m04_01` fix is on this branch only. `feat/t-014-prescriptions-db` does not need it, because the job arrives with T-016.
- Decisions: D-058 (accepted by owner), D-059 (proposed).
- Open: the five questions under D-059; D-052 and D-053; `record_dose` without a user in the token (`NOT_AUTHENTICATED`) has no test.

## 2026-12-01 (T-016, T-017: unattended session, final report)

**Both tasks are written, awaiting CI. No SQL has run anywhere, so all of it is unverified.**

### Built
- Branch `feat/t-016-dose-events`, from `feat/t-014-prescriptions-db` at `f1fff5d`. Nothing pushed or merged.
- T-016 (`20261201220000_dose_events.sql`): type `dose_event_state`; table `dose_events` with RLS and grants; `dose_effective_state`; `m05_generate_events`; `create_prescription` now calls it (the rest of that function was copied by script and compared line by line); `pg_cron` job `generate_events`.
- T-017 (`20261201230000_dose_records.sql`): types `record_outcome`, `record_entry_type`; append-only table `dose_records`; the foreign key from `dose_events.current_record_id`; `m05_attach_record`; `record_dose`.
- Tests: new `m05_01_dose_events` (22) and `m06_01_record_dose` (26); minimum counts raised in `m02_01` and `m02_02`; function lists updated in `m02_03`, where the security definer check now also names `dose_effective_state` as the contract has it. `ci.yml` holds no counts, so it did not change.
- Commits: `461c306` feat T-016 with tests, `9503597` docs T-016, `6bf4df8` feat T-017 with tests, then this documents commit.

### Expected in CI, `database` job
| At | Result |
|---|---|
| `feat/t-014-prescriptions-db` (`f1fff5d`) | `Files=11, Tests=571` |
| after T-016 (`461c306`) | `Files=12, Tests=619` |
| tip of `feat/t-016-dose-events` | `Files=13, Tests=671`, `Result: PASS` |

### Checks run here
- A script that counts each file's assertions against its plan (670, plus 1 in the smoke test). It reads text only; it does not parse or run SQL.
- Both migrations and both new test files read again against the documents.
- No TypeScript changed, so lint and typecheck were not run. No Supabase or `db:*` command was run.

### Defects found in my own review (fixed before commit)
- `m06_01`: a fixture used `current_date`, which D-027 forbids.
- `m06_01`: `order by outcome` would have sorted the text output, not the enum, and the check would have failed. It now orders by the reason.
- No defect was found in the two migrations on re-reading. That is not proof that they run.

### Read before using this anywhere (documented build order, D-021)
**Until T-022, nothing cancels a dose event.** Events are generated up to 48 hours ahead and stay live:
- after a **stop**, those doses are still expected, and `record_dose` accepts them, also as Given;
- after a **replacement**, the old prescription's events stay live **and the new one gets no event for those rounds** (chain rule), so for up to about 48 hours the old medicine and quantity are what would be prompted;
- after a resident is **deactivated**, the same as after a stop.

T-022 is blocked on D-052. I did not bring any cancelling forward. The request's "keeping events whose time already passed" is met only in that nothing is cancelled; the documents give the replacement cancel to T-022.

### Open (my stop rules: not mine to decide)
1. `m05_cancel_events(...)` and `m05_recompute_event(...)` have no documented parameters or results, so neither is written, although T-016 names the `m05_*` functions. Who sets them, and in which task: T-022, T-027, T-031?
2. Given the gap above: should these migrations stay off any hosted project that people use until T-022, or should cancelling on stop and replace be brought forward (and D-052 answered first)? T-015 would put "stop" on a screen.
3. `dose_records` refuses update and delete by trigger. `audit_log` also refuses `TRUNCATE`; the documents do not ask that of `dose_records`. Should it get the same trigger?
4. D-052 asks whether staff may still record the kept doses of a stopped prescription. `record_dose` follows the documented rule (state by time only), so they can. The reviewer's answer may change it.
5. TC-D-08 (caregiver refused after Missed; late entry before and after the limit) is listed under T-027, but that logic is in `record_dose` now and no test covers a refusal. Should it move into T-017? Also untested: `STALE_EVENT`, `RECORD_VOIDED`, `FORBIDDEN`, `NOT_FOUND`, and the quantity and reported-time limits. I added no tests beyond the listed cases, as asked.

### To know
- For TC-A-11 (T-037): `create_prescription` leaves two audit rows, and so does a late `record_dose` (D-056, D-057).
- No test checks that the cron job exists or runs. CI only shows that the migration that schedules it applies.
- The CI stack runs that job at :00 and :30. It commits an audit row, and one check in `m04_01` compares the whole audit log before and after the refused calls. If the job fires inside that very short moment, the check fails once; run it again.
- No two-session test: TC-D-06 is T-018, TC-E-06 is T-022 and T-031.
- Decisions: D-056 and D-057 (accepted by default; please review).

### Next steps for the owner
1. `feat/t-014-prescriptions-db` showed as up to date with `origin` here (not fetched, CI not checked). If it is not pushed, push it. Open its pull request into `main` and check that CI shows `Files=11, Tests=571`.
2. Merge it.
3. `git push -u origin feat/t-016-dose-events`, open its pull request and check for `Files=13, Tests=671`. CI runs for a pull request into `main` or a push to `main`.
4. Do not run `npm run db:push` for this branch before CI is green and you have answered question 2.

## 2026-12-01 (T-014: written, awaiting CI)

- Changed (branch `feat/t-014-prescriptions-db`, from `main` at `eea9434`): types `dose_unit` and `prescription_status`; tables `prescriptions` and `prescription_slots` with RLS and grants; `create_prescription` (with replace) and `stop_prescription`; new tests `m04_01`; catalogue minimum counts and function lists updated. No dose events, screens or packages. `ci.yml` holds no test counts, so it did not change.
- Checks: lint, typecheck, unit tests and build before each commit (see the commits). SQL read twice as text; plan counts checked by script: 570 planned plus the smoke test, so `Files=11, Tests=571`. The first `plan()` of the new file was wrong (161 for 168 checks) and the script caught it; each section was counted against its header. Reading the test again, three constructs not yet proven in CI were replaced (a `psql` `\gset`, a grant on all functions of `pg_temp`, `set_eq` run as a signed-in role). Not run: any SQL. No Supabase command was run.
- Decisions: D-054 (accepted by owner), D-055 (accepted by default).
- Open: awaiting CI. The consequences named in D-054 are for T-022. D-050 puts a free-text stop reason into the audit log. D-052 and D-053 still wait for the medical reviewer.

## 2026-12-01 (prescriptions: the owner's answers)

- Seen in git: pull request #2 is merged into `main` (`eea9434`), and the cache fix `25a09c5` is in its history. Its CI run was not checked here.
- Changed: D-048 to D-051 (accepted by owner), D-052 and D-053 (open); T-015 narrowed, T-038 added; T-019, T-020 and T-022 marked blocked; the provisional stopped notice put into DATABASE_SCHEMA, DATA_FLOW and TEST_CASES.
- Checks: documents only; see the commit.
- Decisions: D-048 to D-053.
- Open: medical reviewer on D-052 and D-053. The audit exception of D-050 means a stop reason, free text, is kept in the audit log.

## 2026-12-01 Plan: prescriptions entry (T-014, T-015)

**Status: answered on 2026-12-01 (D-048 to D-053). As first written: plan only, waiting for the owner's answers. No code, SQL or tests are written, and neither task is started. "Rec" marks a proposal, not a decision.**

### Tasks

| Task | What | Depends on | Ready? |
|---|---|---|---|
| T-014 (M04) | Migration: `prescriptions`, `prescription_slots`, `create_prescription` (with replace), `stop_prescription`; pgTAP. No event logic | T-012 (done) | yes |
| T-015 (M04) | SC-06 prescription form with replace flow; prescription list in SC-05; wording check | T-013 (`in_progress`), T-014 | no; see also question 1 |

Requirements FR-07 to FR-10. Acceptance AC-M04-1 to AC-M04-3. T-036 stands earlier in the tracker but waits for T-004 and T-005.

### What already exists

- Tables: `staff_profiles`, `app_settings`, `round_slots` (seeded on local and CI stacks only), `audit_log`, `residents`.
- Functions: the three staff helpers, `write_audit`, `create_resident`, `update_resident`, `get_server_time`.
- Messages in `en.ts` for every error code, including `PRESCRIPTION_INACTIVE` and `IDEMPOTENCY_CONFLICT`.
- Nothing for prescriptions: no types, tables or functions.

### Database (T-014; all of it is new SQL in new migrations)

- Types `dose_unit` and `prescription_status`.
- Tables as DATABASE_SCHEMA 3.5 and 3.6: quantity above 0; end date not before start date; the stop fields all empty while active and all set when stopped; unique `(idempotency_key, created_by)`.
- RLS on; revoke everything from `public`, `anon`, `authenticated`, `service_role`; grant `select` to `authenticated`; select policy for active staff (D-037).
- `create_prescription` (13 parameters, API section 3), supervisor only: take the dose-events lock; check the idempotency key before looking at the old prescription (a retry returns the first result, never `PRESCRIPTION_INACTIVE`); validate; insert the prescription and its slot links; for a replacement, stop the old one in the same transaction with `stop_effective_on` = the new start date (today or later); audit ids only.
- `stop_prescription(p_prescription_id, p_effective_on, p_reason)`, supervisor only: reason 3 to 500 characters; date today or later; a future stop may move earlier, never later; a stop made by a replacement cannot change.
- "Today" is `(now() at time zone 'Asia/Kolkata')::date`, never `current_date` and never in a table check (D-027).
- Quantity above 0, at most 999 and at most 2 decimals, checked before the insert, so `numeric(8,2)` cannot silently round a dose.
- Code holding the dose-events lock never locks a resident row (D-039). Raw database errors never reach the client.
- Comments mark where T-016 adds generation and T-022 adds the stop and replace hooks (D-021). Until then a stop or replacement touches no dose events.
- D-025 (a replacement keeps past-due doses; a pending stop keeps generating; the whole replacement chain counts against double prompts) is mainly T-016 and T-022. T-014 must store `replaces_prescription_id` and `stop_effective_on` for them. D-026 (settings rewrite unstarted events in place) does not touch M04.

### Screens (T-015)

- SC-05: a resident's prescriptions with their round times. The residents screen gets the list through the prescriptions feature's `index.ts`.
- SC-06: medicine name, strength, quantity, unit, instruction note, doctor, date on the note, start date, optional end date, round times. Zod mirrors API 3.1. Medicine text is shown as typed. Nothing is suggested, checked or calculated (FR-10).
- The idempotency key is made when the form opens and reused on retry; the button is off while saving and offline; nothing is queued; errors only through `mapRpcError`; text only in `en.ts`.
- Stop: effective date and reason, with a confirmation. Replace: a first dose date typed by the supervisor (question 1).
- Tests against a mocked backend; axe at 360 px; targets of at least 48 px.

### Test cases

| When | Cases |
|---|---|
| T-014 (pgTAP) | TC-P-01 (without events), TC-P-02 database part, TC-P-03, TC-P-07, TC-P-11; every error code, role denial and audit row; TC-A-06 and TC-A-07 re-run with the new tables and functions (function lists and minimum counts grow) |
| T-015 | TC-P-02 form part (Vitest), TC-P-05 wording check, browser tests with axe |
| Later | TC-P-01 event part (T-016); TC-P-04, TC-P-06, TC-P-08 to TC-P-10 and the stop part of TC-E-06 (T-022); audit sweep TC-A-11 (T-037) |

TC-P-09 also holds the "earlier yes, later no" stop rule, which T-014 should already test without events. The SQL is checked only by CI after the owner pushes (D-035).

### Questions for the owner

Tags: [S] medicine safety or dose behaviour, [R] roles, [X] documents conflict, [M] suggested for the medical reviewer.

**Order and scope**

1. [X][S] SC-06 must show the old prescription's recorded and open doses (T-015, D-019, DATA_FLOW 1.1), but `dose_events` arrive with T-016, records with T-017 and `v_dose_board` with T-019, and T-015 depends on none of them. Rec: build replace in the database in T-014; T-015 builds add, list and stop; the replace screen with its dose panel becomes a new task, T-038, after T-019. Other choice: build the replace screen now and say on it that doses cannot be shown.
2. Branch and order. Rec: you merge the T-013 pull request, then T-014 starts on a new branch from `main`. May T-015 start while T-013 is still `in_progress`?
3. A hosted project has no round times until T-031 (D-038), so the form cannot be used there. Rec: after the times are confirmed [M], write an owner-only step that adds the three times to the dev project (it leaves no audit row). Other choice: move `create_round_slot` and its screen earlier.

**Entering a prescription**

4. [S][M] The model can only say "this quantity, every day, at these times". Alternate-day, weekly and as-needed medicines cannot be said and would be prompted daily; a different quantity at another time needs a second prescription. Rec: confirm daily only for v1; the form says the times repeat every day and that other schedules must not be entered.
5. [S][M] Unit `other` has no field naming the unit. Rec: require the instruction note when the unit is `other`. Other choice: leave `other` off the screen.
6. [S] May an inactive resident get a new or replacement prescription? Rec: no (`VALIDATION_FAILED`); stopping stays allowed.
7. [S] The same medicine twice for one resident, including a second save after a lost reply and a reopened form (which makes a new key). Rec: no check or warning (that would be a clinical check); after an unclear failure, say to check the list.
8. [S] For a prescription that replaces nothing: is a past start date allowed? An end date already past? A start before the date on the note? Rec: past start allowed (no past doses are made); an end date before today refused, since it would never prompt; no rule against the note date.
9. [S] Round times already past today are never prompted. Rec: the form says so in one fixed sentence, calculating nothing.
10. Text rules. Does "names: 2 to 100 characters" cover medicine and doctor names? Are strength and instruction note optional, and with what limits? Trimmed or exactly as typed? Rec: medicine and doctor 2 to 100; strength (up to 100) and note (up to 500) optional, blank stored empty; trim only the ends.
11. [S] Rec: no prefilled quantity, unit, times or dates; and, because a prescription cannot be edited, a review step showing every entry to compare with the doctor's note before saving. Do you agree?
12. Round times sent. Rec: at least one; each must exist and be active; a repeated id is refused.

**Replacing**

13. [S] Must a replacement be for the same resident as the old prescription? The documents do not say. Rec: yes. The medicine may differ.
14. [X] A stopped prescription must have all stop fields, including a reason, but `create_prescription` takes no reason. Rec: the database stores the fixed text "Replaced by a new prescription". Other choice: add a reason parameter (contract change).
15. [S] A prescription with a future stop already has status `stopped`, so replacing it gives `PRESCRIPTION_INACTIVE`. A separate new prescription has no replacement link, so the no-double-prompt rule would not cover overlapping days. Rec: allow replacing it when the first dose date is on or before its stop date (the stop only moves earlier or stays). This changes a documented rule.
16. [S] May the first dose date be before the old prescription starts or after it ends? May one that has ended but is still marked active be replaced or stopped? May a stop date be after the end date? Rec: allow all; the screen shows the old start and end dates.

**Stopping**

17. [X] Moving a stop earlier overwrites who stopped it, when and why. The first reason text is then lost, because audit rows hold ids and codes only. Rec: keep the latest on the row and put the old and new dates in the audit details. Is losing the first reason acceptable?
18. [S] Which error for each refusal, and what about a repeated stop (it has no idempotency key)? Rec: `PRESCRIPTION_INACTIVE` once the stop date has arrived or when a replacement made the stop; `VALIDATION_FAILED` for a past date, or for the same or a later date on a future stop. After an unclear failure the screen reloads the list.

**Contract details**

19. [X] The key is unique only together with `created_by`, yet a different caller must get `IDEMPOTENCY_CONFLICT`. Rec: the function looks up the key alone and refuses another caller; the index stays as documented.
20. [R] Results and some errors are not documented. Rec: create returns `ok`, `prescription_id`, `replayed`; stop returns `ok`, `prescription_id`; add `NOT_AUTHENTICATED`, `FORBIDDEN` and `NOT_FOUND` to both; sign-in and role are checked before the replay check.

**Roles and wording**

21. [R] Who sees a resident's prescriptions? RLS lets all three roles read. Rec, following D-045: supervisors manage, caregivers read only, admins have no screen. Active ones first, then stopped ones marked with the stop date. Should caregivers see the stop reason? (Rec: yes.)
22. [X] The wording check and TESTING_STRATEGY forbid "prescribe", so a "Prescribed on" label would fail the test. Rec: label the field "Date on the doctor's note"; add no exception.

**Needed later, worth asking now**

23. [S][M] D-025 asks the medical reviewer to confirm the stopped notice and that staff may still record the kept doses. The wording differs: "Prescription stopped on <date>" (DATABASE_SCHEMA) and "Prescription stopped on <date>; confirm with the supervisor before giving" (DATA_FLOW). Has this been confirmed? Needed before T-019, T-020 and T-022.
24. [S] Once T-016 and T-022 exist, reactivating a resident creates doses at once for every prescription still active. Rec: T-022 changes both confirmation questions to say what happens to doses. Or should prescriptions be reviewed before a reactivation brings doses back (a rule change)?

## 2026-12-01 (records: pull request 1 merged)

- Facts, checked on GitHub by the owner and recorded as given (not checked again here):
  - Pull request #1 (`auto/while-away`: T-011 and the T-009 and T-012 marks) was merged into `main` as a normal merge commit, `2f5641c`.
  - CI run 46662243573 on `main` at `2f5641c` passed both `checks` and `database`, so `get_server_time` and its pgTAP test are verified. The T-011 and T-013 screens are still verified only against mocked responses.
  - `feat/t-013-residents` (4 commits, tip `e8ff394` before this record) is not pushed. The owner will push it and open the pull request. It holds the offline-cache fix (D-042, D-044), which is not on `main` yet.
- Changed: tracker (T-011 note), project status, D-047.
- Checks: lint and Prettier only (documents only).
- Decisions: none. D-047 records open items.
- Open:
  - Deferred by owner, needs SQL: caregivers can still read inactive residents at database level (the screens hide them).
  - Deferred by owner, needs SQL: two supervisors editing the same resident can overwrite each other.
  - Deferred by owner, needs SQL: a lost save response can create a duplicate resident.
  - Until the T-013 branch is merged, `main` has the two offline-cache gaps of D-044.

## 2026-12-01 (T-011 cache check, T-013)

- Changed (branch `feat/t-013-residents`, from `2f2520b`; nothing pushed; `main` and `auto/while-away` untouched):
  - Offline role cache (D-042): two gaps found and fixed (D-044). A profile reply arriving after sign-out stored the id and role again; a reply that broke off part way counted as no reply. Both new tests failed before the fix. `25a09c5`.
  - Residents screens: list, detail with the allergy note, add, edit, deactivate and reactivate. No SQL and no new package. `d3c85c6` (screens), `f88feeb` (tests); then the docs commit that adds this entry.
- The cache fix is only on this branch. Pull request 1 (`auto/while-away`) does not have it.
- Checks: lint ✓, typecheck ✓, test ✓ (157/157), build ✓, e2e ✓ (29/29), Prettier ✓, db:test not run (no SQL changed). One gate failed once: at 360 px a long unbroken name widened the detail page, because the page title did not wrap; fixed on the first attempt.
- Decisions: D-044; D-045 (the owner's three answers: supervisors manage and caregivers read, confirm with reactivate, only supervisors show inactive); D-046.
- Open: two supervisors can still overwrite each other when they change the same field (D-039, D-046). Hiding inactive residents from caregivers is done by the screens; row level security allows the read. The deactivation question must change with T-022. The build still warns about a file over 500 kB.
- Unverified: the screens against a real Supabase project (queries, function calls, row level security from the app); phones and the installed app; the look of the screens by eye; the two cache fixes outside tests.

## 2026-12-01 (T-011, final report for the unattended session)

- CI result: run 46653432576 (commit `1d4ac50`) passed both jobs on the first check. No annotations. Read from step results; the test output was not read. T-009 and T-012 marked done.
- Changed (branch `auto/while-away`, nothing pushed, `main` untouched): four sign-in packages; `get_server_time` migration and pgTAP tests; Supabase client in `src/shared/supabase/`; real sign-in, session, sign-out, role guard, "Account deactivated" and "Could not load your account" screens; admins go from `/today` to Staff; the `caredose.stubRole` stub is deleted (`stub-auth.ts`, `StubAuthProvider.tsx`). It had no test files of its own; the tests that set the stub now use a mocked backend.
- Commits, oldest first: `c1d1424` docs: mark T-009 and T-012 done after green CI; `2c7d641` build: add Supabase and form packages; `fb91567` feat(db): add get_server_time; `b29e5b2` feat(auth): sign in with Supabase and delete the role stub; `74b1a95` feat(auth): admins start on the Staff screen; `bb76860` test(auth): cover sign-in, account screens and the clock warning; then the docs commit that adds this entry.
- Changed tests: the admin-on-`/today` "Not allowed" case became "lands on Staff" (D-043); the keyboard test now expects Sign out first; the 48 px check now includes buttons; "calls no other server" now also allows the backend address; the offline tests sign in through the mocked backend; `m02_03` lists the new function.
- Checks: lint ✓, typecheck ✓, test ✓ (100/100), build ✓, e2e ✓ (25/25), Prettier ✓, db:test not run (needs CI). Gates passed before every commit (e2e before the commits that changed screens or browser tests). One gate failed once: a new browser test, because a test helper overwrote `role: null`; fixed on the first attempt. pgTAP plan counts checked by script: 350, plus the trivial test.
- Decisions: D-040 to D-043, all accepted by default.
- Stop reasons: none. No stop rule was triggered. No Supabase or `db:*` command, no push, no hosted access.
- Open (owner to decide):
  - The remembered role for an offline start (D-042) is the choice to look at first. It keeps the offline start that T-010 had; without it the app cannot know which screens to show offline.
  - A deactivated account and an account with no staff profile look the same. Separate screens would need a new database rule.
  - The wording of the new sign-in and account messages is new.
  - The DEMO DATA banner still does not read `app_settings.is_demo`; no task names this. The forced password change is T-030.
  - A hosted project still has no documented way to add caregiver or supervisor accounts before T-030 (D-038).
  - The build now warns that one JavaScript file is over 500 kB (about 183 KiB gzipped for the whole app). `npm audit` reports 4 moderate findings.
- Unverified: the new SQL and its test; any real Supabase sign-in, including the seeded demo accounts; that the mocked replies match the real service (sign-in reply, error code, empty profile for a deactivated person); an offline start after the sign-in token has expired; the profile re-check on reconnect; phones and the installed app.

## 2026-12-01 (T-009, T-012 done)

- Changed: tracker, TC-R-02 (passing) and project status. Work from here on is on branch `auto/while-away`.
- Checks: CI run 46653432576 (commit `1d4ac50`): `checks` passed, `database` passed (`supabase start`, the second seed run, `supabase test db`). Read from step results through the public API; there were no annotations and the test output was not read.
- Decisions: none.
- Open: TC-R-01 (screen part) and TC-R-03 (form message) wait for T-013. Nothing has been applied to a hosted project.

## 2026-12-01 (T-009, T-012: written, awaiting CI)

- Changed: settings-row migration; `supabase/seed.sql` (three demo staff, three round times; local and CI only) with a CI step that runs it a second time; `residents` migration with `create_resident` and `update_resident` (no event logic; T-022 hook marked in the code); new tests `m02_06`, `m02_07`, `m03_01`; minimum counts raised in the catalogue tests; function list extended with the two new functions. The foundation migration was not edited, and no problem was found in it for these tasks.
- Checks: lint ✓, typecheck ✓, test ✓ (66/66), build ✓ on this PC. SQL reviewed as text twice; plan counts checked by script (337 checks, plus the trivial test). Not run: any SQL, the seed, the changed workflow. No Supabase command was run.
- Decisions: D-038, D-039.
- Open: awaiting CI. A hosted project gets no staff or round times from the repository (D-038). `create_resident` has no idempotency key and `update_resident` no stale-screen check (D-039).

## 2026-12-01 (T-007, T-008: first CI run green)

- Changed: marked T-007 and T-008 done; recorded the proven part of T-004; TC-A-03 and TC-A-06 marked passing. TC-A-07 stays `written`, because functions it names do not exist yet. Documents only.
- Checks: CI run 46651293535 on commit `2baf697`: `checks` ✓ (`npm ci`, lint, typecheck, test, build) and `database` ✓ (`supabase start`, `supabase test db`, `supabase stop`). Read from the public API as step results; logs, test counts and warnings were not read. e2e not run (not in CI). Local checks not rerun (no code changed).
- Decisions: none.
- Open: confirm in the `database` log that all test files ran (6 files and 247 tests expected: 246 plus the trivial one). Nothing has been applied to or tested on a hosted project.

## 2026-12-01 (review fixes, D-035 to D-037, CI: written, not yet run)

- Changed: recorded D-035 to D-037. Migration, edited in place because it has not been applied anywhere: `slot_time` and name checks, and every privilege on its objects revoked from `service_role`. Tests: relations, sequences and write attempts now come from the catalogue; `MAINTAIN` and exact refusal messages checked; saved values checked after updates; new rule tests (246 planned checks). Added `.github/workflows/ci.yml` (`checks` and `database` jobs); `db:test` no longer uses `--remote`.
- Checks: lint ✓, typecheck ✓, test ✓ (66/66), build ✓ on this PC. SQL reviewed as text twice, plan counts and wrappers checked by script. Not run: any SQL, `supabase start`, `supabase test db`, the workflow. No Supabase command was run.
- Decisions: D-035, D-036, D-037; D-028, D-032, D-033 and D-034 amended.
- Open: the first CI run verifies T-007 and T-008 (owner pushes). Names of the two new service-only functions are proposals. `push_subscriptions.last_success_at` has no writer under D-037 (decide in T-023). Playwright is not in CI.

## 2026-12-01 (T-008: written, not yet run)

- Changed: five pgTAP files in `supabase/tests/database/`: access (31), client writes (108), functions (33), append-only (5), constraints (30). TC-A-03, TC-A-06 and TC-A-07 marked written; TC-A-07 covers only what exists now.
- Checks: reviewed as text; a script confirmed each plan count and the `begin;` and `rollback;` wrappers. Not run: db:test.
- Decisions: D-034.
- Open: whether the tests run without Docker (D-033); whether CLI 3 finds files in the subfolder. Three files call `write_audit`, which advances the `audit_log` id sequence even though the rows are rolled back, so ids on the dev project will have gaps.

## 2026-12-01 (T-007: written, not yet run)

- Changed: `supabase/migrations/20261201123136_foundation.sql` (`user_role`, four tables, helpers, `write_audit`, append-only triggers, grants, RLS, `v_staff_names`).
- Checks: reviewed as text twice, plus a text-only script (object order, references, RLS, search paths). No SQL parser or database was used. db:test not run. No Supabase command was run.
- Decisions: D-034.
- Open: apply to the dev project (owner) and run the tests.

## 2026-12-01 (agent rules)

- Changed: `CLAUDE.md` and `/verify` now use `npm run db:test`; added the stop-and-ask and owner-only linking rules; `.claude/settings.json` gained deny rules (Bash and PowerShell) for `db push`, `link`, `login`, `db reset`, `db remote commit`, `functions deploy`, `secrets set` and `projects delete`, allows `npm run db:test`, and no longer allows the old local-stack commands.
- Blocked attempt, 2026-12-01: while checking whether the CLI needs Docker, a command that included `db push --dry-run` against a dummy local address was attempted, against the instruction not to run `db push`. The session's permission check blocked it and it did not run. The new rules are meant to prevent this: that attempt called the CLI through a shell variable, which the `supabase db push` prefix rules would miss, so the wildcard rule `*db push*` covers it.
- Limits: the rules match command text and are a guard, not a security boundary; another spelling, a script file or a changed npm script could get past them. The wildcard rules also block harmless commands that contain those words. They apply when the agent is started in this repository. They have not been tested in a live session. The `CLAUDE.md` stop-and-ask rule applies whatever the command's spelling.
- Allow rules cannot check for a linked project. Agents are denied `login` and `link`, and the CLI refuses `--remote` when nothing is linked. No project is linked yet.
- Checks: lint ✓, typecheck ✓, test ✓ (66/66), build ✓, `settings.json` parses ✓, db:test not run (no linked project).
- Decisions: none new.

## 2026-12-01 (T-004, partial)

- Changed: added the `supabase` CLI 3.4.0 dev dependency; ran `supabase init` and converted to `config.toml` (default ports, sign-up off); one pgTAP file; `db:push`, `db:test`, `db:types` with `--remote`; setup, deployment and other documents rewritten for hosted projects. No `start`, `login` or `link` was run and no hosted project was touched.
- Checks: lint ✓, typecheck ✓, test ✓ (66/66), build ✓, `npx supabase --version` ✓ (3.4.0), db:test not run (no linked project). e2e not run (no screen changed).
- Incident: while checking whether the CLI needs Docker, a command that included `db push --dry-run` against a dummy local address was attempted, against the instruction not to run `db push`. The permission check blocked it, so it did not run.
- Decisions: D-033.
- Open: create and link the dev project; find out whether `db:test` needs Docker; `CLAUDE.md` section 7 and `.claude/commands/verify.md` still say `supabase test db` (owner to update); check that the deny rules in `.claude/settings.json` cover `npx supabase ...` and `npm run db:push` (they name only bare `supabase` commands).

## 2026-12-01 (tracker tidy, D-032)

- Changed: T-010 marked done for what passed; the real `get_server_time` call and the TC-S-06 browser test moved to T-011, with stub removal and the admin start screen. Added D-032.
- Checks: documents only.
- Decisions: D-032.
- Open: no earlier task creates the `get_server_time` database function, so T-011 now includes it.

## 2026-12-01 (T-001, T-010, offline fallback)

- Offline fix: `sw.ts` now answers screen addresses with the cached `index.html` (`workbox-routing`; addresses ending in a file name are excluded). This closes the offline `/today` problem noted under T-005. The new tests were run first without the fix: 4 of 6 failed with `ERR_INTERNET_DISCONNECTED`.
- Checks (after the fix): lint ✓, typecheck ✓, test ✓ (66/66), build ✓, check ✓, e2e ✓ (15/15; 45/45 over three repeats), Prettier check ✓, db:test not run (T-004). Offline behaviour was tested in headless Chromium only, not on a phone.
- Changed: ticked T-001. App shell: router, providers, layout, role-aware navigation, "Not allowed", sign-in placeholder and "Page not found", offline and DEMO DATA banners, `mapRpcError` with all 18 codes, `formatTime`, clock warning, and a wording check on `en.ts`. Stub sign-in; no Supabase code. Added `react-router`, `@tanstack/react-query` and `lucide-react` (all listed in DEPENDENCIES).
- Checks (shell commit): lint ✓, typecheck ✓, test ✓ (66/66), build ✓, e2e ✓ (9/9: axe, 360 px, link targets of 48 px, keyboard order, offline banner, no outside requests), Prettier check ✓, db:test not run (T-004). TC-S-03 and TC-S-04 passing; TC-S-06 unit part only; TC-S-02 banner only (no record buttons yet).
- Decisions: D-031.
- Open: T-010 pending items (see tracker). The manifest starts at `/today`, so an admin opening the installed app sees "Not allowed" with a link to their start screen. AC-M02-2 and TC-A-02 are completed with real sign-in in T-011.

## 2026-12-01 (T-005)

- Changed: `vite-plugin-pwa` (`injectManifest`, `registerType: 'prompt'`), `src/sw.ts` (precache only), "CareDose" manifest, original ring-and-dot icons (192, 512, maskable 512) and favicon. Icons were drawn by a one-off script that is not in the repository.
- Checks: lint ✓, typecheck ✓, test ✓ (1/1), build ✓, check ✓, e2e ✓ (1/1), Prettier check ✓, db:test not run (T-004). `npm run preview` in headless Chromium: manifest and service worker served, worker activated, 9 files precached, no manifest or installability errors reported, `/` reloads offline ✓. Offline `/today` (the start URL) ✗: no navigation fallback yet. Android install not tested.
- Decisions: D-030.
- Open: test the install on Android (TC-F-02). Before the offline banner can work from the installed app, `sw.ts` needs a navigation fallback to `index.html`. The `push`, `notificationclick` and update-prompt handling come later; until then a new version activates only after all app windows close. `npm audit`: 4 moderate findings in `glob` and `minimatch` under `workbox-build`; the offered fix downgrades `vite-plugin-pwa` to 1.1.0, so it was not applied. The plugin's worker build prints an `inlineDynamicImports` deprecation warning. Pending scripts: `db:start`, `db:stop`, `db:reset`, `db:test`, `db:types`.

## 2026-12-01 (T-003)

- Changed: npm scripts from CONFIGURATION section 2; Vitest with React Testing Library (one test); Playwright on a 360 by 800 mobile Chromium viewport (one test, with an axe check) against a fresh build.
- Checks: lint ✓, typecheck ✓, test ✓ (1/1), build ✓, check ✓, e2e ✓ (1/1), Prettier check ✓, db:test not run (T-004). Chromium download ✓.
- Decisions: D-029 (`@testing-library/dom`).
- Open: pending scripts `db:start`, `db:stop`, `db:reset`, `db:test`, `db:types`.

## 2026-12-01 (T-002)

- Changed: Vite + React + TypeScript (strict) scaffold with Tailwind, ESLint and Prettier; one placeholder page and the DEMO DATA banner area. Files were written by hand (no generator).
- Checks: typecheck ✓, lint ✓, build ✓, Prettier check ✓, `.editorconfig` check ✓ (line endings, final newline, trailing space, tab indent on new files), lint rule probes ✓. db:test not run (T-004).
- Decisions: D-029.
- Open: T-001 is still marked todo in the tracker, although the repository and first commits exist; the owner can tick it.

## 2026-12-02 (second audit)

- Changed: fixed the 26 findings of the second independent audit (7 blockers). Decisions D-025 to D-028 record the owner-level choices taken by default: replacement keeps past-due events, a pending stop keeps generating, settings update stored times in place, "today" is the Asia/Kolkata date, send-push exception.
- Checks: ID and link cross-check only; nothing run against a database. The second audit also relied on reading, so migrations still need their tests.
- Open: medical reviewer to confirm the stopped-prescription notice and who may record those doses.

## 2026-12-01 (design audit fixes)

- Changed: resolved the 25 findings of the independent audit in DATABASE_SCHEMA, API_DOCUMENTATION, DATA_FLOW, REQUIREMENTS, MODULE_BREAKDOWN, TASK_TRACKER (new task T-036, reordered dependencies), TEST_CASES (new cases and a new demo procedure), SECURITY, CODING_STANDARDS, SYSTEM_ARCHITECTURE, IMPLEMENTATION_PLAN, TESTING_STRATEGY, DEPLOYMENT, TROUBLESHOOTING, FUTURE_SCOPE and CLAUDE.md.
- Checks: ID and link cross-check script only; nothing was run against a database.
- Decisions: D-017 to D-024 (owner decisions A-03, A-04, A-05, A-07, A-12 were given sensible defaults; the owner can change any of them before the affected migrations are written).
- Open: the audit's unverified items (Auth ban, push libraries, iPhone delivery, hosted extension grants, and the permission, constraint and race findings) must become tests when each migration is written.

## 2026-12-01 (documentation)

- Changed: wrote the full documentation and AI instruction set for the simplified one-loop CareDose (Mini): README, docs/ (25 files), CLAUDE.md, AGENTS.md, `.claude/` settings and commands, `.gitignore`, `.env.example`, `.editorconfig`.
- Checks: none (documentation only; no application code exists yet).
- Decisions: D-001 to D-016 recorded in DECISIONS.md. D-008 (Web Push library) remains open pending the Milestone 0 spike.
- Open: choose a licence (D-014; chosen later, D-089); confirm the wording of the medical reviewer's college name; confirm MedCypher's progress-update dates with the organisers; confirm the Viksit Bharat state round date; confirm round slot times with the medical reviewer.

## 2026-12-06 (security audit follow-ups)

- Changed: added `public/_headers` (CSP, nosniff, referrer, permissions, HSTS); local Auth password policy 10 characters with letters and digits; form and message match; tests `security-headers.test.ts` and `schemas.test.ts`; D-090.
- Checks: not run locally (no node_modules and no registry access here); lint, typecheck and Vitest are left to CI. `db:test` needs Docker and was not run.
- Decisions: D-090. Server-side enforcement of `must_change_password` was NOT done (reverses D-023, touches every fixture).
- Open: the hosted project's Auth password settings and the Supabase origin in `_headers`.
