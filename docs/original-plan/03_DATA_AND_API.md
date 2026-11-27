# 03 — Data model, jobs, and API

All timestamps are UTC ISO 8601; all public IDs are opaque UUIDs except the singleton profile. Serialize Python enums as their lowercase string values. Use Pydantic schemas as the API authority and mirror them in TypeScript.

## Persistent tables

### profiles

- `id`: integer primary key, always `1` in this build.
- `username`: normalized lowercase focal player name, unique.
- `created_at`.

The first import sets the username. Later imports for a different username return `409 profile_locked`; switching users and deleting data are out of scope. Use a separate database for demo fixtures.

### jobs

- `id`, `profile_id`, `kind`: `chesscom_import` or `pgn_import`.
- `request_id`: unique client-generated UUID for POST idempotency.
- `status`: `queued`, `running`, `succeeded`, `partial`, `failed`.
- `stage`: `queued`, `importing`, `screening`, `confirming`, `finalizing`, `done`.
- `payload_json`: normalized username, upload contents if applicable, accepted game limit.
- `checkpoint_json`: archive cursor, selected game IDs, acquisition-complete flag.
- `warnings_json`, `error_code`, `error_message`.
- `created_at`, `started_at`, `finished_at`, `heartbeat_at`.

Keep payload size bounded by the 2 MiB upload limit. The database may retain raw PGN; do not persist an arbitrary user-provided filesystem path.

### games

- `id`, `profile_id`, `canonical_key` with unique `(profile_id, canonical_key)`.
- `source`: `chesscom` or `pgn`; `source_url` nullable.
- `white`, `black`, `player_color`: `white` or `black`.
- `played_at` nullable, `result`, `time_control` nullable, `time_class` nullable.
- `import_batch_at`, `source_order`: the first import's timestamp and zero-based selected-file/archive order, retained for deterministic ordering when played dates are unknown.
- `raw_pgn`, `moves_uci_json`, `ply_count`, `initial_fen`.
- `status`: `pending`, `analyzing`, `complete`, `failed`.
- `analysis_version`, `engine_fingerprint`, `error_code` nullable.
- `created_at`, `analyzed_at` nullable.

Standard starting positions only. Reject nonstandard `SetUp/FEN` games and variants for v1 rather than silently changing draw/castling behavior.

Deduplication: prefer a validated Chess.com game URL from provider data or the PGN Link header. Otherwise hash canonical initial FEN + UCI mainline + normalized player names + result + available UTC date/time headers. Two identical uploads with missing metadata intentionally collapse into one content record; document this limitation. Do not globally deduplicate different source URLs just because moves match.

### job_games

- `job_id`, `game_id`: composite primary key.
- `state`: `pending`, `complete`, `failed`.
- `error_code` nullable.

Derive job completion counts from these rows, not increment-only counters. This prevents restart/retry from double-counting progress. Imported duplicate games can be attached as already complete when their analysis version matches.

### decisions

- `id`, `game_id`, `ply`: unique `(game_id, ply, analysis_version, engine_fingerprint)`.
- `player_color`, `before_fen`, `played_uci`, `played_san`.
- `state`: `screened`, `confirmed`, `unstable`, `unclassified`, `skipped_mate`.
- `screen_before_cp`, `screen_after_cp`, `screen_loss_cp`: nullable integers.
- `best_cp`, `played_cp`, `loss_cp`: nullable confirmed values.
- `best_uci`, `best_pv_json`, `played_pv_json`: legal UCI arrays including their root moves.
- `concept`: nullable canonical detector identifier.
- `evidence_json`: squares, pieces, facts, caution, template inputs.
- `analysis_version`, `engine_fingerprint`, `created_at`.

`before_fen` is for display and reconstruction checks. Engine analysis reconstructs the original game prefix from `moves_uci_json`; FEN alone is not sufficient history for repetition/draw behavior.

Store one concept per decision, chosen by detector precedence. A concept row is never a separate duplicate occurrence of the same decision.

### practice_sessions

- `id`, `profile_id`, `concept`.
- `decision_ids_json`: immutable ordered list, up to five distinct decisions.
- `current_index`: zero-based, stays on the current item until Next.
- `status`: `active` or `complete`.
- `created_at`, `finished_at` nullable.

### practice_attempts

