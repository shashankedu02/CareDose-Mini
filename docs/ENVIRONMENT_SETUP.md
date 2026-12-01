# Environment setup

Goal: a working machine for CareDose (Mini) on Windows, **without Docker or WSL**. The app uses a free hosted Supabase project (D-032); database tests run in GitHub Actions (D-035).

> ## What stop, replace, deactivate and reactivate do to doses
>
> **Provisional, pending real clinical review.** Merged into `main` (pull requests #5 and #7) and verified in CI, as reported by the owner on 2026-12-02. Not yet tried on a hosted project.
>
> - **Stop** (from the chosen date) and **deactivating a resident** (from today) cancel doses that are not yet due, or due but not recorded.
> - **Replace** cancels less: only the old prescription's unrecorded doses from the new start date **whose time is still ahead**. A dose whose time has passed is **kept, even while it is still due**, and can still be recorded (D-025).
> - Overdue and Missed doses stay. Recorded doses stay. **Voided doses are never cancelled.**
> - **Reactivating a resident does not restart doses.** A supervisor must confirm each waiting prescription. Until then it gets no new doses. On confirmation, cancelled doses whose time is still ahead are created again; those whose time has passed stay cancelled.

## 1. Where to keep the project

Keep the working copy in a path without spaces: `D:\caredose-mini`. It is the only copy to work in.

## 2. One-time machine setup (Windows)

1. Install Node.js and Git; confirm `node -v`, `npm -v`, `git --version`.
2. Install VS Code, and Claude Code; run Claude Code from the project root so it reads `CLAUDE.md`.
3. Configure Git identity with your own name and email (so commits show you as author):
   ```
   git config --global user.name "Your Name"
   git config --global user.email "you@example.com"
   ```
4. Create free accounts: Supabase, Cloudflare, GitHub.
5. In the project folder run `npm install`. This also installs the Supabase CLI for this project; run it with `npx supabase`.

## 3. Supabase projects (the owner does these)

1. In the Supabase dashboard create **two free projects**: `caredose-dev` (the app during development) and `caredose-demo` (demo and production). Choose the nearest region. Save each database password in a password manager, never in the project folder. Two projects may use the whole free allowance of active projects.
2. In **both** projects, open the Authentication settings, turn **off** new user sign-ups, and leave the **email** provider **on**. `supabase/config.toml` does not change these hosted settings.
3. In the dev project's SQL editor run `show server_version;`. The major version should match `major_version` under `[db]` in `supabase/config.toml`.
4. Copy the dev project's **project ref** (the short id in its dashboard address).
5. Sign in to the CLI. It opens a browser. Do not paste the access token into a chat or a project file:
   ```
   npx supabase login
   ```
6. Link **the dev project only**:
   ```
   npx supabase link --project-ref <dev-project-ref>
   ```
   Linking is needed only for the app's settings and for your own `db:push` and `db:types`. Check that the ref is the dev one: those two scripts act on the linked project. Never link the demo project (DEPLOYMENT.md shows how to name it instead). If the CLI says a flag is deprecated, use the form it prints.
7. Create your local settings file (PowerShell):
   ```
   Copy-Item .env.example .env.local
   ```
   In `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the **dev** project's API settings. Use the public browser key (anon, or publishable), never the `service_role` or secret key. Leave `VITE_DEMO_MODE=true`. The VAPID key stays a placeholder until T-006. Git ignores this file.
8. Database tests need no step here. They run in GitHub Actions when you push to GitHub: open the run and check that the `database` job passes. `npm run db:test` needs Docker, so it does not work on this PC (D-035).

Run `npm run db:push` only after the `database` job has passed for the migrations you are about to apply. Apply all migrations, including both D-065 ones (`20261202100000_awaiting_confirmation.sql` and `20261202101000_confirm_prescription.sql`), **before** releasing the app: without them the prescription lists cannot load.

## 4. Edge Function secrets

Needed from T-006. Keep local values in `supabase/functions/.env` (git-ignored): `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `SEND_PUSH_SECRET`. Generate a VAPID key pair once (the spike documents the command) and put the public key in `.env.local` as `VITE_VAPID_PUBLIC_KEY`. Without Docker, functions are not served locally: set the secrets on the dev project and deploy the function there. The spike records the exact commands once they have been tried.

## 5. Testing push on real phones

Push needs HTTPS and a reachable origin. Deploy a preview of the app to Cloudflare Pages that uses the dev project (T-036). Android: open the site in Chrome, install, allow notifications. iPhone (iOS 16.4 or later): open in Safari, Share, Add to Home Screen, open the app from the Home Screen icon, then allow notifications.

## 6. Daily commands

| Task | Command |
|---|---|
| Run the app | `npm run dev` |
| App checks | `npm run check` |
| Browser tests (needs `npx playwright install chromium` once) | `npm run test:e2e` |
| Apply migrations to the dev project | `npm run db:push` |
| Database tests | Push to GitHub and read the `database` job |
| Update database types | `npm run db:types` |

A free project pauses after a week without activity: resume it in the dashboard before working.

## 7. Verify your setup

| Check | Expected |
|---|---|
| `npx supabase --version` | A 3.x version number |
| `npm run dev` | App opens on the sign-in screen. Without the two Supabase values in `.env.local` it says sign-in is not set up. Signing in needs the dev project to have the migrations and a staff account |
| `npm run check` | Lint, typecheck and unit tests pass |
| `git status --short` | `.env.local` is not listed |
| GitHub Actions, after a push | The `checks` and `database` jobs pass |

Problems: see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
