# Testing strategy

The database holds the rules, so most tests are database tests. Test cases and their IDs are in [TEST_CASES.md](TEST_CASES.md); acceptance criteria per module are in [MODULE_BREAKDOWN.md](MODULE_BREAKDOWN.md).

## 1. Levels

| Level | Tool | Covers | Runs |
|---|---|---|---|
| Database | pgTAP via `supabase test db` on a temporary local stack in GitHub Actions | Constraints, append-only triggers, RLS per role (allowed and denied), every function (success, each error code, role denial, idempotent replay, audit row), effective-state boundaries, generation idempotency, notification planning and dedupe | Every change to `supabase/` |
| Concurrency | Bash scripts that start real `psql` sessions on the temporary local stack in a separate GitHub Actions job (D-074; `supabase/tests/race/`) | Two parallel `record_dose` calls give exactly one record; generator versus stop, deactivation and slot edit leaves no live event behind (TC-E-06); two supervisors on one record (TC-D-13); two workers claiming notifications (TC-N-08); job versus record (TC-E-09) | Before M06 and M08 are done and on any change to those areas |
| Unit and component | Vitest, React Testing Library, jsdom | Zod schemas, time formatter, `mapRpcError`, idempotency-key helper, components and hooks (error mapping, disabled while pending) | Every change to `src/` |
| End to end | Playwright, Chromium with a 360 by 800 mobile viewport, `@axe-core/playwright` | The demo flow, role navigation, offline banner, accessibility of every screen | When a screen changes and before demos |
| Wording | Vitest scan of `src/shared/i18n/en.ts` | No forbidden clinical or reassurance words | Every `npm run test` |
| Manual device | Android Chrome, iPhone Home Screen app | Install, push delivery, lock-screen text, tap-through, small-screen layout | Milestones 0, 4 and 6; day before the demo |

## 2. Rules

1. Tests ship in the same change as the code (CODING_STANDARDS section 7).
2. pgTAP tests use roles realistically: `set local role authenticated` with `request.jwt.claims` set to a seeded user; never test as superuser except for setup.
3. Time-dependent tests pass an explicit `p_now` to `dose_effective_state` and control `scheduled_at` instead of sleeping.
4. Each function test lists every error code the function can raise in API_DOCUMENTATION and asserts it.
5. Tests use synthetic data only; fixtures live in test files or `supabase/tests/`, never in production seed unless they are part of the demo.
6. A failing test is fixed or the requirement is changed through DECISIONS; tests are never deleted or weakened to pass.
7. An AI agent must run the checks and report real results; if a tool cannot run, it says so.

## 3. Quality gates

| Gate | When | Command |
|---|---|---|
| Task done | Each task | `npm run check` (plus `npm run test:e2e` if a screen changed) and, for database changes, a green CI database job (D-035) |
| Milestone done | End of milestone | All of the above plus the module acceptance criteria listed in IMPLEMENTATION_PLAN |
| Release to demo | 15 and 16 Dec | All checks, full Playwright run, manual device pass, DEPLOYMENT pre-demo checklist |

## 4. Wording check

Forbidden words in user-visible text (case-insensitive, allowing only an explicit allow-list entry with a reason): `safe`, `safely`, `genuine`, `authentic`, `verified`, `approved`, `recommended dose`, `diagnos`, `prescribe` (except in "prescription" which is allowed), `should take`, `normal dose`. The required sentence "You are confirming what you did. CareDose cannot check that the medicine was taken." must appear on the record sheet.

## 5. Accessibility

axe checks on SC-01 to SC-10; manual keyboard pass on the record sheet; check state text plus icon on Today, Handover and History; check 200% text zoom does not clip the record buttons.

## 6. Test data

`supabase/seed.sql` runs on local and CI stacks only (D-038); the demo on the hosted project is set up through the app. The final seed (T-033) provides synthetic staff (one of each role), 6 to 8 residents, slots (08:00, 13:00, 20:00), prescriptions and events positioned to show every state during a demo. Past states (Overdue, Missed, recorded) do not come from normal generation, which never creates past events, so test fixtures insert them directly with consistent stored times, records and stamps. For the demo, follow TEST_CASES section 4: the admin sets short thresholds (Overdue after 2 minutes, Missed after 4) and then creates a new demo slot a few minutes ahead, so Overdue and Missed appear within minutes. Moving an existing slot does not help today (D-018). Restore the defaults (30 and 120) afterwards.

## 7. Out of scope for v1 tests

Load testing, penetration testing by a third party, multi-home scenarios, offline queues (not built), localisation.