- `id`, `session_id`, `decision_id`: unique `(session_id, decision_id)`.
- `request_id`: unique idempotency UUID.
- `submitted_uci` nullable for Reveal.
- `outcome`: `accepted`, `incorrect`, `inconclusive`, `revealed`.
- `best_cp`, `submitted_cp`, `loss_cp` nullable; `feedback_json`.
- `created_at`.

Only the first graded decision per item counts. Illegal input is rejected without storing an attempt. No time-based success metric or mastery model.

### worker_state

One row with `id=1`, `last_seen_at`, `started_at`, `process_id`, `engine_ready`, `engine_fingerprint`. Update at least every five seconds between bounded operations. A heartbeat older than 30 seconds means `worker_online=false` to the UI.

## Job lifecycle

```text
queued -> running -> succeeded
                  -> partial     (some games succeeded, acquisition/game failures remain)
                  -> failed      (no useful work completed due to failure)

failed/partial -> queued          (explicit Retry, same job and checkpoint)
running -> queued                (worker restart recovery under exclusive worker lock)
```

Zero eligible games without an upstream error is `succeeded` with a `no_eligible_games` warning. A valid analyzed batch with zero patterns also succeeds.

Job submission uses a short `BEGIN IMMEDIATE` transaction: return the existing request if `request_id` already exists; otherwise reject another active job with `409 job_active`; otherwise create the job. Do not leave this transaction open while importing.

On worker startup, acquire the OS-backed file lock before recovery. Reset abandoned running jobs to queued and analyzing games to pending. Completed games with matching engine/version are reused. Analyze a game's decisions in memory, then replace that game's versioned decision rows and mark it complete in one short transaction. Crash before commit means redoing one game, not duplicating rows.

No cross-game position cache in v1. Durable reuse is at the completed-game level. This avoids incorrectly equating positions with different histories.

Retry is idempotent for an already queued/running job: return its current reference without queuing another execution. Reacquire only archives that did not complete acquisition, and reanalyze only failed/pending games. Expected skips such as unsupported variants are not retryable failures. `partial` means usable results exist alongside unresolved acquisition/analysis failures, not simply that some games were filtered out.

Counts: `accepted` is the number of unique selected games attached to the job, including existing records; `duplicates` is the subset already present at import. They are not additive. After acquisition, `complete + failed + pending = accepted`. Parsing/filter reasons belong in `skipped`; failed engine processing belongs in `failed`.

## Endpoint inventory

All paths start with `/api`. Error responses use `{ "error": { "code": "...", "message": "...", "retryable": false } }`.

| Method | Path | Contract |
| --- | --- | --- |
| GET | `/health` | DB status, worker status, engine identity, analysis version |
| POST | `/imports/chesscom` | JSON username + request ID; returns 202 job reference |
| POST | `/imports/pgn` | Multipart username + request ID + one file; returns 202 |
| GET | `/jobs/{job_id}` | Persistent stage, counts, warning list, terminal flag |
| POST | `/jobs/{job_id}/retry` | Requeue failed/partial work; 202; terminal success is 409 |
| GET | `/report` | Latest analyzed-batch coverage and ranked findings |
| GET | `/findings/{concept}` | Ordered evidence summaries for that concept in report scope |
| GET | `/decisions/{decision_id}` | Full review data and legal continuation arrays |
| POST | `/practice/sessions` | Concept + size up to five; returns new session |
| GET | `/practice/sessions/{session_id}` | Current item; feedback only if already attempted |
| POST | `/practice/sessions/{session_id}/answer` | Current decision ID, UCI move, request ID |
| POST | `/practice/sessions/{session_id}/reveal` | Current decision ID, request ID |
| POST | `/practice/sessions/{session_id}/next` | Advance only an attempted item; expected decision ID |

### Import request and progress

```json
{ "username": "example_player", "request_id": "client-generated-uuid" }
```

```json
{ "job_id": "job-uuid", "status_url": "/api/jobs/job-uuid" }
```

The following is an illustrative progress shape, not measured data:

```json
{
  "id": "job-uuid",
  "status": "running",
  "stage": "confirming",
  "counts": {
    "accepted": 12,
    "duplicates": 2,
    "skipped": 4,
    "complete": 7,
    "failed": 0
  },
  "current_game_id": "game-uuid",
  "worker_online": true,
  "warnings": [],
  "terminal": false
}
```

Until acquisition completes, the total is unknown. Show a stage label and counts, not a fabricated global percentage. Afterward show completed/accepted games. The worker can report an in-memory stage through periodic job updates without committing partial decisions.

