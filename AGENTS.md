# AGENTS.md

Instructions for any AI coding agent working in this repository. [CLAUDE.md](CLAUDE.md) is the master file; read it first. This file only repeats the rules every agent must follow.

- **Project:** CareDose (Mini), a phone-first PWA that records medicine doses in small old-age homes and orphanages in India. One loop only: prescribe, notify, record once, flag Overdue/Missed, handover.
- **Do not build** anything listed as not in v1 in CLAUDE.md section 3. Put ideas in [docs/FUTURE_SCOPE.md](docs/FUTURE_SCOPE.md) instead.
- **Safety:** the app records and coordinates only. No diagnosis, no dose advice, no allergy or interaction checks, no claim that a medicine was swallowed, no manual "Missed".
- **Writes** go through database functions (RPC) only. The browser has read-only table access.
- **Names** come from [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) and [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md). Do not invent tables, columns or functions.
- **Tests** ship with the code (Vitest, pgTAP, Playwright). Do not report a check as passed unless you ran it.
- **Docs:** update TASK_TRACKER, DEVELOPMENT_LOG and any changed contract in the same change.
- **Git:** commit only when asked; never push or rewrite history unasked; do not add co-author, "generated with" or session trailers; do not list any AI tool as author or contributor.
- **Secrets and data:** never commit `.env*` (except `.env.example`) or keys; synthetic data only.
