> Historical working note, kept as written. It may be out of date.

# Design: no automatic restart after reactivation (D-065, D-067)

Approved by the owner on 2026-12-02. Built on branch `fix/d-053-no-auto-restart`; the SQL and its tests are written, awaiting CI. The answers behind it are in [DECISIONS.md](../DECISIONS.md) D-067: provisional, pending real clinical review. Once built, [DATABASE_SCHEMA.md](../DATABASE_SCHEMA.md) and [API_DOCUMENTATION.md](../API_DOCUMENTATION.md) own the names below.

## Column

`prescriptions.awaiting_confirmation_since timestamptz null`. Empty means not waiting. It is not a new `prescription_status` value, because a prescription with a stop date still ahead (`stopped`) waits too. Screen wording: "Awaiting supervisor confirmation". No client can write it; staff who can read a prescription can read it.

A prescription **can still create doses** when its stop date is empty or after today, and its end date is empty or today or later (Asia/Kolkata).

| Event | Effect on the column |
|---|---|
| `update_resident` deactivates | Set to `now()` on each of the resident's prescriptions that can still create doses and is not already waiting. The audit row `resident.updated` gains `prescriptions_awaiting`: how many this call set |
| `update_resident` reactivates | Nothing. It no longer calls the generator |
| `confirm_prescription` | Cleared |
| A new or replacement prescription | Empty: no extra confirmation. Neither can be entered while the resident is inactive |
| A stop, or a replacement of a waiting one | Left as it is. While its stop date is ahead, the old one still waits. Once the date arrives the mark has no effect and screens do not show it |
| The migration itself | Marks the same prescriptions of residents who are inactive when it runs, so that a later reactivation cannot restart them. No audit row |

## Dose generation

`m05_generate_events` takes only prescriptions with `awaiting_confirmation_since is null`. Nothing else in it changes, so no caller (the 30-minute job, `create_prescription`, a later `update_round_slot`) can create a dose for a waiting prescription. Cancelling and the state job are unchanged: overdue and missed doses kept at deactivation behave as before. Round time changes still start tomorrow.

## `confirm_prescription(p_prescription_id uuid) returns jsonb`

Supervisor only. One prescription per call. Checks, in order:

| Check | Error |
|---|---|
| Signed in | `NOT_AUTHENTICATED` |
| Active supervisor | `FORBIDDEN` |
| Takes the dose-events lock, then locks the prescription row. It exists | `NOT_FOUND` |
| It can still create doses | `PRESCRIPTION_INACTIVE` |
| It is waiting (so a second call changes nothing) | `VALIDATION_FAILED` |
| Its resident is active (read without a row lock, D-039) | `VALIDATION_FAILED` |

Then it clears the mark and calls `m05_generate_events`. That creates only doses whose time is still ahead, within the horizon, also where a cancelled dose exists for the same round and date; the cancelled row stays. A dose whose time has passed stays cancelled. "Ahead" is judged as everywhere in generation, by the time the transaction began. A round time that has been switched off creates nothing.

It returns `{"ok": true, "prescription_id": ..., "events_created": n}`, where `n` counts this prescription's new doses. It needs no idempotency key: after a lost reply, the list shows whether the prescription is still waiting.

## Audit entry

Action `prescription.confirmed`, entity `prescription`, entity id the prescription, actor the supervisor, details `{"resident_id", "awaiting_since", "events_created"}`. No names.

## Screens

- Resident page (SC-05), near the top, for supervisors and caregivers: how many prescriptions are waiting, and that no new doses are created for them.
- Prescription list: each waiting one shows "Awaiting supervisor confirmation" and says that no new doses are created for it.
- Supervisors, while the resident is active: a "Confirm" button, then a second tap on a question. Disabled offline; no retry and no queue.
- Reactivation question: "Reactivate this resident? Doses do not restart on their own. A supervisor must confirm each prescription on this screen. Until a prescription is confirmed, no new doses are created for it, so no new dose will show as due, Overdue or Missed. The resident returns to the active list." ("New", because Overdue and Missed doses from before the deactivation stay.)
- Deactivating or reactivating also reloads the prescription list.

**Handover list: not part of this change.** It does not exist yet: `/handover` is a placeholder and the list is T-028. T-028 must show waiting prescriptions.

## Safety

A waiting prescription has no dose, so nothing becomes Overdue or Missed and no one is alerted. Until T-028, the resident page is the only screen that shows it. The medical reviewer must see this.

## Files this change may touch

- Database: new `supabase/migrations/20261202100000_awaiting_confirmation.sql` and `20261202101000_confirm_prescription.sql`.
- Database tests: new `supabase/tests/database/m05_04_confirmation.test.sql`; changed `m05_03_event_hooks`, `m03_01_residents`, `m02_03_functions`.
- App, prescriptions: `prescription.ts`, `index.ts`, `hooks/useSavePrescription.ts`, `components/PrescriptionSection.tsx`, new `components/ConfirmPrescription.tsx` and `components/AwaitingNotice.tsx`.
- App, residents: `components/ResidentDetailScreen.tsx`, `hooks/useSaveResident.ts`.
- App, shared and tests: `src/shared/i18n/en.ts`, `src/shared/supabase/rpc.ts`, `src/test/fake-prescriptions.ts`, `src/test/fake-backend.ts`, `src/app/prescriptions.test.tsx`, `src/app/residents.test.tsx`, `e2e/backend.ts`, `e2e/prescriptions.spec.ts`.
- Documents: this file, DOCUMENTATION_INDEX, DECISIONS, DATABASE_SCHEMA, API_DOCUMENTATION, REQUIREMENTS (FR-11), MODULE_BREAKDOWN (AC-M05-8), TEST_CASES, TASK_TRACKER, DEVELOPMENT_LOG, PROJECT_STATUS, CHANGELOG.

No locked rule in CLAUDE.md changes.
