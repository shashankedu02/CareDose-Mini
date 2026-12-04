> Historical working note, kept as written. It may be out of date.

# Session report, 2026-12-04 (demo preparation)

Three stacked branches from `origin/main` (`0b800ed`). Nothing is pushed or merged. No seed, `supabase` or `db` command was run against any project.

## Branches

| # | Branch | Built on | Tip | Checks |
|---|---|---|---|---|
| 1 | `feat/demo-seed` | `origin/main` | `4cc0069` | lint, typecheck, 450 unit tests, build. No screen changed. **The seed has never been run against any database** |
| 2 | `feat/function-origin-limit` | 1 | `d431961` | lint, typecheck, 451 unit tests, build. No screen changed. The function itself (`index.ts`) is not type-checked here and has never run |
| 3 | `feat/design-pass` | 2 | the commit that adds this report (code: `adfa7a3`) | lint, typecheck, 451 unit tests, build, 39 / 39 browser tests (360 px, axe) against a mocked server. No test needed changing |

No migration and no database test changed, so the planned database count stays `Files=24, Tests=1036`. CI results on `main` were not checked from here.

## Where this departed from the prompt

1. **The seed does not remove its own earlier rows.** Dose records are append-only and nothing is deleted (CLAUDE.md sections 2 and 3). Instead, running it again only adds what is missing and touches nothing that exists. Trial runs stay in History (D-083).
2. **Part of the seed writes tables directly.** The app's functions work only at the present time, so past doses and past entries are inserted as the database tests do. Prescriptions, the correction and (inside the time limit) the late entry go through the app's functions.
3. **Round times are 7:00 AM, 8:15 AM and 8:00 PM**, chosen so that a 9:00 AM demo shows Missed and Overdue. A round time already in use at one of these is reused. Anything else already on the dev project is left alone and will also appear.
4. **A new folder** `supabase/demo/`; DIRECTORY_STRUCTURE rule 6 now names it.
5. **One test was added** to the existing `admin-create-staff` test file for the origin limit (D-084). No new suite.
6. **Tap targets are 48 px or more**, not 44: the documents and the browser tests require 48.
7. The status chips also cover "Not yet due". The header shows the role. Link buttons now share the one primary button style.
8. CHANGELOG, PROJECT_STATUS, DECISIONS and DOCUMENTATION_INDEX were also updated. No new medical rule was made.

## What the owner must do

Today, in this order:

1. Push the three branches, open pull requests, check CI and merge in order:
   ```
   git push -u origin feat/demo-seed
   git push -u origin feat/function-origin-limit
   git push -u origin feat/design-pass
   ```
2. Check that `main` is green in CI, including the `database` job.
3. Apply any migration the dev project does not have yet (the four newest are `20261205090000` to `20261205120000`).
4. Redeploy `admin-create-staff` to the dev project. Then, as admin on the live site, add one staff member to prove it works; it has never run.
5. Wait for Cloudflare Pages to deploy `main`, then reload the app twice on each demo device. Look through the screens on a real phone.
6. Make sure one active supervisor and one active caregiver account exist and have chosen their own passwords. Keep Settings at the default minutes.
7. **Do a trial run of `supabase/demo/demo_seed.sql` on the dev project today.** It has never been run. It runs as one block: if it fails, nothing is saved; keep the error text. Read the notes in [DEMO_SCRIPT.md](../DEMO_SCRIPT.md) about what a trial leaves behind.
8. Rehearse [DEMO_SCRIPT.md](../DEMO_SCRIPT.md) and record the backup video.

Tomorrow: run the seed again between 8:20 and 8:40 AM.

If the design pass causes any doubt on the real phone, leave branch 3 unmerged: branches 1 and 2 do not depend on it.

## Not verified

- The seed, and the redeployed function.
- The new look on a real phone or against the real project. It was seen only in screenshots of mocked runs.
- That the app sends any notification: that part is not built, and the demo script says so.

## Demo day pack (added later on 2026-12-04)

| Branch | Built on | Tip | Checks |
|---|---|---|---|
| `docs/demo-day-pack` | `feat/design-pass` (`36f41da`) | the commit that adds this section | lint, Prettier check (it skips `*.md`), and a hand check of links, line endings and trailing space in the changed documents. No other check was run; no code changed |

Update to the report above: the three branches are now on `origin`, not yet merged into `main` (`0b800ed`).

Departures from the prompt:

1. **`admin-create-staff`:** the prompt calls it tested only on dev. The repository records no run of it at all, so the documents say that.
2. **No new entry for the origin limit:** D-084 already records it as chosen by you. It was not relabelled "pending review"; D-085 refers to it.
3. **D-085 differs from TEST_CASES section 4** (short thresholds, push alerts). It applies to the state-round demo only.
4. **No tracker status changed.** The git log shows merges, not passing checks.
5. **The live demo inside the 5 minutes is a short cut** of DEMO_SCRIPT (about 2 minutes 15 seconds). Ask the organisers whether the demo has its own time.
6. PROJECT_STATUS, DEVELOPMENT_LOG and DOCUMENTATION_INDEX were also updated.

Owner:

- Push when ready: `git push -u origin docs/demo-day-pack`. Merge it after the other three.
- Check that CI on `main` is green, then correct KNOWN_LIMITATIONS and JUDGE_QA answer 12 if you have verified more.
- README still says "application code not started". Judges may open the repository. It was outside this task.
