# Decisions

A short record of why things are the way they are. Locked decisions (CLAUDE.md section 3) change only through a new entry here approved by the owner. Status: Accepted, Open, Superseded, and Proposed (written down for the owner; not to be built until accepted).

Entry format: ID, date, status, context, decision, consequences.

## D-001 One problem only (Accepted, 2026-11-30)
- Context: judges asked for one exact problem; December is academically loaded; the earlier design was too large.
- Decision: v1 is one loop: prescribe, notify, record once, flag Overdue and Missed, handover and history. Stock, CDSCO alerts, resident devices, follow-ups, reports are deferred (FUTURE_SCOPE).
- Consequences: smaller schema (11 tables), two Edge Functions, a demo that can be finished.

## D-002 All writes through database functions (Accepted)
- Decision: browser has `select` only; every write is an RPC (or the `admin-create-staff` Edge Function). Role check, idempotency, locking, validation and audit happen in one transaction.
- Consequences: rules cannot be bypassed from the client; tests are mostly pgTAP.

## D-003 Materialised dose events (Accepted)
- Decision: generate a row per expected dose ahead of time (48 hours).
- Consequences: Missed, handover and notifications are simple queries; a generation job and cancellation rules are needed.

## D-004 Effective state computed at read time and persisted by a job (Accepted)
- Decision: one SQL formula (`dose_effective_state`) used by views and functions; a minute job persists states and stamps.
- Consequences: screens are exact between ticks; recording uses the formula, never the stored state.

## D-005 Append-only `dose_records` with corrections (Accepted)
- Decision: one original per event; corrections and voids append rows that point to the original; update and delete are forbidden by trigger.
- Consequences: honest history; slightly more complex queries (head of chain).

## D-006 Online first (Accepted)
- Decision: no offline logging; show a clear offline banner and disable recording.
- Consequences: no sync conflicts in v1. Offline queueing is future scope.

## D-007 No custom JWT role hook (Accepted)
- Decision: role is looked up in `staff_profiles` by database helper functions on each call.
- Consequences: fewer moving parts; one extra lookup per call (acceptable at this scale).

## D-008 Web Push sender library (Open)
- Context: libraries differ in Edge Function compatibility; reports of crypto errors exist.
- Decision: spike in Milestone 0 on `jsr:@negrel/webpush`, `npm:@pushforge/builder`, `npm:web-push`; fallback FCM HTTP v1. Record the winner here.
- Consequences: notification work (M08) waits for the result.

## D-009 Prescriptions are stop-and-replace (Accepted)
- Decision: no in-place edits; replacing stops the old prescription and creates a new one linked by `replaces_prescription_id`.
- Consequences: simple history without a versions table.

## D-010 Hosting on free plans (Accepted)
- Decision: Supabase free project and Cloudflare Pages free; one hosted environment.
- Consequences: project may pause when idle; pre-demo checklist handles it.

## D-011 Three roles, admin separate from supervisor (Accepted)
- Decision: caregiver, supervisor, admin, as shown in the MedCypher deck. Admin manages staff, slots and thresholds; supervisor manages residents, prescriptions and corrections; both caregiver and supervisor can record doses.
- Consequences: admin cannot record doses; a single person may need two accounts in a tiny demo.

## D-012 Notification content and recipients (Accepted)
- Decision: caregivers get a reminder 10 minutes before each round; supervisors get overdue and missed alerts; text has counts, times and an in-app link only; one per person per kind per round per day.
- Consequences: no personal data on lock screens; planner is deduped by key.

## D-013 Round screens stay light (Accepted)
- Decision: no animation or chart libraries in `src/features/doses/**`.
- Consequences: speed on budget phones; polish happens elsewhere.

## D-014 Licence (Replaced by D-089)
- Was open. The licence is now chosen: see D-089.

## D-015 No AI attribution in the repository (Accepted, 2026-12-01)
- Decision: commits are authored by the owner. No `Co-Authored-By`, "Generated with" or session trailers; no AI tool listed as author, contributor or maintainer in any file. `.claude/settings.json` blanks the attribution; CLAUDE.md and AGENTS.md repeat the rule.
- Consequences: the repository's contributor list shows only the owner and team members who commit.

## D-016 Documentation layout (Accepted, 2026-12-01)
- Decision: README, CLAUDE.md, AGENTS.md, CHANGELOG at the root; all other documents in `docs/`; FUTURE_SCOPE.md holds everything deferred; DOCUMENTATION_INDEX lists every file and its owner.
- Consequences: one place for each fact; changes to a contract file must be made in its owning document only.

## D-017 Voided doses are re-entered by a supervisor (Accepted by default, 2026-12-01)
- Context: audit A-03. After a void the one-original rule blocked any new record and the dose ended Missed.
- Decision: `record_dose` is only for events with no record in the chain; after a void a supervisor re-enters the dose with `correct_dose_record`, which supersedes the void. Caregivers get `RECORD_VOIDED`.
- Consequences: no schema change to the chain; one extra error code. Owner may change who can re-enter.

## D-018 Slot changes apply from the next local day (Accepted by default, 2026-12-01)
- Context: audit A-04. Moving a slot mid-day could drop or duplicate today's dose.
- Decision: today's events are never changed; later unrecorded events are cancelled and regenerated; one live event per prescription, slot and local date.
- Consequences: `local_date` column; a slot change does not help today.

## D-019 Replacement and stop use a supervisor-chosen effective date (Accepted by default, 2026-12-01)
- Context: audit A-05, A-12. A replacement could prompt twice for a round that was already recorded.
- Decision: the supervisor enters the first dose date; the old prescription stops from that date; only scheduled or due unrecorded events are cancelled; overdue and missed events stay until recorded; any slot and date already recorded by the old prescription gets no new event.
- Consequences: `stop_effective_on`; the replacement screen shows the old prescription's recorded and open doses.
- Amended by D-025 (replacement keeps events whose time has passed; pending stop keeps generating).

## D-020 Per-event stored thresholds and sticky Missed (Accepted by default, 2026-12-01)
- Context: audit A-07, A-13. Changing thresholds rewrote history.
- Decision: each dose event stores `opens_at`, `overdue_at`, `missed_at` at generation; settings changes affect only unstarted events (updated in place, see D-026); `missed_marked_at` makes Missed sticky; `record_dose` stamps Missed when it applies.
- Consequences: demo uses short thresholds set before generating a fresh demo slot.

## D-021 One advisory lock and an M05-only writer for dose events (Accepted by default, 2026-12-01)
- Context: audit A-06, A-10. Races between the generator and stop, deactivate or slot edits; circular module writes.
- Decision: `m05_*` functions are the only writers; every function that changes who has events takes the same advisory lock first; M03 and M04 contain no event logic until T-016 adds the generation call in `create_prescription` and T-022 adds the stop, replace and deactivation hooks.
- Consequences: build order changed; extra two-session tests.

## D-022 Notification claim, lease, expiry and bounded windows (Accepted by default, 2026-12-01)
- Context: audit A-08, A-09. Duplicate pushes, endless retries, old doses alerting again after a purge.
- Decision: `send-push` claims rows atomically (`sending`, 2-minute lease, attempts at claim), rows expire, planning happens only in bounded windows, the dedupe key uses the dose's local date, push `tag` replaces repeats; delivery is not tracked per device in v1.
- Consequences: new statuses and columns; a crash after sending can repeat a push once.

## D-023 Staff deactivation and password flag in v1 (Accepted by default, 2026-12-01)
- Context: audit A-20, A-21.
- Decision: deactivation is enforced by RLS and the functions and stops notifications (no Auth ban); the forced password change is a screen control only; `admin-create-staff` compensates by deleting the auth user if the profile RPC fails.
- Consequences: documented limitations in SECURITY and FUTURE_SCOPE.

## D-024 FR-25 moved to future scope (Accepted by default, 2026-12-01)
- Context: audit A-22. Dashboard counts had no task or test and duplicate Handover.
- Decision: remove from v1; recorded in FUTURE_SCOPE item 10.

## D-025 Replacement keeps past-due events; a pending stop keeps generating (Accepted by default, 2026-12-02)
- Context: second audit findings 2, 3, 5. A replacement at 08:10 could cancel the due 08:00 dose and create nothing; a stop dated next week halted generation now; a chain A, B, C could prompt twice.
- Decision: a replacement cancels only the old prescription's unrecorded events at or after the new start date whose time is still in the future; older unrecorded events stay (due, overdue or missed) and show a "Prescription stopped on <date>" notice. A prescription stopped for a future date keeps generating until that date, and its slots stay in use. The no-double-prompt check walks the whole replacement chain. A plain stop still cancels scheduled or due unrecorded events from its effective date.
- Consequences: the medical reviewer should confirm the notice wording and that staff may still record these doses; the supervisor can record Skipped or Refused with a reason.

## D-026 Settings changes update stored times in place (Accepted by default, 2026-12-02)
- Context: second audit finding 4. Cancelling and regenerating on every settings save could undo a next-day slot change.
- Decision: when the early, overdue or missed minutes change, `update_settings` rewrites the three stored times of events that have not started, in place, from each event's own `scheduled_at`. Nothing is cancelled or regenerated. Other settings never touch events. The late-entry limit is read at the moment of the entry.
- Consequences: amends D-020 (replaces "regenerated").

## D-027 "Today" means the Asia/Kolkata date everywhere (Accepted by default, 2026-12-02)
- Context: second audit findings 11, 12. A table check using the session's `current_date` rejects a valid prescription date for 5.5 hours a day on a UTC database.
- Decision: all "today" logic runs on `(now() at time zone 'Asia/Kolkata')::date` inside functions; no table check uses `current_date`. Today shows rows open for recording whatever their date.
- Consequences: test at 00:30 IST and across midnight.

## D-028 `send-push` is a documented exception to "one call" (Accepted by default, 2026-12-02)
- Context: second audit finding 22. `send-push` claims, sends, completes and updates subscription rows.
- Decision: allowed, with `service_role` granted `EXECUTE` on `claim_notifications` and `complete_notification` only; `admin-create-staff` also needs `create_staff_profile`.
- Consequences: grants tested with that role (TC-A-07).
- Amended by D-037: `service_role` has no direct table privileges. `send-push` reads and disables subscriptions through two service-only functions, and has `EXECUTE` on those as well.

