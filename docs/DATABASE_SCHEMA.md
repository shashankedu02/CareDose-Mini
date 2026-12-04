# Database schema (the contract)

This file is the single source for table, column, enum, view and job names. Code and tests must use these names exactly. If a name must change, change this file first and record it in DECISIONS.

Conventions: `snake_case`; plural table names; `id uuid primary key default gen_random_uuid()` unless stated; timestamps are `timestamptz` (UTC); schedule times are `time` meant as `Asia/Kolkata`; every table has RLS enabled in the migration that creates it; the browser role has `select` only (writes go through functions, see API_DOCUMENTATION). SQL below is illustrative: the migration is the truth once it exists, and must then match this file.

## 1. Extensions

`pgcrypto` (UUIDs), `pg_cron` (jobs), `pg_net` (HTTP from the database), `supabase_vault` (secrets for pg_net calls). Enable only what is used.

## 2. Enumerated types

| Type | Values |
|---|---|
| `user_role` | `caregiver`, `supervisor`, `admin` |
| `dose_unit` | `tablet`, `capsule`, `ml`, `drops`, `puff`, `sachet`, `other` |
| `prescription_status` | `active`, `stopped` |
| `dose_event_state` | `scheduled`, `due`, `overdue`, `missed`, `recorded`, `cancelled` |
| `record_outcome` | `given`, `skipped`, `refused` |
| `record_entry_type` | `original`, `correction`, `void` |
| `notification_kind` | `due_reminder`, `overdue_alert`, `missed_alert` |
| `notification_status` | `pending`, `sending`, `sent`, `failed`, `no_subscription`, `expired` |

## 3. Tables (11)

### 3.1 `app_settings` (single row)

| Column | Type | Notes |
|---|---|---|
| `id` | smallint PK | `check (id = 1)` |
| `home_name` | text NN | display name; not blank after trimming, at most 200 characters stored (see Name rules, 3.3) |
| `is_demo` | boolean NN default true | marks the home as demo; the app draws no banner (D-088) |
| `early_record_minutes` | int NN default 60 | recording opens this long before the time |
| `notify_before_minutes` | int NN default 10 | caregiver reminder lead time |
| `overdue_after_minutes` | int NN default 30 | |
| `missed_after_minutes` | int NN default 120 | `check (missed_after_minutes > overdue_after_minutes)`; every minute value `check (>= 1)`, so a demo can use short thresholds |
| `late_entry_limit_hours` | int NN default 12 | supervisor late entry window, counted from the dose's own stored `missed_at` (D-036); `check (between 1 and 72)`; read from the settings at the moment of the entry, not stored per event |
| `event_horizon_hours` | int NN default 48 | how far ahead events are generated; `check (between 24 and 96)` |
| `updated_at`, `updated_by` | timestamptz, uuid | FK `staff_profiles` |

All minute values must be at least 1 (so a demo can use short thresholds). Each event stores its own times (section 3.7). A change to the early, overdue or missed minutes updates the stored times of events that have not started, in place (section 5.3); started events are never changed.

### 3.2 `round_slots`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `label` | text NN | for example "Morning"; not blank after trimming, at most 200 characters stored (see Name rules, 3.3) |
| `slot_time` | time NN | for example 08:00; `check` before 24:00 with zero seconds (Postgres would otherwise accept `24:00`) |
| `sort_order` | int NN default 0 | |
| `active` | boolean NN default true | |
| `created_at` | timestamptz NN | |

| `time_changed_on` | date | the day the time was last moved (D-080) |
| `time_changed_for` | uuid[] NN default `{}` | the prescriptions that used it at that move; the generator adds them no dose on that day (D-080) |

Unique `(slot_time) where active`.

### 3.3 `staff_profiles`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | FK `auth.users(id)` |
| `full_name` | text NN | 2 to 100 chars after trimming, at most 200 characters stored (see Name rules below) |
| `role` | user_role NN | exactly one role |
| `active` | boolean NN default true | inactive staff are denied everywhere |
| `must_change_password` | boolean NN default true | |
| `created_at` | timestamptz NN | |

