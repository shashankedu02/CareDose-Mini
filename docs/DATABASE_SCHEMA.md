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
| `home_name` | text NN | display name |
| `is_demo` | boolean NN default true | shows DEMO DATA banner |
| `early_record_minutes` | int NN default 60 | recording opens this long before the time |
| `notify_before_minutes` | int NN default 10 | caregiver reminder lead time |
| `overdue_after_minutes` | int NN default 30 | |
| `missed_after_minutes` | int NN default 120 | `check (missed_after_minutes > overdue_after_minutes)`; every minute value `check (>= 1)`, so a demo can use short thresholds |
| `late_entry_limit_hours` | int NN default 12 | supervisor late entry window after the time |
| `event_horizon_hours` | int NN default 48 | how far ahead events are generated |
| `updated_at`, `updated_by` | timestamptz, uuid | FK `staff_profiles` |

All minute values must be at least 1 (so a demo can use short thresholds). A change applies only to dose events generated afterwards, because each event stores its own times (section 3.7); `update_settings` regenerates events that have not started (section 5.3).

### 3.2 `round_slots`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `label` | text NN | for example "Morning" |
| `slot_time` | time NN | for example 08:00 |
| `sort_order` | int NN default 0 | |
| `active` | boolean NN default true | |
| `created_at` | timestamptz NN | |

Unique `(slot_time) where active`.

### 3.3 `staff_profiles`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | FK `auth.users(id)` |
| `full_name` | text NN | 2 to 100 chars |
| `role` | user_role NN | exactly one role |
| `active` | boolean NN default true | inactive staff are denied everywhere |
| `must_change_password` | boolean NN default true | |
| `created_at` | timestamptz NN | |

### 3.4 `residents`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `display_name` | text NN | 2 to 100 chars; synthetic in demos |
| `room` | text | optional |
| `allergy_note` | text | free text, display only, never checked by code |
| `active` | boolean NN default true | |
| `created_at`, `created_by`, `updated_at` | | `created_by` FK `staff_profiles` |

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
| `prescribed_on` | date NN | `check (prescribed_on <= current_date)` |
| `start_date` | date NN | |
| `end_date` | date | `check (end_date is null or end_date >= start_date)` |
| `status` | prescription_status NN default `active` | |
| `stopped_at`, `stopped_by`, `stop_reason` | timestamptz, uuid, text | all null while active; all set when stopped |
| `stop_effective_on` | date | local date from which future events are cancelled; set when stopped (section 5.3) |
| `idempotency_key` | uuid NN | client-generated; unique with `created_by` |
| `request_hash` | text NN | hash of the normalised parameters, to detect a reused key with different data |
| `replaces_prescription_id` | uuid | FK self; set when this replaces a stopped one |
| `created_at`, `created_by` | | |

A prescription is never updated except to stop it (D-009). When it replaces another, `start_date` is the first dose date: it must be today or later (local) and is entered by the supervisor, never calculated.

### 3.6 `prescription_slots`

`prescription_id` uuid FK, `round_slot_id` uuid FK; primary key `(prescription_id, round_slot_id)`. Created with the prescription; never edited.

### 3.7 `dose_events`

One row per expected dose, generated ahead. Written only by the internal M05 functions (section 5.3) and by `advance_dose_states`; no other module touches this table directly.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `resident_id`, `prescription_id`, `round_slot_id` | uuid NN | FKs |
| `local_date` | date NN | local (`Asia/Kolkata`) date of the dose |
| `scheduled_at` | timestamptz NN | `(local_date + slot_time) at time zone 'Asia/Kolkata'` |
| `opens_at`, `overdue_at`, `missed_at` | timestamptz NN | computed once at generation from `app_settings` (`scheduled_at` minus early window; plus overdue minutes; plus missed minutes). **Never recomputed**, so later settings changes cannot rewrite history |
| `planned_quantity` | numeric(8,2) NN | copied from the prescription |
| `dose_unit` | dose_unit NN | copied |
| `state` | dose_event_state NN default `scheduled` | persisted by jobs; screens use the effective state |
| `overdue_marked_at`, `missed_marked_at` | timestamptz | stamped once; `missed_marked_at` is never cleared and makes Missed sticky |
| `current_record_id` | uuid | FK `dose_records` (added with `alter table` after `dose_records` exists); head of the record chain, null when there is no valid record (never recorded, or the head is a void) |
| `recorded_at` | timestamptz | of the current record |
| `cancelled_at`, `cancel_reason` | timestamptz, text | reason in (`prescription_stopped`, `resident_inactive`, `slot_changed`, `settings_changed`) |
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

