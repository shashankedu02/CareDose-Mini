# Troubleshooting

Add new problems and fixes here as they are found. Format: symptom, likely cause, fix.

## Setup

| Symptom | Likely cause | Fix |
|---|---|---|
| `db:push` or `db:types` says it cannot find the project ref | The repository is not linked | Run `npx supabase login`, then link the dev project (ENVIRONMENT_SETUP section 3) |
| `db:test` fails on your PC, mentioning Docker or a local database | It needs a local Supabase stack | Expected on a PC without Docker. Push and read the CI `database` job (D-035). Never point it at a hosted project |
| The CI `database` job fails | A migration, a test or the stack itself | Open the job log: a failure in `supabase start` is usually a migration error; a failure in `supabase test db` names the test file and check. Do not mark database tasks done |
| `npm install` fails on peer dependencies | A plugin does not yet support the installed Vite major | Install a Vite version listed in the plugin's peer range and record it in DECISIONS |
| Types out of date | Schema changed | `npm run db:types`; commit the result |
| Playwright cannot find a browser | Browsers not installed | `npx playwright install --with-deps chromium` |

## Database and functions

| Symptom | Likely cause | Fix |
|---|---|---|
| A select returns no rows | RLS: user is inactive, wrong role, or not signed in | Check `staff_profiles.active` and role; test as the real user, not the service role |
| `permission denied for table` on insert or update | Expected: clients cannot write tables | Use the RPC function from API_DOCUMENTATION |
| `function ... does not exist` | Migration not applied or wrong parameter names or order | `npm run db:push`; check named parameters (`p_...`) |
| `APPEND_ONLY` error | Update or delete on `dose_records` or `audit_log` | Correct through `correct_dose_record` or `void_dose_record` |
| `IDEMPOTENCY_CONFLICT` | Same key reused with different data | Create a new key when the user opens a new action |
| `DOSE_NOT_YET_DUE` unexpectedly | Phone or server clock; early window is 60 minutes | Compare with `get_server_time`; check `app_settings` |
| Today's dose still at the old slot time | Slot changes apply from the next local day | Expected; later days are regenerated (`cancel_reason = 'slot_changed'`); today's events are never changed |
| A dose Missed after restoring normal thresholds | Started events keep their stored times and Missed is sticky | Expected; see DATABASE_SCHEMA 5.1 |
| Caregiver sees `RECORD_VOIDED` | The record was voided | A supervisor re-enters the dose from History or Handover (`correct_dose_record`) |
| `STALE_RECORD` | Another supervisor changed the record first | Reload the record and decide again |
| Reads fail with "permission denied for function" | Helper functions not granted to `authenticated` | Grant `EXECUTE` on the helpers and `dose_effective_state` (DATABASE_SCHEMA section 7) |
| Times look 5 hours 30 minutes off | UTC shown instead of Asia/Kolkata | Use the formatter in `src/shared/lib/time.ts`; slot times are local times |

## Cron and states

| Symptom | Likely cause | Fix |
|---|---|---|
| Doses never become Overdue or Missed in the stored state | `tick_minute` job not running | `select * from cron.job;` and `select * from cron.job_run_details order by start_time desc limit 10;` for errors; ensure `pg_cron` is enabled |
| Screen state differs from stored state | Between ticks | Expected: screens use the effective state computed from the clock |
| No events for tomorrow | Generation job not running or prescription ended | Run `select public.m05_generate_events();` in the Supabase SQL editor (it runs as the database owner); check prescription dates and active flags |

## Notifications

| Symptom | Likely cause | Fix |
|---|---|---|
| No notification arrives | Permission denied, no subscription, or notification stuck pending | Check `push_subscriptions` for the user and `notification_log.status` and `error` |
| iPhone gets nothing | Not added to Home Screen, iOS older than 16.4, or permission asked in Safari tab | Install to Home Screen, open from the icon, allow notifications |
| Status `failed` with 401 or 403 | VAPID key mismatch between the public key in the app and the private key in secrets | Use one generated pair; resubscribe devices after rotating |
| Status `failed` with a crypto error | Web Push library incompatible with the Edge runtime | See the spike in TECH_STACK; try the next option; record in DECISIONS |
| Status `no_subscription` | Recipient never enabled push | Enable in SC-08 |
| Repeated pushes | Dedupe key bug | Check the unique `dedupe_key` and the planner's key format |
| Dispatch does nothing | Vault secret or function URL missing, or `pg_net` disabled | Check Vault `send_push_secret`, the URL setting, and `net._http_response` for errors |
| Notification text shows names | Payload built wrongly | Fix `plan_notifications`; TC-N-04 must pass |

## App and PWA

| Symptom | Likely cause | Fix |
|---|---|---|
| App does not update after a deploy | Old service worker | Accept the update prompt; on the phone close and reopen; `sw.js` must not be cached long |
| Cannot install | Not HTTPS, manifest or icons missing, or already installed | Check the manifest, icons (192, 512, maskable) and HTTPS |
| Blank page after deploy | SPA fallback missing | Add `_redirects` with `/* /index.html 200` |
| A valid user signs in but every screen is empty and actions give `FORBIDDEN` | Account deactivated (sign-in still works in v1) | Check `staff_profiles.active`; admin reactivates. A pending password change does not block anything in v1 |
| CORS error calling an Edge Function | Missing CORS handling | Add the shared CORS helper and handle `OPTIONS` |

## Hosted

| Symptom | Likely cause | Fix |
|---|---|---|
| Everything fails at the demo | Free project paused | Open the Supabase dashboard and restore; follow the pre-demo checklist the day before |
| Works locally, fails hosted | Missing migration, secrets or Cloudflare variables | Compare the applied migrations and the secrets list for that project, Pages environment variables |

## Reporting a problem

Note the screen, role, time, what you expected, the error code shown, and the matching row in `audit_log` or `notification_log`. Add the fix here and an entry in DEVELOPMENT_LOG.
