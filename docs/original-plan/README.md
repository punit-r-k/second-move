# Second Move: two-day implementation guide

Status: design specification, not an implemented application.

Build one complete loop: **import your completed games → identify repeated, supported mistakes → inspect the evidence → retry the decisions**.

The deadline is two days, assumed to mean about **16 focused implementation hours**. This is a local, single-user application with a documented demo. Public hosting, account authentication, and research-grade positional diagnosis do not fit this deadline.

## Read and implement in this order

| Order | File | What it decides |
| --- | --- | --- |
| 1 | [01_SCOPE.md](01_SCOPE.md) | Product behavior, hard limits, acceptance criteria, exclusions |
| 2 | [02_ARCHITECTURE.md](02_ARCHITECTURE.md) | Stack, processes, modules, configuration, setup |
| 3 | [03_DATA_AND_API.md](03_DATA_AND_API.md) | Persistent data, request/response contracts, jobs, recovery |
| 4 | [04_ANALYSIS.md](04_ANALYSIS.md) | Engine comparisons, mistake detectors, recurrence, explanations |
| 5 | [05_FRONTEND.md](05_FRONTEND.md) | Visual system, layouts, components, interactions, all UI states |
| 6 | [06_PRACTICE.md](06_PRACTICE.md) | Exercise selection, move grading, answer disclosure, persistence |
| 7 | [07_BUILD_CHECKLIST.md](07_BUILD_CHECKLIST.md) | Hour-by-hour implementation and scope cutoffs |
| 8 | [08_TESTING_AND_DEMO.md](08_TESTING_AND_DEMO.md) | Correctness cases, integration checks, demo, measured results |

Use [07_BUILD_CHECKLIST.md](07_BUILD_CHECKLIST.md) as the execution checklist. The other documents are the contracts for each step. Do not start by building every backend module and then every screen: finish the vertical slices listed in the checklist.

## Fixed decisions

| Topic | Decision |
| --- | --- |
| Frontend | React + TypeScript + Vite, plain CSS, react-chessboard, chess.js |
| Backend | Python + FastAPI + SQLAlchemy + SQLite |
| Engine | Local Stockfish subprocess, controlled through python-chess |
| Jobs | One separate worker, persisted jobs in SQLite, no Redis or Celery |
| Progress | HTTP polling every two seconds while a job is active |
| Input | Public Chess.com username; PGN upload is the reliable offline fallback |
| Batch | Up to 20 completed standard rapid games; up to three newest available archive months |
| Analysis | Screen the player's decisions; deeply confirm at most six candidate errors per game |
| Labels | Two narrow material-capture patterns and one narrow open-file rook opportunity |
| Output | Ranked recurring findings, original game positions, played/better continuations |
| Practice | Up to five positions from the player's own confirmed findings |
| Explanations | Templates populated by verified facts; no LLM |
| Learning models | None in the two-day build |
| Deployment target | Runs on the developer's machine, bound to loopback |

## Source of truth

- Scope and acceptance: `01_SCOPE.md`.
- API and stored field names: `03_DATA_AND_API.md`.
- Thresholds, detectors, and terminology: `04_ANALYSIS.md`.
- Practice behavior: `06_PRACTICE.md`.
- If a change cannot fit the checklist, defer it instead of silently widening the build.
- The UI must distinguish observed evidence from an interpretation of why the player made a move.

## What success looks like

On day two, you can import a real game batch, see real engine-supported findings, click through the positions, complete a practice session, refresh without losing state, and demonstrate recovery after restarting the worker.

The project is valuable because the analysis is inspectable and the pipeline is reliable. Do not invent phase Elo ratings, claim every positional mistake is understood, or make success depend on a particular user's games containing all three supported patterns.

## Later, only after this version is finished

Full-history ingestion; unfamiliar puzzle retrieval; trained ranking models; broader positional concepts; opportunity-normalized error rates; phase performance models; recurrence trends after training; authentication and public hosting. These are intentionally outside the deadline.
