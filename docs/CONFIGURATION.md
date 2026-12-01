# Configuration

## 1. Environment variables

| Variable | Where | Browser safe | Purpose |
|---|---|---|---|
| `VITE_SUPABASE_URL` | `.env.local`, Cloudflare Pages | yes | Supabase API URL |
| `VITE_SUPABASE_ANON_KEY` | `.env.local`, Cloudflare Pages | yes (public, RLS protects data) | Supabase anon key |
| `VITE_VAPID_PUBLIC_KEY` | `.env.local`, Cloudflare Pages | yes | Public Web Push key used when subscribing |
| `VITE_DEMO_MODE` | `.env.local`, Cloudflare Pages | yes | `true` shows the DEMO DATA banner; until `app_settings.is_demo` can be read it also shows when unset, and only `false` hides it (D-030, D-031). The authoritative flag is `app_settings.is_demo` |
| `VAPID_PRIVATE_KEY` | Edge Function secrets | **no** | Signs Web Push |
| `VAPID_SUBJECT` | Edge Function secrets | no | `mailto:` contact for push services |
| `SEND_PUSH_SECRET` | Edge Function secrets and Vault (same value) | **no** | Shared secret `dispatch_notifications()` sends to `send-push` |
| Service-role key | Supabase-provided to Edge Functions only | **no** | Never copied anywhere else |

Only `VITE_` variables may reach the browser. A check script (`npm run check:secrets`, optional) greps the build output for the private names. Never commit `.env`, `.env.local`, `supabase/functions/.env` or dumps.

## 2. npm scripts (defined in Milestone 0)

| Script | Action |
|---|---|
| `dev` | Vite dev server |
| `build` | Typecheck, then production build |
| `preview` | Serve the build locally |
| `lint` | ESLint |
| `typecheck` | `tsc --noEmit` |
| `test` | Vitest run |
| `test:watch` | Vitest watch |
| `test:e2e` | Playwright (mobile viewport) |
| `check` | `lint`, `typecheck`, `test` |
| `db:push` | `npx supabase db push --remote`: apply migrations to the linked dev project |
| `db:test` | `npx supabase test db`: pgTAP against a **local** Supabase stack. Needs Docker, so it runs in GitHub Actions, not on a PC without Docker (D-035) |
| `db:types` | `npx supabase gen types typescript --remote`, written to `src/shared/supabase/database.types.ts` |

`db:push` and `db:types` act on whichever project is **linked**; link only the dev project (D-032). `db:test` never touches a hosted project. There are no `db:start`, `db:stop` or `db:reset` scripts: CI starts and stops its own stack (`.github/workflows/ci.yml`). `db:push` changes a hosted project, and the CLI asks for confirmation first. `db:types` needs the folder `src/shared/supabase/` (created with its first file); if the command fails it can leave the file empty, so check `git diff` before committing.

## 3. Application settings (database, editable by admin)

Table `app_settings` (single row). Defaults: recording opens 60 minutes early; reminder 10 minutes before; Overdue after 30 minutes; Missed after 120 minutes; late entries within 12 hours; events generated 48 hours ahead. Schedule times (`round_slots`) are `time` values read as `Asia/Kolkata`.

## 4. Supabase configuration

| Setting | Value |
|---|---|
| Project id and local ports | `supabase/config.toml` (committed). Ports are the defaults, used by the temporary stack in CI. The file does not change a hosted project's settings by itself |
| Auth | Email and password only; email confirmation off for local and demo; no sign-ups from the app (admin creates staff); sign-up disabled in the hosted project |
| Extensions | `pg_cron`, `pg_net`, `supabase_vault`, `pgcrypto` through migrations |
| Cron | Jobs are created by migration (`cron.schedule`), UTC schedules, listed in DATABASE_SCHEMA 5.4 |
| Vault | Secret `send_push_secret` read by `dispatch_notifications()`; and the Edge Function URL stored as a setting or Vault value, not hard coded in git for hosted projects |
| Edge Functions | `send-push` (verify secret header, no JWT), `admin-create-staff` (verify JWT) |
| Storage | Not used in v1 |

## 5. PWA configuration

| Item | Value |
|---|---|
| Name and short name | "CareDose" |
| Display | `standalone` |
| Start URL | `/today` |
| Theme and background colour | Chosen in the design tokens; must meet contrast rules |
| Icons | 192 px, 512 px, and a maskable icon in `public/` |
| Service worker | `src/sw.ts` with `injectManifest`; precache build assets; handle `push` and `notificationclick`; update prompt (`registerType: 'prompt'`) |
| Scope of caching | App shell only; never cache API responses with resident data |

## 6. Hosting configuration (Cloudflare Pages)

| Item | Value |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variables | The `VITE_` variables for the hosted Supabase project |
| SPA fallback | All routes serve `index.html` (a `_redirects` file with `/* /index.html 200`) |
| Headers | `Cache-Control` no-cache for `sw.js` and `index.html`; immutable for hashed assets |

## 7. Timezone and formatting

Store UTC. Display with one formatter in `src/shared/lib/time.ts` using `Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hourCycle: 'h12' })` with "am"/"pm" upper-cased, showing times like "8:00 AM" (D-031). Slot times are interpreted in `Asia/Kolkata` when generating `scheduled_at`.

## 8. Linting and formatting

ESLint with typescript-eslint, react-hooks and jsx-a11y; rule `no-restricted-imports` bans animation and chart libraries under `src/features/doses/**`, and `no-restricted-syntax` bans direct `supabase.from(...).insert|update|upsert|delete` (D-029); Prettier with defaults plus the `.editorconfig` settings.
