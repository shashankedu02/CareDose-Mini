# Morning report (overnight run, 2026-12-02 to 2026-12-03)

Written while the owner was away. Nothing was pushed. Each branch is stacked on the one before it, so push and merge them in the order below. A branch's tip is the commit that last touched this report (`git rev-parse <branch>`); the last code commit is listed too.

## Branches, in push order

| # | Branch | Built on | Last code commit | Status |
|---|---|---|---|---|
| 1 | `feat/t-028-handover` | `origin/main` (`e12d990`) | `125980b` | Handover screen, awaiting CI |
| 2 | `feat/t-029-history` | branch 1 | `40f78bd` | resident history, awaiting CI |
| 3 | `feat/t-018-concurrency` | branch 2 | `e30bd18` | race harness and TC-D-06; **never run** |
| 4 | `test-db-race-tests` | branch 3 | see `git log -1` | TC-E-09 and TC-E-06 race scripts; **never run** |

Push commands, in this order. Branch N+1 builds on branch N, so merge N first.

```
git push -u origin feat/t-028-handover
git push -u origin feat/t-029-history
git push -u origin feat/t-018-concurrency
git push -u origin test-db-race-tests
```

## Checks

| Branch | lint | typecheck | unit tests | build | browser (360 px, axe) |
|---|---|---|---|---|---|
| `feat/t-028-handover` | pass | pass | 346 / 346 | pass | Handover test passed; full run 35/35 after fixing TC-S-06 |
| `feat/t-029-history` | pass | pass | 360 / 360 | pass | History test passed |
| `feat/t-018-concurrency` | no app change | no app change | no app change | no app change | not applicable; scripts checked with `bash -n` only |
| `test-db-race-tests` | no app change | no app change | no app change | no app change | not applicable; scripts checked with `bash -n` only |

## Planned database test count

`Files=18, Tests=798`, unchanged: no branch so far adds or changes SQL. Database tests run only in CI.

## What each branch did

1. **Handover** (D-072): the screen at `/handover` with three parts (not recorded; recorded after it was Missed; recorded with a different quantity) and the waiting prescriptions. Read-only from `v_dose_board`; no migration. One existing browser test (`auth.spec.ts`, TC-S-06) counts `get_server_time` calls and clicked through to Handover, which now reads the server time itself; it now clicks to Notifications instead. Nothing asserted was weakened.
2. **Resident history** (D-073): a History section on the resident page with a date filter (last 7 days by default). Read-only from `v_dose_board`; no migration. No correction chain: nothing can write a correction before T-027.

3. **Race harness and TC-D-06** (D-074): `supabase/tests/race/` (bash plus real `psql` sessions) and a new CI job `race` with its own temporary stack. Two `record_dose` calls for one dose: exactly one record, the other gets `DOSE_ALREADY_RECORDED`. It waits until the second session is truly blocked, so no sleep decides the order. The job is `continue-on-error: true` until its first green run; then remove that line.

4. **TC-E-09 and TC-E-06 race scripts** (same harness): the job runs while a late entry holds the dose's lock (the job must skip it; the dose ends recorded; Missed audited once); the generator against a stop, against a deactivation, and a record made during a stop (never cancelled). Not covered: the generator against a slot edit (T-031).

## Naming note

The overnight prompt's "T-029 per-resident history" is, in the tracker, the history part of **T-028** (with the views `v_dose_history` and `v_dose_record_chain`). The tracker's own T-029 is the correction, void and re-entry screens, which need T-027. The branch is named `feat/t-029-history` as the prompt asked.

## Skipped or unverified

- Every screen is tested against a mocked server only. The queries (`lte`, `gte`, `or` with nested `and`, `eq` on the resident, a date range, an exact count) have never met a real PostgREST.
- The views `v_handover`, `v_dose_history` and `v_dose_record_chain` are not built (they need a migration and T-027). The tracker's T-028 stays open for them.

- The race scripts have never run: no `psql` or local stack here. Expect that the first run in CI may show a mistake in the scripts, not in the database.

## Open safety questions for the medical reviewer

- D-072: the Handover lists doses recorded with a different quantity. FR-23 lists only doses recorded after being Missed. Keep, or drop that part?
- D-073: the history shows the record that stands now. Once corrections exist, should it show the original beside each correction?
