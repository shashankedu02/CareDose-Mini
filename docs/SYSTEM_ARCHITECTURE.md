# System architecture

A modular monolith: one installable React web app and one Supabase project. Rules live in Postgres; the browser reads and calls functions.

## 1. Context

```mermaid
flowchart LR
  CG[Caregiver phone<br/>PWA] -->|HTTPS| SB
  SV[Supervisor phone<br/>PWA] -->|HTTPS| SB
  AD[Admin phone or laptop<br/>PWA] -->|HTTPS| SB
  subgraph SB[Supabase project]
    AUTH[Auth]
    REST[PostgREST<br/>read only, RLS]
    RPC[Database functions<br/>all writes]
    DB[(Postgres)]
    CRON[pg_cron]
    EF[Edge Functions<br/>send-push, admin-create-staff]
  end
  CRON -->|minute tick| RPC
  CRON -->|pg_net| EF
  EF -->|Web Push| PUSH[Browser push services]
  PUSH --> CG
  PUSH --> SV
  CF[Cloudflare Pages<br/>static hosting] --> CG
```

## 2. Components

| Component | Responsibility | Does not do |
|---|---|---|
| PWA (`src/`) | Screens, role-aware navigation, form validation for speed, offline banner, install, push subscription | Business rules, direct table writes |
| Service worker (`src/sw.ts`) | Precache app shell, receive `push`, show notification, handle `notificationclick`, update prompt | Hold notification text templates (it shows what it receives) |
| Auth | Email and password sessions, JWT | Role decisions (the database looks the role up) |
| PostgREST | Read tables and views, filtered by RLS | Any insert, update or delete |
| Database functions (RPC) | Every write: role check, idempotency, row locks, validation, audit, in one transaction | UI formatting |
| pg_cron | Minute job: `advance_dose_states`, `plan_notifications`, `dispatch_notifications`; every 5 min `retry_push`; every 30 min `m05_generate_events`; daily `retention` | Anything needing secrets directly |
| Edge Function `send-push` | Claim queued notifications, list subscriptions, encrypt and send Web Push, mark results, disable dead subscriptions, all through service-only functions (D-037) | Decide who gets what (the plan is already in `notification_log`) |
| Edge Function `admin-create-staff` | Check the caller with the caller's own login; create an auth user with the service role, then call `create_staff_profile`; delete the auth user if that fails | Run for non-admins |
| Cloudflare Pages | Serves the built PWA over HTTPS | Server code |

## 3. Layers and boundaries

```
UI screens  ->  feature hooks (TanStack Query)  ->  Supabase client
                                                     |-- select from tables/views   (reads)
                                                     |-- rpc('function')            (writes)
                                                     |-- functions.invoke(...)      (admin-create-staff)
Database: tables + RLS + functions + cron  (the rules)
```

Boundary rules:

1. The browser has `select` only on tables; every write is an RPC. Enforced by revoking insert/update/delete from `anon` and `authenticated`.
2. A feature folder never imports another feature's internals. Shared code lives in `src/shared/`.
3. Database functions are `security definer` with `set search_path = ''`; they derive the caller and role themselves and never trust IDs for authority.
4. Time rules (due, overdue, missed) have one formula (`dose_effective_state`) used by views and functions.
5. Edge Functions are thin: authenticate, re-check role, do one thing (`admin-create-staff` is the one allowed two-step: Auth admin API, then one RPC, with compensation).
6. Only M05 writes `dose_events`; other modules call its `m05_*` functions.
7. Functions that change who has events take one shared advisory lock, so the generator cannot race a stop, deactivation, slot or settings change.

## 4. Modules

| Code | Module | Owns (tables) |
|---|---|---|
| M01 | foundation | project tooling, CI scripts, migrations folder, seed |
| M02 | access | `staff_profiles`, `app_settings`, `round_slots`, `audit_log`, `v_staff_names` |
| M03 | residents | `residents` |
| M04 | prescriptions | `prescriptions`, `prescription_slots` |
| M05 | dose events | `dose_events` (the only writer, through the `m05_*` functions), the generation and state jobs, the shared advisory lock |
| M06 | recording | `dose_records` |
| M07 | views | `v_dose_board`, `v_handover`, `v_dose_history`, `v_dose_record_chain` and their screens |
| M08 | notifications | `push_subscriptions`, `notification_log`, `send-push` |
| M09 | shell | layout, navigation, banners, error mapping, install, i18n |
| M10 | demo and deploy | seed data, deployment, demo script |

Details, dependencies and acceptance criteria: [MODULE_BREAKDOWN.md](MODULE_BREAKDOWN.md).

## 5. Key design choices

| Choice | Why | Record |
|---|---|---|
| Materialised dose events | Missed and handover need a row per expected dose; counting "what should have happened" from schedules at read time is fragile | D-003 |
| Effective state computed at read time as well as stored | The screen is exact between cron ticks; the stored stamps give "missed at" for audit | D-004 |
| All writes via database functions | One transaction for fact plus audit, role check and idempotency in one place | D-002 |
| Append-only `dose_records` | Honest history; corrections never erase | D-005 |
| Online first | Offline queues create conflicting records; a clear offline message is safer for v1 | D-006 |
| No custom JWT role hook | Role is looked up in `staff_profiles` by the database; fewer moving parts | D-007 |

## 6. Quality attributes

Integrity (constraints, locks, RLS, append-only triggers), safety (no clinical logic, wording rules), simplicity (one loop, 11 tables, two Edge Functions), cost (free plans), testability (database tests with pgTAP, UI with Vitest, flows with Playwright).

## 7. Extension points

Future modules plug in as new tables and functions plus a new feature folder without changing the loop: stock per resident, CDSCO batch alerts, resident reminder devices, follow-ups, reports. See [FUTURE_SCOPE.md](FUTURE_SCOPE.md).