## D-029 Toolchain versions and supporting packages (Accepted, 2026-12-01)
- Context: Milestone 0 setup. TypeScript 7.0.2 and ESLint 10 were current. `typescript-eslint` 8.74.0 supports TypeScript below 6.1.0 only. `eslint-plugin-jsx-a11y` 6.10.2 declares ESLint up to 9, and npm marks ESLint 9 as no longer supported. Neither conflict comes from Node 26.
- Decision (owner chose the two versions): TypeScript `~6.0.3`. ESLint 10 with an npm `overrides` entry that lets `eslint-plugin-jsx-a11y` use it. Add `@types/react`, `@types/react-dom`, `@types/node` (types), `@eslint/js` (base rules) and `@testing-library/dom` (required peer of React Testing Library). The direct-table-write ban uses `no-restricted-syntax`, because `no-restricted-imports` cannot match method calls.
- Consequences: the jsx-a11y pairing is outside what its authors declare; it was checked with sample violations, so re-check it after upgrading either package. Remove the override and the TypeScript pin when upstream support arrives.

## D-030 Setup choices not covered by the setup documents (Accepted by default, 2026-12-01)
- Context: Milestone 0 setup (T-002, T-005).
- Decision: add `.gitattributes` (`eol=lf`) so a checkout with `core.autocrlf=true` still matches `.editorconfig`, and `.prettierignore` so Prettier leaves the documents alone. Until T-010, the DEMO DATA banner shows unless `VITE_DEMO_MODE` is `false`, so a missing variable never hides it. The scaffold was written by hand, with one `tsconfig.json` for the app, service worker, tests and config files.
- Consequences: with one config, the typechecker accepts both browser-page and service-worker globals in any file, and Node types are visible to app code. Split the config if that hides a mistake.

## D-031 App shell choices (Accepted, 2026-12-01)
- Context: T-010. The documents did not list screens per role or say how wrong a clock must be before a warning.
- Decision (owner chose the screens): caregiver and supervisor see Today, Handover, Residents and Notifications; admin sees Staff and Settings. What each may do on a screen is set by that screen's task.
- Decision (accepted by default; owner to review): the clock warning shows when the phone differs from the server by more than 2 minutes. Until T-011, a stub reads the role from browser storage (`caredose.stubRole`, signed out unless set) and the server time is reported as unavailable. The formatter uses `hourCycle: 'h12'` and upper-cases the `en-IN` "am"/"pm". The DEMO DATA banner keeps the D-030 rule until `app_settings.is_demo` can be read.
- Consequences: the stub is in the production build and anyone can pick a role with it. It only chooses which empty screens show and there is no data. T-011 must delete it before any data is connected.

## D-032 Hosted Supabase projects for development, no local Docker stack (Accepted by default, 2026-12-01)
- Context: this PC has no Docker or WSL, so the local Supabase stack cannot run.
- Decision: development and tests use a free hosted Supabase project (the dev project). The demo and production use a separate second free project. The repository is linked only to the dev project, so a database reset during testing does not reach demo data. This amends D-010, which planned one hosted environment.
- Downsides: pgTAP tests and migrations run against a hosted database, which needs a network connection and keeps whatever a bad migration or test leaves behind. Free projects pause after a week of inactivity. The separation protects the demo only while the repository stays linked to the dev project. Supabase's documentation says the CLI's `test db` command, which `npm run db:test` calls, runs `pg_prove` in a container and does not say that a hosted target avoids this, so database tests may not run on this PC at all (not yet tried).
- Consequences: setup steps are in ENVIRONMENT_SETUP. A way to run pgTAP must be proven before T-008.
- Amended by D-035: tests no longer run against any hosted database. The hosted dev project is for the app only.

## D-033 Supabase CLI 3: `--remote` scripts and a TOML config (Accepted by default, 2026-12-01)
- Context: T-004. CLI 3.4.0 acts on a local database unless `--remote` is passed, deprecates `--linked` (removal planned in v4), and `supabase init` writes `config.jsonc`.
- Decision: `db:push`, `db:test` and `db:types` use `--remote` (the linked project), not `--linked` or a bare `db push`. Keep `supabase/config.toml`, made with the official `supabase config convert --to toml`. Public sign-up is off through `enable_signup = false` under `[auth]`; the email provider stays on, because turning it off would also block email sign-in. Stay on CLI 3.x (`^3.4.0` in `package.json`).
- Open risk: the `test db` reference says it runs `pg_prove` in a container and requires the local stack to be started, with no stated exception for `--remote`. Not tried against a hosted project. If it needs Docker, the owner must choose another way to run pgTAP before T-008 (for example a CI runner that has Docker), recorded as a new decision.
- Consequences: the three scripts have not been run against a project.
- Amended by D-035: `db:test` no longer uses `--remote`; the open risk above is answered by running the tests in GitHub Actions. `db:push` and `db:types` keep `--remote`.

## D-034 Foundation migration: gaps and conflicts resolved the safer way (Accepted by default, 2026-12-01)
- Context: T-007 and T-008. The documents were silent or disagreed on the points below.
- Decision:
  - `anon` gets no privilege on any table or view, so its reads fail with "permission denied" (TC-A-03 had said zero rows). Active-staff checks give zero rows to deactivated people and to signed-in non-staff.
  - All privileges are revoked from `public`, `anon` and `authenticated` before `select` is granted, which covers more than the four named write privileges. The `audit_log` identity sequence is revoked from them too.
  - `audit_log` also gets a `before truncate` trigger, because a row trigger does not fire for `TRUNCATE`. `service_role` loses `insert`, `update`, `delete` and `truncate` on `audit_log`.
  - `write_audit` and `forbid_update_delete` are also revoked from `service_role`. `write_audit` parameters are `p_actor`, `p_action`, `p_entity`, `p_entity_id`, `p_details`, following the `p_` rule.
  - `current_staff_id()` and `current_staff_role()` return null, and `is_active_staff()` false, for anyone who is not active staff.
  - `v_staff_names` also has `security_barrier`.
  - `staff_profiles.full_name` length is counted after trimming. The foreign key to `auth.users` has no cascade, so an account with a profile cannot be deleted. `audit_log.actor_id` has no foreign key. `app_settings.updated_at` is not null with a default; `updated_by` may be null.
  - Only the `user_role` type is created now; other types come with their tables. No extension is created (`gen_random_uuid()` is built in). The migration inserts no settings row (T-009 seeds it).
  - pgTAP files for the database go in `supabase/tests/database/`, with the module prefix in the name. Each starts by setting the role to `postgres`.
- Left as documented, for the owner to consider: no check on `round_slots.label` or `app_settings.home_name`, no upper limit on the minute values, and no check on audit action codes.
- Amended after the migration review (2026-12-01): all three name columns reject text that is blank after trimming spaces, tabs, carriage returns and newlines, and store at most 200 characters (`full_name` keeps 2 to 100 after trimming). This replaces the "no check" note above for `label` and `home_name`. `slot_time` must be before 24:00 with zero seconds. `service_role` is covered by D-037.

## D-035 Database tests run in GitHub Actions on a temporary local stack (Accepted by default, 2026-12-01)
- Context: this PC has no Docker, and `supabase test db` runs `pg_prove` in a container, also for a remote database (read from the CLI 3.4.0 code, not tried).
- Decision: database tests run in GitHub Actions against a temporary local Supabase stack that is started, tested and removed in one job. No test runs against the hosted dev project, which is for the app only. This includes the two-session integration tests when they are written. `db:test` is `supabase test db` without `--remote`, so it works only where Docker exists, such as CI. The owner still links the dev project, now needed only for the app and for the owner's `db:push` and `db:types`.
- Consequences: database tests run only after the owner pushes to GitHub, so a migration is verified by CI and not on this PC. Playwright does not run in CI yet. `.github/` is a new top-level folder.

## D-036 The late-entry window starts at the dose's own `missed_at` (Accepted by default, 2026-12-01)
- Context: migration review. Counted from `scheduled_at`, a short limit could close before a dose became Missed, so no late entry was ever possible.
- Decision: a supervisor may record a Missed dose late until `late_entry_limit_hours` after that dose's stored `missed_at`. The limit is still read when the entry is made. No extra table check on the settings.
- Consequences: every Missed dose has a late-entry window, whatever the settings were when it was generated.

## D-037 `service_role` has no direct table privileges (Accepted by default, 2026-12-01)
- Context: migration review. Default grants to `service_role` differ with a project's age.
- Decision: `service_role` gets no table or sequence privileges. It gets `EXECUTE` only on `claim_notifications`, `complete_notification`, `create_staff_profile` and two service-only functions to be written in the notification migration: one lists a recipient's active push subscriptions, one disables a subscription by endpoint. `admin-create-staff` checks the caller by reading `staff_profiles` with the caller's own login. Each migration revokes everything from `service_role` on the objects it creates, so every project behaves the same.
- Proposed names (the request did not name them; the owner may rename before T-023): `list_push_subscriptions(p_staff_id)` and `disable_push_subscription(p_endpoint)`.
- Consequences: amends D-028 and the part of D-034 about `service_role`. Nothing yet lets `send-push` set `push_subscriptions.last_success_at`; T-023 must decide whether `complete_notification` sets it or the column goes.

## D-038 The settings row comes from a migration; the seed is for local and CI stacks only (Accepted by default, 2026-12-01)
- Context: T-009. The app needs the single `app_settings` row on every project, but `supabase/seed.sql` is for local and CI stacks and must never run on a hosted project. `home_name` is required and has no documented default. DEPLOYMENT had said to run the seed on the hosted demo.
- Decision: a migration inserts the row with the documented defaults, `home_name` 'DEMO Home' and `is_demo` true, with `on conflict do nothing`, so an existing row is never changed. The seed holds only synthetic data: three demo staff and three round slots. It is never run against a hosted project, by hand or with `db push --include-seed`. Its demo passwords are public in this repository, so they are safe only because those accounts exist only on local and CI stacks.
- Consequences: replaces the part of D-034 that left the settings row to the seed. A hosted project gets no staff or round slots from the repository: the first admin is made by hand (DEPLOYMENT step 6), other staff and round times need T-030 and T-031 or an owner-run step that is not yet written. The admin changes the home name with `update_settings` (T-031). As a backstop the seed stops if the settings say it is not a demo, or if any account is outside `example.test`; a new, empty hosted project would pass that check.

