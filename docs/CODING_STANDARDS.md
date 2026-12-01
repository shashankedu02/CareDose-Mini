# Coding standards

Applies to humans and AI agents. When in doubt, choose the simpler option and keep the safety boundary.

## 1. General

- Smallest change that fully solves the task. No speculative features, no unused abstractions.
- Names say what things are. Comments explain why, not what. Reference requirement IDs (for example `FR-16`) where a rule comes from them.
- No dead code, no commented-out code, no TODO without a TASK_TRACKER entry.

## 2. TypeScript and React

- TypeScript strict; no `any` without a comment saying why; no non-null `!` without a reason.
- Function components and hooks. One hook per query or mutation, named `useThing`.
- Server data through TanStack Query; component state through React state; no global store.
- Forms: React Hook Form with Zod schemas in `schemas.ts` that mirror database validation (API_DOCUMENTATION 3.1). The database is still the authority.
- Writes: create the idempotency key when the user opens the action, reuse it on retry, disable the button while pending, and invalidate affected queries on success.
- Errors: one `mapRpcError()` switches on the error code and returns a message from `en.ts`. Never show raw error text, stack traces or database messages.
- Feature folders import only from other features' `index.ts`; shared code goes in `src/shared/`.
- No direct `supabase.from(...).insert/update/delete` in the browser (lint rule).

## 3. UI and wording

- Phone first at 360 px; touch targets at least 48 px; WCAG 2.2 AA contrast.
- State is text plus icon, never colour alone.
- Round screens (`src/features/doses/**`) are light and fast: no animation or chart libraries, no images, no blur; only CSS transitions of `transform` or `opacity` up to 200 ms; respect `prefers-reduced-motion`.
- All UI text in `src/shared/i18n/en.ts`.
- Words: "resident" (never "patient"), "supervisor", "caregiver", "Given", "Skipped", "Refused", "Overdue", "Missed", "Round", "Handover".
- Never write copy that implies clinical judgement: no "safe", "recommended dose", "normal", "should take". The record screen shows: "You are confirming what you did. CareDose cannot check that the medicine was taken."

## 4. Time

- Store `timestamptz` (UTC). Convert only at display through `src/shared/lib/time.ts`.
- Send timestamps to the database as ISO strings with offset.
- Never compute due, overdue or missed in the browser for decisions; display the database `effective_state`.

## 5. SQL and migrations

- One concern per migration; named `YYYYMMDDHHMMSS_<concern>.sql`; never edit a merged migration, add a new one.
- Table creation, `enable row level security`, grants and select policies are in the same migration.
- After creating tables: `revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;` and grant `select` only as per DATABASE_SCHEMA section 7. After creating each view: `revoke all on <view> from public, anon, authenticated; grant select on <view> to authenticated;`.
- "Today" in SQL is always `(now() at time zone 'Asia/Kolkata')::date`; never `current_date`, and never in a table check.
- Names: `snake_case`, plural tables, `p_` prefix for function parameters, verbs for functions.
- Function template: `language plpgsql security definer set search_path = ''`; resolve caller with `current_staff_id()`; check role and active; handle idempotency; lock rows `for update`; validate; write facts; update caches; `write_audit`; return JSON; raise `P0001` with the documented codes only. Fully qualify every object (`public.table`).
- Revoke execute from `public, anon, authenticated` on internal functions; grant execute to `authenticated` only on the client-callable ones.
- Append-only tables get the `forbid_update_delete` trigger in the migration that creates them.
- Only M05 writes `dose_events`, through `m05_generate_events`, `m05_cancel_events`, `m05_attach_record`, `m05_recompute_event`. Any function that can change who has events takes `pg_advisory_xact_lock(hashtextextended('dose_events_maintenance', 0))` first.
- Catch unique and check violations inside functions and raise the documented code; raw database errors never reach the client.
- Helper functions called by RLS or invoker views must be `security definer` and have `EXECUTE` granted to `authenticated`; everything internal has it revoked.

## 6. Edge Functions

- TypeScript, thin: verify the caller (JWT or shared secret), re-check the role in the database, do one thing, return a small JSON.
- Secrets only from the environment. Never log request bodies, payloads, keys or names.
- Handle errors explicitly and return codes from API_DOCUMENTATION.

## 7. Testing expectations

| Change | Tests that go with it |
|---|---|
| Table, constraint, trigger, RLS, grant | pgTAP: constraint holds; RLS allowed and denied per role; append-only trigger raises |
| RPC function | pgTAP: success, each error code it can raise, role denial, idempotent replay, audit row written |
| Concurrency-sensitive function | Integration test: two parallel calls produce exactly one record |
| Hook or component | Vitest and Testing Library, including error mapping and disabled-while-pending |
| Screen or flow | Playwright on a mobile viewport with an axe check |
| Wording | Automated check that user text never contains forbidden words (see TESTING_STRATEGY) |

## 8. Git

- Small commits with a plain imperative message, for example "Add record_dose function with idempotency".
- Commit only when the owner asks. Never push, rebase published history or change remotes unasked.
- Do not add `Co-Authored-By`, "Generated with", `Claude-Session` or similar lines, and do not list an AI tool as author or contributor anywhere.
- Never commit `.env*` (except `.env.example`), keys, dumps or `.claude/settings.local.json`.

## 9. Documentation duty

In the same change as the code: TASK_TRACKER status; DEVELOPMENT_LOG entry; DATABASE_SCHEMA or API_DOCUMENTATION if a contract changed; CHANGELOG if user-visible; DECISIONS if a locked choice or a package changes.

## 10. Review checklist

- [ ] Safety boundary intact (no clinical logic, no manual Missed, no names in notifications)
- [ ] Browser makes no direct writes; function checks role and activity
- [ ] RLS and grants correct; append-only respected
- [ ] Idempotency key used; duplicates impossible
- [ ] Error codes mapped to messages; strings in `en.ts`
- [ ] Time handled in UTC and shown in Asia/Kolkata
- [ ] Tests added and passing; checks actually run
- [ ] Docs updated; no secrets; synthetic data only
