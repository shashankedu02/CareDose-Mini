# Dependencies

Versions are not pinned in this file. Install the current stable release at setup; the lockfile pins them. Verify peer-dependency compatibility (for example `vite-plugin-pwa` supported Vite versions) at install time, and record any exception in DECISIONS. Adding a package not listed here needs a DECISIONS entry.

## 1. System prerequisites

| Tool | Why | Notes |
|---|---|---|
| Node.js (current LTS) and npm | Build and scripts | |
| Git | Version control | |
| Docker Desktop | Local Supabase stack | On Windows it needs WSL2 |
| WSL2 (Windows) | Linux environment for Docker and the project | Keep the repo in WSL2 or a path without spaces |
| Supabase CLI | Local stack, migrations, tests, types | Installed as a dev dependency or via the official installer |
| Supabase account (free) | Hosted database, Auth, Edge Functions | Free project |
| Cloudflare account (free) | Pages hosting | |
| GitHub account | Remote repository | |
| Android phone with Chrome | Push and install testing | |
| iPhone, iOS 16.4 or later | Push testing for Home Screen apps | Optional but recommended |
| Claude Code, VS Code | AI-assisted development | |

## 2. Runtime packages (browser)

| Package | Purpose |
|---|---|
| `react`, `react-dom` | UI |
| `react-router` | Routing |
| `@tanstack/react-query` | Server state and caching |
| `@supabase/supabase-js` | Supabase client |
| `react-hook-form`, `@hookform/resolvers`, `zod` | Forms and validation |
| `@radix-ui/react-dialog`, `@radix-ui/react-toast`, `@radix-ui/react-select`, `@radix-ui/react-tabs` | Accessible primitives |
| `lucide-react` | Icons |
| `clsx` | Conditional class names |

## 3. Development packages

| Package | Purpose |
|---|---|
| `typescript`, `vite`, `@vitejs/plugin-react` | Language and build |
| `vite-plugin-pwa`, `workbox-precaching`, `workbox-core`, `workbox-routing` | PWA and service worker |
| `tailwindcss`, `@tailwindcss/vite` | Styling |
| `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `prettier` | Lint and format |
| `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`, `@testing-library/jest-dom` | Unit and component tests |
| `@playwright/test`, `@axe-core/playwright` | End to end and accessibility |
| `supabase` | CLI (local stack, `db reset`, `test db`, `gen types`) |
| `@eslint/js`, `@types/react`, `@types/react-dom`, `@types/node` | ESLint base rules and type definitions (D-029) |

## 4. Edge Function dependencies (Deno)

| Import | Purpose |
|---|---|
| `jsr:@supabase/supabase-js` or `npm:@supabase/supabase-js` | Service-role client |
| One Web Push library from the spike (`jsr:@negrel/webpush`, `npm:@pushforge/builder` or `npm:web-push`) | Send push |
| `jsr:@std/...` only if needed | Small helpers |

## 5. Database extensions

`pgcrypto`, `pg_cron`, `pg_net`, `supabase_vault`. Enabled in migrations, only if used.

## 6. External services

| Service | Plan | Used for |
|---|---|---|
| Supabase | Free | Database, Auth, Edge Functions, cron |
| Cloudflare Pages | Free | Static hosting over HTTPS |
| Browser push services (FCM for Chrome, Apple for Safari) | Free | Delivering Web Push; no separate account needed for standard Web Push |
| Firebase (FCM HTTP v1) | Free | Only if the Web Push spike fails |

## 7. Policy

- No analytics, ad or tracking packages.
- Prefer fewer packages; do not add a UI kit or state library.
- Run `npm audit` before the final deploy; fix high and critical issues in direct dependencies.
- Licences must allow free use in a student project and public repository.
