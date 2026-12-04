# Project status

Update at the end of every working session. Last updated: 2026-12-04.

> ## What stop, replace, deactivate and reactivate do to doses
>
> **Provisional, pending real clinical review.** Merged into `main` (pull requests #5 and #7) and verified in CI, as reported by the owner on 2026-12-02. Not yet tried on a hosted project.
>
> - **Stop** (from the chosen date) and **deactivating a resident** (from today) cancel doses that are not yet due, or due but not recorded.
> - **Replace** cancels less: only the old prescription's unrecorded doses from the new start date **whose time is still ahead**. A dose whose time has passed is **kept, even while it is still due**, and can still be recorded (D-025).
> - Overdue and Missed doses stay. Recorded doses stay. **Voided doses are never cancelled.**
> - **Reactivating a resident does not restart doses.** A supervisor must confirm each waiting prescription. Until then it gets no new doses. On confirmation, cancelled doses whose time is still ahead are created again; those whose time has passed stay cancelled.

## Summary

| Item | State |
|---|---|
| Phase | Milestone 0 (foundation) in progress; documentation audited twice |
| Application code | Scaffold, test setups, PWA and app shell (T-001 to T-003 and T-010 done; T-005 waiting for the Android install test). Foundation, settings row, demo seed and residents pass in CI (T-007 to T-009, T-012 done). Sign-in (T-011) is on `main` (PR #1, `2f5641c`): `get_server_time` verified by CI, screens against mocks only. Residents screens (T-013) and the offline-cache fix (D-042) are on `main` (PR #2); screens against mocks only. Prescriptions, dose events and recording (T-014, T-016, T-017) are on `main` (PR #4). The dose engine (T-021, T-022; PR #5), the prescription screens (T-015, PR #6; against mocks only) and the confirmation after reactivation (D-065, PR #7) are on `main`; the engine and the confirmation are verified in CI, as reported by the owner. The hosted Supabase projects are not created yet, so no migration is applied to one. The Today screen and the record sheet (T-019, T-020) are written against mocks, awaiting CI for their two migrations. Merged on 2026-12-04 (pull requests #15 to #22), with no CI result recorded here: replacement, corrections and their screens, `v_handover`, round times and settings (SC-10), staff accounts (SC-09; no run of `admin-create-staff` recorded) and push subscriptions. What is not built or not verified: [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) |
| Next task | Owner, before the demo: the steps in [SESSION_REPORT.md](SESSION_REPORT.md) (merge, apply migrations, redeploy `admin-create-staff`, trial run of the demo seed). Next by the tracker: the rest of T-023 (after T-006, which needs real phones). See [TASK_TRACKER.md](TASK_TRACKER.md) |
| Scope | One loop (see CLAUDE.md section 1); deferred items in [FUTURE_SCOPE.md](FUTURE_SCOPE.md) |

## Deadlines

| Date | What |
|---|---|
| Progress updates about every 3 days in December | MedCypher 2026 build phase (proposed 4, 7, 10, 13, 16 Dec; confirm) |
| 17 Dec 2026, 9:00 AM IST | MedCypher grand finale demo |
| To be confirmed | Viksit Bharat Young Leaders Dialogue state round (needs a fully functional version) |
| To be confirmed | VTU community project evaluation (1BCP308) |

## Milestones

| Milestone | Target | Status |
|---|---|---|
| 0 Foundation and push spike | 1 to 2 Dec | in progress |
| 1 Access | 2 Dec | not started |
| 2 Residents and prescriptions | 3 to 4 Dec | not started |
| 3 Events and recording | 5 to 6 Dec | not started |
| 4 States and notifications | 7 to 10 Dec | not started |
| 5 Handover, history, corrections | 11 to 13 Dec | not started |
| 6 Admin, polish, demo, deploy | 14 to 16 Dec | not started |

## Open decisions and questions

| Item | Owner | Notes |
|---|---|---|
| D-008 Web Push library | Owner, after spike | Needed before M08 |
| D-017 to D-028 audit defaults | Owner | Accepted by default on 2026-12-01 and 2026-12-02; change before the affected migrations are written; D-025 needs the medical reviewer |
| D-014 Licence | Owner | |
| D-060 Stopped-prescription notice and recording kept doses (answers D-052) | Medical reviewer | **Provisional, pending review.** T-019, T-020, T-022 and T-038 (due before 10 Dec) are unblocked |
| D-065 and D-067 Confirmation after reactivation (replaces D-061) | Medical reviewer | **Provisional, pending real clinical review.** A waiting prescription has no new dose, so nothing new becomes Overdue or Missed for it; only the resident page shows it until the handover list exists |
| D-068, D-070 and D-071 Today screen, record sheet and the clock for `record_dose` | Medical reviewer | **Provisional, pending real clinical review.** See the questions in D-071 |
| D-059 question 1 (confirmed by D-064) and D-066 round time change while a dose is open | Medical reviewer | Provisional, to confirm. The code differs from D-066 for a dose dated tomorrow that is already open; settle before T-031 |
| Round slot times (assumed 08:00, 13:00, 20:00) | Medical reviewer | Confirm with Vishwas KR |
| Wording of Vishwas KR's college in submissions | Owner | "BMC College" vs BMCRI |
| State-round and VTU dates | Owner | Fill in above |

## Open items

| Item | When | Notes |
|---|---|---|
| Waiting prescriptions on the Today screen | T-019 | **Done**, against mocks: a section with a count, first on the screen |
| Show prescriptions awaiting confirmation on the handover list | T-028 (must) | D-067. The list does not exist yet |
| Round time change against an open dose (D-066) | Settle before T-031 | `m05_cancel_events` cancels a dose dated tomorrow that is already open; D-066 says an open dose keeps its old times. Doses of today are not changed |
| Apply the D-065 migrations and the two of T-019 before releasing the app | Every deploy | The app reads the new column and `v_dose_board`; without them the prescription lists and Today cannot load |
| Today and the record sheet have never met a real database or a phone | Owner, after T-004 | The board query, the date filter and the quoted times are only tested against a mock |
| **A forgotten confirmation is silent** | Medical reviewer; T-019, T-028 | No new dose, so nothing new becomes Overdue or Missed and no one is alerted. Today only the resident page shows it. The warning also **disappears** if the end date passes, or a stop date arrives, without any confirmation |

## Risks

See IMPLEMENTATION_PLAN section 6. Biggest: Web Push inside Edge Functions, iPhone push requirements, exam load.

## How to resume

1. Read CLAUDE.md and this file.
2. Run `/next-task` (or read TASK_TRACKER and take the first ready task).
3. Work, run `/verify`, update TASK_TRACKER and DEVELOPMENT_LOG.
