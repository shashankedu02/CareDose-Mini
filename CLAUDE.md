# CLAUDE.md: instructions for building CareDose (Mini)

Read this file first in every session. It says what must stay true and where the details live. The documents it links to own the details; if this file and an owning document disagree, stop and report the conflict.

## 1. What this project is

CareDose is a phone-first installable web app (PWA) for **small old-age homes and orphanages in India**. It solves **one problem**: making sure every scheduled medicine dose ends as **recorded by a person or flagged Missed**, and that the right person is told in time.

The one loop (nothing else is in v1):

1. A supervisor enters a prescription and its times.
2. The caregiver gets a notification at dose time and sees a round list.
3. One tap records Given, Skipped or Refused. A dose can be recorded once. Duplicates are impossible.
4. Not recorded 30 min after the time becomes Overdue; 2 h after becomes Missed (set by the system only) and the supervisor is alerted.
5. Handover list and per-resident history. Corrections sit beside the original; nothing is deleted.

Owners and deadlines: team CareBridge (B S Shashank Aradhya, Amrut Nanda, Vishwas KR as medical reviewer). One codebase serves three submissions: MedCypher 2026 grand finale (**17 Dec 2026, 9:00 AM IST**), the VTU community project (1BCP308, SDG 3) and the Viksit Bharat Young Leaders Dialogue state round (needs a fully working version). Current phase and next task: [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md), [docs/TASK_TRACKER.md](docs/TASK_TRACKER.md).

## 2. Safety boundary (never cross)

CareDose **records what people report and coordinates work**. It is not a clinical system.

| Never | Always |
|---|---|
| Diagnose, prescribe, suggest, calculate or change a dose | Store the prescription exactly as the supervisor enters it from the doctor's note |
| Check allergies or interactions | Show any allergy note as plain text for people to read |
| Claim a dose was swallowed | Show: "You are confirming what you did. CareDose cannot check that the medicine was taken." |
| Let anyone type or select `missed` | Derive Missed from the clock (system state only) |
| Delete or overwrite a dose record | Add a correction or void row that points to the original |
| Put resident or medicine names in a notification | Send counts, times and an in-app link only |
| Use real resident data anywhere | Use synthetic data marked DEMO |

If a request would cross this boundary, stop and tell the owner.

## 3. Locked decisions

Do not change these without a new entry in [docs/DECISIONS.md](docs/DECISIONS.md) approved by the owner.

| Area | Decision |
|---|---|
| Stack | React + TypeScript (strict) + Vite PWA, Supabase (Postgres, Auth, RLS, DB functions, pg_cron, Edge Functions), Web Push, Cloudflare Pages. Free plans only |
| Roles | `caregiver`, `supervisor`, `admin`. Residents are data, not users |
| Writes | Only through database functions (RPC) or the two Edge Functions. The browser never inserts, updates or deletes directly |
| Thresholds | Recording opens 60 min early; reminder 10 min before; Overdue +30 min; Missed +2 h; all in `app_settings`, stored per dose event at generation (settings changes never rewrite started events; Missed is sticky) |
| Records | Append-only. One original per dose event; corrections and voids add rows; after a void only a supervisor re-enters the dose through a correction |
| Changes | Slot changes apply from the next local day; prescription stop and replace use a supervisor-chosen effective date and cancel only scheduled or due unrecorded events |
| Platform | Phone first, online first (clear offline message, no offline logging), English only (strings in one file) |
| Scale | One home per deployment; no multi-home UI |
| Time | Store `timestamptz` (UTC). Schedule times are `time` in `Asia/Kolkata`. Display 12-hour, for example "8:00 AM" |
| Data | Synthetic only in repo, demos and screenshots |

**Not in v1** (do not build, do not stub): stock and batches, CDSCO batch alerts, resident reminder devices or scanning, follow-ups, CSV or analytics reports, SMS/WhatsApp, offline logging, other languages, photos or biometrics, OCR, voice, family view, interaction checks, billing, multi-home. Parking place for them: [docs/FUTURE_SCOPE.md](docs/FUTURE_SCOPE.md).

## 4. Read before you work on X

