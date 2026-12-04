# Slides outline: 5-minute pitch

Eight slides. Each has a title, at most three points and one sentence to say. Times add up to 5 minutes, with a short live demo inside. If the organisers give the demo its own time, use the full [DEMO_SCRIPT.md](DEMO_SCRIPT.md) there.

Before presenting, read [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). Do not claim more than it allows.

## 1. A dose nobody can account for (0:00, 30 s)

- Many residents take medicines at the same times.
- Paper and memory do not show clearly: given, skipped, refused or forgotten?
- A dose can be missed, or given twice, and the next shift may not know.

**Say:** "In a small old-age home or orphanage, it is hard to tell afterwards whether a medicine was given, and a late one can go unnoticed."

## 2. Who it is for (0:30, 20 s)

- **Caregiver:** sees the round list and records each dose.
- **Supervisor:** enters prescriptions, follows Overdue and Missed doses, corrects records, hands over.
- **Admin:** creates staff accounts and sets round times.

**Say:** "Residents do not use the app; the staff who care for them do."

## 3. One problem only (0:50, 25 s)

- Every scheduled dose ends as **recorded by a person** or **flagged Missed**.
- No diagnosis, no dose advice, no interaction or allergy checks.
- No stock, billing or reports in this version.

**Say:** "We chose to solve one problem properly instead of building a hospital system."

## 4. Live demo (1:15, 2 min 15 s)

- Caregiver records an Overdue dose, then opens a Missed one.
- Supervisor opens Handover.
- Supervisor shows a correction beside the original entry in History.

**Say:** "All the data you will see is invented, and the DEMO DATA banner stays on the screen."

Clicks: DEMO_SCRIPT.md, the rows for Philomena's syrup, the 7:00 AM eye drops, Handover and Basavaraju's History. Skip the rest. If the network fails, follow its backup plan.

## 5. How it is built (3:30, 30 s)

- A React web app that can be installed on a phone (PWA).
- Supabase Postgres: row-level security, and every write goes through a database function.
- Free plans for hosting; dose records can only be added, not edited or deleted by the app.

**Say:** "The rules live in the database, so the phone cannot skip them."

## 6. Safety rules (4:00, 30 s)

- A dose is recorded once.
- The system, not a person, marks **Overdue** after 30 minutes and **Missed** after 2 hours (default settings).
- Corrections sit beside the original. Demo data is synthetic only.

**Say:** "Our medical rules are provisional, pending real clinical review."

Put this line on the slide too: **Medical rules are provisional, pending real clinical review.**

## 7. What is next (4:30, 20 s)

- **Push alerts** to phones. They are not built yet.
- A separate **production deployment** and an **audit sweep** (check that every change leaves its audit entry).
- **Real clinical review** of the rules, and testing on real phones.

**Say:** "Today the app shows Overdue and Missed doses on screen; it does not yet send an alert."

## 8. Team CareBridge. Thank you (4:50, 10 s)

- B S Shashank Aradhya
- Amrut Nanda
- Vishwas KR, medical workflow reviewer

**Say:** "Thank you. We are happy to take your questions."
