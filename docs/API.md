# API and stored data

The guided interface extends the existing browser record with optional view and mode fields, plus practice outcomes and accepted move answers. These restore the workflow stage, distinguish sample data, and preserve completed practice choices. Analysis version 1, engine parameters, and grading thresholds are unchanged. Saving status follows actual serialized IndexedDB commits.

All routes are in `src/app/api`. Requests use JSON. Responses containing user analysis have `Cache-Control: no-store`. Validation errors return `{ "error": "message" }` with HTTP 400; a mismatched Origin gives 403, an oversized body 413, a non-JSON content type 415, and warm-instance load guards 429 with Retry-After. Operational engine errors currently use a readable error response with 400 as well; they are retryable through the interface.

## POST /api/import

```json
{"username":"public_username","limit":50,"style":"rapid"}
```

Username: 1–25 ASCII letters, digits, underscores or hyphens. Body cap: 300 bytes. `limit` defaults to 50 and must be an integer from 1–100. `style` is all (default), rapid, blitz, bullet, or other. Optional `before` is an exclusive `YYYY/MM` archive cursor. A request reads at most three available archive months, newest first, selecting completed standard games of the requested style, including rated/unrated play, by descending `end_time`. Filtering occurs before the count limit. The same style must be sent on every continuation page.

Imported game metadata optionally includes `timeClass` and `timeControl`; both are bounded display/filter fields accepted by the analysis schema. Chess.com's class takes precedence. For uploaded PGNs without that class, a simple TimeControl uses base seconds plus 40 increments: under 180 seconds is bullet; under 600 is blitz; otherwise rapid. Daily, missing, and unsupported controls are Other. Missing style settings in existing saved workspaces default to all. Optional `importedStyle` distinguishes the imported window from a later local filter; no engine result is recalculated when switching filters.

Returns games, skipped count, duplicate count, skip-reason counts, monthsRead, requestedLimit, nextBefore, and a scope notice. If `nextBefore` is non-null and fewer than the requested total have been collected, the browser requests the next page with `before: nextBefore` and `limit` equal to the remaining count. The month cursor avoids offset shifts when a new archive month appears. There is no fixed historical month cutoff. The browser deduplicates page results before selecting its final window. If fewer eligible games exist, the actual count is shown.

## POST /api/analyze

```json
{
  "id":"browser-task-id",
  "pgn":"[Event \"Example\"]\n[White \"A\"]\n[Black \"B\"]\n[Result \"1-0\"]\n\n1. e4 e5 1-0",
  "player":"w",
  "white":"A",
  "black":"B",
  "date":"2026.01.01",
  "source":"PGN upload"
}
```

Body cap: 100,000 bytes. PGN: 10–50,000 characters; legal standard chess, 1–240 half-moves, completed Result header. Player is `w` or `b`. Unknown keys are rejected. White, black, date and source are bounded display metadata, never engine commands or fetch URLs. The server generates its own content ID from the PGN plus player color.

Returns `Analysis`: schema version, game, actual engine identity, elapsed time, plies, screened count, checked candidate count, withheld verification count, mate/non-finite screening count, unclassified count, retained findings, and phase aggregates. The unclassified counter counts verified rule misses before nearby-finding suppression, so it may exceed retained unclassified examples.

Each finding contains a stable content/ply ID, initial FEN, full prior UCI prefix, decision FEN, actual and preferred UCI/SAN moves, conservative loss, both measured losses, ordered-rule concept and explanation, two PVs (at most eight plies each), shared variation tree, four recorded depths and node counts, phase, and graph summary. Full attack adjacency lists are built transiently; only counts are saved. Screening uses 3,000 nodes; comparisons use 15,000 and 30,000 nodes, with safety time caps and abstention for unfinished budgets.

## POST /api/grade

```json
{
  "initialFen":"r5k1/5pp1/8/8/8/8/5PPP/R5K1 w - - 0 1",
  "prefix":[],
  "move":"a1a8"
}
```

Body cap: 10,000 bytes. FEN is at most 150 characters; prefix at most 240 valid UCI strings. The server replays every move and validates the candidate's legality. A terminal position cannot be graded. Return: verdict (`accepted`, `retry`, `inconclusive`), finite loss or null, best move, and short engine continuation. Stored browser attempt IDs use finding ID plus UCI move, avoiding duplicate counts.

The endpoint is stateless. It cannot verify that this position belongs to a user's saved historical game; that needs authenticated server-owned evidence records in a later version.

## GET /api/health

Returns ready/missing-engine status, pinned engine release, and analysis schema version. It checks the installed manifest, rather than starting a process. A successful analysis or grade is the actual executable smoke test.

## Limits

One warm function instance allows at most two active engine requests and 30 requests per apparent IP per minute. The rate map has bounded size and expiry. These are local guards, not a global quota. Multiple Vercel instances do not share the counters. The browser deliberately sends one analysis request at a time.

The only intentional persistent application store is IndexedDB database `second-move-v1`, object store `workspace`, key `current`. The saved schema contains version, username, gameLimit, queued tasks/results, attempts, selection, and optional practice state. Older records without gameLimit migrate to 50 without losing saved results. Inputs optionally carry endedAt (Unix seconds) for sorting. A refreshed window replaces membership, reuses results for identical PGN/color pairs, and drops attempts for removed findings. The visible report and queue use only the newest gameLimit tasks. IndexedDB transactions resolve after commit. Writes are serialized in the browser to prevent older snapshots overwriting newer ones. Clearing the workspace retains the database schema and replaces the record with an empty state.
