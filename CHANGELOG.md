# Changelog

All notable user-visible changes to CareDose (Mini). Format follows Keep a Changelog; versions follow Semantic Versioning once releases begin.

## [Unreleased]

### Security
- Cloudflare Pages security headers (`public/_headers`): strict CSP, nosniff, referrer, permissions and HSTS.
- New passwords need 10 characters with letters and digits (local Auth config and the change-password form).

### Changed
- A rewritten README with screenshots, an MIT licence, and old working notes moved to `docs/archive/`.

### Removed
- The DEMO DATA banner. The public page and the sign-in screen still say the data is invented.

### Added
- The CareDose logo in the headers, the public page footer, the browser tab and the app icons.
- The sign-in screen has the look of the public page; signing in itself is unchanged (tested against a mocked server only).
- Icons in the tab bar, shaped placeholders while screens load, clearer empty screens, and a Notifications screen that says push alerts are not built yet (tested against a mocked server only).
- A public page at the start address that explains the problem, what is built, how records are kept and what is not built yet.
- A clearer look: a centred column, a header with the role and Sign out, boxed lists and forms, and a labelled, coloured chip for each dose state (no change in behaviour; tested against a mocked server only).
- Documentation set and AI development instructions for the one-loop scope (no application code yet).
- App shell: a placeholder page with a DEMO DATA banner, set up as an installable web app (installation not yet tested on a phone).
- Navigation for each staff role, a "Not allowed" screen, an offline banner and a wrong-clock warning.
- Residents: a list, details with the allergy note as plain text, and for supervisors adding, editing, deactivating and reactivating (tested against a mocked server only).
- Prescriptions: a list on each resident's screen, and for supervisors adding one (with a check of every entry before saving) and stopping one; the stop screen says which doses will be cancelled (tested against a mocked server only).
- The questions asked before deactivating or reactivating a resident now say what happens to their doses (tested against a mocked server only).
- Today: the round list with each dose's status, "Earlier" and the prescriptions awaiting confirmation; a record sheet to record Given, Skipped or Refused, once (tested against a mocked server only).
- Recording judges a dose by the clock at the moment of the call, so a dose that turned Missed while waiting needs a supervisor and a reason.
- A supervisor can replace a prescription: the new one is typed from the new note, and the screen lists which old doses will be cancelled and which stay (tested against a mocked server only).
- A supervisor can correct or remove a dose record, with a reason, and enter a removed dose again; every earlier entry stays visible beside it (tested against a mocked server only).
- An admin can add and change round times and the home settings; a new time starts tomorrow (tested against a mocked server only).
- An admin can add staff, see them and deactivate them; a new account must replace its temporary password (tested against a mocked server only).
- Doses no longer restart on their own when a resident is reactivated. Their prescriptions show "Awaiting supervisor confirmation", and a supervisor confirms each one (tested against a mocked server only).
- Sign-in with email and password, sign-out, and screens for a deactivated account or one that cannot be loaded (tested against a mocked server only).