## D-039 Residents: choices the documents did not cover (Accepted by default, 2026-12-01)
- Context: T-012.
- Decision:
  - A resident's name is trimmed of spaces, tabs, carriage returns and newlines before it is stored. The table allows at most 100 characters as stored and needs at least 2 after trimming. `room` is trimmed and a blank one is null. `allergy_note` is stored exactly as written, except that a blank one is null. Room and note have no length limit.
  - `created_at`, `created_by` and `updated_at` are not null.
  - Both functions return `{ "ok": true, "resident_id": ... }`. Besides `VALIDATION_FAILED` they raise `NOT_AUTHENTICATED` and `FORBIDDEN`, and `update_resident` raises `NOT_FOUND`. Audit rows use entity `resident`; an update's details hold only `active_changed` and `active`.
  - `update_resident` locks the resident row `for no key update`, and takes the dose-events lock afterwards and only if the active flag changes. This differs from DATABASE_SCHEMA 5.3, which said to take the lock before reading resident rows: the function cannot know that the flag changes without reading it. It still holds the lock before it writes.
  - Rule for later tasks: code holding the dose-events lock must not lock a resident row `for update`, `for no key update` or `for share`, or the two could deadlock. Plain reads and foreign key checks are fine.
- Consequences: two supervisors editing one resident are applied one after the other and the later one wins; there is no stale-screen check. `create_resident` takes no idempotency key, so a repeated request creates a second resident. T-013 must at least disable the button while saving; the owner may ask for a key instead.

## D-040 Packages for sign-in (Accepted by default, 2026-12-01)
- Context: T-011. All four are listed in DEPENDENCIES; recorded here as they are added.
- Decision: add `@supabase/supabase-js` 2.120.0, `react-hook-form` 7.92.0, `zod` 4.6.7 and `@hookform/resolvers` 7.0.10 (versions as installed; the lockfile pins them).
- Consequences: `npm install` also moved `ajv` 6 and 8 to different folders in the lockfile; both versions are still installed. `npm audit` still reports 4 moderate findings.

## D-041 `get_server_time` details (Accepted by default, 2026-12-01)
- Context: T-011. API_DOCUMENTATION gave the result and who may call it, not the errors or the time zone's source.
- Decision: it raises `NOT_AUTHENTICATED` without a user and `FORBIDDEN` for anyone who is not active staff. It returns `{ now, timezone }` without an `ok` key, as documented for this read. `timezone` is the fixed `Asia/Kolkata`. It writes no audit row.
- Consequences: a deactivated person's clock check fails quietly in the app.

