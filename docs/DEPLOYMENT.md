# Deployment

Free plans only: Supabase (database, Auth, Edge Functions) and Cloudflare Pages (static app). There are two hosted Supabase projects, one for development and one for the demo (D-032).

## 1. Environments

| Environment | App | Database | Purpose |
|---|---|---|---|
| Development | `npm run dev` | Hosted dev project (the only linked project) | The app during development; no tests run against it (D-035) |
| Hosted demo | Cloudflare Pages (production branch) | Separate hosted demo project, never linked | MedCypher demo and the state round; synthetic data, `is_demo = true` |

## 2. One-time hosted setup

The commands that change the hosted project are run by the owner, not by an AI agent (see `.claude/settings.json`). Database tests run in GitHub Actions on a temporary local stack. Name the demo project with `--remote=<demo-ref>` and **do not link it**, so that no `db:*` script can reach it. The `--remote=<demo-ref>` commands below follow the CLI 3 documentation and have not been tried.

1. **Demo Supabase project:** the second free project (ENVIRONMENT_SETUP section 3). In Auth settings disable public sign-ups and keep email and password.
2. **Migrate:** `npx supabase db push --remote=<demo-ref>`. At the confirmation prompt, check which project it names before agreeing. Verify tables, RLS, functions and cron jobs exist (`select * from cron.job`).
3. **No seed:** never run `supabase/seed.sql` on a hosted project, by hand or with `db push --include-seed` (D-038). The migrations create the settings row. The first admin is made by hand (step 6); other staff and the round times are entered in the app (T-030, T-031). Use synthetic data only.
4. **Secrets:** `npx supabase secrets set VAPID_PRIVATE_KEY=... VAPID_SUBJECT=... SEND_PUSH_SECRET=... --remote=<demo-ref>`; store the same push secret in Vault under `send_push_secret`; store the Edge Function URL where `dispatch_notifications()` reads it.
5. **Edge Functions:** `npx supabase functions deploy send-push --no-verify-jwt --remote=<demo-ref>` (it verifies the shared secret itself) and `npx supabase functions deploy admin-create-staff --remote=<demo-ref>` (verifies the JWT; it answers browsers only from the two addresses of D-084).
6. **Create the first admin:** through the Supabase dashboard create an auth user, then insert its `staff_profiles` row with role `admin` using the SQL editor (one-time bootstrap, documented in DEVELOPMENT_LOG).
7. **Cloudflare Pages:** connect the GitHub repository; build command `npm run build`; output `dist`; set the `VITE_` environment variables for the hosted project; add `public/_redirects` (`/* /index.html 200`) and headers per CONFIGURATION section 6.
8. **Check:** open the Pages URL on a phone, sign in, install, enable notifications, send a test round.

## 3. Release routine

1. All checks green: `npm run check` and `npm run test:e2e` locally, and both CI jobs on GitHub (D-035).
2. Merge to the production branch; Cloudflare builds and publishes.
3. If migrations changed: the CI database job must pass first; then the owner applies them to the dev project (`npm run db:push`) for the app, and to the demo project with `npx supabase db push --remote=<demo-ref>`, then merges. Migrations are forward-only; never edit an applied one.
4. If Edge Functions changed: redeploy them.
5. Open the live app, sign in, run the smoke test in section 4.
6. Add an entry to CHANGELOG and DEVELOPMENT_LOG.

## 4. Smoke test (about 3 minutes)

Sign in as each role; open Today and Handover; record one dose on a due event; confirm the audit entry exists; trigger a test push; confirm the DEMO banner is visible.

## 5. Pre-demo checklist (day before, and 1 hour before)

- [ ] Supabase project is awake (free projects can pause after inactivity); open the app and sign in the day before
- [ ] `select * from cron.job_run_details order by start_time desc limit 5` shows recent successful runs
- [ ] Seed data is present; the demo setup in TEST_CASES section 4 rehearsed (short thresholds first, then a fresh future demo slot; a new slot time for each rehearsal); defaults restorable; DEMO banner on
- [ ] Demo phones: charged, automatic date and time, notifications allowed, battery saver and Do Not Disturb off, app installed from the live URL, signed in as caregiver and supervisor
- [ ] One test notification received on each demo phone
- [ ] Wi-Fi or mobile data tested at the venue; a hotspot as backup
- [ ] Backup: a screen recording of the full demo script on the laptop; screenshots of every screen
- [ ] The latest deck and the demo script are open on the laptop

## 6. Rollback

- App: in Cloudflare Pages redeploy the previous successful build.
- Database: migrations are forward-only; fix with a new migration. For demo data problems run the seed reset script (demo only).
- Edge Functions: redeploy the previous commit's function.

## 7. Backups and limits

Free tiers have limited backups and may pause; keep the migrations and seed in git as the source of truth, and export the demo database before big changes. Watch free-tier limits for Edge Function invocations and database size; v1 usage is far below them.

## 8. Moving to real use (not approved for v1)

Needs ethics and legal review (SECURITY section 7), a paid or self-managed database with backups, region review, staff training, an incident contact, and a decision to turn `is_demo` off. Track as future scope.
