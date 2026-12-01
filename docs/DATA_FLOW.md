# Data flow

How data moves through the one loop. Names refer to DATABASE_SCHEMA and API_DOCUMENTATION.

## 1. From prescription to dose events

The stopped-prescription notice quoted below is provisional until the medical reviewer confirms it (D-052).

```mermaid
sequenceDiagram
  participant S as Supervisor PWA
  participant DB as Postgres
  participant C as pg_cron
  S->>DB: rpc create_prescription(..., idempotency key)
  DB->>DB: take advisory lock, idempotency check, validate
  DB->>DB: insert prescription + prescription_slots, audit
  DB->>DB: m05_generate_events() for the new prescription
  C->>DB: every 30 min m05_generate_events() (same lock)
  Note over DB: unique index (prescription, slot, local date) makes reruns safe
```

Generation never creates an event in the past and stores each event's `opens_at`, `overdue_at`, `missed_at` from the settings in force at that moment. Stopping a prescription, deactivating a resident, changing a slot or changing settings all take the same advisory lock, so the generator cannot add events behind their back.

### 1.1 Replacing a prescription

The supervisor enters the first dose date (`p_start_date`, today or later) on the SC-06 screen, which shows the old prescription's recorded and open doses for that date. In one transaction the old prescription is stopped with `stop_effective_on` = that date, its unrecorded events from that date whose time is still in the future are cancelled, and the new prescription generates events from that date. Old unrecorded events whose time has already passed are **kept**, so a dose cannot disappear between the two prescriptions; they show a "Prescription stopped on <date>. Confirm with the supervisor before giving" notice. Any slot and date where an earlier prescription in the chain (A, then B, then C) already has a live event gets no new event, so nobody is prompted twice for the same round.

A plain stop from a future date leaves the prescription generating events until that date; a stop from today also cancels due, not-yet-recorded events at or after the effective date (overdue and missed ones stay).

### 1.2 Changing a round slot or the settings

A slot change applies from the next local day: today's events are untouched; unrecorded events after today are cancelled and regenerated with the new time. A change to the early, overdue or missed minutes rewrites the three stored times in place on events that have not started (nothing is cancelled or regenerated, so a slot change made earlier today for later days is never undone); started events keep their stored times, and Missed, once stamped, stays Missed.

## 2. Recording a dose

```mermaid
sequenceDiagram
  participant U as Caregiver PWA
  participant DB as Postgres
  U->>U: open sheet, create idempotency key
  U->>DB: rpc record_dose(event, outcome, ..., key)
  DB->>DB: caller + role + active ? ; lock dose_events row
  DB->>DB: replay? same key and hash -> return first result
  DB->>DB: any record in chain? -> DOSE_ALREADY_RECORDED / RECORD_VOIDED
  DB->>DB: state by stored times ok? stamp Missed if due; validate fields
  DB->>DB: insert dose_records (original); m05_attach_record
  DB->>DB: write_audit dose.recorded
  DB-->>U: { ok, record_id, state }
  U->>U: invalidate Today, Handover and history queries
```

A double tap or retry sends the same key: the second call returns the first result with `replayed: true`. Two phones recording the same dose: the row lock serialises them; the second gets `DOSE_ALREADY_RECORDED` with the saved record, which the screen shows. If a response is lost and the user reopens the sheet (new key), the same `DOSE_ALREADY_RECORDED` path shows what was saved.

## 3. Time moves a dose through its states

```mermaid
stateDiagram-v2
  [*] --> scheduled: generated
  scheduled --> due: opens_at (60 min before)
  due --> overdue: overdue_at (+30 min)
  overdue --> missed: missed_at (+2 h), sticky
  due --> recorded: Given / Skipped / Refused
  overdue --> recorded: Given / Skipped / Refused
  missed --> recorded: supervisor late entry
  recorded --> due: void (time recomputed)
  recorded --> overdue: void
  recorded --> missed: void
  scheduled --> cancelled: stop / deactivate / slot or settings change
  due --> cancelled: stop / deactivate (unrecorded only)
```

`advance_dose_states()` runs every minute, locks the rows it updates and repeats `current_record_id is null` in its update, so it never overwrites a record made a moment earlier. Views compute `effective_state` with the same formula from the stored times. After a void, the dose is unrecorded again, but only a supervisor can re-enter it (`correct_dose_record` supersedes the void); caregivers see "Voided, ask a supervisor" (`RECORD_VOIDED`).

