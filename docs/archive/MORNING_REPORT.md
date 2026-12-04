> Historical working note, kept as written. It may be out of date.

# Run report, 2026-12-05

Four stacked branches on top of `feat/t-029-correction-ui` (`895cdeb`). That branch is on the remote; when this was written `origin/main` was still `bb413a3`, without it. Nothing here is pushed or merged.

**No SQL of these four branches has ever run, and the Edge Function has never run.** Database tests run only in GitHub Actions. The migrations were checked by reading and with the plan-count script.

## Branches

| # | Branch | Built on | Tip | Checks | Planned database count |
|---|---|---|---|---|---|
| 1 | `feat/handover-missed-mark` | `feat/t-029-correction-ui` | `6c9091a` | lint, typecheck, build, 409 unit tests; no screen changed | `Files=20, Tests=900` |
| 2 | `feat/t-031-settings-round-times` | 1 | `4b121e6` | lint, typecheck, build, 422 unit tests, 38 / 38 browser tests (360 px, axe) | `Files=22, Tests=956` |
| 3 | `feat/t-030-staff-admin` | 2 | `e210a99` | lint, typecheck, build, 450 unit tests, 39 / 39 browser tests (360 px, axe) | `Files=23, Tests=986` |
| 4 | `feat/t-023-push-subscriptions` | 3 | `git rev-parse` (last code: `e8420b1`) | lint, typecheck, build, 450 unit tests; no screen changed | `Files=24, Tests=1036` |

Push in this order, after `feat/t-029-correction-ui` and its predecessors are merged and green:

```
git push -u origin feat/handover-missed-mark
git push -u origin feat/t-031-settings-round-times
git push -u origin feat/t-030-staff-admin
git push -u origin feat/t-023-push-subscriptions
```

Before the app of branch 2 or later is released: apply the migrations in order. Before the Staff screen is used: deploy the function `admin-create-staff` yourself ([DEPLOYMENT.md](../DEPLOYMENT.md)).

## What each branch holds

1. **`v_handover`** (D-079): the view of DATABASE_SCHEMA, listing a dose as recorded after Missed also by its Missed mark. 12 new database checks.
2. **T-031** (D-080): `update_settings`, `create_round_slot`, `update_round_slot`, `m05_update_thresholds`; D-066 in the code; the admin settings screen. 56 new database checks and a two-session script for the generator against a moved round time.
3. **T-030** (D-081): `create_staff_profile`, `set_staff_active`, `complete_password_change`, the Edge Function `admin-create-staff`, the admin staff screen and the forced password change. 30 new database checks.
4. **T-023, subscriptions only** (D-082): table, row security, `save_push_subscription`, `remove_push_subscription`. 24 new database checks. Nothing is sent. One later commit on this branch pins the library version in `admin-create-staff` (it belongs to branch 3; adding it there would have meant rewriting this branch).

## Not verified

- All SQL of branches 1 to 4. The first CI run of each pull request is its first test.
- `admin-create-staff`: only its steps (`handler.ts`) are tested, with a pretend gateway. `index.ts`, which talks to Auth and the database, is not type-checked here (no Deno) and has never run.
- The race scripts, including the new `tc_e_06_slot_move.sh`. The CI job `race` does not block a merge; I have not seen its results.
- Every screen against a real project or a phone.
- Not built: `v_dose_history`; the notification part of TC-A-08; the rest of T-023.

## Where I departed from your wording

- **T-031 is for the admin**, not the supervisor, as you chose; and it is the whole tracker task, including home settings.
- **A role is set only at creation**, as you chose.
- **Handover:** I made `v_handover` (it did not exist). The screen still reads `v_dose_board`, because it also shows "Recorded with a different quantity", which the view does not hold; it has applied the Missed mark since the last run.
- **A fix I added to T-031:** moving a round time could create a new dose the same day for a prescription that had none, against "starts tomorrow". The fix needs two new columns on `round_slots`, which the documents did not have.
- **A limit I added:** the minute settings are at most 1440 (one day). The documents give only a minimum.
- **T-030 includes the password-change screen** (FR-04 and the tracker row), which your wording did not mention.
- **T-030 before T-023,** although the tracker lists T-023 as its dependency. Only the notification part of one test needs it.
- **Existing tests changed, not weakened:** the profile read now also asks `must_change_password`; one sign-in test counts own-profile reads only; the check that the service role may execute no function now allows exactly `create_staff_profile`.
- **Documents updated beyond the three you named** (DECISIONS, DATABASE_SCHEMA, API_DOCUMENTATION, TEST_CASES, CHANGELOG), as CLAUDE.md requires.

## Questions for the medical reviewer

1. D-079: a late entry that was later corrected stays on the "recorded after it was Missed" list. Right?
2. D-080: a dose already open keeps its old time, also when its round time is switched off. Right?
3. D-080: when a round time moves, nobody who used it gets a new dose at the new time that same day, even if that time is still ahead. Right?
4. D-080: is one day the right upper limit for the early, reminder, overdue and Missed minutes?
5. D-080: a new late-entry limit applies at once, also to doses already Missed. Right?
6. Still open from before: D-072 and D-075 to D-078.

## Questions for you

1. Seeded demo accounts and a hand-made first admin are marked "must change password", so each meets that screen at first sign-in. Keep that for the demo, or should the seed clear the mark?
2. `admin-create-staff` accepts calls from any web origin (it acts only on the caller's own token). Do you want it limited to the app's address?
3. `push_subscriptions.last_success_at` is set by nothing yet (open since D-037). It needs deciding when the sender is built.
