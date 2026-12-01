# Project status

Update at the end of every working session. Last updated: 2026-12-01.

## Summary

| Item | State |
|---|---|
| Phase | Milestone 0 (foundation) in progress; documentation audited twice |
| Application code | Scaffold, test setups, PWA and app shell (T-001 to T-003 and T-010 done; T-005 waiting for the Android install test). Foundation, settings row, demo seed and residents pass in CI (T-007 to T-009, T-012 done). Real sign-in and `get_server_time` (T-011) are on branch `auto/while-away`, passing locally against mocks only and awaiting CI. Residents screens (T-013) are on `feat/t-013-residents`, also against mocks only. Nothing applied to the hosted dev project |
| Next task | Owner: merge pull request 1 once CI passes, then review and push `feat/t-013-residents`; create and link the dev project (T-004); try a real sign-in and the residents screens; Android install test for T-005. See [TASK_TRACKER.md](TASK_TRACKER.md) |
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
| Round slot times (assumed 08:00, 13:00, 20:00) | Medical reviewer | Confirm with Vishwas KR |
| Wording of Vishwas KR's college in submissions | Owner | "BMC College" vs BMCRI |
| State-round and VTU dates | Owner | Fill in above |

## Risks

See IMPLEMENTATION_PLAN section 6. Biggest: Web Push inside Edge Functions, iPhone push requirements, exam load.

## How to resume

1. Read CLAUDE.md and this file.
2. Run `/next-task` (or read TASK_TRACKER and take the first ready task).
3. Work, run `/verify`, update TASK_TRACKER and DEVELOPMENT_LOG.
