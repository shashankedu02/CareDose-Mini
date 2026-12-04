# API documentation

The "API" is: (a) read-only table and view queries through PostgREST, (b) database functions called with `supabase.rpc(...)` for every write, (c) two Edge Functions. Names here are the contract; changes need a DECISIONS entry.

## 1. Conventions

- Browser calls always carry the signed-in user's JWT. The database derives caller, role and activity itself; never trust IDs sent by the client for authority.
- Function parameters are prefixed `p_`. Functions are `security definer` with `set search_path = ''`.
- Success returns JSON `{ "ok": true, ... }`. Failure raises `P0001` with `message` = an error code below and `detail` = human text; extra keys (for example `record_id`) are returned in `hint` as JSON. The client maps codes to user text in the message catalogue and never shows internal text. Raw unique-violation or check-violation errors must never reach the client: functions catch them and raise the documented code.
- Every write function calls `write_audit(...)` in the same transaction.
- Functions that change who has dose events (`create_prescription`, `stop_prescription`, `update_resident` when `active` changes, `update_round_slot`, `update_settings`) first take the shared advisory lock described in DATABASE_SCHEMA 5.3.

### 1.1 Idempotency

- `record_dose`, `correct_dose_record`, `void_dose_record` and `create_prescription` take `p_idempotency_key uuid`, created when the user opens the action and reused on retry.
- The function stores the key with a `request_hash` covering every meaningful parameter of that function (target ids such as the dose event and expected head, outcome, quantity, trimmed reason, `reported_at`, and for a prescription all its fields and slot ids), plus the function name and caller id. `client_recorded_at` is not part of it.
- **Order of checks:** lock, then replay check, then everything else. A retry of a successful `correct_dose_record` or `void_dose_record` after a lost response therefore returns the first result and never `STALE_RECORD` or `NOT_RECORDED`.
- Same key and same hash returns the stored result with `"replayed": true`. Same key with a different hash, caller, function or target raises `IDEMPOTENCY_CONFLICT`.
- If a response was lost and the user reopens the screen, a new key is created. If the first attempt did save, the function raises `DOSE_ALREADY_RECORDED` with `record_id` in the details, and the screen shows the saved record ("Already recorded by ... at ...") instead of an error.
- For `create_prescription` the key is checked **before** the replaced-prescription status check, so a retry of a replacement returns the first result rather than `PRESCRIPTION_INACTIVE`.

### 1.2 Error codes

| Code | Meaning |
|---|---|
| `NOT_AUTHENTICATED` | No valid session |
| `FORBIDDEN` | Role not allowed, or staff inactive |
| `VALIDATION_FAILED` | A parameter failed a rule; `detail` names the field |
| `NOT_FOUND` | Row missing or not visible |
| `REASON_REQUIRED` | A reason is needed for this action |
| `DOSE_NOT_YET_DUE` | Recording window has not opened |
| `DOSE_ALREADY_RECORDED` | The event already has a record; `record_id` in the details |
| `RECORD_VOIDED` | The record was voided; a supervisor must re-enter the dose with `correct_dose_record` |
| `LATE_ENTRY_NOT_ALLOWED` | Event is Missed and the caller or time is not allowed |
| `STALE_EVENT` | Event was cancelled |
| `STALE_RECORD` | The record changed since the screen was loaded (`p_expected_head_id` no longer matches) |
| `NOT_RECORDED` | Void requested on an event with no valid record |
| `PRESCRIPTION_INACTIVE` | Prescription already stopped |
| `SLOT_IN_USE` | Slot cannot be deactivated while active prescriptions use it |
| `IDEMPOTENCY_CONFLICT` | Key reused with different parameters |
| `EMAIL_EXISTS` | `admin-create-staff`: an account with this email already exists |
| `STAFF_CREATE_FAILED` | `admin-create-staff`: the profile could not be created; the new auth user was removed again, retry is safe |
| `APPEND_ONLY` | Attempt to update or delete an append-only row |

## 2. Reads (PostgREST, RLS filtered)

