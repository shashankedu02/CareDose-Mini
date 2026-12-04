# Known limitations

State on 4 December 2026, from what the repository records. "Not verified" means nobody has written down that it was checked.

## Not built

- **Push alerts.** No reminder, Overdue or Missed alert reaches a phone. The Notifications tab only says so. The database has a table for subscriptions, but nothing sends.
- **Production project.** There is no separate production deployment (T-034). The state-round demo runs on the dev project.
- **Audit sweep** (T-037): one check that every write leaves its audit entry.
- **Part of history in the database** (`v_dose_history`). The history screen reads another view.
- **Offline recording.** Offline, the app does not record. Not planned for this version.
- The full accessibility pass, install help and the update prompt (T-032).

## Not verified

- **Database tests.** They run only in GitHub Actions. No result for pull requests #15 to #22 is recorded here. Check that the `database` job on `main` is green before saying "tested".
- **Race tests** (two sessions at once). Their CI job is `continue-on-error`, so a merge does not show that they passed.
- **`admin-create-staff`.** Automated tests cover only its steps, with a pretend gateway. Run on 2026-12-04 on the dev project and the live site, where it created staff accounts (recorded by the owner).
- **Screens.** Automated browser tests use a pretend server. No full test against the real project, and no real-phone test, is recorded.
- **Demo seed** (`supabase/demo/demo_seed.sql`). No automated test runs it. Run once, successfully, on 2026-12-04 on the dev project (recorded by the owner).
- **Accessibility.** Checked only by the axe tool, 360 px browser tests and a few screenshots. No screen reader and no user testing.
- **Load and scale.** Not tested.

## Limits of the design

- It records what people report. It cannot check that a medicine was taken.
- **Medical rules are provisional, pending real clinical review.**
- Not approved for real health data. Synthetic data only.
- One home for each deployment. English only.
- The change of a temporary password is asked by the screen; the server does not force it.
- A deactivated person may still be able to sign in, but sees and records nothing.
- After a resident is reactivated, no new doses appear until a supervisor confirms each prescription.
- Whoever controls the database could tamper with it.
- Free hosting plans can pause and have limited backups.

## Not merged yet

When this page was written, `feat/demo-seed`, `feat/function-origin-limit`, `feat/design-pass` and this documentation branch were not in `main`.