## 4. Notifications

```mermaid
sequenceDiagram
  participant C as pg_cron tick (1 min)
  participant DB as Postgres
  participant EF as Edge Function send-push
  participant P as Push service
  participant D as Staff phone
  C->>DB: advance_dose_states()
  C->>DB: plan_notifications() (bounded windows)
  DB->>DB: insert notification_log pending unless dedupe_key exists
  C->>DB: dispatch_notifications()
  DB->>EF: pg_net POST + secret (no ids)
  EF->>DB: claim_notifications(50): status sending, lease, attempts+1
  EF->>DB: list_push_subscriptions(recipient)
  EF->>P: encrypted Web Push {title, body, url, tag}
  EF->>DB: disable_push_subscription(endpoint) if the push service says it is gone
  P->>D: show notification (same tag replaces)
  EF->>DB: complete_notification: sent / failed / no_subscription
  D->>D: tap opens url /today?date=YYYY-MM-DD&slot=HH:MM
```

Planning windows and rules:

| Kind | Planned while | Recipients | Text (no names) |
|---|---|---|---|
| `due_reminder` | `scheduled_at - notify_before_minutes <= now < scheduled_at` | active caregivers | "N doses due at 8:00 AM" |
| `overdue_alert` | `overdue_at <= now < overdue_at + 60 min` | active supervisors | "N doses overdue for the 8:00 AM round" |
| `missed_alert` | `missed_at <= now < missed_at + 60 min` | active supervisors | "N doses missed for the 8:00 AM round" |

`dedupe_key = kind|local date of scheduled_at|slot time|staff id`, unique, so a round never notifies the same person twice for the same kind, and the 30-day purge cannot revive old doses because planning only happens inside the windows above. If every dose in the round is recorded, no row is planned. Delivery is claimed atomically (`for update skip locked`, a 2-minute lease), attempts are counted at claim time, rows expire (reminders at the round time, alerts one hour after planning), only active recipients are sent to, and only recipients with an active subscription are tried. A crash after sending can repeat a push once; the shared `tag` makes the phone replace it. Failures on one of a person's several devices are not retried in v1.

## 5. Correction, void and re-entry

`correct_dose_record` and `void_dose_record` require `p_expected_head_id` and the event lock; if another supervisor changed the record first, the call fails with `STALE_RECORD` and the screen reloads. A correction or void appends a row with `supersedes_id` set to the current head and `sequence_no + 1`. After a void, `m05_attach_record` does one update that clears `current_record_id` and `recorded_at` and sets the state recomputed from the stored times (Missed stays Missed). A retry of a correction or void whose first call succeeded returns the first result (replay check comes before the head check). A supervisor re-enters the dose with `correct_dose_record` superseding the void. The original rows stay and the history screen shows the chain.

## 6. Handover, history and Today

- **Today** shows the current local date and every dose that is open for recording right now whatever its date, plus an "Earlier" group of overdue or missed unrecorded doses from the last 24 hours, so a dose does not vanish at midnight in either direction. Rows of a stopped prescription show "Prescription stopped on <date>. Confirm with the supervisor before giving".
- **Handover** (`v_handover`) lists events with recording open (`opens_at <= now`) and `scheduled_at` in the last 24 hours that are due, overdue or missed with no valid record, plus events recorded after being missed. Supervisors can open the record sheet from a Handover row.
- **History** (`v_dose_history`) gives one row per event with the head outcome, who recorded it, correction count and `was_missed`; the chain comes from `v_dose_record_chain`.
- Recorder names come from `v_staff_names`, so a caregiver sees who recorded someone else's dose.

## 7. Sensitive data paths

| Data | Where it goes | Never goes |
|---|---|---|
| Resident names, medicines | Browser reads under RLS | Notifications, logs, audit `details` |
| Push subscription keys | `push_subscriptions` (own rows) | Other users, logs |
| Service-role key, VAPID private key, push secret | Edge Function secrets and Vault | Browser, git, logs |
| Temporary password | Returned once to the admin from `admin-create-staff` | Stored in plain text anywhere |
