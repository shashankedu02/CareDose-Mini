# Future scope

Everything here is **deliberately not in v1** (see D-001). It is parked so nothing is lost and so v1 leaves room for it. Do not build, stub or add tables for any item until the owner opens it as a new milestone. Each section has a placeholder for the explanation to be written later (rationale, evidence, design sketch), so the project can be explained and extended without redoing the thinking.

How to open an item: write the explanation block, add requirement IDs to REQUIREMENTS, add a module to MODULE_BREAKDOWN, tasks to TASK_TRACKER, and a DECISIONS entry.

## Extension points v1 already leaves open

| Extension | How v1 leaves room |
|---|---|
| New modules | Feature folders and module-owned tables; cross-module writes only through functions |
| New notification kinds | `notification_kind` enum and the planner/dispatcher pattern |
| New record rules | `dose_records` chain and `record_entry_type` enum |
| Multiple homes | Add `facility_id` to every table in a future migration; v1 is single-home on purpose |
| More languages | All strings in `src/shared/i18n/en.ts` |

## Candidate items (rough priority)

### 1. Corrections workflow polish and supervisor review queue
- Idea: a queue of corrections and late entries for the supervisor to review.
- Explanation: _to be written_.

### 2. Per-resident medicine stock
- Idea: stock by resident and batch; deduct on Given; low-stock and expiry alerts.
- Needs: stock tables (ledger, append-only), batch fields on records, new screens.
- Explanation: _to be written_.

### 3. CDSCO not-of-standard-quality batch alerts and tracing
- Idea: import the national monthly alert data, match against batches in stock, block until reviewed, trace a flagged batch to residents. Wording rule: never call a batch "safe"; say no alert in the loaded data names it, with the data month.
- Depends on item 2.
- Explanation: _to be written_.

### 4. Resident reminder devices
- Idea: resident phones or tablets get gentle reminders and see their own upcoming doses, enrolled by QR code.
- Explanation: _to be written_.

### 5. Follow-ups
- Idea: tasks such as "check blood pressure at 6 PM" or "ask the doctor about a refused medicine", with owner and due time.
- Explanation: _to be written_.

### 6. Reports and exports
- Idea: dose outcome summaries and CSV export (with spreadsheet-injection protection), simple charts for supervisors.
- Explanation: _to be written_.

### 7. Offline-capable recording
- Idea: queue records on the device and sync, with conflict rules that never create duplicate doses.
- Explanation: _to be written_.

### 8. Languages
- Idea: Kannada and Hindi UI.
- Explanation: _to be written_.

### 9. As-needed (PRN) medicines
- Idea: medicines taken only when needed, with minimum gaps and daily maximums set by the prescriber and recorded (never calculated by the app).
- Explanation: _to be written_.

### 10. Hardening items deferred from the design audit
- Supervisor dashboard counts (was FR-25; Handover already lists the same doses).
- Per-device delivery tracking for push (v1 marks a notification sent if any device accepted it and does not retry the others).
- Ban the Auth user when staff are deactivated, and server-side enforcement of the forced password change (v1: RLS denies all data to inactive staff; the password prompt is a screen control).
- Explanation: _to be written_.

### 11. Other ideas
Shift-based staff assignment; family view; photo or barcode confirmation; voice entry; SMS or WhatsApp fallback; analytics for trends; billing; clinical decision support (interactions and allergies). The last needs medical and regulatory review before even a design; it crosses the current safety boundary and must not be added casually.
- Explanation: _to be written_.

## Taking CareDose beyond a demo

Not approved for real resident data. Before any real use: ethics and legal review (SECURITY section 7), staff training, a supported database plan with backups, incident contact, a pilot with one home and the medical reviewer, and an evaluation plan (for example missed-dose counts before and after).