`id` uuid PK; `staff_id` uuid NN FK; `endpoint` text NN unique; `p256dh` text NN; `auth` text NN; `user_agent` text; `created_at` timestamptz; `last_success_at` timestamptz; `disabled_at` timestamptz (set when the push service says the subscription is gone).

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

Action codes: `staff.created`, `staff.updated`, `resident.created`, `resident.updated`, `prescription.created`, `prescription.stopped`, `dose.recorded`, `dose.corrected`, `dose.voided`, `slot.created`, `slot.updated`, `settings.updated`, `events.generated`, `dose.overdue`, `dose.missed`, `push.subscribed`, `push.unsubscribed`.

## 4. Append-only enforcement

Triggers `forbid_update_delete()` on `dose_records` and `audit_log` raise `APPEND_ONLY` for any update or delete. The one controlled exception: `dose_events.current_record_id`, `state` and stamps are updated by functions, not by clients.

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
| missed, within `late_entry_limit_hours` | no | yes (`record_dose`), reason required | `LATE_ENTRY_NOT_ALLOWED` |
| missed, after the limit | no | no | `LATE_ENTRY_NOT_ALLOWED` |
| recorded | no | correction or void only | `DOSE_ALREADY_RECORDED` |
| chain exists but head is a void | no | `correct_dose_record` supersedes the void (any time, reason required) | `RECORD_VOIDED` for `record_dose` |
| cancelled | no | no | `STALE_EVENT` |

`record_dose` is only for events with **no record in the chain at all**. If the chain exists, it raises `DOSE_ALREADY_RECORDED` (valid head) or `RECORD_VOIDED` (void head). When an event is already Missed by time and `missed_marked_at` is null, `record_dose` stamps `missed_marked_at`, writes the `dose.missed` audit row and sets `recorded_after_missed` in the same transaction under the row lock (no alert is sent for it because it is recorded).

### 5.3 Event generation and maintenance (module M05 internal functions)

Only these functions write `dose_events`; M03, M04 and M06 call them and never write the table: `m05_generate_events()`, `m05_cancel_events(...)`, `m05_attach_record(...)`, `m05_recompute_event(...)`.

**Locking.** Generation and every function that can change who has events (`create_prescription`, `stop_prescription`, `update_resident` when `active` changes, `update_round_slot`, `update_settings`) first take `pg_advisory_xact_lock(hashtextextended('dose_events_maintenance', 0))`, before reading prescription, resident or slot rows. This stops the 30-minute generator from inserting events after a stop or deactivation has scanned for them.

**Generation.** For each local date from today up to `now() + event_horizon_hours`, for every prescription that is `active`, with `start_date <= date <= coalesce(end_date, date)` and (`stop_effective_on` is null or `date < stop_effective_on`), whose resident is active, and each of its slots that is active:

1. `scheduled_at = (date + slot_time) at time zone 'Asia/Kolkata'`. Never create an event whose `scheduled_at` is already in the past.
2. If the prescription replaces another and the replaced prescription's event for the same slot and date has any record, skip that slot-date (no double prompt).
3. Set `opens_at`, `overdue_at`, `missed_at` from the current `app_settings`.
4. `insert ... on conflict do nothing` on the unique slot-day index, so rerunning is safe.

**Cancelling for stop, replace, deactivate.** From the effective local date (stop: `stop_effective_on`; replace: the new `start_date`; deactivate: today), cancel events that have no record in the chain and whose **effective state is `scheduled` or `due`**. Overdue and missed events are never cancelled: they stay until a person records them (a supervisor can record Skipped or Refused with a reason such as "prescription stopped"). A void on an event whose prescription is stopped does not reopen anything automatically: the event shows by time like any unrecorded dose and a supervisor re-enters it.

**Slot changes.** `update_round_slot` (time change or deactivation) applies **from the next local day**: today's events are untouched. It cancels unrecorded events with `local_date > today` (`slot_changed`) and regenerates them with the new time. A new prescription created later today for that slot uses the slot's time at creation, if still in the future.

**Settings changes.** `update_settings` stores new values and cancels events that have no record and whose effective state is `scheduled` (not yet started), reason `settings_changed`, then regenerates them with the new thresholds. Started events keep their stored `opens_at`, `overdue_at`, `missed_at`.

### 5.4 Scheduled jobs (pg_cron; schedules are UTC)

| Job | Schedule | Function |
|---|---|---|
| `tick_minute` | every minute | `advance_dose_states()`, then `plan_notifications()`, then `dispatch_notifications()` |
| `generate_events` | every 30 min | `m05_generate_events()` |
| `retry_push` | every 5 min | `dispatch_notifications()` again, for rows that are `pending` or `failed` (attempts < 3) and not expired, or `sending` with an expired lease |
| `retention` | daily | purge `sent`, `expired` and `no_subscription` rows of `notification_log` older than 30 days |

