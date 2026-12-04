# Documentation index

Every file, what it is for, and when to read it. Each fact lives in one owning document; other documents link to it.

## Root

| File | Purpose | Read when |
|---|---|---|
| [README.md](../README.md) | What the project is and where to start | First |
| [CLAUDE.md](../CLAUDE.md) | Master instructions for the AI coding agent: scope, safety, locked decisions, boundaries, method | Every AI session |
| [AGENTS.md](../AGENTS.md) | Short rules for any AI agent | Using a non-Claude agent |
| [CHANGELOG.md](../CHANGELOG.md) | User-visible changes | Releasing |
| `.claude/settings.json` | Shared permissions; blank commit attribution | Changing agent permissions |
| `.claude/commands/next-task.md` | `/next-task`: pick and plan the next task | Starting work |
| `.claude/commands/verify.md` | `/verify`: run checks and update tracking docs | Finishing work |
| `.env.example`, `.gitignore`, `.editorconfig` | Environment template, ignore rules, editor settings | Setup |

## Product

| File | Owns | Read when |
|---|---|---|
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Problem, evidence, users, scope, success criteria, glossary | Understanding or presenting the idea |
| [REQUIREMENTS.md](REQUIREMENTS.md) | FR and NFR with IDs and priorities | Deciding what to build |
| [FUTURE_SCOPE.md](FUTURE_SCOPE.md) | Everything deferred, with explanation placeholders | Planning beyond v1 |

## Design (contracts)

| File | Owns | Read when |
|---|---|---|
| [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) | Components, layers, boundaries, key choices | Structuring code |
| [TECH_STACK.md](TECH_STACK.md) | Technology choices, status and spikes | Choosing or changing tools |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Tables, enums, formulas, jobs, views, RLS | Any database work (the contract) |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | Functions, Edge Functions, error codes, validation | Any write or screen-to-data work |
| [DATA_FLOW.md](DATA_FLOW.md) | Sequences for prescribing, recording, states, notifications | Understanding behaviour end to end |
| [MODULE_BREAKDOWN.md](MODULE_BREAKDOWN.md) | Modules, dependencies, acceptance criteria | Picking and finishing a module |

## Build and run

| File | Owns | Read when |
|---|---|---|
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | Milestones, dates, cut list, risks | Planning |
| [DIRECTORY_STRUCTURE.md](DIRECTORY_STRUCTURE.md) | Folder layout and file rules | Creating files |
| [DEPENDENCIES.md](DEPENDENCIES.md) | Prerequisites and packages | Installing or adding a package |
| [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) | Machine and project setup | New machine |
| [CONFIGURATION.md](CONFIGURATION.md) | Env vars, scripts, settings, PWA, hosting config | Configuring |
| [CODING_STANDARDS.md](CODING_STANDARDS.md) | Conventions and review checklist | Writing code |
| [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Test levels, rules, gates | Writing or running tests |
| [TEST_CASES.md](TEST_CASES.md) | Case IDs, expectations, demo script | Testing and demo prep |
| [SECURITY.md](SECURITY.md) | Threats, controls, secrets, privacy | Any security-relevant change |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Hosted setup, release, pre-demo checklist, rollback | Deploying |
| [DEMO_SCRIPT.md](DEMO_SCRIPT.md) | The 5-minute demo flow and the backup plan | Rehearsing or giving the demo |
| [FRONTEND_AUDIT.md](FRONTEND_AUDIT.md) | What made the screens feel unfinished, ranked | Front-end work |
| [SLIDES_OUTLINE.md](SLIDES_OUTLINE.md) | Outline of the 5-minute pitch | Making or giving the slides |
| [JUDGE_QA.md](JUDGE_QA.md) | Likely judge questions with short answers | Preparing for questions |
| [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) | What is not built or not verified | Before claiming anything |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Symptoms and fixes | Something broke |

## Living records (update every session)

| File | Purpose |
|---|---|
| [TASK_TRACKER.md](TASK_TRACKER.md) | Tasks, dependencies, status |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | What changed, checks, open points |
| [DECISIONS.md](DECISIONS.md) | Why choices were made |
| [PROJECT_STATUS.md](PROJECT_STATUS.md) | Current phase, deadlines, open questions |

## Archive (historical working notes)

| File | What it was |
|---|---|
| [DESIGN_D065_CONFIRMATION.md](archive/DESIGN_D065_CONFIRMATION.md) | Design of the confirmation after reactivation |
| [MORNING_REPORT.md](archive/MORNING_REPORT.md) | Report of one working run |
| [SESSION_REPORT.md](archive/SESSION_REPORT.md) | Report of the demo preparation session |

## Ownership rule

When two documents disagree, the owning document in the table above wins; fix the other one in the same change and note it in DEVELOPMENT_LOG.
