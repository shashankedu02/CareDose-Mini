# Environment setup

Goal: a working machine for CareDose (Mini) on Windows, **without Docker or WSL**. The database is a free hosted Supabase project (D-032).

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

1. In the Supabase dashboard create **two free projects**: `caredose-dev` (development and tests) and `caredose-demo` (demo and production). Choose the nearest region. Save each database password in a password manager, never in the project folder. Two projects may use the whole free allowance of active projects.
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
   Check that the ref is the dev one: every `db:*` script acts on the linked project. Never link the demo project (DEPLOYMENT.md shows how to name it instead). If the CLI says a flag is deprecated, use the form it prints.
7. Create your local settings file (PowerShell):
   ```
   Copy-Item .env.example .env.local
   ```
   In `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the **dev** project's API settings. Use the public browser key (anon, or publishable), never the `service_role` or secret key. Leave `VITE_DEMO_MODE=true`. The VAPID key stays a placeholder until T-006. Git ignores this file.
8. Run the database test:
   ```
   npm run db:test
   ```
   Expected: the one test passes. **It may fail asking for Docker** (D-033). If so, keep the exact message and stop; database tests then need another way to run.

Do not run `npm run db:push` yet: there are no migrations until T-007.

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
| Database tests on the dev project | `npm run db:test` |
| Update database types | `npm run db:types` |

A free project pauses after a week without activity: resume it in the dashboard before working.

## 7. Verify your setup

| Check | Expected |
|---|---|
| `npx supabase --version` | A 3.x version number |
| `npm run dev` | App opens on the sign-in placeholder (real sign-in comes with T-011) |
| `npm run check` | Lint, typecheck and unit tests pass |
| `git status --short` | `.env.local` is not listed |
| `npm run db:test` | The pgTAP test passes (see the Docker note in section 3) |

Problems: see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