| Screen need | Query |
|---|---|
| Today list | `from('v_dose_board')` rows where `local_date` = today (local) **or** `effective_state` is `due` (open for recording, whatever its date, so a 23:45 dose at 00:05 and a 00:15 dose at 23:30 both show), plus an "Earlier" group: rows from the last 24 hours with `effective_state` overdue or missed and no valid record. Ordered by `scheduled_at`, `display_name`. Rows of a stopped prescription carry `prescription_stop_effective_on` and show a notice |
| Record sheet | the selected `v_dose_board` row (it carries `allergy_note`, `instruction_note`, `has_voided_record`) |
| Handover | `from('v_handover')` |
| Residents | `from('residents')` (active filter) |
| Resident history | `from('v_dose_history')` where `resident_id` = ..., range by `scheduled_at` (the row carries `dose_event_id` and `head_record_id`); chain of one event: `from('v_dose_record_chain')` where `dose_event_id` = ... (each row carries `record_id`) |
| Prescriptions of a resident | `from('prescriptions')` where `resident_id` = ..., with `prescription_slots` |
| Slots and settings | `from('round_slots')`, `from('app_settings')` |
| Staff list (admin) | `from('staff_profiles')` |
| Server time | `rpc('get_server_time')` returns `{ now, timezone }`: the database time as ISO 8601 with an offset, and `Asia/Kolkata` (any active staff; used to detect a wrong phone clock). `NOT_AUTHENTICATED`, `FORBIDDEN`. It writes nothing |

## 3. Write functions (RPC)

