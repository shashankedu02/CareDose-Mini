# Demo script (5 minutes)

App: https://caredose-mini.pages.dev, on the hosted dev project. All data is made up and the DEMO DATA banner stays on screen. No password is written here: keep them with the team. Signed out, the address shows the public page; press **Sign in**.

## Before the day

1. Apply every migration in `supabase/migrations/` to the dev project.
2. Have one active **supervisor** and one active **caregiver** account. The demo staff were created through the **Staff** screen (recorded by the owner). Each new account shows a temporary password **once**: copy it immediately. Sign in to both once and finish the "Choose your own password" screen.
3. Check that Settings still has the default minutes (opens 60 before, Overdue after 30, Missed after 120, late entry 12 hours). The timings below depend on them.
4. Record a screen video of one full run, and take screenshots of Today, the record sheet, Handover and History. This is the backup.

## On the morning

Between **8:20 and 8:40 AM**, paste all of `supabase/demo/demo_seed.sql` into the SQL editor of the **dev** project and run it. The table it returns shows what is there. Running it again is safe: it only adds what is missing.

A trial run the day before is fine. Dose records cannot be deleted, so the trial stays in History, and any of that evening's doses left unrecorded will show as Missed. That is what happened. After a trial, the seeded correction is two days back, not yesterday. To have one dated yesterday, record Basavaraju's 8:00 PM dose as Given in the app that evening, then correct it to Refused as supervisor.

State at 9:00 AM:

| Round | Resident | What the app shows |
|---|---|---|
| 7:00 AM today | Savitramma, Parvathamma | Given, Refused |
| 7:00 AM today | Narasimhaiah (eye drops) | Missed from 9:00 |
| 8:15 AM today | Basavaraju, Ibrahim | Given, Skipped |
| 8:15 AM today | Philomena (syrup), Narasimhaiah (Vitaplus) | Overdue from 8:45 until 10:15, then Missed |
| 8:00 PM today | four doses | Not yet due |
| 8:00 PM yesterday | Savitramma | Recorded after it was Missed |
| 8:00 PM yesterday | Basavaraju | Corrected (Given, then Refused) |
| 8:00 PM yesterday | Narasimhaiah | Missed |

Use two devices, already signed in: the **supervisor** on a laptop, the **caregiver** on a phone (about 360 px wide). The Notifications tab only says that push alerts are not built yet.

## The five minutes

| Time | Who | Click | Say |
|---|---|---|---|
| 0:00 | Presenter | (nothing yet) | "In a small old-age home a missed medicine often goes unnoticed. CareDose makes every scheduled dose end as recorded by a person, or flagged Missed." |
| 0:30 | Supervisor | **Residents** > DEMO Savitramma | "The allergy note is shown exactly as written. CareDose does not interpret it." |
| 1:00 | Supervisor | **Add prescription**, point at the fields and round times, then **Cancel** | "The supervisor copies the doctor's note and checks it before saving. The app never suggests or changes a dose." |
| 1:30 | Caregiver | **Today** | "This is the round list. Every state has a word and an icon, not only a colour." |
| 1:50 | Caregiver | Philomena's syrup (Overdue) > **Given** > **Save as Given** | Read the sentence aloud: "You are confirming what you did. CareDose cannot check that the medicine was taken." |
| 2:20 | Caregiver | **Back to Today**. Open any recorded dose | "A dose is recorded once. A second record is impossible." |
| 2:40 | Caregiver | Narasimhaiah's eye drops, 7:00 AM (Missed) | "Missed is set by the system, never typed. A caregiver cannot record it now; they tell the supervisor." |
| 3:00 | Supervisor | **Handover** | "For the next shift: what is not recorded, and what was entered after it was Missed." |
| 3:20 | Supervisor | Tap the 7:00 AM Missed eye drops > choose **Given**, type a reason and the real time > save | "Only a supervisor can enter it late, with a reason. It stays marked as Missed." |
| 3:55 | Supervisor | **Residents** > DEMO Basavaraju > **History**, yesterday, Night | "Nothing is edited or deleted. The first entry and the correction stand side by side." |
| 4:30 | Presenter | (stop on that screen) | "Next: notifications to phones. Today the app shows Overdue and Missed on screen; it does not yet send alerts." |

If time allows: on the caregiver's phone, record Narasimhaiah's Vitaplus as **Refused** with a reason, and watch it leave the supervisor's Handover.

## Questions judges may ask

- "Does it check the medicine was taken?" No. It records what a person reports.
- "Does it advise on doses or allergies?" No, never.
- "Does it work offline?" No. It says so clearly and does not accept records offline.
- "Real data?" None. Everything shown is invented.

## If the network fails

1. Switch both devices to a phone hotspot (set one up and test it beforehand), then press **Try again** or reload.
2. Still no network after 30 seconds: say so, show the offline message ("Recording is not available") as the intended behaviour, and play the recorded video.
3. No video: walk through the screenshots with the same script.
4. If a dose is not in the state in the table (the demo started late, or someone tapped it), use whichever dose shows that state. After 10:15 AM the 8:15 doses are Missed: show the late entry on one of them and skip the caregiver's recording, or run on a trial dose only if one is open.