**Name rules (foundation tables).** "Trimming" removes spaces, tabs, carriage returns and newlines from both ends. `staff_profiles.full_name` must be 2 to 100 characters after trimming; `app_settings.home_name` and `round_slots.label` must not be blank after trimming. All three are at most 200 characters as stored. Other kinds of whitespace are not trimmed.

### 3.4 `residents`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `display_name` | text NN | 2 to 100 chars as stored, at least 2 after trimming spaces, tabs, carriage returns and newlines; synthetic in demos |
| `room` | text | optional; blank is stored as null |
| `allergy_note` | text | free text, display only, never checked by code; stored as written, blank is null |
| `active` | boolean NN default true | |
| `created_at`, `created_by`, `updated_at` | NN | `created_by` FK `staff_profiles` |

### 3.5 `prescriptions`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `resident_id` | uuid NN | FK `residents` |
| `medicine_name` | text NN | as written by the doctor |
| `strength_text` | text | for example "500 mg", display only |
| `dose_quantity` | numeric(8,2) NN | `check (dose_quantity > 0)` |
| `dose_unit` | dose_unit NN | |
| `instruction_note` | text | as written, display only (for example "after food") |
| `doctor_name` | text NN | |
| `prescribed_on` | date NN | not later than today's **local** date; checked inside the function against `(now() at time zone 'Asia/Kolkata')::date`, never by a table check using the session's `current_date` |
| `start_date` | date NN | |
| `end_date` | date | `check (end_date is null or end_date >= start_date)` |
| `status` | prescription_status NN default `active` | |
| `stopped_at`, `stopped_by`, `stop_reason` | timestamptz, uuid, text | all null while active; all set when stopped |
| `stop_effective_on` | date | local date from which future events are cancelled; set when stopped (section 5.3) |
| `idempotency_key` | uuid NN | client-generated; unique with `created_by` |
| `request_hash` | text NN | hash of the normalised parameters, to detect a reused key with different data |
| `replaces_prescription_id` | uuid | FK self; set when this replaces a stopped one |
| `awaiting_confirmation_since` | timestamptz | empty means not waiting. Set when the resident is deactivated, on each prescription that can still create doses; while set, no dose is generated for it. Cleared only by `confirm_prescription` (D-065, D-067, section 5.3) |
| `created_at`, `created_by` | NN | `created_by` FK `staff_profiles` |

A prescription is never updated except to stop it (D-009) and to set or clear `awaiting_confirmation_since` (D-065). A stop with a future `stop_effective_on` leaves it generating events before that date; the date can be brought earlier by calling `stop_prescription` again, never later, also when a replacement made the stop (D-054). Once the date has arrived nothing changes it. The row keeps the latest stop; the audit row keeps the one before (D-050). A prescription is replaced at most once. One with a future stop made by `stop_prescription` may be replaced when the first dose date is on or before that date (D-049). Nothing may start while an earlier prescription in the replacement chain still runs (D-054). When it replaces another, `start_date` is the first dose date: it must be today or later (local) and is entered by the supervisor, never calculated.

### 3.6 `prescription_slots`

`prescription_id` uuid FK, `round_slot_id` uuid FK; primary key `(prescription_id, round_slot_id)`. Created with the prescription; never edited.

### 3.7 `dose_events`

