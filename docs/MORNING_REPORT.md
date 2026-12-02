# Morning report (overnight run, 2026-12-02 to 2026-12-03)

Written while the owner was away. Nothing was pushed. Each branch is stacked on the one before it, so push and merge them in the order below. Every branch tip is the commit that last touched this report; the hash of the last code commit is listed too.

## Branches, in push order

| # | Branch | Built on | Last code commit | Status |
|---|---|---|---|---|
| 1 | `feat/t-028-handover` | `origin/main` (`e12d990`) | `0e185c8` | done, awaiting CI |

Push commands, in this order (branch N+1 builds on branch N, so merge N first):

```
git push -u origin feat/t-028-handover
```

## Checks

| Branch | lint | typecheck | unit tests | build | browser (360 px, axe) |
|---|---|---|---|---|---|
| `feat/t-028-handover` | pass | pass | 346 / 346 | pass | Handover test passed |

## Planned database test count

`Files=18, Tests=798`, unchanged: no branch so far adds or changes SQL. Database tests run only in CI.

## What each branch did

1. **T-028 Handover** (D-072): the screen at `/handover` with three parts (not recorded; recorded after it was Missed; recorded with a different quantity) and the waiting prescriptions. Read-only from `v_dose_board`; no migration. One existing browser test (`auth.spec.ts`, TC-S-06) counts `get_server_time` calls and clicked through to Handover, which now reads the server time itself; it now clicks to Notifications instead. Nothing asserted was weakened.

## Skipped or unverified

- Every screen is tested against a mocked server only. The Handover query (a `lte`, a `gte` and an `or` with nested `and`) has never met a real PostgREST.
- T-028 as the tracker words it also asks for the views `v_handover`, `v_dose_history` and `v_dose_record_chain`. They need a migration and T-027 (not built), so they are not built (D-072).

## Open safety questions for the medical reviewer

- D-072: the Handover lists doses recorded with a different quantity. FR-23 lists only doses recorded after being Missed. Keep, or drop that part?
