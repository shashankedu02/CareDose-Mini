# Front-end audit, 2026-12-04

Seen: screenshots of the built app at 360 px against a pretend server, and the code. Not seen: a real phone or the live project. The bar: would a buyer believe this is a finished product?

## Blockers

| # | What is wrong | Where |
|---|---|---|
| 1 | The tab label breaks mid-word, "Notification" / "s". It looks broken on every care-staff screen | `app/Layout.tsx` `linkClass` (`wrap-anywhere`, four tabs of 90 px) |
| 2 | There is no front door. "/" throws a stranger straight at a password box with no word about what this is | `app/HomeRedirect.tsx`, `app/pages/SignInPage.tsx` |
| 3 | Notifications is a heading over a blank page. A buyer reads this as unfinished or crashed | `app/pages/PlaceholderPage.tsx`, `app/App.tsx` |

## High

| # | What is wrong | Where |
|---|---|---|
| 4 | Empty states are one grey sentence in a void ("No doses to show.") | `doses/TodayScreen`, `residents/ResidentListScreen`, `doses/ResidentHistory` |
| 5 | Handover with nothing to hand over shouts three headings ending in "0" and a wall of help text, one wrapping to a lone "0" | `doses/HandoverScreen` `Part` |
| 6 | Loading is the word "Loading..." and then the page jumps | Today, Handover, History, `residents/LoadProblem`, `prescriptions/parts`, admin screens |
| 7 | Navigation is four words with no icons; it reads as a web page, not an app | `app/Layout.tsx` |
| 8 | The header has no identity, and an outlined Sign out button is the strongest thing in it | `app/Layout.tsx`, `auth/SignOutButton` |
| 9 | The demo banner is a thick saturated slab that competes with Overdue and Missed | `app/DemoBanner.tsx`, `app/index.css` `--color-banner` |
| 10 | Dose cards give medicine, quantity and chip equal weight; the eye has no path | `doses/TodayScreen` `DoseRow` |
| 11 | Prescriptions and the record sheet are long label-over-value stacks: a spreadsheet turned sideways | `prescriptions/PrescriptionSection`, `prescriptions/parts` `Detail`, `doses/RecordSheetScreen` |
| 12 | No trust signal anywhere: nothing says how records are kept, or that rules are provisional | no landing, no footer |

## Medium

| # | What is wrong | Where |
|---|---|---|
| 13 | Cold flat grey ground, hard borders and shadows together; nothing feels layered or calm | `app/index.css`, `shared/ui/classes.ts` `card` |
| 14 | Section headings differ in size and weight from screen to screen | `shared/ui/Page.tsx`, every screen |
| 15 | Resident rows are two underlined links; no avatar, room not set apart | `residents/ResidentListScreen` |
| 16 | Sign in is a bare form: no mark, no promise, no way back | `app/pages/SignInPage.tsx` |
| 17 | Banner plus header take about 130 px of a 640 px screen | `app/Layout.tsx` |
| 18 | Round headings are underlined bold text, easy to confuse with resident names | `doses/TodayScreen` `RoundList` |
| 19 | No motion anywhere, including where a first-time visitor would welcome it (never on medication screens) | whole app |
| 20 | Settings is one very long form with no grouping | `admin/HomeSettings` |

## Already good (keep)

State is shown by icon and word, targets are 48 px, axe passes on every tested screen, and the wording never overclaims.

## Plan

Fix 1 to 10 and 12 to 16, 18 in this branch. Leave 11, 17 and 20 unless time allows: they touch medication-critical or long forms where a rushed change costs more than it gains.