One row per expected dose, generated ahead. Written only by the internal M05 functions (section 5.3) and by `advance_dose_states`; no other module touches this table directly.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `resident_id`, `prescription_id`, `round_slot_id` | uuid NN | FKs |
| `slot_label` | text NN | label of the slot at generation. Screens, history, notifications and links use this and `scheduled_at`, never the live slot row, so renaming or moving a slot never alters an existing event |
| `local_date` | date NN | local (`Asia/Kolkata`) date of the dose |
| `scheduled_at` | timestamptz NN | `(local_date + slot_time) at time zone 'Asia/Kolkata'` |
| `opens_at`, `overdue_at`, `missed_at` | timestamptz NN | computed at generation from `app_settings` (`scheduled_at` minus early window; plus overdue minutes; plus missed minutes). Changed only by `update_settings`, and only while the event has not started, in place from the event's own `scheduled_at` (section 5.3), so history is never rewritten |
| `planned_quantity` | numeric(8,2) NN | copied from the prescription |
| `dose_unit` | dose_unit NN | copied |
| `state` | dose_event_state NN default `scheduled` | persisted by jobs; screens use the effective state |
| `overdue_marked_at`, `missed_marked_at` | timestamptz | stamped once; `missed_marked_at` is never cleared and makes Missed sticky |
| `current_record_id` | uuid | FK `dose_records` (added with `alter table` after `dose_records` exists); head of the record chain, null when there is no valid record (never recorded, or the head is a void) |
| `recorded_at` | timestamptz | of the current record |
| `cancelled_at`, `cancel_reason` | timestamptz, text | reason in (`prescription_stopped`, `resident_inactive`, `slot_changed`) |
| `generated_at`, `updated_at` | timestamptz NN | |

```sql
-- one live event per prescription, slot and local date (also stops a replacement from duplicating a round)
create unique index dose_events_one_live_per_slot_day
  on public.dose_events (prescription_id, round_slot_id, local_date) where state <> 'cancelled';
alter table public.dose_events
  add constraint dose_events_cancel_chk check ((state = 'cancelled') = (cancelled_at is not null)),
  add constraint dose_events_recorded_chk check ((state = 'recorded') = (current_record_id is not null)),
  add constraint dose_events_times_chk check (opens_at <= scheduled_at and scheduled_at < overdue_at and overdue_at < missed_at);
create index dose_events_time_idx on public.dose_events (scheduled_at);
create index dose_events_resident_idx on public.dose_events (resident_id, scheduled_at desc);
create index dose_events_open_idx on public.dose_events (scheduled_at) where state in ('scheduled','due','overdue');
```

### 3.8 `dose_records` (append-only)

What staff reported. Records form a chain per dose event: the first is `original`; each later row supersedes the previous head. A `void` makes the head invalid; the dose can then be re-entered only by a supervisor as a `correction` that supersedes the void (section 5.2). Caregivers never write anything but the original.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `dose_event_id` | uuid NN | FK |
| `resident_id` | uuid NN | FK, copied for history queries |
| `sequence_no` | smallint NN | 1 for original, then 2, 3 |
| `entry_type` | record_entry_type NN | |
| `supersedes_id` | uuid | FK self; null only for the original |
| `outcome` | record_outcome | null only for `void` |
| `quantity_given` | numeric(8,2) | required > 0 when `given`; null for skipped, refused, void |
| `reason` | text | 3 to 500 chars; required for skipped, refused, correction, void, late entry, or quantity different from planned |
| `reported_at` | timestamptz | when it happened as reported; null only for `void` |
| `recorded_at` | timestamptz NN default now() | server time |
| `recorded_by` | uuid NN | FK `staff_profiles` |
| `client_recorded_at` | timestamptz | device clock at tap, diagnosis only; not part of the request hash |
| `idempotency_key` | uuid NN | unique across the table |
| `request_hash` | text NN | hash of the function name, caller, target ids and normalised parameters (section 1 of API_DOCUMENTATION) |
| `quantity_differs` | boolean NN default false | |
| `recorded_after_missed` | boolean NN default false | recorded while the event was Missed |
| `created_at` | timestamptz NN | |

