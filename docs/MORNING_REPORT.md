# Run report, 2026-12-04

The overnight branches of 2026-12-02 are merged into `main` (pull requests #10 to #14, `bb413a3`). Their report is in this file's history. Nothing below is pushed. The branches are stacked: push and merge them in order.

## Branches, in push order

| # | Branch | Built on | Tip | Status |
|---|---|---|---|---|
| 1 | `docs/tracker-sync-and-t-038-answers` | `origin/main` (`bb413a3`) | `6fe5edc` | documents only |
| 2 | `feat/t-038-replace-screen` | branch 1 | `f7e4fea` | replacement screen, against mocks |
| 3 | `feat/t-027-corrections` | branch 2 | `git rev-parse` | corrections and voids in the database; **SQL never run** |

```
git push -u origin docs/tracker-sync-and-t-038-answers
git push -u origin feat/t-038-replace-screen
git push -u origin feat/t-027-corrections
```

## Checks

| Branch | lint | typecheck | unit tests | build | browser (360 px, axe) |
|---|---|---|---|---|---|
| 1 | documents only, Prettier passed | | | | |
| 2 | pass | pass | 387 / 387 | pass | 36 / 36, including the replacement |
| 3 | pass | pass | 387 / 387 | pass | no screen changed |

## Planned database test count

Branches 1 and 2: `Files=18, Tests=798`. **From branch 3: `Files=19, Tests=882`** (881 counted by script, plus 1 in the smoke test). Database tests run only in CI.

## Skipped or unverified

- **No SQL of branch 3 has run.** The first CI run of its pull request is the first test of the migration and of `m06_03_corrections`.
- Two supervisors in two real sessions (TC-D-13) is not tested.

- The replacement screen has never run against a real project or a phone.

- The CI result of pull requests #10 to #14 was not seen here, in particular the job `race`, which does not block a merge. Please open it.

## Open safety questions for the medical reviewer

- D-077: a dose recorded in time, removed as a mistake long afterwards and entered again counts as "recorded after it was Missed". Right?
- D-077: corrections have no time limit. Should they?

- D-076: the replacement confirmation can only list doses already on the schedule (about two days). Is that enough?

- D-072: the Handover lists doses recorded with a different quantity. FR-23 does not.
- D-073: the history shows the record that stands now.
- D-075: is the replacement confirmation wording right; may a supervisor replace a prescription that is waiting for confirmation?