| Function | Parameters | Roles | Effects and errors |
|---|---|---|---|
| `create_resident` | `p_display_name`, `p_room`, `p_allergy_note` | supervisor | Insert resident; returns `resident_id`. `NOT_AUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED` |
| `update_resident` | `p_resident_id`, `p_display_name`, `p_room`, `p_allergy_note`, `p_active` | supervisor | Update; returns `resident_id`. Takes the advisory lock only if the active flag changes. If `p_active` becomes false, events from today with no record whose effective state is scheduled or due are cancelled (`resident_inactive`; overdue and missed stay) and the audit row holds `events_cancelled`; It also marks each prescription that can still create doses as awaiting confirmation, and the audit row holds `prescriptions_awaiting`. If `p_active` becomes true, no dose is created (D-059, D-065, D-067). `NOT_AUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND` |
| `create_prescription` | `p_resident_id`, `p_medicine_name`, `p_strength_text`, `p_dose_quantity`, `p_dose_unit` (text), `p_instruction_note`, `p_doctor_name`, `p_prescribed_on`, `p_start_date`, `p_end_date`, `p_slot_ids uuid[]`, `p_replaces_id`, `p_idempotency_key` | supervisor | Sign-in and role, then the lock, then the idempotency check (across all callers). Insert prescription and slot links; returns `prescription_id` and `replayed`. An inactive resident is refused. If `p_replaces_id` is set: same resident; `p_start_date` today or later, the first dose date chosen by the supervisor; the old prescription is stopped with `stop_effective_on = p_start_date` and the reason "Replaced by a new prescription" in the same transaction. `PRESCRIPTION_INACTIVE` if it already has a replacement, if its stop date has arrived, or if `p_start_date` is after a future stop date (D-049, D-054). `VALIDATION_FAILED` if an earlier prescription in the chain still runs on `p_start_date`. A replacement first cancels the old prescription's unrecorded events at or after `p_start_date` whose time is still ahead, and its audit row holds `events_cancelled` (DATABASE_SCHEMA 5.3, D-059). Then `m05_generate_events` runs, which skips any slot and date where a prescription earlier in the replacement chain already has a live event. `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED`, `PRESCRIPTION_INACTIVE`, `IDEMPOTENCY_CONFLICT` |
| `stop_prescription` | `p_prescription_id`, `p_effective_on date` (today or later), `p_reason` | supervisor | Mark stopped with `stop_effective_on`; returns `prescription_id`. On a prescription already stopped with a future date it may bring the date earlier, never to the same or a later date, also for a stop made by a replacement (D-054). Once the stop date has arrived: `PRESCRIPTION_INACTIVE`. The audit row holds the previous stopped-by, reason and time and both stop dates (D-050). No idempotency key: after an unclear failure, read the list again. Events from that date with no record whose effective state is scheduled or due are cancelled, and the audit row holds `events_cancelled` (D-059); events before that date keep being generated. `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `PRESCRIPTION_INACTIVE`, `REASON_REQUIRED` (missing or blank reason), `VALIDATION_FAILED` |
| `confirm_prescription` | `p_prescription_id` | supervisor | For one prescription waiting after a reactivation (D-065, D-067). Order: sign-in and role, the dose-events lock, then `NOT_FOUND`; `PRESCRIPTION_INACTIVE` if it has stopped (stop date today or earlier) or ended; `VALIDATION_FAILED` if it is not waiting or its resident is inactive. Clears the mark, generates, and writes `prescription.confirmed` with `resident_id`, `awaiting_since` and `events_created`. Returns `ok`, `prescription_id`, `events_created`. No idempotency key: a repeat is refused, and the list shows whether it still waits |
| `record_dose` | `p_dose_event_id`, `p_outcome`, `p_quantity_given`, `p_reason`, `p_reported_at`, `p_client_recorded_at`, `p_idempotency_key` | caregiver, supervisor | Lock the event. Replay check. Refuse if any record exists in the chain (`DOSE_ALREADY_RECORDED` or `RECORD_VOIDED`). Check state by time (DATABASE_SCHEMA 5.2), using the server clock read after the lock (D-070); a Missed dose takes a supervisor's late entry only until `late_entry_limit_hours` after the event's own `missed_at` (D-036); stamp Missed if due. Insert the original; call `m05_attach_record`. `DOSE_NOT_YET_DUE`, `DOSE_ALREADY_RECORDED`, `RECORD_VOIDED`, `LATE_ENTRY_NOT_ALLOWED`, `STALE_EVENT`, `REASON_REQUIRED`, `VALIDATION_FAILED`, `IDEMPOTENCY_CONFLICT`, `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`. Returns `record_id`, `state` and `replayed` (D-057) |
| `correct_dose_record` | `p_dose_event_id`, `p_expected_head_id`, `p_outcome`, `p_quantity_given`, `p_reason`, `p_reported_at`, `p_idempotency_key` | supervisor | Lock the event; replay check; then require the current head to equal `p_expected_head_id` (else `STALE_RECORD`). The head may be a valid record or a void (re-entry after a void). Append a `correction` superseding it. `REASON_REQUIRED`, `STALE_RECORD`, `VALIDATION_FAILED`, `IDEMPOTENCY_CONFLICT` Returns `ok`, `record_id`, `state`, `replayed` (D-077). Also `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND` |
| `void_dose_record` | `p_dose_event_id`, `p_expected_head_id`, `p_reason`, `p_idempotency_key` | supervisor | Lock the event; replay check; head must equal `p_expected_head_id` and be a valid record. Append a `void`; the event returns to the state time implies (Missed stays Missed). `NOT_RECORDED`, `REASON_REQUIRED`, `STALE_RECORD`, `IDEMPOTENCY_CONFLICT`. Returns `ok`, `record_id`, `replayed` (D-077). Also `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED` |
| `save_push_subscription` | `p_endpoint`, `p_p256dh`, `p_auth`, `p_user_agent` | any active staff | Upsert by endpoint for the caller and clear `disabled_at`. Returns `subscription_id`. `NOT_AUTHENTICATED`, `FORBIDDEN`, `VALIDATION_FAILED` (D-082) |
| `remove_push_subscription` | `p_endpoint` | any active staff | Delete the caller's subscription (the only function that deletes a row, other than retention). Returns `removed`. `NOT_AUTHENTICATED`, `FORBIDDEN` (D-082) |
| `create_round_slot` | `p_label`, `p_slot_time`, `p_sort_order` | admin | Insert; events for it appear when prescriptions use it. `VALIDATION_FAILED`. Returns `slot_id`. `NOT_AUTHENTICATED`, `FORBIDDEN` (D-080) |
| `update_round_slot` | `p_slot_id`, `p_label`, `p_slot_time`, `p_sort_order`, `p_active` | admin | Takes the lock. Time change or deactivation applies **from the next local day**: today's events are untouched; unrecorded events with `local_date` after today are cancelled (`slot_changed`) and regenerated. `SLOT_IN_USE` when deactivating a slot used by active prescriptions or by prescriptions stopped with a future effective date. Returns `slot_id`, `events_cancelled`. Cancels only doses not yet open (D-066). `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED` (D-080) |
| `update_settings` | `p_home_name`, `p_early_record_minutes`, `p_notify_before_minutes`, `p_overdue_after_minutes`, `p_missed_after_minutes`, `p_late_entry_limit_hours`, `p_event_horizon_hours`, `p_is_demo` | admin | Takes the lock. Minute values at least 1 (a demo can use short thresholds). If the early, overdue or missed minutes changed, the stored `opens_at`, `overdue_at`, `missed_at` of events that have not started are rewritten in place from each event's own `scheduled_at` (nothing is cancelled or regenerated); started events keep their stored times. Other settings never touch events. Ranges: late-entry limit 1 to 72 hours, horizon 24 to 96 hours. `VALIDATION_FAILED` if missed <= overdue or a value is out of range. Minute values at most 1440. Returns `events_updated`. `NOT_AUTHENTICATED`, `FORBIDDEN` (D-080) |
| `set_staff_active` | `p_staff_id`, `p_active` | admin | Activate or deactivate (cannot deactivate self). A deactivated person's every read and write is denied by RLS and the functions, so they see nothing even if sign-in succeeds; no new notifications are sent to them (v1 does not ban the Auth user). Returns `staff_id`. Also `NOT_AUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED` (D-081) |
| `complete_password_change` | none | any active staff | Clears `must_change_password` after the client has updated the password through Auth. This is a **UI-level control only** in v1 (the server does not block other calls while the flag is set). `NOT_AUTHENTICATED`, `FORBIDDEN` (D-081) |

### 3.1 Validation rules (database enforces; client mirrors with Zod)

| Field | Rule |
|---|---|
| Names | 2 to 100 chars after trimming. Staff names, the home name and slot labels also follow DATABASE_SCHEMA "Name rules": trimming covers spaces, tabs, carriage returns and newlines, and at most 200 characters are stored |
| `p_dose_quantity`, `p_quantity_given` | greater than 0, at most 2 decimals, at most 999 |
| `p_reason` | 3 to 500 chars after trimming |
| `p_prescribed_on` | not in the future |
| `p_end_date` | not before `p_start_date` |
| `p_start_date` (replacement) | today or later (local) |
| `p_effective_on` | today or later (local) |
| `p_slot_ids` | at least one; each exists and is active; none twice |
| `p_medicine_name`, `p_doctor_name` | 2 to 100 chars after trimming the ends; stored trimmed |
| `p_strength_text`, `p_instruction_note` | optional; up to 100 and 500 chars after trimming the ends; blank is stored as null. The note is required when `p_dose_unit` is `other` |
| `p_end_date` (not a replacement) | not before today (local) |
| `p_outcome` | one of given, skipped, refused |
| `p_reported_at` | not more than 5 minutes in the future; not before the event's `opens_at` |

## 4. Internal functions

### 4.1 Client-executable helpers

`current_staff_id()`, `current_staff_role()`, `is_active_staff()` (all `security definer`) and `dose_effective_state(...)`: `EXECUTE` granted to `authenticated`, because RLS policies and invoker views call them as the caller. They return no data beyond the caller's own identity or a state value.

### 4.2 Internal only (`revoke execute ... from public, anon, authenticated`)

| Function | Purpose |
|---|---|
| `m05_generate_events()` | Generation per DATABASE_SCHEMA 5.3; idempotent; takes the dose-events lock; returns the number of events added; audits `events.generated` with that count on every run, with no actor (D-056) |
| `m05_cancel_events(p_cause, p_target_id, p_from)` | Cancel events for stop, replace, deactivate and slot change; parameters, causes and returned count in D-059. Takes the dose-events lock, locks candidate rows `for update`, reads the clock again, then in a new statement cancels only those with no record that still qualify. Writes no audit row: the caller's row holds `events_cancelled` |
| `m05_update_thresholds()` | Called by `update_settings` when a threshold minute value changed: rewrite the three stored times in place on events that have not started |
| `m05_attach_record(p_dose_event_id, p_record_id, p_stamp_missed)` | (D-057, D-077) The single write path for a record: set `current_record_id`, `state`, `recorded_at` and, when `record_dose` records a dose already Missed by time, or `correct_dose_record` enters one again, `missed_marked_at`; on a void do **one UPDATE** that clears `current_record_id` and `recorded_at` and sets the recalculated `state` together, because `dose_events_recorded_chk` would reject the two steps done separately |
| `m05_recompute_event(p_dose_event_id)` | Returns the state a dose has with no valid record, for `m05_attach_record` on a void (T-027); it writes nothing (D-059) |
| `advance_dose_states()` | Persist `due`, `overdue`, `missed` and stamps; locks rows; audit once per event; a dose first seen Missed is stamped Missed only (D-062). Returns the number changed |
| `plan_notifications()` | Insert `notification_log` rows inside the planning windows (DATABASE_SCHEMA 5.5); skip if `dedupe_key` exists or `dose_count` is zero |
| `claim_notifications(p_limit)` | Atomically select claimable rows (`pending`; `failed` or `sending` with expired lease, both only while attempts < 3; not expired; recipient active) with `for update skip locked`, set `status = 'sending'`, `lease_until = now() + 2 minutes`, `attempts = attempts + 1`, and return them. Rows past `expires_at` become `expired` |
| `complete_notification(p_id, p_status, p_error)` | Set `sent` (with `sent_at`), `failed` or `no_subscription` |
| `list_push_subscriptions(p_staff_id)` | Service-role only: the recipient's active push subscriptions (`disabled_at` is null) with what is needed to send (D-037; notification migration) |
| `disable_push_subscription(p_endpoint)` | Service-role only: set `disabled_at` on that subscription when the push service says it is gone (D-037; notification migration) |
| `dispatch_notifications()` | `pg_net` POST (no ids) to `send-push` with the shared secret from Vault |
| `create_staff_profile(p_user_id, p_full_name, p_role, p_actor)` | Service-role only (`EXECUTE` granted to `service_role`): insert the profile row and audit `staff.created` in one transaction |
| `write_audit(p_actor, p_action, p_entity, p_entity_id, p_details)` | Insert into `audit_log` |
| `forbid_update_delete()` | Trigger function for append-only tables |

## 5. Edge Functions

### 5.1 `admin-create-staff`

`POST` with the admin's JWT. From a browser it answers only `https://caredose-mini.pages.dev` and `http://localhost:5173` (D-084). Body `{ "email", "full_name", "role" }`. Steps: verify the caller is an active admin by reading `staff_profiles` with the caller's own login, not the service role (D-037); check the email is free (`EMAIL_EXISTS`); create the auth user with a generated temporary password using the service role; call `create_staff_profile`. **If the RPC fails, the function deletes the new auth user (compensation) and returns `STAFF_CREATE_FAILED`**, so no orphan account is left and a retry works. Returns `{ "ok": true, "user_id", "temporary_password" }` once; a refusal is `{ "ok": false, "code" }` with HTTP 400, 401, 403, 409 or 500 (D-081). This is the one allowed two-step Edge Function (Auth admin API, then one RPC). `send-push` is the other documented exception to "one call": it claims, sends, completes and updates subscription rows (D-028).