```sql
create unique index dr_one_original_per_event on public.dose_records (dose_event_id) where supersedes_id is null;
create unique index dr_supersedes_once on public.dose_records (supersedes_id) where supersedes_id is not null;
create unique index dr_idempotency on public.dose_records (idempotency_key);
create unique index dr_sequence on public.dose_records (dose_event_id, sequence_no);
alter table public.dose_records
  add constraint dr_chain_chk check (
    (entry_type = 'original' and supersedes_id is null and sequence_no = 1)
    or (entry_type in ('correction','void') and supersedes_id is not null and sequence_no > 1 and reason is not null)),
  add constraint dr_void_chk check (entry_type <> 'void' or (outcome is null and quantity_given is null and reported_at is null)),
  add constraint dr_outcome_chk check (entry_type = 'void' or (outcome is not null and reported_at is not null)),
  -- NULL-safe: a given dose must have a quantity greater than zero
  add constraint dr_given_chk check (outcome is distinct from 'given' or (quantity_given is not null and quantity_given > 0)),
  add constraint dr_not_given_chk check (outcome not in ('skipped','refused') or (quantity_given is null and reason is not null)),
  add constraint dr_reason_len_chk check (reason is null or length(btrim(reason)) between 3 and 500);
```

Duplicate prevention is layered: the function locks the dose event row and refuses if any record exists; the unique index `dr_one_original_per_event` lets exactly one original exist even under a race; the idempotency key plus request hash makes a retry return the first result. A pgTAP case must prove that a `given` row with a null quantity is rejected.

### 3.9 `push_subscriptions`

`id` uuid PK; `staff_id` uuid NN FK; `endpoint` text NN unique; `p256dh` text NN; `auth` text NN; `user_agent` text; `created_at` timestamptz; `last_success_at` timestamptz; `disabled_at` timestamptz (set when the push service says the subscription is gone). Checks: `endpoint` starts `https://` and is at most 2000 characters; `p256dh` and `auth` 1 to 200; `user_agent` at most 500 (D-082).

### 3.10 `notification_log`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `kind` | notification_kind NN | |
| `dedupe_key` | text NN unique | `kind|local_date|slot_time|staff_id`, where `local_date` is the **local date of the round's `scheduled_at`** (not the planning date) |
| `staff_id` | uuid NN | recipient |
| `round_slot_id` | uuid | |
| `scheduled_at` | timestamptz NN | the round time this refers to |
| `dose_count` | int NN | doses unrecorded at planning time |
| `title`, `body`, `url` | text NN | no resident or medicine names; `url` is `/today?date=YYYY-MM-DD&slot=HH:MM` |
| `tag` | text NN | `md5(dedupe_key)`; sent as the push `tag` so a repeated push replaces the earlier one on the phone |
| `status` | notification_status NN default `pending` | |
| `attempts` | int NN default 0 | incremented when the row is claimed |
| `lease_until` | timestamptz | set when claimed (`sending`); an expired lease makes the row claimable again |
| `expires_at` | timestamptz NN | reminders expire at the round time; alerts one hour after planning; expired rows are never sent |
| `planned_at`, `sent_at` | timestamptz | |
| `error` | text | last error, truncated |

### 3.11 `audit_log` (append-only)

`id` bigint identity PK; `at` timestamptz NN default now(); `actor_id` uuid (null for system jobs); `action` text NN; `entity` text NN; `entity_id` uuid; `details` jsonb NN default `'{}'`. Details never contain names of residents or medicines beyond ids.

Action codes: `staff.created`, `staff.updated`, `resident.created`, `resident.updated`, `prescription.created`, `prescription.stopped`, `prescription.confirmed`, `dose.recorded`, `dose.corrected`, `dose.voided`, `slot.created`, `slot.updated`, `settings.updated`, `events.generated`, `dose.overdue`, `dose.missed`, `push.subscribed`, `push.unsubscribed`.

## 4. Append-only enforcement

