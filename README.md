# CareDose (Mini)

**Every dose accounted for.** A phone-first web app that helps small old-age homes and orphanages in India make sure each scheduled medicine dose is either recorded by a person or flagged as Missed.

> All data is synthetic. This is a record-keeping and coordination tool, not medical advice.
> **Medical rules are provisional, pending real clinical review.**

## What exists now

- **A web app** (React, TypeScript, Vite), built to be installed on a phone. Installing it has not yet been confirmed on a real phone. Staff sign in as caregiver, supervisor or admin.
- **Screens** for residents, prescriptions, the round list, recording a dose as **Given**, **Skipped** or **Refused**, handover, history, corrections, staff accounts and settings.
- **Database rules** (Supabase Postgres): row-level security, writes only through database functions, one first record for each dose, and corrections added beside the original, never over it. With default settings the system marks an unrecorded dose **Overdue** after 30 minutes and **Missed** after 2 hours.

## What is deployed

- A live demo site on Cloudflare Pages: https://caredose-mini.pages.dev
- A Supabase **development** project behind it.

## What is not built yet

- **Push alerts.** No reminder or alert reaches a phone yet.
- **A production deployment.**
- **The audit sweep:** one check that every change leaves its audit entry.

The app has not been fully verified on the real project or on real phones, and it is not approved for real health data. See [Known limitations](docs/KNOWN_LIMITATIONS.md).

## What it never does

It does not diagnose, prescribe, suggest or calculate a dose, check allergies or interactions, or prove that a medicine was swallowed.

## Read more

| Document | What it holds |
|---|---|
| [Demo script](docs/DEMO_SCRIPT.md) | The 5-minute walk-through |
| [Known limitations](docs/KNOWN_LIMITATIONS.md) | What is not built or not verified |
| [Decisions](docs/DECISIONS.md) | Why things are the way they are |
| [Documentation index](docs/DOCUMENTATION_INDEX.md) | Every other document, including setup |

## Run it locally

```
npm install
npm run dev
```

Sign-in needs a Supabase project: see [environment setup](docs/ENVIRONMENT_SETUP.md).

## Team CareBridge

- B S Shashank Aradhya (ISE, The Oxford College of Engineering, Bengaluru)
- Amrut Nanda (ISE, The Oxford College of Engineering, Bengaluru)
- Vishwas KR (3rd year, BMC College), medical workflow reviewer

Submitted to MedCypher 2026 (theme: Health status monitoring tools and elderly care), the VTU community project (SDG 3) and the Viksit Bharat Young Leaders Dialogue state round.

## Licence

To be decided by the owner (see [docs/DECISIONS.md](docs/DECISIONS.md), D-014). Until then, all rights reserved.
