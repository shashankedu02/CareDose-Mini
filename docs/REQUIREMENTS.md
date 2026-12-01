# Requirements

IDs are stable. Reference them in code comments, tests and the tracker. Priority: **M** must (demo fails without it), **S** should (build if time allows).

## 1. Functional requirements

### Access (module M02)

| ID | Requirement | Pri |
|---|---|---|
| FR-01 | Staff sign in with email and password; sessions persist on the phone | M |
| FR-02 | Each staff member has exactly one role: caregiver, supervisor or admin; the app shows only what the role may use | M |
| FR-03 | Admin creates staff accounts and can deactivate them; a deactivated person's every read and write is denied (they see nothing even if sign-in succeeds) and they receive no notifications | M |
| FR-04 | A new account is told to change its temporary password at first sign-in (a screen control only in v1; the server does not enforce it) | S |

### Residents (M03)

| ID | Requirement | Pri |
|---|---|---|
| FR-05 | Supervisor adds and edits a resident: display name, room, allergy note (free text, display only), active flag | M |
| FR-06 | Making a resident inactive cancels future dose events that are scheduled or due and unrecorded; overdue, missed and recorded events and all history stay | M |

### Prescriptions (M04)

| ID | Requirement | Pri |
|---|---|---|
| FR-07 | Supervisor enters a prescription: resident, medicine name, strength text, dose quantity and unit, round slots, start date, optional end date, doctor's name, prescribed-on date | M |
| FR-08 | A prescription is never edited in place. To change it, the supervisor chooses the first dose date for the replacement; the old one stops from that date and the new one starts; both stay visible. No round is prompted twice for the same date, including across successive replacements (A, then B, then C) | M |
| FR-09 | Stopping a prescription from a chosen date cancels its later events that are scheduled or due and unrecorded; overdue and missed events stay until recorded | M |
| FR-10 | The app never suggests, validates against guidelines, or changes a dose | M |

### Dose events and states (M05)

| ID | Requirement | Pri |
|---|---|---|
| FR-11 | The system generates dose events ahead (next 48 hours) for active prescriptions; running it twice never creates duplicates. After a resident is reactivated, none is generated for a prescription until a supervisor confirms it (D-065) | M |
| FR-12 | Dose state is derived from time: scheduled, due (from 60 min before), overdue (30 min after), missed (2 h after), unless recorded or cancelled | M |
| FR-13 | The thresholds (60, 30, 120 minutes, 10-minute reminder, 12-hour late-entry limit) are values in `app_settings`, editable by admin; a change to the early, overdue or missed minutes applies to events generated afterwards and updates events not yet started in place, never started events; the late-entry limit is read when the entry is made | S |
| FR-14 | Nobody can set Missed by hand; the system marks it and stores when; once Missed, a dose stays Missed even after a threshold change or a void | M |

### Recording (M06)

| ID | Requirement | Pri |
|---|---|---|
| FR-15 | Caregiver or supervisor records Given, Skipped or Refused on a dose that is due or overdue; Skipped and Refused need a reason (3 to 500 characters) | M |
| FR-16 | A dose event takes exactly one original record. A second attempt, a double tap or a retry on a weak connection never creates a second record | M |
| FR-17 | Each record stores who recorded it, server time, reported time and the quantity given (equal to the prescribed quantity unless the person changes it, then a reason is required) | M |
| FR-18 | Recording is blocked before the 60-minute early window opens | M |
| FR-19 | After Missed, only a supervisor can add a late entry, with a reason, until the late-entry limit has passed since that dose became due to be Missed (its stored `missed_at`) | M |
| FR-20 | Supervisor can correct or void a record with a reason; a second supervisor's stale screen is refused; after a void the supervisor can re-enter the dose; the original stays visible and the history shows the chain | M |
| FR-21 | The record screen states: "You are confirming what you did. CareDose cannot check that the medicine was taken." | M |

### Views (M07)