Triggers `forbid_update_delete()` on `dose_records` and `audit_log` raise `APPEND_ONLY` for any update or delete. Both also have a `before truncate` trigger (D-034, D-058), and `service_role` has no privilege on it, as on every table (D-037). The one controlled exception: `dose_events.current_record_id`, `state` and stamps are updated by functions, not by clients.

## 5. Behaviour in the database

### 5.1 Effective state (single formula)

"No valid record" means `current_record_id is null` (never recorded, or the head is a void).

```sql
create function public.dose_effective_state(
  p_state public.dose_event_state, p_has_record boolean,
  p_opens_at timestamptz, p_overdue_at timestamptz, p_missed_at timestamptz,
  p_missed_marked_at timestamptz, p_now timestamptz default now())
returns public.dose_event_state language sql stable set search_path = '' as $$
  select case
    when p_state = 'cancelled' then 'cancelled'
    when p_has_record then 'recorded'
    when p_missed_marked_at is not null or p_now >= p_missed_at then 'missed'
    when p_now >= p_overdue_at then 'overdue'
    when p_now >= p_opens_at then 'due'
    else 'scheduled' end::public.dose_event_state
$$;
```

| State | Condition (no valid record) |
|---|---|
| scheduled | now before `opens_at` (default 60 min before the time) |
| due | from `opens_at` up to `overdue_at` (+30 min) |
| overdue | `overdue_at` up to `missed_at` (+2 h) |
| missed | `missed_at` or later, or `missed_marked_at` is set (sticky) |
| recorded | a valid chain head exists |
| cancelled | withdrawn before any record |

A void returns the event to what time says (and Missed stays Missed once stamped). `was_missed` is true when `missed_marked_at is not null` or `recorded_after_missed`.

### 5.2 Who may record, by effective state

| Effective state | caregiver | supervisor | Error otherwise |
|---|---|---|---|
| scheduled | no | no | `DOSE_NOT_YET_DUE` |
| due, overdue | yes (`record_dose`) | yes (`record_dose`) | |
| missed, no later than the event's `missed_at` + `late_entry_limit_hours` | no | yes (`record_dose`), reason required | `LATE_ENTRY_NOT_ALLOWED` |
| missed, after the limit | no | no | `LATE_ENTRY_NOT_ALLOWED` |
| recorded | no | correction or void only | `DOSE_ALREADY_RECORDED` |
| chain exists but head is a void | no | `correct_dose_record` supersedes the void (any time, reason required) | `RECORD_VOIDED` for `record_dose` |
| cancelled | no | no | `STALE_EVENT` |

`record_dose` judges the state, and the late-entry limit, by the server clock read after it has locked the dose, not by the time its transaction began (D-070).

`record_dose` is only for events with **no record in the chain at all**. If the chain exists, it raises `DOSE_ALREADY_RECORDED` (valid head) or `RECORD_VOIDED` (void head). When an event is already Missed by time and `missed_marked_at` is null, `record_dose` stamps `missed_marked_at`, writes the `dose.missed` audit row and sets `recorded_after_missed` in the same transaction under the row lock (no alert is sent for it because it is recorded).

### 5.3 Event generation and maintenance (module M05 internal functions)

Only these functions write `dose_events`; M03, M04 and M06 call them and never write the table: `m05_generate_events()`, `m05_cancel_events(p_cause, p_target_id, p_from)`, `m05_attach_record(p_dose_event_id, p_record_id, p_stamp_missed)`, `m05_recompute_event(p_dose_event_id)` (D-057, D-059).

**Locking.** Generation and every function that can change who has events (`create_prescription`, `stop_prescription`, `update_resident` when `active` changes, `update_round_slot`, `update_settings`) first take `pg_advisory_xact_lock(hashtextextended('dose_events_maintenance', 0))`, before reading prescription, resident or slot rows. This stops the 30-minute generator from inserting events after a stop or deactivation has scanned for them. One exception: `update_resident` first locks its resident row `for no key update`, because it must read the active flag to know whether it needs this lock, and then takes it before writing. So code that holds this lock must never lock a resident row (`for update`, `for no key update` or `for share`); foreign key checks are fine (D-039).

