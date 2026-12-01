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
| Application code | Scaffold, test setups, PWA and app shell (T-001 to T-003 and T-010 done; T-005 waiting for the Android install test). Foundation, settings row, demo seed and residents pass in CI (T-007 to T-009, T-012 done). Sign-in (T-011) is on `main` (PR #1, `2f5641c`): `get_server_time` verified by CI, screens against mocks only. Residents screens (T-013) and the offline-cache fix (D-042) are on `feat/t-013-residents`, not pushed and not on `main`; screens against mocks only. Nothing applied to the hosted dev project |
| Next task | Owner: check CI for `feat/t-014-prescriptions-db` and merge it, then push `feat/t-016-dose-events` and check CI (`Files=13, Tests=671`; T-016, T-017). Read the open questions in DEVELOPMENT_LOG before applying any of it to a hosted project: until T-022 nothing cancels a dose. Also D-052, D-053, T-004, T-005. See [TASK_TRACKER.md](TASK_TRACKER.md) |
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
| D-052 Stopped-prescription notice and recording kept doses | Medical reviewer | Not answered. Blocks T-019, T-020, T-022 and so T-038 (due before 10 Dec). Provisional wording in use |
| D-053 Doses after a resident is reactivated | Medical reviewer | Provisional answer; needed before T-022 |
| Round slot times (assumed 08:00, 13:00, 20:00) | Medical reviewer | Confirm with Vishwas KR |
| Wording of Vishwas KR's college in submissions | Owner | "BMC College" vs BMCRI |
| State-round and VTU dates | Owner | Fill in above |

## Risks

See IMPLEMENTATION_PLAN section 6. Biggest: Web Push inside Edge Functions, iPhone push requirements, exam load.

## How to resume

1. Read CLAUDE.md and this file.
2. Run `/next-task` (or read TASK_TRACKER and take the first ready task).
3. Work, run `/verify`, update TASK_TRACKER and DEVELOPMENT_LOG.