## D-042 Sign-in choices the documents did not cover (Accepted by default, 2026-12-01)
- Context: T-011. The stub of D-031 is deleted.
- Decision:
  - Sign-out signs out this phone only (`scope: 'local'`), not the person's other devices. It also works offline, and everything the app had loaded for that person is dropped from memory.
  - The app keeps the signed-in person's id and role in browser storage (`caredose.knownRole`). It is used only when the profile request gets no answer at all, so that the app still opens offline (NFR-03). Any answer from the server wins, and sign-out or an empty profile removes it. It holds no name and no resident data, and it only chooses which screens show; the database enforces access.
  - Row level security gives a deactivated person and a signed-in person without a profile the same empty result, so one "Account deactivated" screen covers both and says so. Telling them apart would need a new database rule.
  - The profile is read again when the app returns to the front or back online. If it cannot be read at all, the person sees "Could not load your account" with Try again and Sign out.
  - Of Supabase Auth's errors only a wrong email or password has its own message; the rest show the general one. `mapRpcError` does this.
  - The sign-in form only checks that both fields are filled and that the email looks complete. It has no password rule.
  - Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` the sign-in screen says that sign-in is not set up.
  - The browser tests build the app against a `.invalid` address and mock every request.
- Consequences: amends D-031 (the stub). Offline, a person whose sign-in token has expired sees the sign-in screen until the phone is online again (read from the library code, not tried). The forced password change is still T-030.

## D-043 Admins start on Staff when the app opens (Accepted by default, 2026-12-01)
- Context: T-011. The installed app opens at `/today`, which admins cannot use.
- Decision: a signed-in admin who arrives at `/today` is sent to Staff. Every other screen outside the person's role still shows "Not allowed" (TC-A-02). The manifest's start address stays `/today`.
- Consequences: an admin who types `/today` also lands on Staff.

## D-044 Two gaps in the offline-start role cache closed (Accepted by default, 2026-12-01)
- Context: check of the cache in D-042 before T-013. A profile reply that arrived after sign-out wrote the id and role back. The query library also reported a reply that broke off part way like no reply at all, so the cache was used although the server had answered. Both were shown by failing tests.
- Decision: a reply is stored only if the cache was not cleared since its request was sent. The Supabase client reads every reply to the end and turns a broken one into a 502.
- Consequences: D-042 now holds: sign-out leaves no id or role, and the cache is used only when nothing at all came back.

## D-045 Who sees residents, deactivation and the inactive list (Accepted, 2026-12-01)
- Context: T-013. The request mentioned admins managing residents, but the documents and `create_resident` and `update_resident` allow supervisors only. The documents did not say how deactivation works on screen or what the "active filter" shows.
- Decision (the owner chose): follow the documents. Supervisors manage; caregivers read; admins have no Residents screen. Deactivate and reactivate each ask for confirmation. Everyone starts with active residents; only supervisors can show inactive ones.
- Consequences: no role or SQL change. A caregiver who opens an inactive resident's address sees "not found" (the screens hide it; row level security still allows the read).

## D-046 Residents screens: details (Accepted by default, 2026-12-01)
- Context: T-013.
- Decision:
  - `update_resident` replaces every field and has no stale-screen check (D-039). Just before each call the app reads the resident again. Whatever the person did not change on screen is sent as it is stored now: untouched fields and the active flag when editing; every field when deactivating or reactivating.
  - A save is never retried or queued by itself. The button is off while saving and while offline. After a failure with no known error code the screen says the change may or may not have been saved and to check the list.
  - The list is in name order and shows name and room. The detail screen shows the allergy note first, as plain text with its line breaks. Without a note it says none "has been entered", never that there is no allergy.
  - Confirmation is a panel in the page, so no dialog package was added.
  - Touch targets stay at 48 px (NFR-01), which also meets the 44 px in the request.
  - The page-title component moved to `src/shared/ui/` so that feature screens can use it.
- Consequences: two supervisors can still overwrite each other when both change the same field, or in the moment between the read and the write. T-022 must change the deactivation question, which does not yet mention doses.

## D-047 Residents: three items deferred by the owner (Open, 2026-12-01)
- Context: raised by T-012 and T-013 (D-039, D-045, D-046). Pull request #1 is now on `main` (`2f5641c`; CI run 46662243573 passed both jobs). The D-042 cache fix of D-044 is on `feat/t-013-residents` only, not yet on `main`.
- Status of each: **deferred by owner, needs SQL.** None of these is an accepted decision or an accepted behaviour; no SQL is to be written for them for now.
  1. Caregivers can still read inactive residents at database level. Only the screens hide them.
  2. Two supervisors editing the same resident can overwrite each other.
  3. A lost save response can lead to a duplicate resident.
- Consequences: all three stay possible until the owner reopens them.

## D-048 Prescriptions: the plan's recommendations (Accepted by owner, 2026-12-01)
- Context: the T-014 and T-015 plan in DEVELOPMENT_LOG, questions 1 to 24. The owner accepted every recommendation except where D-049 to D-053 say otherwise. Question numbers are those of the plan. The medical reviewer's view on the points marked for them is not recorded.
- Decision:
  - Q3: after the round times are confirmed, an owner-only step adds the three times to the dev project (it leaves no audit row).
  - Q4: version 1 is daily only. The form says that the times repeat every day and that other schedules, including as-needed medicines, must not be entered. A different quantity at another time is a second prescription.
  - Q5: the instruction note is required when the unit is `other`.
  - Q6: an inactive resident gets no new or replacement prescription (`VALIDATION_FAILED`). Stopping stays allowed.
  - Q7: no duplicate-medicine check or warning. After an unclear failure the screen says to check the list.
  - Q8: for a prescription that replaces nothing, a past start date is allowed, an end date before today is refused, and there is no rule against the date on the note.
  - Q9: the form says in one fixed sentence that times already past today are not prompted. It calculates nothing.
  - Q10: medicine and doctor names are 2 to 100 characters. Strength (up to 100) and instruction note (up to 500) are optional and stored empty when blank. Only the ends are trimmed.
  - Q11: no prefilled quantity, unit, times or dates, and a review step shows every entry to compare with the doctor's note before saving.
  - Q12: at least one round time; each must exist and be active; a repeated id is refused.
  - Q13: a replacement is for the same resident. The medicine may differ.
  - Q14: the stop made by a replacement stores the reason "Replaced by a new prescription".
  - Q16: the first dose date may be before the old prescription starts or after it ends; an ended prescription still marked active may be replaced or stopped; a stop date may be after the end date. The screens show the old dates.
  - Q18: `PRESCRIPTION_INACTIVE` once the stop date has arrived or when a replacement made the stop. `VALIDATION_FAILED` for a past date, and for the same or a later date on a future stop. After an unclear failure the screen reloads the list.
  - Q19: the idempotency key is looked up across all callers; another caller gets `IDEMPOTENCY_CONFLICT`. The documented unique index stays.
  - Q20: `create_prescription` returns `ok`, `prescription_id`, `replayed`; `stop_prescription` returns `ok`, `prescription_id`. Both may raise `NOT_AUTHENTICATED`, `FORBIDDEN` and `NOT_FOUND`. Sign-in and role are checked before the replay check.
  - Q21: supervisors manage prescriptions, caregivers read them, admins have no screen. Active ones are listed first, then stopped ones with their stop date; caregivers also see the stop reason.
  - Q22: the date field is labelled "Date on the doctor's note"; the wording check gets no exception.
- Consequences: D-049 to D-053 record Q15, Q17, Q1 and Q2, Q23 and Q24. D-054 amends Q18: a stop made by a replacement can be moved earlier.

## D-049 A prescription with a future stop may be replaced (Accepted by owner, 2026-12-01)
- Context: plan Q15. This **changes the documented rule** that replacing a stopped prescription gives `PRESCRIPTION_INACTIVE`. A separate new prescription would have no replacement link, so overlapping days could be prompted twice.
- Decision: a prescription whose stop date is still in the future may be replaced when the replacement's first dose date is on or before that stop date, so the stop only moves earlier or stays. The replacement's stop is then the latest one.
- Consequences: D-019 and DATABASE_SCHEMA 3.5 are amended.

## D-050 The audit row keeps the stop that was overwritten (Accepted by owner, 2026-12-01)
- Context: plan Q17. Moving a stop overwrites who stopped the prescription, when and why.
- Decision: the prescription row keeps the latest stop details. The audit entry also carries the previous stopped-by, stop reason and stop time, together with the old and new stop dates. No schema change: they go in `audit_log.details`.
- Consequences: **this is an exception to "audit details hold ids and codes only"** (SECURITY section 4, TC-A-11, AC-M02-8). A stop reason is free text, so a person could type a resident or medicine name into it, and it would then stay in the append-only audit log. Only admins can read that log. The exception covers this one field and nothing else.

## D-051 Replacement screen moves to T-038; order of work (Accepted by owner, 2026-12-01)
- Context: plan Q1 and Q2. The replacement screen needs dose data that T-016, T-017 and T-019 bring.
- Decision: T-014 supports replacement in the database. T-015 builds add, list and stop. A new task T-038 builds the replacement screen after T-019, scheduled before 10 Dec. T-014 starts on a new branch from `main` after T-013 is merged, and T-015 may start after T-013 is merged.
- Consequences: until T-038, nothing on screen can replace a prescription.

## D-052 Wording of the stopped-prescription notice (Superseded by D-060, 2026-12-01)
- Context: plan Q23, not answered. D-025 asks the medical reviewer to confirm the notice and that staff may still record the kept doses.
- Open question for the medical reviewer: is the wording right, and may staff still record the kept doses of a stopped prescription?
- Provisional, set by the owner: "Prescription stopped on <date>. Confirm with the supervisor before giving".
- Consequences: T-019, T-020 and T-022 are not to be started until this is answered. T-038 depends on T-019, so its date depends on the answer too.

## D-053 Doses after a resident is reactivated (Superseded by D-061, 2026-12-01)
- Context: plan Q24, not answered. Once T-016 and T-022 exist, reactivating a resident creates doses at once for every prescription still active.
- Provisional, set by the owner: keep the plan's recommendation (T-022 changes both confirmation questions to say what happens to doses; no new review step).
- Open: flagged for the medical reviewer before T-022.

## D-054 Replacement chains (Accepted by owner, 2026-12-01)
- Context: asked while building T-014. Neither the documents nor D-048 to D-051 covered changing a prescription while an earlier replacement was still waiting to start. Example: A is replaced by B from 8 Dec.
- Decision:
  - The function names are the documented `create_prescription` (which also replaces) and `stop_prescription`. No `m04_` functions: only M05 has a name prefix.
  - A prescription is replaced at most once. A cannot be replaced again (`PRESCRIPTION_INACTIVE`); change B. D-049 therefore covers only a stop made with `stop_prescription`.
  - Nothing starts while an earlier prescription in the chain is still running: replacing B with a first dose before 8 Dec gives `VALIDATION_FAILED`.
  - `stop_prescription` may move any stop that is still in the future to an earlier date, also one made by a replacement, so that "stop it today" is always possible. It never moves one later. B keeps its own first dose date. This **changes the documented rule** and amends D-048 (Q18).
- How the second rule is applied (accepted by default): the whole chain is checked, not only the prescription being replaced, because an earlier stop in the middle of a chain could otherwise hide one further back that is still running. "Still running" is judged by the stop date alone; an earlier end date does not shorten it, which refuses more.
- Consequences: if A is replaced by B and B is then stopped before it starts, A still stops on its own date and cannot be replaced again. To change A, stop it and add a new, unlinked prescription. An unlinked one is not covered by the chain's no-double-prompt rule, and nothing stops it overlapping A (D-048, Q7). T-022 must handle both when it adds the event hooks.

## D-055 Prescription functions: details (Accepted by default, 2026-12-01)
- Context: T-014.
- Decision:
  - `p_dose_unit` is passed as text, so that a wrong value gives `VALIDATION_FAILED` and not a raw database error.
  - The text rules are enforced by the function, the only writer; the tables carry only the checks in DATABASE_SCHEMA 3.5. A date such as `infinity` and a nested list of round times are refused.
  - For a stop, a missing or blank reason is `REASON_REQUIRED`; one outside 3 to 500 characters is `VALIDATION_FAILED` (the two codes as API_DOCUMENTATION 1.2 describes them). The reason is stored trimmed.
  - The request hash is SHA-256 over the function name, caller and every parameter in its stored form; round times are sorted, and 1 and 1.00 are the same quantity.
  - Audit actions are `prescription.created` and `prescription.stopped`, one row per call. A replacement writes only the created row, which also names the replaced prescription and holds the previous stop and both stop dates (D-050).
  - `created_at` and `created_by` are not null.

## D-056 Event generation: details (Accepted by default, 2026-12-01)
- Context: T-016, written unattended. The owner may change any of these.
- Decision:
  - An event is generated only if its time is from now up to now plus `event_horizon_hours`, both ends included. DATABASE_SCHEMA 5.3 said "for each local date from today up to" that moment, which could also be read as every round of the last date.
  - `m05_generate_events()` takes the dose-events lock itself, returns the number of events it added, and fails with an error if the settings row is missing.
  - Every run writes one `events.generated` audit row, also when the count is 0, with no actor (the system), entity `dose_event`, no entity id and `{"count": n}`. A `create_prescription` call therefore leaves two rows: its own and this one. The 30-minute job adds 48 rows a day. T-037 must count each function's own row.
  - The migration creates the `pg_cron` extension and schedules `generate_events` as `*/30 * * * *`.
- Not decided here: `m05_cancel_events` and `m05_recompute_event` are not written. The documents give them no parameters, and their callers are T-022, T-027 and T-031. See the open questions in DEVELOPMENT_LOG.

## D-057 Recording a dose: details (Accepted by default, 2026-12-01)
- Context: T-017, written unattended. The owner may change any of these.
- Decision:
  - `m05_attach_record(p_dose_event_id, p_record_id, p_stamp_missed)`: the documents gave no parameters. The caller says whether to stamp Missed, so that a later correction of a record made in time cannot stamp it. It refuses a void and a cancelled event; the void case comes with T-027.
  - Order of checks: sign-in, role, the event's row lock, a key is present, replay, event exists (`NOT_FOUND`), no record yet, state by time, then the fields. `record_dose` can also raise `NOT_AUTHENTICATED`, `FORBIDDEN` and `NOT_FOUND`. It does not take the dose-events lock.
  - `p_outcome` is passed as text. A quantity with Skipped or Refused is refused (`VALIDATION_FAILED`), not dropped. More than two decimals are refused, not rounded. `p_reported_at` is required. `p_client_recorded_at` is optional and not checked.
  - A reason is stored trimmed, also when none was needed. Missing or blank when needed is `REASON_REQUIRED`; outside 3 to 500 characters is `VALIDATION_FAILED`.
  - The request hash is SHA-256 over the function name, caller, event, outcome, quantity, trimmed reason and `reported_at` as seconds since 1970, so the session's time zone cannot change it. A replay returns `ok`, `record_id`, `state` `recorded` and `replayed` true.
  - Audit: `dose.recorded` has entity `dose_record` and holds the event id and the outcome, never the reason. `dose.missed` has entity `dose_event` and no actor, and is written only when this call sets the stamp. A late entry therefore leaves two rows.
  - Who may record depends on the event's state by time only (DATABASE_SCHEMA 5.2, D-025). The prescription's status and the resident's active flag are not checked. The answer to D-052 may change this.
  - `dose_records` has the documented update and delete trigger only. No `TRUNCATE` trigger was added (open question in DEVELOPMENT_LOG). Changed by D-058.

## D-058 `dose_records` refuses TRUNCATE; TC-D-08 moves to T-017 (Accepted by owner, 2026-12-01)
- Context: both were open questions after T-017.
- Decision:
  - `dose_records` gets a statement-level `before truncate` trigger with `forbid_update_delete()`, as `audit_log` has (D-034). It is in its own migration, so it applies also where the T-017 migration already ran.
  - TC-D-08 (a caregiver refused after Missed; a late entry just before and just after the limit) belongs to T-017, with the late entry rules, because `record_dose` holds that logic. It leaves T-027. No task dependency changes: T-027 already depends on T-017.
- Consequences: the trigger also stops `truncate public.dose_events cascade`. A plain `truncate public.dose_records` was already refused by the foreign key from `dose_events`, so the test uses `cascade` to reach the trigger. AC-M06-5 stays in Milestone 5, because its `was_missed` part is T-028.

## D-059 Parameters for `m05_cancel_events` and `m05_recompute_event` (Accepted, 2026-12-01)
- **Accepted by the owner (delegated)** with answers 3 and 4 below applied. Questions 1 and 2 are provisional: **medical reviewer to confirm**. The documents name both functions with "(...)". Sources: D-020, D-025, D-026, D-039, D-056, D-057, DATABASE_SCHEMA 3.7, 3.11 and 5.1 to 5.3, API_DOCUMENTATION 1, 3 and 4.2. The questions the sources did not settle, and their answers, are at the end.

### `m05_cancel_events` (callers: T-022 and T-031)

`m05_cancel_events(p_cause text, p_target_id uuid, p_from date default null) returns integer`

| `p_cause` | `p_target_id` | `p_from` | Events chosen | Stored `cancel_reason` | Caller |
|---|---|---|---|---|---|
| `prescription_stopped` | the prescription | required: the new `stop_effective_on` | `local_date >= p_from`, effective state `scheduled` or `due` | `prescription_stopped` | `stop_prescription` (T-022) |
| `prescription_replaced` | the old prescription | required: the new `start_date` | `local_date >= p_from` and `scheduled_at` later than the clock after the locks (D-025) | `prescription_stopped`, the only fitting one of the three allowed | `create_prescription` (T-022) |
| `resident_inactive` | the resident | must be null: today | `local_date >= today`, effective state `scheduled` or `due` | `resident_inactive` | `update_resident` (T-022) |
| `slot_changed` | the round time | must be null: tomorrow | `local_date > today` | `slot_changed` | `update_round_slot` (T-031) |

- "Today" is the Asia/Kolkata date (D-027). The effective state is `dose_effective_state` on the event's stored times, judged at the clock time read **after** the locks (`clock_timestamp()`, answer 4).
- For every cause an event is cancelled only if it is not already cancelled, `current_record_id` is null and **no row at all** exists for it in `dose_records`. A voided dose is therefore never cancelled. No cause reaches an Overdue or Missed dose: two ask for scheduled or due, and the other two reach only times still ahead.
- Returns the number of events cancelled; 0 is not an error. An unknown cause, a null target, or a `p_from` that is missing, given where it must be null, or before today raises an internal error. These are programming faults, not client error codes.
- Writes per event: `state` `cancelled`, `cancelled_at` and `updated_at` `now()`, `cancel_reason`. Stored times and stamps stay.
- Locking: first the dose-events lock (callers already hold it; taking it again costs nothing). Then lock the candidate rows `for update`, in id order. Then read the clock, and **in a new statement** update only those that still meet every condition above at that time, so that a record committed a moment earlier is seen and a dose that became Overdue during a wait is never cancelled (answer 4). `record_dose` takes the same row lock. No resident row is locked (D-039).
- `security definer`, empty `search_path`, execute revoked from `public`, `anon`, `authenticated` and `service_role`.
- Order in the callers: after the caller's own change. In `create_prescription` it must run **before** `m05_generate_events`, or the chain rule still sees the old events as live and the new prescription gets none. `update_round_slot` calls it and then the generator. `update_settings` never calls it: it uses `m05_update_thresholds` and cancels nothing (D-026).
- Audit: **no row of its own and no new action code.** The caller's row records the action (`prescription.stopped`, `prescription.created` for a replacement, `resident.updated`, `slot.updated`), and the caller adds `"events_cancelled": n` to its `details`, also when n is 0, whenever it called this function. A count holds no name. T-022 then has to add this key to the exact-details checks in `m03_01` and `m04_01`.

### `m05_recompute_event` (caller: `m05_attach_record` for a void, T-027)

`m05_recompute_event(p_dose_event_id uuid) returns public.dose_event_state`

- Returns what the event's state is with no valid record: `dose_effective_state(state, false, opens_at, overdue_at, missed_at, missed_marked_at, now())`. So `scheduled`, `due`, `overdue` or `missed` (`cancelled` for a cancelled event), never `recorded`. A stamped Missed stays `missed` (D-020). An unknown event raises an internal error.
- Writes nothing, so it writes no audit row; `void_dose_record` writes `dose.voided`. It does not stamp `missed_marked_at`.
- Takes no lock: the caller already holds the event's row lock. Declared `stable`.
- `security definer`, empty `search_path`, execute revoked as above.
- `m05_attach_record` uses the result in its one update on a void. As written now it refuses a void (D-057), so T-027 extends it.
- For T-021: after a void past `missed_at`, an event can be stored as `missed` with no stamp. `advance_dose_states` must go by the empty stamp, not by the stored state.

### Questions and answers
1. "From" a date is read as `local_date`. So a stop or a deactivation effective today, made at 12:05 AM, keeps yesterday's 11:45 PM dose, which is still due and can be recorded. Is that right? **Answer: yes, provisional, medical reviewer to confirm.** Confirmed again by D-064.
2. A slot change cancels every unrecorded event after today, also one already open for recording (a 12:15 AM dose at 11:30 PM the evening before). Is that right? **Answer (reworded by D-067, provisional, medical reviewer to confirm): round time changes start from the next local day, as the locked rule says, and doses already created for today are not changed.** For a dose dated tomorrow that is already open, see D-066: the code still cancels it.
3. Should the count go on the caller's audit row, as proposed, or should the function write its own row under a new action code (for example `events.cancelled`, like `events.generated`)? The second needs a new code and gives two rows per call. **Answer: on the caller's audit row.**
4. `now()` is the time the transaction began. If it waited for a lock, a dose that turned Overdue during the wait is still judged `due` and cancelled, although Overdue doses are never cancelled. Should the second statement use the clock at that moment instead? **Answer: yes. Check the current time again after waiting for the lock.**
5. The answer to D-052 may change the replacement rule. **Answered provisionally by D-060: the rule stays.**

## D-060 Stopped-prescription notice and kept doses (Accepted by owner (delegated), provisional, pending medical review, 2026-12-01)
- Context: answers D-052.
- Decision: use the cautious notice "Prescription stopped on <date>. Confirm with the supervisor before giving", kept in `en.ts` as one constant. Doses kept after a stop may be recorded.
- Consequences: T-019, T-020, T-022 and T-038 are no longer blocked. They use provisional wording and a provisional rule. The medical reviewer has not confirmed either. The constant is added by the first task that shows the notice (T-019).

## D-061 Doses restart after a resident is reactivated (Superseded by D-065, which is not yet built, 2026-12-02)
- Context: answers D-053.
- Decision: when a resident is reactivated, doses restart automatically for every prescription still active. Both confirmation messages, deactivate and reactivate, explain what happens to doses. There is no extra review step.
- **This is the riskiest default taken so far: a prescription that should have ended or changed while the resident was away starts prompting again with no one looking at it. It must be medically reviewed before any real use.**

## D-062 A dose first seen Missed is stamped Missed only (Accepted by owner, 2026-12-01)
- Context: T-021. The documents said each stamp is set once, not what happens when the minute job first sees a dose that is already Missed, for example after a pause.
- Decision: it stamps `missed_marked_at` only and writes `dose.missed` only. The Overdue stamp stays empty and there is no `dose.overdue` row, as for a late entry through `record_dose`.
- Consequences: an empty `overdue_marked_at` does not mean the dose was never Overdue by time.

## D-063 State job and cancel hooks: details (Accepted by default, 2026-12-01)
- Context: T-021 and T-022. The owner may change any of these.
- Decision:
  - `advance_dose_states()` returns how many doses it changed. It also saves `due`, with no audit row. `dose.overdue` and `dose.missed` rows have entity `dose_event`, no actor and no details. It locks only the rows that are about to change, and skips a row someone else holds.
  - `m05_cancel_events` checks `p_from` against the date the transaction began, which is the date the calling function checked. After the locks it reads the clock, and judges the effective state, the passed time and, for a deactivation or a round time change, "today" by that reading.
  - `update_resident` adds `events_cancelled` only when it deactivates, which is when it calls the function. Reactivating calls the generator and adds no count.
- Consequences: the `slot_changed` cause and `m05_recompute_event` are built as D-059 says, but nothing calls or tests them until T-031 and T-027.

## D-064 Stopped notice, kept doses, yesterday's late dose, voided doses and mistaken deactivation (Provisional, delegated answer, pending real clinical review, 2026-12-02)
- Context: delegated answers to D-052, D-059 question 1 and two points raised after T-022.
- Decision:
  - D-052: the stopped-prescription notice of D-060 stays, and recording a kept dose stays allowed.
  - D-059 question 1: kept as built. A stop or deactivation effective today leaves yesterday's late dose, which can still be recorded.
  - A voided dose is never cancelled.
  - A resident deactivated by mistake does not get cancelled doses back.
- Consequences: no code changes. The notice is not on any screen yet; T-019 adds it. One point is open: today, reactivating creates again any cancelled dose whose time is still ahead, because only past times are never created. Whether "not restored" also covers those must be settled when D-065 is designed.

## D-065 Doses do not restart on their own after reactivation (Provisional, delegated answer, pending real clinical review, 2026-12-02; built under D-067, database part awaiting CI)
- Context: changes the D-053 answer in D-061.
- Decision: reactivating a resident or a prescription must not restart dose events automatically. A supervisor confirms by re-activating each prescription explicitly. The screens say plainly that doses do not restart on their own and that prescriptions must be confirmed.
- **Built later the same day under D-067.** The points below are why it first stopped. The task limited the change to the reactivation function, its callers and tests, and that is not enough:
  - the `generate_events` job runs `m05_generate_events` every 30 minutes for every active prescription of an active resident, so removing the call in `update_resident` would only delay the restart;
  - nothing in the schema records that a prescription waits for confirmation;
  - no function re-activates or confirms a prescription (a stop cannot be undone), and no screen offers it.
- Consequences: it needs a schema change, a change to the generator, a new function and a change to the prescription screens. Names and open questions are for the owner to settle first (see DEVELOPMENT_LOG, 2026-12-02).

## D-066 Round time changes and open doses (Provisional, delegated answer, pending real clinical review, 2026-12-02)
- Context: replaces the answer to D-059 question 2.
- Decision: a dose already open for recording keeps its old times. New round times apply to doses not yet due.
- **The code differs and was not changed.** For `slot_changed`, `m05_cancel_events` cancels every unrecorded dose dated after today, also one already open (a 12:15 AM dose at 11:30 PM the evening before). Nothing calls this cause yet (`update_round_slot` is T-031), and no test covers it.
- **Since 2026-12-05 the code follows this decision** (D-080).
- Today's doses: settled by D-067, answer 4. Round time changes start tomorrow (the locked rule), and today's doses are not changed. The difference above, for a dose dated tomorrow that is already open, stays open until before T-031.

## D-067 Confirmation after reactivation: scope and answers (Approved by owner; the four answers provisional, delegated, pending real clinical review, 2026-12-02)
- Context: the owner approved the wider change that D-065 needs, and answered four questions.
- Decision:
  1. A prescription with a stop date still ahead also waits for confirmation after reactivation.
  2. A new or replacement prescription entered after reactivation needs no extra confirmation.
  3. On confirmation, cancelled doses whose time is still ahead are created again. Doses whose time has passed stay cancelled. This narrows D-064: a mistaken deactivation is not undone for doses whose time has passed.
  4. Round time changes still start tomorrow (the locked rule). Doses already created for today are not changed. D-059 question 2 is reworded to say so.
- Names and behaviour: [DESIGN_D065_CONFIRMATION.md](archive/DESIGN_D065_CONFIRMATION.md).
- Consequences: reactivating no longer calls the generator, which replaces that part of D-059, D-061 and D-063. The handover list does not exist yet, so T-028 must show waiting prescriptions.

## D-068 Today screen and record sheet: scope and display (Approved by owner; provisional, pending real clinical review, 2026-12-02)
- Context: the owner approved five answers to the blockers found before T-019. The project documents override the task's earlier wording wherever they differ.
- Decision:
  - (a) One new migration is allowed for `v_dose_board`. Existing migrations stay unchanged.
  - (b) Today is grouped by round time, with doses needing action first (FR-22, AC-M07-1, TC-V-01), and by resident within each round.
  - (c) Cancelled doses are hidden. If a dose is cancelled while its record sheet is open, the sheet says so clearly.
  - (d) The notice "Prescription stopped on <date>. Confirm with the supervisor before giving" shows once the stop date has arrived, on every dose of that prescription still shown, including yesterday's. Before the stop date a small "Will stop on <date>" line shows instead.
  - (e) Today also shows doses open for recording from another date; an "Earlier" section with unrecorded Overdue and Missed doses from the last 24 hours; and a separate "Awaiting supervisor confirmation" section, with a count, at the top. Waiting prescriptions have no new dose, so that section reads `prescriptions`; every dose comes from `v_dose_board`.
- Consequences: (d) settles for the screens what API_DOCUMENTATION section 2 and DATABASE_SCHEMA 5.3 left open.

## D-069 v_dose_board: two more columns (Accepted by default, 2026-12-02)
- Context: T-019. The task requires a different quantity to need a reason and to be flagged in history and in the handover data. `dose_records.quantity_differs` is already stored, and `v_handover` is built from the rows of `v_dose_board`.
- Decision: the view also has `quantity_given` and `quantity_differs`, from the valid record. Its other record columns come from the valid record too, so a voided dose shows no outcome and no recorder.
- Consequences: the history and handover views (T-028) take the flag from here and from `dose_records`. FR-23 lists a recorded dose on the handover only when it was recorded after being Missed; this decision does not change that.

## D-070 record_dose judges the time at the moment of the call (Approved by owner; provisional, pending real clinical review, 2026-12-02)
- Context: `record_dose` judged a dose by `now()`, the time its transaction began. If it waited for the row lock while the dose turned Missed, it treated the dose as Overdue: a caregiver could record it with no reason and no Missed mark.
- Decision: it reads the server clock after the row lock (`clock_timestamp()`, as D-059 answer 4) and judges the state and the late-entry limit by that reading.
- Consequences: such a dose now needs a supervisor, a reason and the Missed mark. `recorded_at` and the stamp times are still the transaction's time, so in this rare case the stored Missed stamp can read a moment before `missed_at`.

## D-071 Today screen and record sheet: how they behave (Accepted by default; provisional, pending real clinical review, 2026-12-02)
- Context: T-019 and T-020. The documents leave these open. The owner may change any of them.
- Decision:
  - **Order.** The waiting prescriptions come first, then "Earlier", then today's rounds. Within the rounds, the round with the most urgent dose comes first (Overdue, Due, Missed, not yet due, done), then by time; inside a round the same for residents. "Earlier" goes oldest first. "Earlier" holds Overdue and Missed doses of another date; a dose of another date that is open for recording stays in the rounds and shows its date.
  - **Clock.** The date, and the 24 hours behind "Earlier", come from the server's time, read each time, never from the phone. If it cannot be read, the list does not load. The list is read again every minute and when the phone returns to the app; the sheet every 15 seconds. When a reading fails, the last list stays with a warning that it may be out of date.
  - **A list cut short.** If the server holds more rows than it sent, the screen says so and shows none, rather than a list with doses missing.
  - **Waiting prescriptions** are read from `prescriptions` (of active residents); every dose is read from `v_dose_board`. A failure to read them is said, not hidden.
  - **Recording.** One tap on Given records it with the planned quantity, when nothing else is asked (CLAUDE.md: one tap). Skipped, Refused, a different quantity and a late entry open a short form. A Given tap is sent only after the sheet has read the dose again, so a quick double tap on the list cannot land on it.
  - **Retries.** The same attempt keeps its idempotency key and time, so sending it again after a lost reply cannot record twice. Anything changed makes a new attempt. If the reply was lost but the dose is saved, the sheet says so.
  - **Late entry (Missed, supervisor).** `reported_at` is when it happened, as reported (DATABASE_SCHEMA 3.8). The sheet asks for the real date and time and fills in nothing, so a late entry is never recorded as if it happened now. A supervisor cannot enter a dose after a void until T-027.
  - **Time of an entry made in time:** the server's time at the tap, not before recording opened.
  - The sheet is a screen at `/today/:id`, for caregivers and supervisors. An admin is not allowed.
- Consequences: new strings in `en.ts` (`doses`). The route and the board query are in API_DOCUMENTATION sections 2 and 6.
- Open for the medical reviewer: (1) one tap records Given and nothing can undo it until T-027; (2) a caregiver may record a different quantity with a reason, with no supervisor involved; (3) "Will stop on <date>" for a stop still ahead; (4) a waiting prescription shows only in its own section on Today and on the resident page, never as a dose; (5) Overdue and Missed doses of a stopped prescription can still be recorded, after the notice (D-060).

## D-072 Handover screen built on `v_dose_board`, without the `v_handover` view yet (Decided overnight by default; provisional, pending real clinical review, 2026-12-03)
- Context: T-028 in the tracker needs the views `v_handover`, `v_dose_history` and `v_dose_record_chain`, and depends on T-027 (not built). The owner's overnight instruction was to build the Handover list read-only from `v_dose_board`, with no migration. DATABASE_SCHEMA section 6 defines `v_handover` as the `v_dose_board` rows with `opens_at <= now()` and `scheduled_at >= now() - 24 hours` that are due, Overdue or Missed with no valid record, or were recorded after being Missed.
- Decision:
  - The Handover screen (SC-07, `/handover`) reads `v_dose_board` with exactly that filter, by the server's clock (`get_server_time`), and applies the same rules again in the app. When `v_handover` exists the screen may read it instead; nothing else changes.
  - Three parts, each with a count: **Not recorded** (due, Overdue, Missed; Overdue first, then Due, then Missed, oldest first), **Recorded after it was Missed**, and **Recorded with a different quantity**. A dose that is both is listed once, under "after it was Missed".
  - "Recorded with a different quantity" was added at the owner's request. FR-23 lists a recorded dose only when it was recorded after being Missed; D-069 says that does not change. The extra part does not change FR-23's rows, it adds a part. Flagged for the medical reviewer.
  - Waiting prescriptions (D-067) are shown at the top, with a count, as on Today.
  - A supervisor sees each row as a link to the record sheet (`/today/:id`); a caregiver sees the rows without a link (FR-23).
  - A list cut short is refused, as on Today (D-071).
- Consequences: no migration. Not built here: `v_handover`, `v_dose_history`, `v_dose_record_chain`, and the correction chain (T-027, T-029). TC-V-02's database part (the view) is still open.

## D-073 Resident history built on `v_dose_board`; no correction chain yet (Decided overnight by default; provisional, pending real clinical review, 2026-12-03)
- Context: the history part of SC-05 (FR-24) is part of tracker task T-028, with the views `v_dose_history` and `v_dose_record_chain`. The tracker's own T-029 is something else (the correction, void and re-entry screens, which need T-027). The owner's overnight queue asked for a read-only per-resident history from data that already exists, and to show corrections beside the original only if that data already exists.
- Decision:
  - The history is a section of the resident page (`/residents/:id`), read from `v_dose_board` for that resident, by `local_date` (inclusive), newest first, grouped under each date. It shows the status in words, who recorded and when, a different quantity, "Recorded after it was Missed", and "A record was removed" for a void. The default range is the last 7 days by the server's clock; the person can choose other dates.
  - **No chain of corrections is shown.** Nothing can write a correction or a void until T-027, so no such row exists in a real database. `dose_records` can be read by signed-in staff, but reading it from the screen would only be exercised against a mock. The row shows the record that stands now, and the line "This record was corrected." when that record is a correction. The original beside it is for the chain view (`v_dose_record_chain`) when T-027 and T-028's views exist.
  - A list cut short is refused, as on Today (D-071).
  - Caregivers and supervisors see the same history; which residents they see follows the resident page (D-045).
- Consequences: no migration. Open: `v_dose_history`, `v_dose_record_chain`, the chain display and TC-V-03's correction part.

## D-074 Two-session race tests: psql sessions in their own CI job (Decided overnight by default, 2026-12-03)
- Context: T-018 and the simultaneous parts of TC-E-06 and TC-E-09 need two database sessions at once. pgTAP has one. TESTING_STRATEGY section 1 names Vitest with two Supabase clients, but no integration harness exists, and building one needs a key for the temporary local stack.
- Decision:
  - The race tests are bash scripts in `supabase/tests/race/` that start real `psql` sessions on the temporary local stack, the way CI already does for the seed (the stack's built-in password, never a hosted project). One session takes a lock and holds it with `pg_sleep`; the other is started and the script waits until it is really blocked (`pg_stat_activity`) before the first commits. No fixed delay decides the order.
  - They run in a separate CI job `race`, on a stack of their own, so they cannot change the `database` job's count (`Files=18, Tests=798`). The job has `continue-on-error: true` until its first green run, because it was written without being able to run it. Remove that line then.
  - Fixtures are committed and never cleaned up (the stack is thrown away). Records cannot be deleted anyway.
- Consequences: no migration, no app code. TESTING_STRATEGY says Vitest; this replaces that for the race tests only. TC-D-06 and the two others are `written`, not run.

## D-075 Replacement screen (T-038): the owner's answers (Answered by owner, 2026-12-04; PROVISIONAL, pending real clinical review)
- Context: the questions left by the overnight run about T-038.
- Decision:
  1. The screen starts from a button on the prescription list. It does **not** copy the old prescription's medicine, strength, quantity, unit, note, doctor or round times into the form (FR-10: nothing is suggested). Only the resident and the start date (today) are filled in. The old prescription is shown read-only with the form.
  2. It lists the old prescription's doses from the new start date in two groups: **Will be cancelled** and **Will stay**.
  3. The confirmation says in plain words: the old prescription stops on the date; the doses that will be cancelled, as a list; the doses that stay and can still be recorded; and that the new prescription starts on the date.
  4. Errors have plain English in `en.ts`: `PRESCRIPTION_INACTIVE` says the prescription is no longer active and to ask the supervisor; `VALIDATION_FAILED` shows the field errors; an unknown code shows the general message.
- **Where the documents differ, they win.** The owner's words for group 2 were "not yet due and unrecorded" for the cancelled group. The database (D-025, D-059) cancels an unrecorded dose from the new start date whose **time is still ahead**, also when recording has already opened (Due). A dose whose time has passed is kept even while Due. The screen groups by that rule: *Will be cancelled*: unrecorded, never voided, and its time still ahead; *Will stay*: every other dose (time passed and Due, Overdue, Missed, recorded, voided).
- The start date is filled in with today and can be changed (the tracker's wording was "typed by the supervisor"; the owner's answer is later).
- `VALIDATION_FAILED` from the database: only the field it names is used, as a label from `en.ts`. The database's own text is never shown (CODING_STANDARDS).
- Open for the medical reviewer: is the confirmation wording right; may a supervisor replace a prescription that is waiting for confirmation (the database allows it, and the new one does not wait, TC-P-13)?

## D-076 Replacement screen: how it behaves (Accepted by default; provisional, pending real clinical review, 2026-12-04)
- Context: building T-038 on D-075.
- Decision:
  - The route is `/residents/:residentId/prescriptions/:prescriptionId/replace`, supervisors only. "Replace" is offered on the prescription list for an active resident, on a prescription that is active or whose stop is still ahead, and that has no replacement yet (D-049, D-054).
  - The old prescription is shown above the form (one column at 360 px).
  - The form refuses a start date before today, after a stop that is already waiting on the old prescription, or while an earlier prescription in the chain still runs. The database checks the same.
  - The confirmation is the check-against-the-note step with "What happens to the old prescription" added. The doses are read from `v_dose_board` (`prescription_id`, `local_date` from the start date) with the server's time, again every 15 seconds. **Replace cannot be pressed while that list cannot be read or was cut short.**
  - Only doses already on the schedule can be listed (the generator's horizon, about two days); the screen says so, and says that a dose whose time passes before saving will stay.
  - It also says that where an old dose stays for a round on a date, the new prescription adds none for it (D-019).
- Consequences: no migration; `create_prescription` with `p_replaces_id`.

## D-077 Corrections, voids and re-entry: how the database does it (Accepted by default; provisional, pending real clinical review, 2026-12-04)
- Context: T-027. FR-20, FR-14, DATABASE_SCHEMA 3.8, 5.1 to 5.3 and 6, API_DOCUMENTATION 1 and 3, D-017, D-057, D-059, D-070.
- Decision:
  - **Re-entry after a void of a dose that time has made Missed** is `recorded_after_missed` true (the column means "recorded while the dose was Missed"). The Missed mark is set if the minute job had not set it yet, with its `dose.missed` audit row, so the result does not depend on when the job last ran (FR-14).
  - **A correction of a standing record** is `recorded_after_missed` false: the dose was recorded, not Missed. The dose's Missed mark is never cleared. So "recorded after being Missed" for a dose is read from the dose's mark as well as from the standing record; screens must use both.
  - **No time limit** on a correction or a re-entry (DATABASE_SCHEMA 5.2). A stopped prescription or an inactive resident does not prevent either.
  - **Clock:** `correct_dose_record` reads the server clock after it has locked the dose and judges by it (D-070). A void takes its state from `m05_recompute_event` as built (D-059); if the dose turns Missed during a wait, the minute job stamps it and the screens already compute the state by time.
  - **Order of checks:** sign-in, supervisor, lock, key present, replay, `NOT_FOUND`, head, then the fields. `void_dose_record`: no record at all is `NOT_RECORDED`; another head than expected is `STALE_RECORD`; a head that is already a void is `NOT_RECORDED`. `correct_dose_record` on a dose with no record is `STALE_RECORD`.
  - **Returns:** `correct_dose_record`: `ok`, `record_id`, `state` `recorded`, `replayed`. `void_dose_record`: `ok`, `record_id`, `replayed` (no state: it may have changed since).
  - **Audit:** `dose.corrected` and `dose.voided`, entity `dose_record`, with `dose_event_id` and `supersedes_id` (and the outcome for a correction). Never the reason.
  - `m05_attach_record` is replaced by the new migration to accept a void (one update: no current record, no recorded time, the state from `m05_recompute_event`).
  - `v_dose_record_chain` is made in the same migration, with the columns of DATABASE_SCHEMA section 6. The tracker lists it under T-028; T-029's chain display needs it. `v_dose_history` and `v_handover` are still not built.
- Consequences: new migration `20261204100000_dose_corrections.sql`; tests `m06_03_corrections` (78), `m02_01` (+6 for the view), `m02_03` lists. No existing migration changed.
- **Open for the medical reviewer:** (1) should a dose that was recorded in time, removed as a mistake long afterwards and entered again, count as "recorded after it was Missed"? As built, it does. (2) Should corrections have a time limit? None is documented.
- Open for the owner: DATABASE_SCHEMA section 6 words `v_handover` with the column `recorded_after_missed` only; DATA_FLOW says "events recorded after being missed". When the view is built it should use the dose's mark too.

## D-078 Correction, removal and re-entry screens (Accepted by default; provisional, pending real clinical review, 2026-12-04)
- Context: T-029, on D-077.
- Decision:
  - A supervisor changes a record on the record sheet (`/today/:id`), reached from Today, Handover or the resident's history ("Open this dose"). Caregivers read; they have no buttons.
  - **Correct this record**, **Remove this record** and, after a removal, **Enter this dose again**. Nothing is filled in for a correction or a re-entry: what happened, the quantity, the real time and a reason are all typed (as for a late entry, D-071). The planned quantity is shown as text.
  - A removal says what it will do, needs a reason, and has its own button, "Yes, remove".
  - The form works on the record that was on screen when it opened. If another record stands by then, saving is disabled and says so; the database would refuse it too (`STALE_RECORD`).
  - A retry of the same attempt keeps its idempotency key.
  - Corrected or removed doses show **every entry**, the first one first, each with who, when and why, on the record sheet and in the resident's history. The one that counts is marked; earlier ones say "replaced, kept".
  - "Recorded after it was Missed" now also goes by the dose's Missed mark (D-077), on Today, the sheet and Handover.
- Consequences: no migration. Needs `20261204100000_dose_corrections.sql` applied before release: the history reads `v_dose_record_chain`.

## D-079 `v_handover` goes by the dose's Missed mark (Accepted by owner for this task; provisional, pending real clinical review, 2026-12-05)
- Context: DATABASE_SCHEMA section 6 worded `v_handover` by the column `recorded_after_missed`; DATA_FLOW section 5 says "events recorded after being missed". After a correction of a late entry the two differ (D-077).
- Decision: `v_handover` is the `v_dose_board` rows with recording open and a dose time in the last 24 hours that are due, overdue or missed with no valid record, or recorded with `recorded_after_missed` **or a Missed mark** (`missed_marked_at`). A corrected late entry stays on the list.
- The Handover screen keeps reading `v_dose_board` (D-072): it also shows the part "Recorded with a different quantity", which this view does not hold (FR-23). It applies the same Missed rule since D-078.
- Consequences: migration `20261205090000_v_handover.sql`; test `m07_02_handover`. Amends the `v_handover` row of DATABASE_SCHEMA.

## D-080 Round times and settings: how they are built (Owner chose admin and the whole of T-031; provisional, pending real clinical review, 2026-12-05)
- Context: T-031. Admin only, as FR-31 and the API say (the task prompt said supervisor; the owner chose the documents).
- Decision:
  - **D-066 is now followed by the code.** For `slot_changed`, `m05_cancel_events` cancels only unrecorded doses dated after today that are **not yet open** at the clock read after the locks. A dose already open keeps its old times, for a move and for switching a round time off.
  - **A move adds no dose today.** The generator used the round time's current value for every date, so moving a time later today could create a new dose today for a prescription that had none, against the locked rule. `round_slots` gets `time_changed_on` and `time_changed_for` (the prescriptions that used it at the move). The generator skips that day for those, unless the prescription already had a dose for that round that day, also a cancelled one (so a confirmation after a reactivation still brings it back). A prescription made after the move gets today's dose at the new time, as DATABASE_SCHEMA 5.3 says.
  - **Limits.** The four minute settings are 1 to 1440 (one day). The documents give only the minimum; a larger value could open every dose at once or stop generation.
  - A round time label is 1 to 200 characters, stored trimmed. Two round times in use cannot share a time (`VALIDATION_FAILED`). Switching one off while an active prescription, or one with a stop still ahead, uses it is `SLOT_IN_USE`. A rename or a new position changes no dose.
  - Audit: `slot.created` (no details), `slot.updated` (`time_changed`, `active_changed`, `active`, and `events_cancelled` when doses were looked at), `settings.updated` (`times_changed`, `events_updated`). No names or labels.
  - `update_settings` rewrites stored dose times only when early, overdue or missed minutes change, and only for doses not yet open (D-026).
  - The screen asks before a new time or switching off, and before new early, overdue, missed or late-entry values, saying which doses they reach.
- Consequences: migration `20261205100000_settings_and_round_times.sql` (adds two columns; replaces `m05_cancel_events` and `m05_generate_events`, copied by script with only the named conditions added).
- **Open for the medical reviewer:** (1) is one day the right upper limit? (2) a dose already open keeps its old time even when the round is switched off: right?

## D-081 Staff accounts: how they are built (Owner chose roles at creation only; accepted by default otherwise; provisional, pending real clinical review, 2026-12-05)
- Context: T-030. The tracker lists T-023 as a dependency; only the "no notifications after deactivation" part of TC-A-08 needs it, and stays open.
- Decision:
  - **A role is set when the account is created and cannot be changed** (as documented). Nobody is ever deleted: there is no function or button for it.
  - `create_staff_profile` is executable by `service_role` only and checks again that `p_actor` is an active admin. `p_role` is text. A user id with no sign-in account, or with a profile already, is `VALIDATION_FAILED`. Audit `staff.created` with the role only.
  - `set_staff_active`: admin only; deactivating yourself is `VALIDATION_FAILED`. One staff change runs at a time and the caller's role is read after the wait, so two admins cannot deactivate each other and leave none.
  - `complete_password_change`: any active staff, for their own row.
  - `admin-create-staff` answers `{ ok: true, user_id, temporary_password }`, or `{ ok: false, code }` with `NOT_AUTHENTICATED` (401), `FORBIDDEN` (403), `VALIDATION_FAILED` (400), `EMAIL_EXISTS` (409) or `STAFF_CREATE_FAILED` (500). The temporary password is 16 random characters. Its steps are in `handler.ts`, tested without the runtime; `index.ts` connects them to Auth and the database. It allows any web origin: it acts only on the caller's own token.
  - The screen shows the temporary password once and does not keep it. The role list has no preselection.
  - An account still marked `must_change_password` sees only the "Choose your own password" screen (at least 10 characters since 6 Dec 2026) until it is done. A screen control only (D-023). Offline, nobody is held back.
- Consequences: migration `20261205110000_staff_functions.sql`; Edge Function `supabase/functions/admin-create-staff` (**not deployed, never run**).
- Open for the owner: seeded demo accounts and the first hand-made admin carry `must_change_password` true, so they meet the password screen at their first sign-in.

## D-082 Push subscriptions: the first part of T-023 (Scope set by the owner; accepted by default otherwise, 2026-12-05)
- Context: the owner asked for the subscription table and its register and unregister functions only. The notification log, the planner, the claim and complete functions, the two service-only functions (D-037), sending, keys and the Edge Function are not built. D-008 (the push library) is still open and is not needed yet.
- Decision:
  - The functions are the documented `save_push_subscription` and `remove_push_subscription`.
  - Each person reads only their own rows, whatever their role.
  - The endpoint must be an `https://` address without spaces, at most 2000 characters (the sender will call it); the two keys at most 200; the browser description is cut to 500.
  - Registering an endpoint again renews that one row and clears `disabled_at`. If it belonged to someone else (a shared phone), it moves to the caller and its `last_success_at` is cleared.
  - Removing is not an error when there is nothing of the caller's to remove (`removed` false). Returns: `subscription_id`; `removed`.
  - Audit `push.subscribed` and `push.unsubscribed` with no details: never the address or a key.