**Dates.** "Today" and "local date" always mean the Asia/Kolkata date, `(now() at time zone 'Asia/Kolkata')::date`. The database session's `current_date` is never used.

**Generation.** For each local date from today up to the local date of `now() + event_horizon_hours` (and only for times no later than that moment, D-056), for every prescription that is `active`, **or `stopped` with a `stop_effective_on` later than that date**, with `start_date <= date <= coalesce(end_date, date)` and (`stop_effective_on` is null or `date < stop_effective_on`), with `awaiting_confirmation_since` null, whose resident is active, and each of its slots that is active:

1. `scheduled_at = (date + slot_time) at time zone 'Asia/Kolkata'`. Never create an event whose `scheduled_at` is already in the past.
2. Skip the slot and date if a live (not cancelled) event for it already exists for **any earlier prescription in the `replaces_prescription_id` chain** (walk the chain, so A, then B replacing A, then C replacing B). Whether that event is recorded or still open, the round is not prompted twice.
3. Set `opens_at`, `overdue_at`, `missed_at` from the current `app_settings`, and `slot_label` from the slot.
4. `insert ... on conflict do nothing` on the unique slot-day index, so rerunning is safe.

**Cancelling for stop, replace, deactivate.** The cancel function locks the candidate event rows (`for update`) and then re-checks, in a new statement, that no record exists in the chain, so a record committed a moment earlier is never cancelled. That statement judges the time by the clock read after the locks (`clock_timestamp()`), so a dose that became Overdue during a wait is never cancelled (D-059). `record_dose` takes the same row lock.

| Cause | What is cancelled |
|---|---|
| Stop (`stop_prescription`) | From `stop_effective_on`: events with no record whose effective state is `scheduled` or `due` |
| Replace (`create_prescription` with `p_replaces_id`) | From the new `start_date`: only events with no record and `scheduled_at` later than now. Unrecorded events whose time has already passed are **kept** (they stay due, overdue or missed) so a dose cannot vanish between the old and new prescription. A kept event shows "Prescription stopped on <date>. Confirm with the supervisor before giving" (section 6) |
| Deactivate a resident | From today: events with no record whose effective state is `scheduled` or `due` |

Overdue and missed events are never cancelled; a supervisor can record Skipped or Refused with a reason such as "prescription stopped". A void on an event of a stopped prescription reopens nothing by itself: the event shows by time like any unrecorded dose and a supervisor re-enters it. A slot counts as **in use** (`SLOT_IN_USE`) while any prescription is `active` or `stopped` with a future `stop_effective_on`. Reactivating a resident creates no dose (D-065).

**Waiting for confirmation (D-065, D-067).** A prescription can still create doses when its stop date is empty or after today and its end date is empty or today or later. When `update_resident` deactivates a resident it sets `awaiting_confirmation_since` on each such prescription that is not already waiting, and its audit row holds `prescriptions_awaiting`. Reactivating changes nothing. A new or replacement prescription is never waiting. While a mark is set, no caller of `m05_generate_events` creates a dose for that prescription, so nothing becomes Overdue or Missed for it. A stop or replacement leaves the mark; once the stop date arrives it has no effect. `confirm_prescription` clears one mark and calls the generator in the same transaction, which creates the doses still ahead, also where a cancelled one exists for the same round and date; passed doses stay cancelled.

**Slot changes.** `update_round_slot` (time change or deactivation) applies **from the next local day**: today's events are untouched. It cancels unrecorded events with `local_date > today` that are not yet open (`slot_changed`; one already open keeps its old times, D-066) and regenerates them with the new time. The move adds no dose on its own day for a prescription that used the round then and had no dose for it that day (D-080). A new prescription created later today for that slot uses the slot's time at creation, if still in the future. A rename changes no existing event (they keep their `slot_label`).