### 5.2 `send-push`

Called only by `dispatch_notifications()` with header `x-send-push-secret`; no body ids. Steps (the service role has no table privileges; it may execute only the functions named here and `create_staff_profile`, D-037): call `claim_notifications(50)`; for each claimed row get the recipient's active subscriptions with `list_push_subscriptions`; send an encrypted Web Push with payload `{ title, body, url, tag }`; call `complete_notification`. The row is `sent` if at least one device accepted it; failures on other devices are not retried (documented limitation: delivery is not tracked per subscription in v1). On HTTP 404 or 410 call `disable_push_subscription`. No subscription gives `no_subscription`. A crash after sending but before `complete_notification` can repeat a push once the lease expires; the shared `tag` makes the phone replace the earlier one. Never log payload contents beyond the row id.

## 6. Screens to calls

| Screen | Reads | Writes |
|---|---|---|
| SC-01 Sign in | Auth | Auth sign-in |
| SC-02 Today | `v_dose_board`, `get_server_time`; `prescriptions` for those awaiting confirmation (D-068, D-071) | none |
| SC-03 Record sheet, at `/today/:id` (from Today or, for supervisors, from Handover) | the selected `v_dose_board` row, `get_server_time` | `record_dose`; supervisors also `correct_dose_record` |
| SC-04 Residents | `residents` | `create_resident`, `update_resident` |
| SC-05 Resident detail and history | `residents`, `prescriptions`, `v_dose_board` for the history and `v_dose_record_chain` for corrected or removed doses (D-073, D-078; later `v_dose_history`) | `correct_dose_record`, `void_dose_record`, `stop_prescription` |
| SC-06 Prescription form | `residents`, `round_slots`; for a replacement (`/residents/:residentId/prescriptions/:prescriptionId/replace`) `prescriptions`, the old prescription's doses from `v_dose_board` and `get_server_time` (D-076) | `create_prescription` |
| SC-07 Handover | `v_dose_board` (the rows of `v_handover` and the different-quantity part, D-072, D-079), `get_server_time`; `prescriptions` for those awaiting confirmation | none (opens SC-03 for supervisors) |
| SC-08 Notifications | `push_subscriptions` (own) | `save_push_subscription`, `remove_push_subscription` |
| SC-09 Admin staff | `staff_profiles` | `admin-create-staff`, `set_staff_active` |
| SC-10 Admin settings and slots | `app_settings`, `round_slots` | `update_settings`, `create_round_slot`, `update_round_slot` |

Every session start also calls `get_server_time` once to warn about a wrong phone clock (M09).

## 7. Examples

`record_dose` request:

```json
{ "p_dose_event_id": "00000000-0000-0000-0000-000000000001", "p_outcome": "given",
  "p_quantity_given": 1, "p_reason": null, "p_reported_at": "2026-12-17T02:35:00Z",
  "p_client_recorded_at": "2026-12-17T02:35:02Z",
  "p_idempotency_key": "11111111-1111-1111-1111-111111111111" }
```

Success: `{ "ok": true, "record_id": "...", "state": "recorded", "replayed": false }`.
Failure: error `DOSE_ALREADY_RECORDED`, `detail` "This dose was already recorded.", hint `{ "record_id": "..." }`.
