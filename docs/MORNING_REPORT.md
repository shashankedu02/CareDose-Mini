# Run report, 2026-12-04

The overnight branches of 2026-12-02 are merged into `main` (pull requests #10 to #14, `bb413a3`). Their report is in this file's history. Nothing below is pushed. The branches are stacked: push and merge them in order.

## Branches, in push order

| # | Branch | Built on | Tip | Status |
|---|---|---|---|---|
| 1 | `docs/tracker-sync-and-t-038-answers` | `origin/main` (`bb413a3`) | `6fe5edc` | documents only |
| 2 | `feat/t-038-replace-screen` | branch 1 | `git rev-parse` (code: `092f7a8`) | replacement screen, against mocks |

```
git push -u origin docs/tracker-sync-and-t-038-answers
git push -u origin feat/t-038-replace-screen
```

## Checks

| Branch | lint | typecheck | unit tests | build | browser (360 px, axe) |
|---|---|---|---|---|---|
| 1 | documents only, Prettier passed | | | | |
| 2 | pass | pass | 387 / 387 | pass | 36 / 36, including the replacement |

## Planned database test count

`Files=18, Tests=798` (unchanged so far). Database tests run only in CI.

## Skipped or unverified

- The replacement screen has never run against a real project or a phone.

- The CI result of pull requests #10 to #14 was not seen here, in particular the job `race`, which does not block a merge. Please open it.

## Open safety questions for the medical reviewer

- D-076: the replacement confirmation can only list doses already on the schedule (about two days). Is that enough?

- D-072: the Handover lists doses recorded with a different quantity. FR-23 does not.
- D-073: the history shows the record that stands now.
- D-075: is the replacement confirmation wording right; may a supervisor replace a prescription that is waiting for confirmation?