| Working on | Read first |
|---|---|
| Anything | This file, [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md), [docs/CODING_STANDARDS.md](docs/CODING_STANDARDS.md) |
| Which module to build and its acceptance criteria | [docs/MODULE_BREAKDOWN.md](docs/MODULE_BREAKDOWN.md), [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) |
| Table, enum, index, trigger, view, cron job | [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) (the contract) |
| RPC or Edge Function | [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) |
| Data movement, states, notifications | [docs/DATA_FLOW.md](docs/DATA_FLOW.md) |
| RLS, grants, secrets | [docs/SECURITY.md](docs/SECURITY.md) |
| Folders and file names | [docs/DIRECTORY_STRUCTURE.md](docs/DIRECTORY_STRUCTURE.md) |
| Packages, env vars, local setup | [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md), [docs/CONFIGURATION.md](docs/CONFIGURATION.md), [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) |
| Tests | [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md), [docs/TEST_CASES.md](docs/TEST_CASES.md) |
| Deploy, demo day | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Something broke | [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| Why a choice was made | [docs/DECISIONS.md](docs/DECISIONS.md) |
| All documents | [docs/DOCUMENTATION_INDEX.md](docs/DOCUMENTATION_INDEX.md) |

Exact table, column, enum and function names come from DATABASE_SCHEMA and API_DOCUMENTATION only. Do not invent names.

## 5. Architecture boundaries

- Rules live in Postgres. The PWA validates for speed; the database enforces.
- PostgREST is **read only** (RLS filtered; views are `security_invoker`, except owner-run `v_staff_names`, and every view is `select`-only). Every write is an RPC.
- Feature folders under `src/features/<module>/` own their screens, hooks and schemas. A feature never imports another feature's internals; share through `src/shared/`.
- A module never writes another module's tables except through the contracts in [docs/MODULE_BREAKDOWN.md](docs/MODULE_BREAKDOWN.md).
- Edge Functions stay thin: authenticate, re-check role, call one RPC or one outside service. The documented exceptions are `admin-create-staff` (Auth admin API, then `create_staff_profile`, with compensation) and `send-push` (claim, list subscriptions, send, complete, disable dead ones; D-028, D-037). `service_role` has no table privileges: Edge Functions use service-only functions (D-037).
- Only M05 writes `dose_events` (through `m05_*` functions); functions that change who has events take the shared advisory lock (see docs/DATABASE_SCHEMA.md 5.3).
- Round screens (`src/features/doses/` list and action sheet) stay light and fast: no animation libraries, no images.

## 6. Working method

1. Take the next task from TASK_TRACKER (one module, one task). Do not start a later module early.
2. Read the owning documents. If a requirement is missing or contradicts another, ask the owner; do not guess.
3. Write the migration or code **and** its tests in the same change.
4. Run the checks in section 7. Fix failures before moving on.
5. Update docs in the same change: TASK_TRACKER (status), DEVELOPMENT_LOG (what changed, decisions, open points), DATABASE_SCHEMA or API_DOCUMENTATION if a contract changed, CHANGELOG for user-visible changes, PROJECT_STATUS at the end of a session.
6. Keep changes small. Never refactor unrelated code. Never add a package not listed in DEPENDENCIES without a DECISIONS entry.

## 7. Done means (run before saying a task is done)

```
npm run lint
npm run typecheck
npm run test          # Vitest
npm run db:test       # pgTAP, local stack only: needs Docker (runs in GitHub Actions)
npm run test:e2e      # Playwright, only when a screen changed
```

Database tests run in GitHub Actions against a temporary local Supabase stack; no test runs against a hosted project (D-035). `npm run db:test` works only where Docker exists, so on a PC without Docker say it could not run here and report the CI result only if you have seen it. The hosted dev project is for the app only. `npm run db:push` applies migrations to the linked project and is run by the owner. `npm run db:types` regenerates the database types from the linked project. Test files must run inside `begin;` and `rollback;`.

If a check cannot run (for example there is no Docker), say so. Never claim a check passed unless you ran it.

## 8. Git, database and attribution rules

- **Stop and ask the owner before any command that changes a hosted project** (push, deploy, set secrets, reset). Approval covers that one command only; the deny rules in `.claude/settings.json` still apply.
- **Linking is always done by the owner.** It is needed only for the app and for the owner's `db:push`. An agent never runs `login` or `link`, links only ever the dev project in this repository, and runs `db:types` only after the owner has linked it. Database tests need no link (D-035).

- Commit only when the owner asks. Never push, force-push, rebase published history or change remotes without explicit permission.
- Commits are authored by the owner. **Do not add** `Co-Authored-By`, `Generated with`, `Claude-Session` or any similar trailer or footer to commits, pull requests, files or docs. Do not list Claude or any AI tool as author, contributor or maintainer anywhere (README, package.json, LICENSE, CHANGELOG). `.claude/settings.json` blanks the attribution for this reason.
- Never commit `.env*` (except `.env.example`), keys, dumps or `.claude/settings.local.json`.

## 9. Style of answers

Be brief. Say what changed, what you ran and what is left. Say plainly when something is untested. Use "resident" (never "patient"), "supervisor", "caregiver", "Given", "Skipped", "Refused", "Overdue", "Missed", "Round", "Handover".
