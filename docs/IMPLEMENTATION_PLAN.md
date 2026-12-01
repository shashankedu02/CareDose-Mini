# Implementation plan

Order of work, with target dates against the fixed deadlines. Dates are a proposal: December is academically loaded, so each milestone is small and demoable, and the loop works end to end as early as possible. Update PROJECT_STATUS and TASK_TRACKER as it moves.

## 1. Principles

1. One loop first. Nothing from FUTURE_SCOPE until the demo script passes.
2. A vertical slice early: by the end of Milestone 3 a dose can be recorded on a phone.
3. Risk first: the push spike runs on day one, because push is the biggest technical unknown.
4. Every milestone ends with tests passing and a short entry in DEVELOPMENT_LOG.
5. If a milestone slips, cut polish (M09 extras, SC-10 thresholds UI) before cutting any acceptance criterion in M05, M06 or M08.

## 2. Milestones

| Milestone | Target | Modules | Demo at the end |
|---|---|---|---|
| 0 Foundation and push spike | 1 to 2 Dec | M01 | App builds and installs; test push arrives on Android (and iPhone if available); the CI database job passes |
| 1 Access | 2 Dec | M02 (sign-in, roles, RLS, audit); M09 shell basics | Three seeded users sign in and see different menus |
| 2 Residents and prescriptions | 3 to 4 Dec | M03, M04 | Supervisor adds a resident and a prescription with slots |
| 3 Events and recording | 5 to 6 Dec | M05 (generation, effective state), M06 | Caregiver records Given, Skipped, Refused on the Today list; duplicate refused |
| 4 States and notifications | 7 to 10 Dec | M05 (jobs), M08 | Unrecorded dose becomes Overdue then Missed; phones get reminder and alerts |
| 5 Handover, history, corrections | 11 to 13 Dec | M06 (correct, void, late entry), M07 | Handover list and resident history with corrections |
| 6 Admin, polish, demo data, deploy | 14 to 16 Dec | M02 (staff, slots, settings), M09, M10 | Hosted build; rehearsed demo script |
| Demo | 17 Dec, 9:00 AM IST | | MedCypher grand finale |

MedCypher expects a progress update about every three days (proposed: 4, 7, 10, 13, 16 Dec; confirm with the organisers). Each update can be a short screen recording of the latest milestone.

## 3. Milestone details

### Milestone 0: foundation (M01)

1. Create the project skeleton per DIRECTORY_STRUCTURE and DEPENDENCIES; define the npm scripts in CONFIGURATION.
2. Commit `supabase/config.toml` and the CI workflow (D-035). The owner creates and links the hosted dev project for the app (D-032).
3. Spike Web Push in an Edge Function (TECH_STACK open spike). Record the winner in DECISIONS D-008.
4. Set up HTTPS reach for real phones (T-036): a Cloudflare Pages preview plus the hosted free Supabase dev project.
5. Prove the PWA installs and a test notification shows with the app closed.
6. Run all test tools once on a trivial test each.

Exit: AC-M01-1 to AC-M01-4.

### Milestone 1: access (M02, part of M09)

1. Migration: enums, `app_settings`, `round_slots`, `staff_profiles`, `audit_log`, helper functions, `write_audit`, `forbid_update_delete`, grants and RLS.
2. Seed three demo staff (one per role).
3. Sign-in screen, session handling, role-aware navigation, "Not allowed" screen, shell with offline banner and error mapping.

Exit: AC-M02-1 to AC-M02-3, AC-M02-6.

### Milestone 2: residents and prescriptions (M03, M04)

1. Migrations and functions for residents, prescriptions, prescription slots.
2. Screens SC-04, SC-06 and the prescription list in SC-05.
3. pgTAP for constraints, RLS and every error code of these functions; Vitest for the Zod schemas.

Exit: AC-M03-1 to AC-M03-3, AC-M04-1 to AC-M04-3 (no event logic in these functions yet; event hooks come in Milestone 4 as T-022).

