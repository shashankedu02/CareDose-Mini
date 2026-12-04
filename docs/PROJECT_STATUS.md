# Project status

Update at the end of every working session. Last updated: 2026-12-04.

**"Recorded by the owner"** marks a fact the owner stated and this repository cannot prove. **All data is synthetic. Medical rules are provisional, pending real clinical review.**

> ## What stop, replace, deactivate and reactivate do to doses
>
> **Provisional, pending real clinical review.** Merged into `main` (pull requests #5 and #7) and verified in CI, as reported by the owner on 2026-12-02. No test of these rules on a hosted project is recorded.
>
> - **Stop** (from the chosen date) and **deactivating a resident** (from today) cancel doses that are not yet due, or due but not recorded.
> - **Replace** cancels less: only the old prescription's unrecorded doses from the new start date **whose time is still ahead**. A dose whose time has passed is **kept, even while it is still due**, and can still be recorded (D-025).
> - Overdue and Missed doses stay. Recorded doses stay. **Voided doses are never cancelled.**
> - **Reactivating a resident does not restart doses.** A supervisor must confirm each waiting prescription. Until then it gets no new doses. On confirmation, cancelled doses whose time is still ahead are created again; those whose time has passed stay cancelled.

## Summary

| Item | State |
|---|---|
| Phase | A demo environment is up (recorded by the owner). Many tasks are merged but still `in_progress`: see [TASK_TRACKER.md](TASK_TRACKER.md) |
| Next task | Owner, before the demo: check CI on `main`, run the demo seed again on the morning of the demo, and rehearse [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Next by the tracker: the rest of T-023 (after T-006, which needs real phones) |
| Scope | One loop (see CLAUDE.md section 1); deferred items in [FUTURE_SCOPE.md](FUTURE_SCOPE.md) |

## Hosted setup

| What | State |
|---|---|
| Supabase **dev** project | Exists, has all migrations applied (19 are in the repository) and is the demo environment. Recorded by the owner, 2026-12-04 |
| Second Supabase project (meant for demo and production, D-032) | Exists and is unused. Recorded by the owner, 2026-12-04. Using the dev project for the demo differs from D-032 |
| Live demo site, Cloudflare Pages: https://caredose-mini.pages.dev | Live. Recorded by the owner, 2026-12-04. The commit it serves is not recorded |
| Edge Function `admin-create-staff` | Deployed after the origin limit (D-084), and created two staff accounts (one supervisor, one caregiver) on the live site. Recorded by the owner on 2026-12-04 |
| Demo seed `supabase/demo/demo_seed.sql` | Run once on the dev project, and succeeded. Recorded by the owner on 2026-12-04 (D-083) |
| Scheduled jobs (pg_cron) on the dev project | Showed as running. Recorded by the owner on 2026-12-04 |

## What is merged into `main`

`origin/main` was `523639d` when this was written. Pull requests #23 to #28 are merged.

| Part | Pull requests | How far it is verified |
|---|---|---|
| Foundation, settings row, local seed, residents database (T-007 to T-009, T-012) | before and with #1 | Passed in CI (see the tracker) |
| Sign-in (T-011), residents screens (T-013), offline cache | #1, #2 | `get_server_time` passed in CI; screens against a pretend server |
| Prescriptions, dose events, recording (T-014, T-016, T-017); dose engine (T-021, T-022); confirmation after reactivation (D-065) | #4, #5, #7 | CI green, as reported by the owner |
| Prescription screens (T-015) | #6 | Screens against a pretend server |
| Today and record sheet (T-019, T-020), handover, history, race scripts (T-018) | #9 to #13 | Screens against a pretend server; no CI database or race result recorded |
| Replacement (T-038), corrections and their screens (T-027, T-029), `v_handover`, round times and settings (T-031), staff accounts (T-030), push subscriptions only (T-023) | #15 to #22 | Screens against a pretend server; no CI result recorded |
| Demo seed and script, origin limit for `admin-create-staff`, visual design pass | #23 to #25 (`8176ebf`) | No CI result recorded. One seed run and the deployed function: see Hosted setup |
| Demo day pack (slides outline, judge questions, known limitations), README, this status page | #26 to #28 (`523639d`) | Documents only |

## What is not built

- **Push alerts.** Only the subscription table and its two functions exist. Nothing sends (T-006, rest of T-023, T-024 to T-026).
- **A production deployment** (T-034).
- **The audit sweep** (T-037).
- The view `v_dose_history` (rest of T-028).
- Accessibility pass, install help and update prompt (T-032); final seed and rehearsals for the finale (T-033, T-035).

The fuller list of what is not built or not verified: [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## Deadlines

| Date | What |
|---|---|
| 5 Dec 2026, 9:00 AM | Viksit Bharat Young Leaders Dialogue state-round demo. Date recorded by the owner |
| Progress updates about every 3 days in December | MedCypher 2026 build phase (proposed 4, 7, 10, 13, 16 Dec; confirm) |
| 17 Dec 2026, 9:00 AM IST | MedCypher grand finale demo |
| To be confirmed | VTU community project evaluation (1BCP308) |

## Milestones

No milestone is complete.

| Milestone | Target | Status |
|---|---|---|
| 0 Foundation and push spike | 1 to 2 Dec | in progress; push spike not done |
| 1 Access | 2 Dec | in progress |
| 2 Residents and prescriptions | 3 to 4 Dec | in progress |
| 3 Events and recording | 5 to 6 Dec | in progress |
| 4 States and notifications | 7 to 10 Dec | in progress: states merged; notifications not built |
| 5 Handover, history, corrections | 11 to 13 Dec | in progress |
| 6 Admin, polish, demo, deploy | 14 to 16 Dec | in progress: admin screens merged; production deploy not done |

## Open decisions and questions

| Item | Owner | Notes |
|---|---|---|
| D-008 Web Push library | Owner, after spike | Needed before the sender is built |
| D-017 to D-028 audit defaults | Owner | Accepted by default on 2026-12-01 and 2026-12-02; D-025 needs the medical reviewer |
| D-014 Licence | Owner | |
| D-060 Stopped-prescription notice and recording kept doses (answers D-052) | Medical reviewer | **Provisional, pending real clinical review** |
| D-065 and D-067 Confirmation after reactivation (replaces D-061) | Medical reviewer | **Provisional, pending real clinical review** |
| D-068, D-070 and D-071 Today screen, record sheet and the clock for `record_dose` | Medical reviewer | **Provisional, pending real clinical review.** See the questions in D-071 |
| D-059 question 1 (confirmed by D-064) and D-066 round time change while a dose is open | Medical reviewer | D-066 is applied in the code (D-080). **Provisional, pending real clinical review** |
| D-072 and D-075 to D-081: handover, replacement, corrections, round times, staff accounts | Medical reviewer | **Provisional, pending real clinical review** |
| Round slot times (assumed 08:00, 13:00, 20:00) | Medical reviewer | Confirm with the medical reviewer. The demo seed uses 07:00, 08:15 and 20:00 |
| Wording of the medical reviewer's college in submissions | Owner | Two forms are in use |
| VTU date | Owner | Fill in above |

## Open items

| Item | When | Notes |
|---|---|---|
| CI results after pull request #7 | Owner | Check that `database` on `main` is green. The `race` job is `continue-on-error`, so a merge does not show that it passed |
| Screens against the real project and real phones | Owner | No full check is recorded, also not of installing on Android (T-005) |
| The rest of the staff screen on the live site | Owner | Creating accounts is recorded above. No check of deactivating, or of the forced password change, is recorded |
| Apply new migrations before releasing the app | Every deploy | The app reads the newest tables, columns and views |
| **A forgotten confirmation raises no alert** | Medical reviewer | A waiting prescription gets no new dose, so nothing becomes Overdue or Missed for it. Today, Handover and the resident page show it. The warning disappears if the end date passes, or a stop date arrives, without any confirmation |

## Risks

See IMPLEMENTATION_PLAN section 6. Biggest: Web Push inside Edge Functions, iPhone push requirements, exam load.

## How to resume

1. Read CLAUDE.md and this file.
2. Run `/next-task` (or read TASK_TRACKER and take the first ready task).
3. Work, run `/verify`, update TASK_TRACKER and DEVELOPMENT_LOG.
