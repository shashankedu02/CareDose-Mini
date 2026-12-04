# CareDose (Mini)

**Every scheduled medicine dose ends recorded by a person, or flagged Missed.**

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-green)](LICENSE)
[![Live demo](https://img.shields.io/badge/live-demo-0f5f5c)](https://caredose-mini.pages.dev)

A phone-first web app for small old-age homes and orphanages in India.

## [Live demo: caredose-mini.pages.dev](https://caredose-mini.pages.dev)

The public page is open to anyone. Demo accounts are given to judges in person; no passwords are published. All data is synthetic.

## The problem

- India had 149 million people aged 60 or older in 2022 (10.5%), projected to reach 347 million (20.8%) by 2050.
  Source: UNFPA, India Ageing Report 2023.
- Medication errors cost about US$42 billion a year worldwide, and about half of preventable harm in medical care is medication-related.
  Source: WHO, Medication Without Harm, 2022.
- Among older Indian adults, the pooled prevalence of polypharmacy is 49% and of potentially inappropriate medication 28%.
  Source: Frontiers in Pharmacology, 2021, systematic review and meta-analysis.
- Indian hospital settings report a median medication-error rate of about 34%. These are hospitals, not care homes, and the median comes from the studies that reported this rate.
  Source: Epidemiology of Medication Errors in Indian Hospital Settings: A Systematic Literature Review, Indian Journal of Critical Care Medicine, 2025.

We found no published national figure for medication errors in care homes.

## What it does

1. **The supervisor enters the prescription**, as written on the doctor's note, with the round times.
2. **The caregiver records each dose once:** Given, Skipped or Refused.
3. **The system flags what nobody recorded:** by default Overdue after 30 minutes and Missed after 2 hours.

It also gives a **handover** list at shift change and a **history for each resident**, where a correction is kept beside the original entry.

| Role | What they do |
|---|---|
| Caregiver | Sees the round list and records each dose |
| Supervisor | Enters prescriptions, follows what is late, corrects records and hands over |
| Admin | Creates staff accounts and sets round times |

## Screenshots

Taken at phone width from the app running against a pretend server, with invented data.

| Public page | Sign in | Today |
|---|---|---|
| <img src="docs/images/landing.png" width="240" alt="Public page: the CareDose headline, a sign-in button and a drawing of the Today screen"> | <img src="docs/images/sign-in.png" width="240" alt="Sign-in screen with email and password fields on a green background"> | <img src="docs/images/today.png" width="240" alt="Today screen: doses grouped by round, marked Overdue, Given and Missed"> |

| Handover | Resident history |
|---|---|
| <img src="docs/images/handover.png" width="240" alt="Handover screen listing one Overdue and one Missed dose that nobody has recorded"> | <img src="docs/images/history.png" width="240" alt="Resident history: a date range and the doses of one day with their states"> |

## Safety by design

- Every dose record carries a name and a date.
- Records are append-only: the app offers no way to edit or delete one.
- A correction is added beside the original.
- Overdue and Missed are set by the system. Nobody can type or select Missed.
- Roles limit what each person can do, enforced in the database with row-level security.
- Only synthetic data is used.

These are rules of the app and its database. Whoever controls the database itself could still tamper with it: see [known limitations](docs/KNOWN_LIMITATIONS.md).

## Tech stack

| Layer | Used |
|---|---|
| App | React, TypeScript (strict), Vite PWA, Tailwind CSS |
| Database | Supabase Postgres with row-level security, RPC functions, pg_cron |
| Accounts and server code | Supabase Auth, Edge Functions |
| Hosting | Cloudflare Pages |
| Tests and CI | Vitest, Playwright with axe, GitHub Actions |

```mermaid
flowchart LR
  staff["Staff on a phone"] --> app["React PWA<br/>(Cloudflare Pages)"]
  app --> auth["Supabase Auth"]
  app -- "reads, filtered by row-level security" --> db[("Supabase Postgres")]
  app -- "writes, through RPC functions only" --> db
  app --> edge["Edge Function<br/>create staff account"]
  edge --> auth
  edge --> db
  cron["pg_cron"] -- "creates dose events, marks Overdue and Missed" --> db
```

## Quality

- 451 unit tests (Vitest).
- 39 browser tests (Playwright) at a 360 px phone width, including automated accessibility checks with axe. They run against a pretend server.
- Database tests (pgTAP) are part of the [CI workflow](.github/workflows/ci.yml).

## Status and roadmap

**Built and live as a demo:** the public page and sign-in, residents, prescriptions, the round list, recording a dose, handover, history, corrections, staff accounts and settings.

**Not built yet:**

- Push alerts. Overdue and Missed doses show on screen only.
- A production deployment. The live site is a demo on a development project.
- The audit sweep: one check that every change leaves its audit entry.
- Clinical review. **Medical rules are provisional, pending real clinical review.**

The app is not approved for real health data. What is not verified is listed in [known limitations](docs/KNOWN_LIMITATIONS.md).

## What it never does

CareDose records what people report and helps coordinate the work. It does not diagnose, prescribe, suggest, calculate or change a dose, check allergies or interactions, or prove that a medicine was swallowed.

## Run it locally

You need Node.js (current LTS) and, for sign-in, your own Supabase project.

```sh
npm install
cp .env.example .env.local   # fill in the project URL and the public browser key
npm run dev
```

Setup steps are in [environment setup](docs/ENVIRONMENT_SETUP.md). The tests need no Supabase project:

```sh
npm run test
npx playwright install chromium
npm run test:e2e
```

## Documentation

| Document | What it holds |
|---|---|
| [Demo script](docs/DEMO_SCRIPT.md) | The 5-minute walk-through |
| [Judge questions](docs/JUDGE_QA.md) | Likely questions with short answers |
| [Known limitations](docs/KNOWN_LIMITATIONS.md) | What is not built or not verified |
| [Project overview](docs/PROJECT_OVERVIEW.md) | Problem, users and scope |
| [System architecture](docs/SYSTEM_ARCHITECTURE.md) | Components and boundaries |
| [Database schema](docs/DATABASE_SCHEMA.md) | Tables, jobs, views and access rules |
| [Security](docs/SECURITY.md) | Threats, controls and privacy |
| [Decisions](docs/DECISIONS.md) | Why things are the way they are |
| [All documents](docs/DOCUMENTATION_INDEX.md) | The full index |

## Licence

MIT. See [LICENSE](LICENSE).