**Settings changes.** `update_settings`, only when `early_record_minutes`, `overdue_after_minutes` or `missed_after_minutes` actually changes, rewrites `opens_at`, `overdue_at` and `missed_at` **in place** on events whose effective state is `scheduled` (not yet started), computed from each event's own `scheduled_at`. It never cancels or regenerates anything, so event ids, dates and times (including a next-day slot change) are kept. Started events keep their stored times. Other settings (home name, demo flag, reminder lead time, late-entry limit, horizon) never touch events.

### 5.4 Scheduled jobs (pg_cron; schedules are UTC)

| Job | Schedule | Function |
|---|---|---|
| `tick_minute` | every minute | `advance_dose_states()`, then `plan_notifications()`, then `dispatch_notifications()` |
| `generate_events` | every 30 min | `m05_generate_events()` |
| `retry_push` | every 5 min | `dispatch_notifications()` again, for rows that are `pending` or `failed` or `sending` with an expired lease, always with attempts < 3 and not expired |
| `retention` | daily | purge `sent`, `expired` and `no_subscription` rows of `notification_log` older than 30 days |

`advance_dose_states()` locks the rows it changes (`for update skip locked`) and repeats `current_record_id is null` in its `update`, so it can never overwrite a record made a moment earlier. It stamps `overdue_marked_at` and `missed_marked_at` once and writes `dose.overdue` and `dose.missed` audit rows once per event. A dose it first sees already Missed is stamped Missed only (D-062).

### 5.5 Notification planning window

`plan_notifications()` only plans inside a bounded window, much shorter than retention, so old doses never alert again after a purge:

| Kind | Planned while |
|---|---|
| `due_reminder` | `scheduled_at - notify_before_minutes <= now < scheduled_at` |
| `overdue_alert` | `overdue_at <= now < overdue_at + 60 min` |
| `missed_alert` | `missed_at <= now < missed_at + 60 min` |

Only unrecorded, uncancelled events count; zero doses means no row. Delivery rules (claim, lease, expiry) are in DATA_FLOW section 4 and API_DOCUMENTATION section 4.

## 6. Views (read models)

Views use `security_invoker = true` (RLS applies to the caller), except `v_staff_names`. **Grants on every view:** in each view's migration run `revoke all on <view> from public, anon, authenticated;` then `grant select on <view> to authenticated;`. `v_staff_names` is owner-run and single-table, so without this revoke an active staff member could update or delete through it (rename a colleague, which would change who appears to have recorded a dose). pgTAP tries insert, update and delete through every view as each role (TC-A-06).

| View | Purpose | Key columns |
|---|---|---|
| `v_staff_names` | Names for display. **Security definer** (owner-run) so every active staff member can see who recorded a dose, without opening `staff_profiles` | `id`, `full_name`; returns rows only when `is_active_staff()` |
| `v_dose_board` | Today list and record sheet | `dose_event_id`, `local_date`, `scheduled_at`, `opens_at`, `round_slot_id`, `slot_label` (from the event), `resident_id`, `display_name`, `room`, `allergy_note`, `prescription_id`, `prescription_status`, `prescription_stop_effective_on`, `medicine_name`, `strength_text`, `instruction_note`, `planned_quantity`, `dose_unit`, `effective_state`, `head_record_id` (latest record id, also when it is a void), `head_entry_type`, `has_voided_record`, `outcome`, `quantity_given`, `quantity_differs`, `recorded_by_name`, `recorded_at`, `recorded_after_missed`, `missed_marked_at` (outcome to `recorded_after_missed` come from the valid record only, so they are empty for a voided dose; D-069); excludes cancelled; left joins `v_staff_names` |
| `v_handover` | Handover | `v_dose_board` rows with `opens_at <= now()` and `scheduled_at >= now() - interval '24 hours'` that are due, overdue or missed with no valid record, or are recorded and have `recorded_after_missed` or a `missed_marked_at` (D-079); the columns of `v_dose_board` |
| `v_dose_history` | Resident history | `dose_event_id`, `resident_id`, `local_date`, `scheduled_at`, `round_slot_id`, `slot_label`, `prescription_id`, `medicine_name`, `strength_text`, `planned_quantity`, `dose_unit`, `effective_state`, `head_record_id`, `head_entry_type`, `outcome`, `recorded_by_name`, `recorded_at`, `correction_count`, `was_missed`, `has_voided_record` |
| `v_dose_record_chain` | Correction chain of one event | `record_id`, `dose_event_id`, `sequence_no`, `entry_type`, `outcome`, `quantity_given`, `reason`, `reported_at`, `recorded_at`, `recorded_by_name`, `recorded_after_missed` |

