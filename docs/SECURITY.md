# Security

## 1. Principles

1. The database is the authority: constraints, RLS, grants and functions enforce the rules; the browser is untrusted.
2. Least privilege: browser roles can only `select` what their role needs; every write is a function that re-checks role and activity.
3. Records are append-only; corrections never erase.
4. No real personal data, no secrets in the browser or git.

## 2. Assets and threats

| Asset | Threat | Control |
|---|---|---|
| Resident names, medicines, doses | Unauthorised read | RLS (active staff only), no anonymous access, hosted project with sign-ups disabled |
| Dose records | Tampering or deletion | No client writes; append-only triggers; audit log; corrections as new rows |
| Duplicate or false records | Double tap, race, replay | Row lock, unique index, idempotency key; Missed derived from time |
| Staff accounts | Weak or shared passwords | Admin-created accounts, password-change prompt (UI only in v1), deactivation by RLS, Supabase Auth rate limits |
| Push subscriptions | Theft of subscription keys | Own-row RLS; never logged; disabled when gone |
| Server secrets | Leak into client or git | Only `VITE_` values reach the browser; secrets in Edge Function secrets and Vault; `.gitignore`; secret scan |
| Lock-screen exposure | Names visible on a locked phone | Payloads carry counts, times and an in-app path only |
| Privilege escalation | Caregiver acting as supervisor | Role looked up in `staff_profiles` on every function call, not trusted from the client |
| Injection | SQL or HTML injection | Parameterised RPC calls; React escapes output; no raw HTML rendering; no dynamic SQL in functions |

## 3. Authentication and authorisation

- Email and password through Supabase Auth; no public sign-up (disabled in the hosted project); admin creates accounts through `admin-create-staff`.
- Temporary passwords are generated server side, shown once to the admin, and the app prompts for a change at first sign-in (a screen control in v1; the server does not enforce it).
- Roles: caregiver, supervisor, admin; exactly one per person; inactive staff are denied by RLS and by every function.
- The browser stores the Supabase session and, for an offline start, the signed-in person's id and role (D-042). The stored role only chooses which screens show. Sign-out removes both.
- Role matrix and RLS summary: DATABASE_SCHEMA section 7. Function permissions: API_DOCUMENTATION section 3.
- Deactivating staff (`set_staff_active`) denies every read and write through RLS and the functions and stops notifications; v1 does not ban the Auth user, so sign-in itself may still succeed but shows nothing. The forced password change is a screen control only in v1 (the server does not enforce it); real accounts must be given strong temporary passwords and told to change them. New passwords need 10 characters with letters and digits (D-090); set the same rule in the hosted project's Auth settings.
- Helper functions used by RLS are `security definer` and executable by `authenticated`; all other internal functions are not (TC-A-07). Names of other staff are exposed only through `v_staff_names`.

## 4. Database controls

- RLS enabled on every table in the migration that creates it; policies reference `is_active_staff()` and `current_staff_role()`.
- `revoke insert, update, delete, truncate` from `anon` and `authenticated` on all tables; `grant select` per matrix.
- Functions: `security definer`, `set search_path = ''`, fully qualified names; internal functions have execute revoked from client roles.
- Views use `security_invoker = true` so RLS applies to the caller. The exception is the owner-run `v_staff_names`. Every view has all privileges revoked from `public`, `anon` and `authenticated` and `select` granted to `authenticated` only, so nothing can be written through a view (TC-A-06).
- Triggers forbid update and delete on `dose_records` and `audit_log`.
- `service_role` has no privilege on any table, view or sequence. Edge Functions reach the data only through five service-only functions; `admin-create-staff` checks the caller with the caller's own login (D-037).
- Audit rows for every write; audit `details` contain ids and codes, not resident or medicine names. One exception (D-050): when a prescription's stop is moved, `details` keeps the previous stop reason, which is free text and so could hold a name. Only admins can read the audit log.

## 5. Secrets

| Secret | Location | Rotation |
|---|---|---|
| Service-role key | Supabase platform to Edge Functions only | Rotate if exposed |
| `VAPID_PRIVATE_KEY` | Edge Function secrets | Regenerate pair; users must resubscribe |
| `SEND_PUSH_SECRET` | Edge Function secrets and Vault | Rotate by updating both |
| Anon key and VAPID public key | Browser (public by design) | n/a |

If a secret is committed by mistake: rotate it immediately, then remove it from history only with the owner's explicit approval.

## 6. Transport and browser

HTTPS everywhere (required by service workers and push). Cloudflare Pages headers (file `public/_headers`, tested): `Content-Security-Policy` allowing only the app origin and the Supabase project origin for `connect-src`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy` disabling unused features. The service worker caches the app shell only, never API responses.

## 7. Privacy and data

- `supabase/seed.sql` runs on local and CI stacks only. Its demo passwords are public, so it must never run on a hosted project (D-038).
- Demo and development use **synthetic data only**; seed rows are marked DEMO and the banner is shown when `is_demo` is true.
- No analytics or third-party trackers.
- Before any real resident data is entered: complete an ethics and legal review (consent, who may access, retention, and the applicability of India's Digital Personal Data Protection Act 2023), set `is_demo` to false deliberately, and review hosting region and backups. v1 is not approved for real health data.

## 8. Safety boundary as a security control

The app records and coordinates only. It never diagnoses, prescribes or calculates doses, checks allergies or interactions, claims ingestion, or lets Missed be typed. Wording is tested automatically (TESTING_STRATEGY section 4).

## 9. Dependencies and supply chain

Commit the lockfile; review new packages (DEPENDENCIES policy); run `npm audit` before deploy; no packages from untrusted registries; Edge Function imports pinned to specific versions in code.

## 10. Incident response

| Event | Action |
|---|---|
| Key or secret exposed | Rotate immediately; check audit log and Supabase logs; record in DEVELOPMENT_LOG |
| Wrong record entered | Supervisor correction or void with reason; never edit data in SQL |
| Account compromised | Admin deactivates the user (all data access stops at once; sign-in itself may still work in v1); reset the password or ban the Auth user in the Supabase dashboard (Authentication, Users); review the audit log |
| Suspected data exposure | Disable sign-ins (pause project or deactivate staff), investigate, tell the owner and, for real data, the home's management |

## 11. Security checklist (before each deploy)

- [ ] RLS enabled on every table; anon denied
- [ ] Client roles cannot insert, update or delete any table
- [ ] Internal functions not executable by clients
- [ ] No secret in the build output or git (`.env*` ignored)
- [ ] Sign-ups disabled on the hosted project
- [ ] Notifications contain no names
- [ ] DEMO banner on while data is synthetic
