# Project status

Update at the end of every working session. Last updated: 2026-12-01.

> ## ⚠️ WARNING: until T-022 is done, nothing cancels a dose
>
> Stopping or replacing a prescription, or deactivating a resident, **does not cancel doses already created** (up to 48 hours ahead with the default settings). They stay, and can still be recorded, also as Given. After a replacement, the new prescription also gets no dose wherever the old one still has one, so the **old medicine and quantity** stay listed.
>
> **Do not use stop, replace or deactivate on any hosted project or demo.** The Residents screen already has a Deactivate button.
>
> Remove this warning only when T-022 is done.

## Summary

| Item | State |
|---|---|
| Phase | Milestone 0 (foundation) in progress; documentation audited twice |
| Application code | Scaffold, test setups, PWA and app shell (T-001 to T-003 and T-010 done; T-005 waiting for the Android install test). Foundation, settings row, demo seed and residents pass in CI (T-007 to T-009, T-012 done). Sign-in (T-011) is on `main` (PR #1, `2f5641c`): `get_server_time` verified by CI, screens against mocks only. Residents screens (T-013) and the offline-cache fix (D-042) are on `main` (PR #2); screens against mocks only. Prescriptions, dose events and recording (T-014, T-016, T-017) are on `main` (merge of PR #4, `69ebf6c`); their CI result was not checked in this session. Nothing applied to the hosted dev project |
| Next task | Owner: push `fix/d-053-no-auto-restart`, open its pull request and check CI (`Files=16, Tests=764`). The confirmation after reactivation (D-065, D-067) is written, awaiting CI. Also the medical reviewer's points below, T-004, T-005. See [TASK_TRACKER.md](TASK_TRACKER.md) |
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
| D-059 question 1 (confirmed by D-064) and D-066 round time change while a dose is open | Medical reviewer | Provisional, to confirm. The code differs from D-066 for a dose dated tomorrow that is already open; settle before T-031 |
| Round slot times (assumed 08:00, 13:00, 20:00) | Medical reviewer | Confirm with Vishwas KR |
| Wording of Vishwas KR's college in submissions | Owner | "BMC College" vs BMCRI |
| State-round and VTU dates | Owner | Fill in above |

## Risks

See IMPLEMENTATION_PLAN section 6. Biggest: Web Push inside Edge Functions, iPhone push requirements, exam load.

## How to resume

1. Read CLAUDE.md and this file.
2. Run `/next-task` (or read TASK_TRACKER and take the first ready task).
3. Work, run `/verify`, update TASK_TRACKER and DEVELOPMENT_LOG.
