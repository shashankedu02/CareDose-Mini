# Directory structure

Target layout after Milestone 0. Create folders when first needed; do not add placeholder files. Do not add top-level folders without a DECISIONS entry.

```
caredose-mini/
├── CLAUDE.md                     # master AI instructions
├── AGENTS.md                     # short rules for any AI agent
├── README.md
├── LICENSE
├── CHANGELOG.md
├── .github/workflows/ci.yml      # app checks and database tests (D-035)
├── .claude/
│   ├── settings.json             # shared permissions, blank attribution
│   └── commands/                 # next-task.md, verify.md
├── .env.example                  # placeholders only
├── .editorconfig
├── .gitattributes                # LF line endings on every checkout
├── .prettierignore
├── .gitignore
├── package.json                  # scripts per CONFIGURATION.md
├── tsconfig.json
├── vite.config.ts
├── eslint.config.js
├── playwright.config.ts
├── index.html
├── public/                       # icons (192, 512, maskable), favicon
├── docs/                         # this documentation set
├── src/
│   ├── main.tsx
│   ├── sw.ts                     # service worker: precache, push, notificationclick
│   ├── app/                      # router, providers, route guards, layout, banners
│   ├── features/
│   │   ├── auth/                 # M02: sign-in, session, role guard, password change
│   │   ├── admin/                # M02: staff, slots, settings screens
│   │   ├── residents/            # M03
│   │   ├── prescriptions/        # M04
│   │   ├── doses/                # M05/M06/M07: Today list, record sheet, corrections, handover
│   │   ├── history/              # M07: resident history
│   │   └── notifications/        # M08: push enable/disable, subscription helper
│   ├── shared/
│   │   ├── supabase/             # client, generated database.types.ts, rpc wrappers
│   │   ├── ui/                   # buttons, sheets, badges, inputs
│   │   ├── lib/                  # time formatter (Asia/Kolkata), idempotency key, mapRpcError
│   │   └── i18n/en.ts            # every UI string and error message
│   └── test/                     # Vitest setup, test helpers
├── e2e/                          # Playwright specs and fixtures
└── supabase/
    ├── config.toml
    ├── seed.sql                  # synthetic data only, marked DEMO; local and CI only (D-038)
    ├── demo/demo_seed.sql        # synthetic demo data the owner pastes into the dev project (D-083)
    ├── migrations/               # timestamped, one concern each
    ├── tests/                    # pgTAP files
    └── functions/
        ├── send-push/index.ts
        ├── admin-create-staff/index.ts
        └── _shared/              # auth check, CORS, small helpers
```

## Feature folder shape

Each feature folder contains only what it needs:

```
features/<module>/
├── components/        # screens and parts
├── hooks/             # one hook per query or mutation (TanStack Query)
├── schemas.ts         # Zod schemas mirroring database validation
└── index.ts           # the only file other code may import from
```

## Rules

1. Another feature imports only from a feature's `index.ts`; shared code goes in `src/shared/`.
2. `src/features/doses/**` must not import animation or chart libraries (ESLint rule).
3. Browser code never contains a table `insert`, `update` or `delete` call; writes use wrappers in `src/shared/supabase/rpc.ts`.
4. Migrations are named `YYYYMMDDHHMMSS_<concern>.sql`, never edited after merging; fix forward with a new migration. Order: enums and extensions, then tables (parents before children) with RLS and grants, then functions, then views, then cron jobs.
5. pgTAP files mirror migration concerns: `supabase/tests/database/<module>_*.test.sql` (D-034). The trivial `supabase/tests/m01_smoke.test.sql` stays where it is.
6. Seed data lives only in `supabase/seed.sql`. The one other script is `supabase/demo/demo_seed.sql`, run by hand on the dev project, never by CI (D-083).
7. Generated files (`database.types.ts`) are committed and regenerated with `npm run db:types`.
8. File names: components `PascalCase.tsx`; hooks `useThing.ts`; others `kebab-case.ts`.
