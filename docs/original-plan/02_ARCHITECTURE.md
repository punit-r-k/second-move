# 02 — Architecture and setup

## Architecture

```mermaid
flowchart LR
    UI[React browser app] -->|HTTP and polling| API[FastAPI, one process]
    API --> DB[(SQLite, WAL mode)]
    Worker[One analysis worker] --> DB
    Worker -->|serial requests| Provider[Chess.com public API]
    Worker --> Engine[Stockfish analysis process]
    API --> Grader[Separate Stockfish grading process]
```

There are three application processes: frontend development server, API, and worker. The worker owns one persistent engine. The API's grading service owns a different engine protected by a nonblocking mutex. Each engine uses one thread. Never share an engine handle between threads or processes.

SQLite is intentional: one local user, one writer at a time, short transactions, and minimal infrastructure. There is no Redis, distributed queue, Kubernetes, WebSocket layer, external vector database, or model service.

## Proposed application directory

The Markdown plan is separate from application code. Create a sibling `second-move/` directory when implementation begins.

```text
second-move/
  README.md
  .gitignore
  .env.example
  backend/
    pyproject.toml
    app/
      main.py                 # FastAPI creation, lifespan, routes
      config.py               # typed settings and constants
      db.py                   # sessions and pragmas
      models.py               # SQLAlchemy tables
      schemas.py              # Pydantic request/response models
      api/
        imports.py
        jobs.py
        report.py
        practice.py
      services/
        chesscom.py           # public data only
        pgn_import.py         # normalization and validation
        engine.py             # engine adapter and restart handling
        analysis.py           # screening and confirmation
        detectors.py          # three explicit detectors
        reports.py            # recurrence and ranking
        practice.py           # sessions and grading
      worker.py               # python -m app.worker
    tests/
      fixtures/
      test_analysis.py
      test_detectors.py
      test_jobs.py
      test_api.py
      test_practice.py
  frontend/
    src/
      app/App.tsx
      api/client.ts
      api/types.ts
      components/
        ImportForm.tsx
        JobProgress.tsx
        FindingsList.tsx
        EvidenceList.tsx
        ChessBoard.tsx
        DecisionInspector.tsx
        PracticePanel.tsx
      hooks/useJob.ts
      hooks/useReport.ts
      styles/tokens.css
      styles/app.css
    package.json
    package-lock.json
  samples/
    demo-games.pgn
  data/                       # ignored; database, lock, engine logs
  scripts/
    benchmark.py
```

## Runtime choices

- Python 3.12; use a virtual environment.
- Node supported by the chosen Vite release; Node 22.12+ is the initial target. Check template requirements when scaffolding.
- Backend: FastAPI, Uvicorn, SQLAlchemy, pydantic-settings, httpx, python-chess (`chess` package), python-multipart, filelock.
- Frontend: React, TypeScript, Vite, react-chessboard, chess.js, React Router.
- Tests: pytest, FastAPI TestClient/httpx; Vitest/Testing Library for a few behavioral component tests.
- Styling: plain CSS; no component registry setup or design-system migration.
- Resolve dependencies once, commit a lock/frozen requirements set, and avoid upgrading during the two days. Read the installed board component's API; do not paste examples from a different major version.

## Environment contract

```dotenv
APP_HOST=127.0.0.1
APP_PORT=8000
DATABASE_URL=sqlite:///C:/absolute/path/second-move/data/app.db
STOCKFISH_PATH=C:/absolute/path/stockfish.exe
ENGINE_THREADS=1
ENGINE_HASH_MB=64
SCREEN_SECONDS=0.05
CONFIRM_SECONDS=0.25
VERIFY_SECONDS=0.50
GRADE_SECONDS=0.35
GAME_LIMIT=20
ARCHIVE_LIMIT=3
MAX_PLIES=240
CONFIRMED_CANDIDATES_PER_GAME=6
ANALYSIS_VERSION=v1
```

Use an absolute SQLite path so starting the API and worker from different directories cannot create different databases. Resolve and log the same effective path in both processes. Vite proxies `/api` to `http://127.0.0.1:8000`; frontend fetches relative URLs.

At startup: validate engine path, capture UCI engine identity, hash the binary, create database tables for the initial schema, and verify foreign keys are enabled. Only the worker acquires `data/worker.lock`; a second worker exits with a clear message. The lock is released by the OS when its process dies.

No SQL transaction may remain open during HTTP calls, engine search, file parsing, or polling sleeps. Configure WAL, foreign keys, and a five-second SQLite busy timeout. Each request or unit of work gets its own database session; never share an ORM session across threads.

## Commands to use after creating the application manifests

These are implementation instructions, not commands that work against this plan folder today.

```powershell
# Run from second-move/backend after pyproject.toml exists.
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In another terminal, with the same environment settings:

```powershell
.\.venv\Scripts\python.exe -m app.worker
```

Frontend, in its own terminal:

```powershell
# Run from second-move/frontend after package.json exists.
npm install
npm run dev -- --host 127.0.0.1
```

Use `.env` through pydantic-settings in API and worker. Do not assume PowerShell variables from one terminal exist in another. Git-ignore `.env`, `.venv`, `node_modules`, `data`, and generated engine binaries. Keep `.env.example` with placeholders.

## Import boundary

The app imports public completed games, not private account information. A username is not proof of ownership or an authentication credential. The interface says `Load public games`, not `Sign in with Chess.com`.

The importer requests the archive listing, then at most the three newest **available** archive months, newest first. It makes requests serially, validates URLs against the documented API host/path, caches successful archive responses for 12 hours locally, and records fetched time. Respect provider cache headers if stricter. Upstream data can be delayed; do not promise immediate postgame sync.

Store this small HTTP cache under `data/cache/`, keyed by SHA-256 of the validated URL, with payload, fetched time, and cache metadata in one JSON file. Write through a temporary file and atomic replacement. It does not need another database table. Apply a reasonable response-size limit and preserve the last good cache file on a failed fetch. Update worker heartbeat between requests and bounded retry waits.

PGN upload is the offline fallback and uses the same normalized game format. Do not require internet to run the demonstration or tests.

## Failure boundaries

- Bad file/game: skip with a reason; other games proceed.
- Upstream unavailable: preserve already imported games; report the warning; PGN still works.
- Engine crash on a game: restart engine once, retry that game once, then mark it failed.
- Worker dies: database job survives; next worker recovers it under the exclusive lock.
- API dies: worker continues; browser reload reconnects to persisted state.
- Grader busy: return a retryable response; never spawn unlimited engines.

## Implementation references

- [Chess.com API guide](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it): public read-only integration and extension boundaries.
- [Published API endpoint reference](https://www.chess.com/news/view/published-data-api): archive endpoint formats.
- [python-chess engine interface](https://python-chess.readthedocs.io/en/latest/engine.html): subprocess analysis, score perspectives, restricted root moves.
- [python-chess board interface](https://python-chess.readthedocs.io/en/latest/core.html): legal moves and board facts.
- [FastAPI background-task guidance](https://fastapi.tiangolo.com/tutorial/background-tasks/): this design puts long-running work in a separate worker, not request-bound tasks.
- [SQLAlchemy SQLite documentation](https://docs.sqlalchemy.org/en/20/dialects/sqlite.html): transactions and connection behavior.
- [react-chessboard](https://github.com/Clariity/react-chessboard) and [chess.js](https://github.com/jhlywa/chess.js): rendering and client-side interaction.

Respect dependency licenses when distributing application code or engine binaries. Do not copy Chess.com's brand, board styling, or proprietary explanations. These documents specify an independent local application.
