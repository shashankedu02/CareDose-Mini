# Tech stack

"Locked" means decided by the owner. "Recommended" means a sensible default that the setup milestone may adjust with a DECISIONS entry. Versions are not pinned here; use the current stable release at setup and let the lockfile pin it.

| Layer | Choice | Status |
|---|---|---|
| Language | TypeScript (strict) for the PWA and Edge Functions; SQL and PL/pgSQL for the database | Locked |
| UI | React | Locked |
| Build | Vite | Recommended |
| PWA | `vite-plugin-pwa` (`injectManifest`, `registerType: 'prompt'`, service worker `src/sw.ts`) | Recommended |
| Routing | React Router (client side) | Recommended |
| Server state | TanStack Query | Recommended |
| Forms | React Hook Form + Zod | Recommended |
| Styling | Tailwind CSS with CSS-variable design tokens | Recommended |
| Accessible primitives | Radix UI (dialog, toast, select, tabs) | Recommended |
| Icons | lucide-react | Recommended |
| Dates | `Intl.DateTimeFormat` with `timeZone: 'Asia/Kolkata'`; `date-fns` only if needed | Recommended |
| Backend | Supabase: Postgres, Auth, PostgREST, Edge Functions, pg_cron, pg_net, Vault | Locked |
| Client | `@supabase/supabase-js` v2 with generated types | Locked |
| Edge runtime | Supabase Edge Functions (Deno) | Recommended |
| Web Push sender | To be decided by a spike (OQ-1): `jsr:@negrel/webpush`, `npm:@pushforge/builder`, `npm:web-push`; free fallback FCM HTTP v1 | Open |
| Hosting | Cloudflare Pages (free) | Locked |
| Unit and component tests | Vitest, React Testing Library, jsdom | Recommended |
| End to end | Playwright (Chromium mobile emulation) with `@axe-core/playwright` | Recommended |
| Database tests | pgTAP through `supabase test db` on a temporary local stack in GitHub Actions (D-035) | Accepted by default |
| Local stack | None on the development PC. CI starts a temporary one for tests (D-035); the app uses the hosted dev project (D-032) | Accepted by default |
| Lint and format | ESLint (typescript-eslint, react-hooks, jsx-a11y) and Prettier | Recommended |

## Not used in v1

| Not used | Reason |
|---|---|
| Animation library (Motion) and charts (Recharts) | Rounds must stay light; no reports in v1. May return with FUTURE_SCOPE polish |
| Realtime subscriptions | A refresh and push are enough |
| State libraries (Redux, Zustand) | TanStack Query plus component state is enough |
| Custom JWT claims hook | Role lookup in the database (D-007) |
| Paid services (OneSignal paid tiers, SMS gateways, Firebase paid features) | Free plans only |

## Open spike: Web Push inside Edge Functions (OQ-1)

Goal: prove a push reaches a budget Android phone and an installed iPhone Home Screen app from an Edge Function, using a free option.

| Option | Known risk | Pass condition |
|---|---|---|
| `jsr:@negrel/webpush` | A community report of a CryptoKey error inside Supabase Edge Functions (verify) | Push arrives, payload decrypts |
| `npm:@pushforge/builder` | Not documented with Supabase | Same |
| `npm:web-push` | Node crypto APIs may not run in Edge Functions | Same |
| Fallback: FCM HTTP v1 | Needs a Firebase project and service account; Android focused | Only if all above fail |

Do this in Milestone 0 before building notification logic. Record the winner in DECISIONS (D-008).

## Performance guardrails

Round feature (`src/features/doses/**`) imports no animation or chart library (ESLint `no-restricted-imports`); route-level code splitting; round route JavaScript at most 200 KB gzipped excluding shared vendor chunk; only `transform` and `opacity` may animate elsewhere; honour `prefers-reduced-motion`.