### Milestone 3: events and recording (M05 part, M06 part)

1. Migration for `dose_events`, `dose_records`, `dose_effective_state`, `m05_generate_events`; view `v_dose_board`.
2. `record_dose` with locking, idempotency, the state rules and the late entry rules (TC-D-08, D-058); concurrency test.
3. SC-02 Today and SC-03 record sheet; the "cannot check" sentence.

Exit: AC-M05-1 to AC-M05-3, AC-M06-1 to AC-M06-4, AC-M06-7, AC-M06-10, AC-M07-1.

### Milestone 4: states and notifications (M05 rest, M08)

1. `advance_dose_states`, cron jobs, audit rows for overdue and missed.
2. `push_subscriptions`, `notification_log`, `plan_notifications`, `dispatch_notifications`, `send-push`, service worker handlers, SC-08.
3. Test on real phones; confirm no names in payloads.

Exit: AC-M05-4, AC-M05-5, AC-M05-8 (stop and deactivation part), AC-M08-1 to AC-M08-9, plus the integration items of T-022 (resident deactivation and reactivation, stop and replace rules).

### Milestone 5: handover, history, corrections (M06 rest, M07)

1. `correct_dose_record`, `void_dose_record`.
2. `v_handover`, `v_dose_history`, SC-07 and history in SC-05.

Exit: AC-M06-5, AC-M06-6, AC-M06-8, AC-M06-9, AC-M07-2 to AC-M07-6.

### Milestone 6: admin, polish, demo, deploy (M02 rest, M09, M10)

1. `admin-create-staff`, staff screen, slots and settings screen.
2. Accessibility pass, install help, update prompt, copy review with the medical reviewer.
3. Final seed, deploy (DEPLOYMENT), rehearse the demo script twice on the demo phones.

Exit: AC-M02-4, AC-M02-5, AC-M02-7, AC-M05-6, AC-M05-7, AC-M05-8 (slot edit part), AC-M09-1 to AC-M09-6, AC-M10-0 to AC-M10-4.

## 4. Cut list if time runs short (in this order)

1. SC-10 thresholds editing screen (keep slot editing). If cut, keep the `update_settings` function and call it with an admin session (a minimal page or an API client); never edit `app_settings` directly in SQL, which would skip the event update and the audit row.
2. (FR-25 supervisor dashboard counts is already moved to FUTURE_SCOPE.) Next cut: the report-style polish in M09.
3. FR-04 forced password change (give demo accounts strong passwords; the seed's passwords are for local and CI only, D-038; do not ship to real users).
4. `admin-create-staff` (make demo staff by hand in the Supabase dashboard and SQL editor, as for the first admin; never with the seed on a hosted project, D-038; keep the screen as read-only list).

Never cut: duplicate-proof recording, system-set Missed, notifications without names, append-only records, RLS.

## 5. Definition of done (every task)

Code and tests written together; `npm run lint`, `typecheck`, `test` pass, and the CI database job is green (and `test:e2e` if a screen changed); acceptance criteria for the task met; documents updated (TASK_TRACKER, DEVELOPMENT_LOG, contract files if changed); no secrets, no real data.

## 6. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Web Push does not work inside Edge Functions with the first library | No notifications | Day-one spike; options listed in TECH_STACK; FCM fallback |
| iPhone push needs Home Screen install and iOS 16.4+ | iPhone demo fails | Test early; demo with an Android phone as primary |
| Supabase free project paused | Demo down | Pre-demo checklist in DEPLOYMENT; wake the project the day before |
| Exams crowd out build days | Slip | Cut list above; keep milestones small |
| Phone clock wrong | Odd reported times | Server time is authority; `get_server_time` check |
| Scope creep | Loop not finished | CLAUDE.md "Not in v1"; FUTURE_SCOPE as the parking place |
