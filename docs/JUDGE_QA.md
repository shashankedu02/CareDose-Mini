# Judge questions and answers

Twelve likely questions. The answers say only what the code and documents support. Say them in your own words, and do not add to them. Medical rules are provisional, pending real clinical review.

## 1. How do you protect residents' data?

Only signed-in, active staff can read it; the database enforces this with row-level security. The app cannot write to tables directly, and the audit log keeps ids rather than names, with one documented exception for a stop reason. All data in this demo is invented.

## 2. Can a real home use it with real residents today?

No. This version is not approved for real health data. Before that, it needs an ethics and legal review, including consent, access, retention and India's Digital Personal Data Protection Act 2023.

## 3. Who can edit or delete a dose record?

Nobody can edit or delete one through the app, and database triggers refuse changes to saved records. A supervisor can add a correction or remove a record by adding a new entry beside it. Someone who controls the database itself could still tamper with it; this version does not protect against that.

## 4. How do corrections work?

Only a supervisor can correct, and a reason is required. The new entry points to the old one, and both stay visible with who entered them and when. If a record is removed, the dose shows as not recorded and only a supervisor can enter it again.

## 5. What stops two caregivers recording the same dose?

The database accepts only one first record for each dose, even if two phones tap at the same moment. The second person is told it is already recorded. This prevents a double record; it cannot physically stop someone from giving a medicine twice.

## 6. What happens when a dose is Missed?

With default settings, an unrecorded dose is Overdue after 30 minutes and Missed after 2 hours, and nobody can type "Missed". A caregiver can no longer record it. A supervisor can enter it late, within 12 hours of it becoming Missed, with a reason and the real time, and it stays marked as Missed.

## 7. What if the network drops?

The app shows that it is offline and does not allow recording; nothing is queued on the phone. What is on screen may be out of date. If a reply is lost while saving, pressing the same button again cannot create a second record.

## 8. Why not WhatsApp or paper?

Paper and chat messages do not make every scheduled dose end as recorded or Missed. CareDose builds the list from the prescription, allows one record for each dose and keeps a history that is not overwritten. Paper still works without a network, and this app does not.

## 9. What does it cost?

It is built to run on free plans of Supabase and Cloudflare Pages. Free plans have limits: a project can pause when unused, and backups are limited. A home would still need phones, data and someone to look after the setup.

## 10. Can it scale to many homes?

This version serves one home for each deployment, on purpose. Another home would need its own deployment. We have not load-tested it, so we do not claim a size.

## 11. How accurate is it, and is it clinically safe?

It records what staff report; it cannot check that a medicine was swallowed or that the right one was given. It never suggests, calculates or changes a dose, and it shows allergy notes as plain text without checking them. Its medical rules are provisional, pending real clinical review.

## 12. What is not built yet?

Push alerts to phones, a separate production deployment, the audit sweep and some history database work are not built. The screens were tested against a pretend server, and testing on the real project and real phones is still limited. Our [known limitations](KNOWN_LIMITATIONS.md) page lists the rest.
