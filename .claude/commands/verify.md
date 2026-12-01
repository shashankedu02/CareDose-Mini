---
description: Run the checks, then update the tracking documents
---

1. Run, in order, and report each result honestly: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run db:test`, and `npm run test:e2e` only if a screen changed. `npm run db:test` runs against a local Supabase stack and needs Docker (it runs in GitHub Actions, D-035). Where it cannot run, say so; do not point it at a hosted project, and report a CI result only if you have seen it. Never link a project yourself. If a script does not exist yet, say so; do not skip silently.
2. If anything fails, fix it and re-run. Do not mark the task done with a failing check.
3. When all pass, update `docs/TASK_TRACKER.md` (status, date), append an entry to `docs/DEVELOPMENT_LOG.md` (what changed, decisions, open points), update `CHANGELOG.md` if the change is user-visible, and refresh `docs/PROJECT_STATUS.md`.
4. Do not commit unless the owner asks. If asked, write a plain commit message with no `Co-Authored-By`, `Generated with` or session lines.