`advance_dose_states()` locks the rows it changes (`for update skip locked`) and repeats `current_record_id is null` in its `update`, so it can never overwrite a record made a moment earlier. It stamps `overdue_marked_at` and `missed_marked_at` once and writes `dose.overdue` and `dose.missed` audit rows once per event.

### 5.5 Notification planning window

`plan_notifications()` only plans inside a bounded window, much shorter than retention, so old doses never alert again after a purge:

| Kind | Planned while |
|---|---|
| `due_reminder` | `scheduled_at - notify_before_minutes <= now < scheduled_at` |
| `overdue_alert` | `overdue_at <= now < overdue_at + 60 min` |
| `missed_alert` | `missed_at <= now < missed_at + 60 min` |

Only unrecorded, uncancelled events count; zero doses means no row. Delivery rules (claim, lease, expiry) are in DATA_FLOW section 4 and API_DOCUMENTATION section 4.

## 6. Views (read models)

Views use `security_invoker = true` (RLS applies to the caller), except `v_staff_names`.

| View | Purpose | Key columns |
|---|---|---|
| `v_staff_names` | Names for display. **Security definer** (owner-run) so every active staff member can see who recorded a dose, without opening `staff_profiles` | `id`, `full_name`; returns rows only when `is_active_staff()` |
| `v_dose_board` | Today list and record sheet | `dose_event_id`, `local_date`, `scheduled_at`, `opens_at`, `round_slot_id`, `slot_label`, `resident_id`, `display_name`, `room`, `allergy_note`, `medicine_name`, `strength_text`, `instruction_note`, `planned_quantity`, `dose_unit`, `effective_state`, `has_voided_record`, `outcome`, `recorded_by_name`, `recorded_at`, `recorded_after_missed`, `missed_marked_at`; excludes cancelled; left joins `v_staff_names` |
| `v_handover` | Handover | `v_dose_board` rows whose `scheduled_at` is in the last 24 hours and that are due, overdue or missed with no valid record, or were `recorded_after_missed` |
| `v_dose_history` | Resident history | one row per event with head `outcome`, `recorded_by_name`, `correction_count`, `was_missed`, `has_voided_record` |
| `v_dose_record_chain` | Correction chain of one event | `dose_event_id`, `sequence_no`, `entry_type`, `outcome`, `quantity_given`, `reason`, `reported_at`, `recorded_at`, `recorded_by_name`, `recorded_after_missed` |

## 7. Row Level Security (summary)

| Table | caregiver | supervisor | admin |
|---|---|---|---|
| `app_settings`, `round_slots` | select | select | select |
| `staff_profiles` | own row | select all | select all |
| `residents`, `prescriptions`, `prescription_slots`, `dose_events`, `dose_records` | select | select | select |
| `push_subscriptions` | own rows | own rows | own rows |
| `notification_log` | none | select | select |
| `audit_log` | none | none | select |

Inactive staff see nothing. `anon` sees nothing. No role has insert, update or delete on any table. Other people's names reach the screens only through `v_staff_names`.

**Helpers and grants.** `current_staff_id()`, `current_staff_role()` and `is_active_staff()` are `security definer` with `set search_path = ''` (this also prevents RLS recursion on `staff_profiles`). They and `dose_effective_state` must have `EXECUTE` granted to `authenticated`, because RLS policies and invoker views run them as the caller; without that grant every read fails with "permission denied for function". Internal functions (`m05_*`, jobs, `plan_notifications`, `claim_notifications`, `complete_notification`, `create_staff_profile`, `write_audit`, `forbid_update_delete`) have `EXECUTE` revoked from `public`, `anon` and `authenticated`. A pgTAP test reads every table and view as each role and lists executable functions per role (TC-A-03, TC-A-07).

## 8. Retention

Clinical tables (`dose_events`, `dose_records`, `prescriptions`, `audit_log`) are kept indefinitely in v1. `notification_log` rows are purged after 30 days. Demo data can be wiped with `supabase db reset`.

## 9. Traceability

| Table | Requirements |
|---|---|
| `staff_profiles`, `app_settings`, `round_slots`, `audit_log` | FR-01 to FR-04, FR-13, FR-31, FR-32 |
| `residents` | FR-05, FR-06 |
| `prescriptions`, `prescription_slots` | FR-07 to FR-10 |
| `dose_events` | FR-11, FR-12, FR-14 |
| `dose_records` | FR-15 to FR-21 |
| `push_subscriptions`, `notification_log` | FR-26 to FR-30 |