- Consequences: migration `20261205120000_push_subscriptions.sql`. T-023 stays `in_progress`. `last_success_at` exists and nothing sets it (still open from D-037).

## D-083 Demo data for the hosted dev project (Accepted by default, 2026-12-04)
- Context: the demo needs synthetic data on the hosted dev project. The owner asked for a re-runnable script that removes only its own demo rows first. Dose records are append-only and no row is ever deleted (CLAUDE.md sections 2 and 3), so removing them would need the protecting trigger switched off.
- Decision: `supabase/demo/demo_seed.sql`, pasted into the SQL editor of the dev project by the owner. It deletes and changes nothing it finds: a second run adds only what is missing (doses for the new today and yesterday, entries for doses that have none), and never puts an ordinary entry over a Missed mark. It refuses to run unless `app_settings.is_demo` is true. Residents and prescriptions are found again by fixed ids and idempotency keys; staff by role. Past doses and past entries go into the tables directly, because the app's functions work only at the present time; prescriptions, the late entry (when still inside the limit) and the correction go through the app's functions.
- Consequences: one change to existing rows: a demo resident's room that starts with "Room " loses that prefix, because the app writes "Room" itself. DIRECTORY_STRUCTURE rule 6 now names this second script; D-038 (`seed.sql` never on a hosted project) is unchanged. Trial runs stay in History. To start clean, the owner would need a new project. The script is not a migration and is never run by CI.

