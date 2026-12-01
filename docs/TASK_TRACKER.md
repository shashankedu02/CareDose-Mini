# Task tracker

Status values: `todo`, `in_progress`, `blocked`, `done`. A task is `done` only when its checks pass and documents are updated (IMPLEMENTATION_PLAN section 5). Work the first `todo` task whose dependencies are all `done`. Update this file in the same change as the work. Dependencies here are the only gates; a module is done when all its tasks are done.

| ID | Module | Task | Depends on | Status | Done on |
|---|---|---|---|---|---|
| T-001 | M01 | Copy docs to a no-space path, `git init`, set Git identity, first commit by the owner | none | done | 2026-12-01 |
| T-002 | M01 | Vite + React + TypeScript project, Tailwind, ESLint, Prettier, `.editorconfig` check | T-001 | done | 2026-12-01 |
| T-003 | M01 | npm scripts from CONFIGURATION; Vitest, Playwright configs with one trivial test each | T-002 | done | 2026-12-01 |
| T-004 | M01 | `supabase init`, `config.toml`, `db:*` scripts, trivial pgTAP test passes in CI, hosted dev project linked for the app | T-001 | in_progress | |
| T-005 | M01 | PWA plugin, manifest, icons, `src/sw.ts` skeleton; installs on Android | T-002 | in_progress | |
| T-036 | M01 | HTTPS reach for real phones: a Cloudflare Pages preview deploy of the app plus the hosted free Supabase dev project (D-032) | T-004, T-005 | todo | |
| T-006 | M01 | Web Push spike in an Edge Function on Android and iPhone; record D-008 | T-004, T-005, T-036 | todo | |
| T-007 | M02 | Migration: enums, `app_settings`, `round_slots`, `staff_profiles`, `audit_log`, security-definer helpers with `EXECUTE` to `authenticated`, `v_staff_names`, `write_audit`, triggers, grants, RLS | T-004 | done | 2026-12-01 |
| T-008 | M02 | pgTAP: RLS per role including reads of every table and view that exists so far, executable-function lists per role, anon and inactive denied, client writes denied, append-only (TC-A-03, TC-A-06, TC-A-07). Every later migration task re-runs TC-A-06 and TC-A-07 for the tables, views and functions it adds | T-007 | done | 2026-12-01 |
| T-009 | M02 | Seed: three demo staff (one per role), default settings, three slots | T-007 | done | 2026-12-01 |
| T-010 | M09 | Shell: router, providers, layout, role-aware navigation, "Not allowed", offline banner, DEMO banner, `mapRpcError`, `en.ts`, time formatter, clock-warning component with an injectable server time (TC-S-06 unit part) | T-003 | done | 2026-12-01 |
| T-011 | M02 | Sign-in, session, sign-out, role guard (TC-A-01, TC-A-02); the real `get_server_time` call passed to `Providers`, adding the database function if no earlier migration has (TC-S-06 browser test); delete the `caredose.stubRole` stub (`stub-auth.ts`, `StubAuthProvider`) before any real data is connected; admins start on the Staff screen, not "Not allowed" | T-009, T-010 | in_progress | |
| T-012 | M03 | Migration and functions: `residents`, `create_resident`, `update_resident` (no event logic yet) + pgTAP (TC-R-01 to TC-R-03) | T-008 | done | 2026-12-01 |
| T-013 | M03 | Residents screens SC-04 and detail shell of SC-05 with allergy note text (TC-R-05) | T-011, T-012 | in_progress | |
| T-014 | M04 | Migration and functions: `prescriptions` (with idempotency key and request hash), `prescription_slots`, `create_prescription` (replace with first dose date), `stop_prescription` with effective date (no event logic yet) + pgTAP (TC-P-01 to TC-P-03, TC-P-07, TC-P-11) | T-012 | in_progress | |
| T-015 | M04 | Prescription form SC-06 for adding, and the prescription list with stop in SC-05; wording check (TC-P-05). The replacement screen is T-038 (D-051) | T-013, T-014 | todo | |
| T-016 | M05 | Migration: `dose_events` with `local_date` and stored times, `dose_effective_state`, `m05_*` functions, advisory lock, generation, cron `generate_events`; hook generation into `create_prescription` + pgTAP (TC-E-01 to TC-E-03) | T-014 | todo | |
| T-017 | M06 | Migration: `dose_records`, `record_dose` with lock, idempotency and request hash, chain rules, Missed stamping through `m05_attach_record` + pgTAP (TC-D-01 to TC-D-04, TC-D-05 database part, TC-D-07, TC-D-10, TC-D-14, TC-D-15 except `was_missed`) | T-016 | todo | |
| T-018 | M06 | Concurrency integration test (TC-D-06) | T-017 | todo | |
| T-019 | M07 | View `v_dose_board`; Today screen SC-02 with the "Earlier" group, rows open for recording whatever their date, stopped-prescription notice; names via `v_staff_names` (TC-V-07, TC-V-08, TC-V-09 list part) | T-007, T-011, T-016, T-017 | blocked | |
| T-020 | M06 | Record sheet SC-03 with required sentence, allergy and instruction notes, stopped notice, idempotency key, disabled while pending, "already recorded" display (TC-D-11, TC-D-05 screen part, TC-V-01, TC-V-06, TC-V-09 sheet part) | T-017, T-019 | blocked | |
| T-021 | M05 | `advance_dose_states` with row locks, cron `tick_minute` (state part), audit rows (TC-E-04, TC-E-05, TC-E-09) | T-017 | todo | |
| T-022 | M05 | Integration: event hooks for resident deactivation and reactivation, prescription stop and replace (cancel rules, chain no-double-prompt, pending stop) and the generator-versus-stop and deactivate race tests (TC-R-04, TC-P-04, TC-P-06, TC-P-08 to TC-P-10, TC-E-06 stop and deactivate part, TC-E-11) | T-012, T-014, T-016, T-017 | blocked | |
| T-023 | M08 | Migration: `push_subscriptions`, `notification_log`, `save/remove_push_subscription`, `plan_notifications` with bounded windows, `claim_notifications`, `complete_notification`, service-only `list_push_subscriptions` and `disable_push_subscription` (D-037) + pgTAP (TC-N-04, TC-N-05, TC-N-08 to TC-N-10, TC-N-12) | T-021 | todo | |
| T-024 | M08 | Edge Function `send-push`, `dispatch_notifications`, cron `retry_push` and `retention`, dead-subscription handling (TC-N-06, TC-N-11) | T-006, T-023 | todo | |
| T-025 | M08 | Service worker push handlers, SC-08 enable and disable, tap-through with date and slot (TC-N-01, TC-N-07) | T-005, T-024 | todo | |
| T-026 | M08 | Real-phone test of reminder, overdue, missed alerts (TC-N-02, TC-N-03) | T-025, T-036 | todo | |
| T-027 | M06 | `correct_dose_record`, `void_dose_record`, expected-head check, re-entry after a void, late entry rules + pgTAP (TC-D-08, TC-D-09, TC-D-12, TC-D-13, TC-D-16) | T-017 | todo | |
| T-028 | M07 | Views `v_handover`, `v_dose_history`, `v_dose_record_chain`; Handover SC-07 and history in SC-05 (TC-V-02, TC-V-03, TC-D-15 `was_missed` part) | T-019, T-027 | todo | |
| T-029 | M07 | Correction, void and re-entry UI for supervisors; chain display; open the record sheet from Handover | T-020, T-027, T-028 | todo | |
| T-030 | M02 | `admin-create-staff` (with compensation; checks the caller with the caller's own login, D-037), `create_staff_profile`, `set_staff_active`, `complete_password_change`, staff screen SC-09 (TC-A-04, TC-A-08, TC-A-10) | T-011, T-023 | todo | |
| T-031 | M02 | `update_settings` (in-place times), `create_round_slot`, `update_round_slot` and their effect on events, SC-10 (TC-A-05, TC-A-09, TC-E-06 slot part, TC-E-07, TC-E-08, TC-E-10) | T-011, T-016, T-017, T-021 | todo | |
| T-032 | M09 | Accessibility pass, 360 px layout, install help, update prompt (TC-S-01 to TC-S-05, TC-V-04, TC-V-05) | T-028, T-029 | todo | |
| T-033 | M10 | Final seed (6 to 8 residents, prescriptions, demo staff), demo procedure with short thresholds and a fresh demo slot (TC-X-01) | T-022, T-026, T-029, T-030, T-031, T-032, T-037 | todo | |
| T-034 | M10 | Hosted production setup and deploy per DEPLOYMENT; smoke test | T-033 | todo | |
| T-035 | M10 | Rehearse demo script twice; recording and screenshots as backup (TC-X-02, TC-X-03, TC-X-04) | T-034 | todo | |
| T-037 | M02 | Audit sweep: call every write function once and check one audit row each, ids only (TC-A-11) | T-023, T-027, T-030, T-031 | todo | |
| T-038 | M04 | Replacement screen in SC-06: first dose date typed by the supervisor, with the old prescription's recorded and open doses for that date and its start and end dates (D-051). Scheduled before 10 Dec | T-015, T-019 | todo | |

## Notes

- T-014: **written, awaiting CI.** Built on branch `feat/t-014-prescriptions-db`, not pushed. Migration `20261201210000_prescriptions.sql`, tests `m04_01_prescriptions` (168 checks); minimum counts raised in `m02_01` and `m02_02`, two functions added to the lists in `m02_03`. The SQL has not run anywhere. Expected in CI: `Files=11, Tests=571`. No dose event is created or cancelled: T-016 and T-022. Rules decided while building: D-054, D-055.
- T-019, T-020 and T-022 are **blocked: do not start** until the medical reviewer answers D-052 (stopped-prescription notice, recording the kept doses). T-022 also needs the reviewer on D-053 (doses after reactivation).
- T-038 is scheduled before 10 Dec. It depends on T-019, which is blocked.
- Pull request #2 (`feat/t-013-residents`) is merged into `main` (`eea9434`), so the offline-cache fix (D-042, D-044) is now on `main`. The owner allows T-015 to start now that T-013 is merged (D-051). T-013 stays `in_progress`.
- T-013 is **built on branch `feat/t-013-residents` (tip `e8ff394` before these record updates), not pushed.** The owner will push it and open the pull request. It stays `in_progress`. The owner asked for it while its dependency T-011 is still open. The branch also holds the offline-cache fix (D-042, D-044), which is **not on `main` yet**.
  - Passed on this PC (2026-12-01): lint, typecheck, unit tests (157/157), build, browser tests (29/29, 360 px Chromium), Prettier check. Axe found no violations on the list, detail, add form (also with its error), edit form, deactivation confirmation and offline form, and every target there is at least 48 px. **Every network response was mocked.** No SQL changed.
  - Not done: never run against a real Supabase project or a phone; the screens were checked by tests, not looked at by a person. TC-R-05's record-screen part is T-020. T-022 must update the deactivation question once deactivating cancels doses.
- **T-011: database function verified by CI; screens not tested against a real project.** It stays `in_progress`. Pull request #1 was merged into `main` (merge commit `2f5641c`, 2026-12-01). CI run https://github.com/shashankedu02/CareDose-Mini/actions/runs/46662243573 on `main` at `2f5641c` passed both `checks` and `database`.
  - Passed on this PC (2026-12-01): lint, typecheck, unit tests (100/100), build, browser tests (25/25, 360 px Chromium), Prettier check. Axe found no violations on the sign-in screen at 360 px, also with its error messages showing. **Every network response was mocked.** CI does not run the browser tests.
  - Database part: **verified by CI** (the run above): migration `20261201190000_server_time.sql`, tests `m02_08_server_time` (13 checks), and `get_server_time` in the function lists in `m02_03`. Nothing has been applied to a hosted project.
  - Not done: the screens are verified only against mocked responses; no sign-in against a real Supabase project, local or hosted; nothing tried on a phone or as an installed app. Needs an owner sign-in on the dev project (T-004) before `done`.
- **T-009 and T-012 done:** CI run https://github.com/shashankedu02/CareDose-Mini/actions/runs/46653432576 (commit `1d4ac50`, 2026-12-01) passed both jobs. In the `database` job, `supabase start` (migrations and seed on a fresh local stack), the second seed run and `supabase test db` succeeded. This was confirmed from step results; the test output was not read. Nothing has been applied to any hosted project.
- T-012: tests are in `m03_01_residents` (55 checks). TC-R-02 passed. The screen parts of TC-R-01 and TC-R-03 came with T-013 (see above). The event hooks in `update_resident` are T-022.
- T-009: the settings row is a migration (D-038); `supabase/seed.sql` (three demo staff, three round times) is for local and CI stacks only. `m02_06` and `m02_07` check the results. Sign-in with the seeded accounts has not been tried.
- **T-007 and T-008 done:** CI run https://github.com/shashankedu02/CareDose-Mini/actions/runs/46651293535 (commit `2baf697`, 2026-12-01) passed both jobs. In the `database` job, `supabase start` (fresh local stack with the migration) and `supabase test db` succeeded. This was confirmed from step results; the test output was not read. The migration has not been applied to any hosted project. T-007 was finished while its dependency T-004 is still open.
- T-008: five files in `supabase/tests/database/`, 246 planned checks with today's objects (two files take their lists, and so their plan, from the catalogue). Every later migration task must keep them passing in CI.
- T-010 is done for what passed. Its two backend items moved to T-011. TC-S-06 stays `written` until the browser test passes.
- T-005: plugin, manifest, icons and the `src/sw.ts` skeleton are built and checked locally. **Installs on Android: todo** (owner to test on a phone over HTTPS; TC-F-02). The task stays `in_progress` until then.
- T-004: `config.toml`, the trivial pgTAP file and the `db:*` scripts are in place. **Proven by CI** (https://github.com/shashankedu02/CareDose-Mini/actions/runs/46651293535, 2026-12-01): the local stack starts and `supabase test db`, which includes the trivial pgTAP test, succeeds (from the step result). **Pending:** the owner creating and linking the dev project for the app (ENVIRONMENT_SETUP section 3). `db:push` and `db:types` have not been run.
- T-036 comes before T-006 because the push spike and the real-phone test need a phone to reach both the app and the backend over HTTPS.
- T-022 follows T-016 because it needs events to exist; T-012 and T-014 deliberately contain no event logic.
- If time runs short, use the cut list in IMPLEMENTATION_PLAN section 4.
- New tasks get the next free ID; never reuse IDs.
