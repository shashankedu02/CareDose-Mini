# CareDose (Mini)

**Every dose accounted for.** A phone-first web app that helps small old-age homes and orphanages in India make sure each scheduled medicine dose is either recorded by a person or flagged as Missed, and that the right person is told in time.

> Status: documentation complete, application code not started. See [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).
> Demo data is synthetic. This is a record-keeping and coordination tool, not medical advice.

## The one problem

In a care home, many residents take many medicines at the same times, and afterwards nobody can easily tell whether a dose was given, skipped, refused or forgotten. CareDose solves that and nothing more:

1. A supervisor enters each prescription and its times.
2. The caregiver gets a notification and a round list.
3. One tap records **Given**, **Skipped** or **Refused**. A dose can be recorded once.
4. Not recorded after 30 minutes is **Overdue**; after 2 hours it is **Missed**, set by the system, and the supervisor is alerted.
5. The incoming shift sees a handover list; every resident has a dose history. Corrections sit beside the original entry.

What it does not do: diagnose, prescribe, calculate doses, check interactions, or prove a medicine was swallowed.

## Users

| Role | What they do |
|---|---|
| Caregiver | Opens the round list, records each dose, receives notifications |
| Supervisor | Enters prescriptions from the doctor's note, watches Overdue and Missed doses, corrects records, leads handover |
| Admin | Creates staff accounts, sets round times and thresholds |

## Stack (all free plans)

React + TypeScript + Vite (PWA), Supabase (Postgres, Auth, Row Level Security, database functions, pg_cron, Edge Functions), Web Push, Cloudflare Pages. Details: [docs/TECH_STACK.md](docs/TECH_STACK.md).

## Where to start

| If you want to | Read |
|---|---|
| Understand the idea | [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) |
| See what must be built | [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) |
| Set up your machine | [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md) |
| Build with an AI coding agent | [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md), [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) |
| Find any document | [docs/DOCUMENTATION_INDEX.md](docs/DOCUMENTATION_INDEX.md) |
| See what comes after v1 | [docs/FUTURE_SCOPE.md](docs/FUTURE_SCOPE.md) |

## Quick start (after Milestone 0 exists)

```
npm install
npm run dev
```

The app uses a free hosted Supabase project, so no Docker is needed to run it. Database tests run in GitHub Actions. Exact commands and prerequisites: [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md).

## Team CareBridge

- B S Shashank Aradhya (ISE, The Oxford College of Engineering, Bengaluru)
- Amrut Nanda (ISE, The Oxford College of Engineering, Bengaluru)
- Vishwas KR (3rd year, BMC College), medical workflow reviewer

Submitted to MedCypher 2026 (theme: Health status monitoring tools and elderly care), the VTU community project (SDG 3) and the Viksit Bharat Young Leaders Dialogue state round.

## Licence

To be decided by the owner (see [docs/DECISIONS.md](docs/DECISIONS.md), D-014). Until then, all rights reserved.