## D-084 `admin-create-staff` answers two web origins only (Chosen by the owner, 2026-12-04)
- Context: the function allowed any web origin (D-081 shipped it so; the owner was asked).
- Decision: browser access is allowed only to `https://caredose-mini.pages.dev` and `http://localhost:5173`. Any other origin gets no `Access-Control-Allow-Origin`, so a browser refuses the call. Preview addresses of Cloudflare Pages are not included. This limits browsers only; who may create staff is still decided from the caller's own token (D-037).
- Consequences: redeploy the function. A new app address needs a code change.

## D-085 The demo accounts keep the default minutes in Settings (Accepted by default, pending owner review, 2026-12-04)
- Context: the state-round demo uses the demo seed and [DEMO_SCRIPT.md](DEMO_SCRIPT.md). TEST_CASES section 4 and the DEPLOYMENT checklist describe a different demo, with short thresholds and push alerts, which are not built.
- Decision: for the state-round demo, nobody changes the minutes in Settings from the defaults (recording opens 60 before, reminder 10 before, Overdue after 30, Missed after 120, late entry 12 hours, 48 hours ahead). The seed's round times are chosen to show Missed and Overdue with these. TEST_CASES section 4 is unchanged and still describes the full demo.
- Consequences: the states depend on the clock; DEMO_SCRIPT gives the times. The web origins `admin-create-staff` answers are decided in D-084, which stands as chosen by the owner and gets no second entry.