The screens take the id they must send as `p_expected_head_id` from `head_record_id` (or `record_id` in the chain). Today shows rows by `scheduled_at`, `local_date` and `slot_label` only, never from the live slot row.

## 7. Row Level Security (summary)

| Table | caregiver | supervisor | admin |
|---|---|---|---|
| `app_settings`, `round_slots` | select | select | select |
| `staff_profiles` | own row | select all | select all |
| `residents`, `prescriptions`, `prescription_slots`, `dose_events`, `dose_records` | select | select | select |
| `push_subscriptions` | own rows | own rows | own rows |
| `notification_log` | none | select | select |
| `audit_log` | none | none | select |

Inactive staff see nothing. `anon` sees nothing. No role has insert, update or delete on any table or view; views grant `select` only. Other people's names reach the screens only through `v_staff_names`.

**Helpers and grants.** `current_staff_id()`, `current_staff_role()` and `is_active_staff()` are `security definer` with `set search_path = ''` (this also prevents RLS recursion on `staff_profiles`). For anyone who is not active staff the first two return null and the third false; `v_staff_names` also has `security_barrier` (D-034). They and `dose_effective_state` must have `EXECUTE` granted to `authenticated`, because RLS policies and invoker views run them as the caller; without that grant every read fails with "permission denied for function". Internal functions (`m05_*`, jobs, `plan_notifications`, `claim_notifications`, `complete_notification`, `create_staff_profile`, `list_push_subscriptions`, `disable_push_subscription`, `write_audit`, `forbid_update_delete`) have `EXECUTE` revoked from `public`, `anon` and `authenticated`. The five that Edge Functions call (`claim_notifications`, `complete_notification`, `create_staff_profile`, `list_push_subscriptions`, `disable_push_subscription`) are then granted `EXECUTE` to `service_role` only. `service_role` has no privilege on any table, view or sequence and no other function: every migration revokes them on the objects it creates, so projects behave the same whatever their default grants (D-037). `get_server_time()` is also `security definer` and executable by `authenticated` only; it refuses anyone who is not active staff (API_DOCUMENTATION section 2). A pgTAP test reads every table and view as each role and lists executable functions per role (TC-A-03, TC-A-07).

## 8. Retention

Clinical tables (`dose_events`, `dose_records`, `prescriptions`, `audit_log`) are kept indefinitely in v1. `notification_log` rows are purged after 30 days. Only the dev project is ever reset, deliberately and by the owner, because a reset destroys its data. The demo project is never reset from this repository's linked setup (D-032).

## 9. Traceability

| Table | Requirements |
|---|---|
| `staff_profiles`, `app_settings`, `round_slots`, `audit_log` | FR-01 to FR-04, FR-13, FR-31, FR-32 |
| `residents` | FR-05, FR-06 |
| `prescriptions`, `prescription_slots` | FR-07 to FR-10 |
| `dose_events` | FR-11, FR-12, FR-14 |
| `dose_records` | FR-15 to FR-21 |
| `push_subscriptions`, `notification_log` | FR-26 to FR-30 |
