# Project overview

## 1. Purpose

CareDose (Mini) is the simplified, single-problem version of the earlier, much larger CareDose design. It exists because judges in an earlier competition asked teams to solve **one exact problem**, and because the build window is short (December 2026, alongside exams).

**Problem statement.** In small old-age homes and orphanages in India, medicine doses are tracked on paper or by memory. It is hard to tell afterwards whether a dose was given, skipped, refused or forgotten, and nobody is alerted when one is late.

**Solution statement.** A phone app where a supervisor enters prescriptions, caregivers get a notification and record each dose with one tap, and any dose left unrecorded is flagged Overdue and then Missed, with the supervisor alerted and a handover list for the next shift.

## 2. Evidence (as used in the MedCypher deck)

| Fact | Source |
|---|---|
| 149 million Indians were aged 60+ in 2022 (10.5%); projected 347 million (20.8%) by 2050 | UNFPA, India Ageing Report 2023 |
| About 49% of older Indian adults have polypharmacy (5 or more medicines), pooled across studies | Bhagavathula et al., Frontiers in Pharmacology, 2021 |
| In 55 UK care homes, 178 of 256 residents had at least one medication error (UK data) | Barber et al., 2009 |

No comparable Indian care-home administration study was found. Do not present the UK figure as Indian data. Re-check each figure against its source before using it in new material.

## 3. Users and setting

| Person | Needs |
|---|---|
| Caregiver | A clear list of who needs what and when; a fast, one-tap record; a nudge at dose time |
| Supervisor | One place to enter prescriptions; see Overdue and Missed doses; correct mistakes; run handover |
| Admin | Create staff accounts; set round times (for example 8:00 AM, 1:00 PM, 8:00 PM) and thresholds |
| Residents | Do not use the app. Staff record on their behalf |

Setting: one home per deployment, staff phones (mostly budget Android, some iPhone), English first, patchy connectivity possible (online-first; the app says clearly when offline).

## 4. Scope

In scope (v1, "the one loop"): staff login with roles; residents; prescriptions with times; automatic dose events; round list and one-tap recording (Given, Skipped, Refused); duplicate-proof records; corrections and voids; Overdue and Missed states set by the system; notifications to caregivers and supervisors; handover list; per-resident history; admin staff accounts, round times and thresholds.

Out of scope, parked in [FUTURE_SCOPE.md](FUTURE_SCOPE.md): stock and batches, CDSCO batch alerts and tracing, resident reminder devices, follow-ups, CSV and analytics reports, offline logging, other languages, and more.

## 5. Safety boundary

CareDose records what people report and coordinates work. It never diagnoses, prescribes, suggests or calculates a dose, checks allergies or interactions, or claims a medicine was swallowed. Missed is derived from time and cannot be typed. See [SECURITY.md](SECURITY.md) and CLAUDE.md section 2.

## 6. Success criteria

| For | Done when |
|---|---|
| MedCypher grand finale (17 Dec 2026, 9:00 AM IST) | The demo script in [TEST_CASES.md](TEST_CASES.md) section 4 runs end to end on a phone with synthetic data |
| VTU community project (1BCP308, SDG 3) | A working web application that monitors medicine administration to residents |
| Viksit Bharat state round | A fully functional version of the same loop, deployed and installable |

## 7. Team and constraints

Team CareBridge: B S Shashank Aradhya (builder), Amrut Nanda, Vishwas KR (medical workflow reviewer). Constraints: free services only, synthetic data only, December is academically loaded, MedCypher expects progress updates about every three days. The build is done with an AI coding agent guided by these documents.

## 8. Glossary

| Term | Meaning |
|---|---|
| Dose event | One expected dose of one prescription for one resident at one time |
| Round | All dose events for one round time (for example 8:00 AM) |
| Slot | A named round time set by the admin |
| Record | What a person reported for a dose event: Given, Skipped or Refused |
| Correction / void | A new row beside the original that changes or cancels what was reported; nothing is deleted |
| Overdue / Missed | System states: 30 min and 2 h after the scheduled time with no record |
| Handover | The list of Overdue, Missed and unrecorded doses for the incoming shift |
| Effective state | The state calculated from the clock and records at read time |