## D-086 Trial runs of the demo seed (Accepted by default, pending owner review, 2026-12-04)
- Context: the seed has never been run, and dose records cannot be deleted (D-083).
- Decision: do one trial run on the dev project the day before the demo, then run it again on the morning of the demo, between 8:20 and 8:40 AM. Nothing from the trial is removed or edited by SQL. What the trial leaves (History entries, that evening's unrecorded doses shown as Missed) stays and is explained if asked. If the script fails, nothing is saved; keep the error text and fix the script, not the data.
- Consequences: after a trial, the seeded correction is dated two days back (DEMO_SCRIPT says how to make one dated the day before).

## D-087 A public page at "/" (Chosen by the owner, 2026-12-04)
- Context: a visitor who opened the address saw only a password form.
- Decision: "/" shows a public page to someone who is not signed in. Signed-in staff are sent to their first screen as before; sign-in is at `/sign-in`, and the installed app still opens `/today`. The page makes no request and reads no data. It states only: what is built, what is not (push alerts, production deployment, clinical review), and published figures each with its source. Its text is in `en.ts` and passes the wording test. Motion is only on this page, in CSS, and off for people who ask for reduced motion; no medication screen moves.
- Consequences: the figures are those the owner listed. They were checked on 2026-12-04 against search results, not by reading each source in full. For the Indian hospital review, the page says its 34.11% median comes from the studies that reported that rate, not all 40, and dates the paper 2025 (the owner's wording said 40 studies and 2026).

## D-088 No DEMO DATA banner (Chosen by the owner, 2026-12-04)
- Context: D-030 and D-031 had every screen show a yellow DEMO DATA banner unless `VITE_DEMO_MODE` is `false`.
- Decision: the app no longer draws the banner anywhere, including the picture of a phone on the public page. This replaces the banner part of D-030 and D-031. `VITE_DEMO_MODE` and `app_settings.is_demo` stay. Data stays synthetic, and the demo residents and medicines keep "DEMO" in their names.
- Consequences: signed-in screens no longer say by themselves that the data is invented; only the names do. The public page and the sign-in screen still say it. A home with real data is still not allowed.

## D-089 MIT licence (Chosen by the owner, 2026-12-04)
- Context: replaces the open D-014.
- Decision: the repository is under the MIT licence, "Copyright (c) 2026 CareDose contributors" (`LICENSE`). `package.json` names the licence and has no author field.
- Consequences: anyone may use, change and share the code, keeping the notice. It comes with no warranty, and nothing here makes the app fit for real health data.

## D-090 Security audit follow-ups: headers file and a 10-character password policy (Owner asked for "fix all", 2026-12-06)
- Context: the security audit of 6 Dec 2026 found no `_headers` file (the CSP in SECURITY section 6 was only described) and a 6-character, no-rules Auth password policy.
- Decision: `public/_headers` sets CSP (`connect-src` limited to the app and `https://*.supabase.co`), nosniff, referrer, permissions and HSTS headers, and keeps `sw.js` uncached. `supabase/config.toml` now requires 10 characters with letters and digits; the change-password form and its message match (10). Generated temporary passwords (16 characters with capital, small letter and digit) already meet it.
- Not changed: D-023 stays. Making the server enforce `must_change_password` would lock out every row that defaults to true, including every pgTAP fixture and the seeded demo accounts, and cannot be run without Docker here. It needs its own owner decision and a CI-checked migration (see KNOWN_LIMITATIONS).
- Open for the owner: the hosted Supabase project has its own Auth password settings (set the same rule in the dashboard); once the project exists, replace the wildcard Supabase origin in `_headers` with the project origin.