| ID | Requirement | Pri |
|---|---|---|
| FR-22 | Today (round list): doses for today grouped by round slot, plus an "Earlier" group of overdue or missed unrecorded doses from the last 24 hours; resident, medicine, quantity and effective state; caregiver sees what needs action first | M |
| FR-23 | Handover: all Overdue, Missed and not-yet-recorded due doses for the last 24 hours, plus doses recorded after being Missed with who recorded them; supervisors can open the record sheet from a row | M |
| FR-24 | Resident history: every dose event with outcome, who, when, corrections; filter by date | M |
| FR-25 | (Moved to FUTURE_SCOPE: supervisor dashboard counts. The Handover list already shows the same information.) | - |

### Notifications (M08)

| ID | Requirement | Pri |
|---|---|---|
| FR-26 | Staff can enable push notifications on their device and disable them again | M |
| FR-27 | Caregivers get one reminder per round 10 minutes before the time ("N doses due at 8:00 AM") | M |
| FR-28 | Supervisors get one alert per round when doses become Overdue, and one when they become Missed | M |
| FR-29 | Notifications carry no resident or medicine names; they open the app on the right list | M |
| FR-30 | One notification row exists per round, kind and day; delivery is retried at most 3 times, and a crash between sending and recording the result can very rarely repeat a push, which the phone then replaces (same tag) | M |

### Admin (M02, M09)

| ID | Requirement | Pri |
|---|---|---|
| FR-31 | Admin manages round slots (label and time); a time change or deactivation applies from the next local day and never alters today's events | M |
| FR-32 | Every write is recorded in an audit log (who, what, when) | M |

## 2. Non-functional requirements

| ID | Requirement | Measure |
|---|---|---|
| NFR-01 | Phone first | Works at 360 px width; touch targets at least 48 px; tested on a budget Android Chrome and an iPhone Home Screen app |
| NFR-02 | Fast round screens | Today list and record sheet usable within 2 s on a 4G phone after sign-in; round feature JS at most 200 KB gzipped excluding shared vendor chunk |
| NFR-03 | Online first | When offline, a clear banner appears and recording is disabled (no queued writes) |
| NFR-04 | Correct time | All times stored in UTC, displayed in Asia/Kolkata, 12-hour format |
| NFR-05 | Accessibility | State shown with text and icon, never colour alone; WCAG 2.2 AA contrast; axe check passes on every screen |
| NFR-06 | Integrity | RLS on every table; browser has read-only table access; append-only tables reject update and delete |
| NFR-07 | Idempotent writes | Every record write takes an idempotency key; same key and same data returns the original result |
| NFR-08 | Privacy | No real resident data anywhere; no names in notifications; no secrets in the browser or git |
| NFR-09 | Cost | Runs on free plans (Supabase, Cloudflare Pages, free push route) |
| NFR-10 | Language | English only; all UI strings in `src/shared/i18n/en.ts` |
| NFR-11 | Maintainability | TypeScript strict; no `any` without a reason comment; every module has tests |
| NFR-12 | Installable | PWA manifest and service worker; install prompt works on Android; Home Screen instructions for iPhone |

## 3. Constraints and assumptions

- One home per deployment; `app_settings` is a single row.
- A dose stopped or voided is never silently reopened; a voided dose needs a supervisor's re-entry.
- Free Supabase projects can pause after inactivity; wake and verify before demos (DEPLOYMENT.md).
- iOS push works only for apps added to the Home Screen on iOS 16.4 or later.
- The Web Push library inside Edge Functions is not yet proven; it is spiked first (DECISIONS D-008).
- Prescriptions come from the doctor's paper note; the app does not verify them.

## 4. Traceability

Each requirement maps to a module in [MODULE_BREAKDOWN.md](MODULE_BREAKDOWN.md) and to test cases in [TEST_CASES.md](TEST_CASES.md). New requirements need an ID, a module and at least one test case before they are built.
