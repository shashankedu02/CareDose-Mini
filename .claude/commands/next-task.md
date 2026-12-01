---
description: Pick up the next task from the tracker and plan it before coding
---

1. Read `CLAUDE.md`, `docs/PROJECT_STATUS.md` and `docs/TASK_TRACKER.md`.
2. Find the first task with status `todo` whose dependencies are all `done`. If a task is `in_progress`, resume that one instead.
3. Read the owning documents named in CLAUDE.md section 4 for that task's module (`docs/MODULE_BREAKDOWN.md` has its acceptance criteria).
4. Reply with: the task ID and title, the files you will create or change, the tests you will write, and any question you need answered. Do not write code until the owner says go, unless the task is documentation only.
5. Do not start a task from a later module.