### Report response

```json
{
  "profile": { "username": "example_player" },
  "coverage": {
    "analyzed_games": 12,
    "screened_decisions": 420,
    "confirmed_candidates": 48,
    "window_limit": 20,
    "analysis_version": "v1",
    "engine_fingerprint": "sha256-and-uci-identity",
    "latest_job_id": "job-uuid",
    "scope_note": "Recent games; at most six deeply checked candidates per game"
  },
  "findings": [
    {
      "concept": "allowed_unanswered_capture",
      "title": "Allowing an unanswered capture",
      "kind": "tactical",
      "distinct_games": 3,
      "examples": 4,
      "recurrence": "recurring",
      "priority": 540,
      "practice_count": 4,
      "summary": "Confirmed examples from three games. Inspect the positions before generalizing."
    }
  ],
  "unclassified_count": 5,
  "unclassified_decisions": [],
  "warnings": []
}
```

Return unclassified decision summaries with the same `{id, game_id, ply, move_label, played_at, loss_cp}` shape used in evidence lists. Cap lists at 100 entries; no pagination is needed within a 20-game report. Coverage counts include successfully completed games only. Older completed data may remain visible while a new job runs; identify it as the previous report and refetch after terminal progress.

### Decision response

Include `id`, `game_id`, source URL, player names, date, `ply`, SAN move label, player color, before FEN, `game_prefix_uci`, actual move, suggested move, both PV arrays, scores, loss, concept, and structured evidence. `game_prefix_uci` excludes the decision move. All PVs start at the same before position. The played PV therefore starts with `played_uci`.

Never store SAN as the sole machine-readable move. UCI is authoritative; SAN labels are derived from legal board reconstruction. Unknown dates stay null and display as unknown, rather than today.

Practice response fields and disclosure rules are defined in [06_PRACTICE.md](06_PRACTICE.md).

## Error codes

| HTTP | Codes | UI behavior |
| --- | --- | --- |
| 400/422 | `invalid_username`, `invalid_pgn`, `invalid_move`, `unsupported_variant` | Keep form/position and explain correction |
| 404 | `username_not_found`, `job_not_found`, `decision_not_found` | Explain missing resource; offer return |
| 409 | `profile_locked`, `job_active`, `already_answered`, `wrong_session_item` | Restore existing server state |
| 413 | `file_too_large` | State 2 MiB limit |
| 429 | `grader_busy` | Keep selected move; offer retry |
| 503 | `engine_unavailable`, `upstream_unavailable` | Explain recovery; do not count a practice attempt |

An engine timeout during grading is 503 with no saved attempt. A legitimate close-score grading result is `inconclusive`, saved as an attempt, and explained without calling it a failure.

## Import validation

- Validate username length/characters before URL construction; encode it as a path segment.
- Only use documented provider endpoints and trusted archive URL patterns; no arbitrary URL-fetch input.
- HTTP timeout 10 seconds; at most two retries for transient failures, honoring a bounded Retry-After. Record warning and stop acquisition rather than waiting indefinitely.
- Sort eligible provider games newest first by end time; select 20 before scheduling analysis.
- PGN files can contain multiple games. Reject a game if parsing reports errors, moves are illegal, result is unfinished, focal player is absent, or the starting setup is unsupported. Continue with other valid games.
- Empty/non-text file envelopes may fail immediately with 422. Detailed PGN failures discovered in the worker are recorded on the job; do not promise a synchronous 422 after returning 202.
- For PGN uploads use input order as newest-first only when dates are missing, and disclose the order basis. When dates are present, sort by parsed UTC timestamp.
- For mixed known/unknown dates, put known dates newest-first, unknown dates afterward preserving upload order.
- Across imports, unknown-date records use `import_batch_at` descending, `source_order` ascending, then canonical key. The batch limit is disclosed because unknown-date records may fall outside a report already filled with dated games.
- Select at most 20 accepted games after validation; report remaining games as `batch_limit`, not parser failures.

## Request behavior

Use ordinary synchronous FastAPI route functions for blocking SQL/engine grading so they run in the framework's thread pool. Use async httpx in the worker only if useful; serial synchronous requests are simpler. A polling request must never wait for an engine search or long transaction.

The API and Vite bind to loopback. Authentication is intentionally absent; do not expose this version as a public multi-user service. Logs include job/game/decision IDs and durations, not entire PGNs by default.
