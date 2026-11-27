# 08 — Correctness, verification, and demonstration

Test the behavior that makes this project trustworthy. Do not spend the sprint writing tests for every CSS class or reasserting implementation details.

## Testing boundaries

- Unit tests use a fake engine adapter returning typed scores and legal PVs. Never require a particular live Stockfish score at a fixed millisecond budget.
- Integration tests use temporary SQLite files and mocked provider HTTP. Do not call Chess.com in CI.
- A small live-engine smoke test validates adapter wiring, legal moves, finite/mate parsing, and process recovery. Make it opt-in with `STOCKFISH_PATH`.
- A manual end-to-end run covers actual imported data and the real engine.
- Freeze a tiny documented fixture corpus. Mark constructed fixtures as synthetic, never as real player results.

## Mandatory algorithm tests

| Test | Required assertion |
| --- | --- |
| White perspective | Best +50 cp / played -100 cp produces 150 cp loss |
| Black perspective | White-centric best -50 / played +100 becomes the same 150 cp loss for Black |
| Mate type | A mate score is handled separately and not cast into cp for recurrence |
| Restricted root | Actual move is evaluated from the original before position using root restriction |
| Search instability | Changed preferred move or >75 cp loss change suppresses a thematic finding |
| Unanswered capture positive | Opponent captures a non-pawn piece; no legal immediate recapture exists |
| Recapture negative | A legal recapture exists, so the narrow detector abstains |
| Missed capture positive | Preferred move takes an enemy non-pawn without immediate legal recapture |
| Rook positive | Quiet preferred move reaches a new pawn-free file; both four-ply prefixes are quiet |
| Rook negatives | Pawn on file, check/capture in prefix, insufficient prefix, or actual rook activation suppresses label |
| Adjacent consequences | Same-concept examples within four plies do not all count |
| Recurrence | Two examples in one game are isolated; two distinct games are recurring |
| Priority cap | Multiple errors in one game contribute at most that game's capped maximum |
| Unsupported match | A confirmed engine loss with no detector remains unclassified |

### Suggested fixture seeds

These are constructed for legal reconstruction and detector tests, not engine-strength benchmarks. Set the focal name to `demo_user`. Use mocked engine comparisons when forcing a detector scenario.

```pgn
[Event "Synthetic allowed-capture fixture"]
[White "demo_user"]
[Black "fixture_opponent"]
[Result "0-1"]

1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5 0-1

[Event "Synthetic missed-capture fixture"]
[White "demo_user"]
[Black "fixture_opponent"]
[Result "1-0"]

1. e4 e5 2. Nf3 Qh4 3. Nc3 Qd8 1-0
```

The first game intentionally has a capturing White move, so it is a **negative** for the quiet-move-only allowed-capture detector even though the queen is captured. This catches overbroad classification.

Exact allowed-capture positive, verified as a legal board and sequence during plan preparation:

```text
FEN: 3r2k1/8/8/8/3Q4/8/P7/6K1 w - - 0 1
Played line: a2a3 d8d4
```

After ...Rxd4 there is no legal immediate White capture on d4. Mock the comparison score, because the fixture is a detector test rather than a claim about a measured engine score.

Feature-only rook fixture:

```text
FEN: r5k1/p7/8/8/8/8/P7/R5K1 w - - 0 1
Alternative PV: a1e1 a8b8 e1e7 b8b2
Played PV:      a2a3 a8b8 a1a2 b8b7
```

Use it to verify legal replay, open-file facts, and quiet-prefix gates with mocked scores. Do not claim Re1 is this position's objectively best move. Never feed custom-start fixtures through the production importer, which intentionally rejects nonstandard starting positions.

Prefer constructing additional positive/negative boards with python-chess, asserting `board.is_valid()` and each move's membership in `legal_moves`. Derive exact FENs from those boards instead of guessing notation. The implementation must validate every fixture before treating it as a regression case.

## Mandatory persistence/API tests

- Duplicate PGN import creates one game and does not inflate distinct-game counts.
- Two independent source URLs with identical moves remain separate games.
- Case-insensitive focal username is resolved correctly; wrong focal username is skipped.
- One malformed game does not discard other valid games in the upload.
- Unfinished, variant, custom-start, and >240-ply games are skipped with separate reasons.
- 2 MiB limit is enforced before parsing.
- Same import request UUID returns the existing job.
- A concurrent second import receives `job_active`.
- Job progress derives from persisted links and satisfies the count invariant.
- Worker restart requeues interrupted work and preserves completed game output.
- Engine crash retries once and eventually produces a partial/failed job without hanging.
- Archived HTTP 404/429/timeout returns actionable state; mocked acquisition is bounded.
- Unknown dates remain unknown and selection order is deterministic.

## Mandatory practice tests

- Pending response omits solution, original move, PV, and explanation fields.
- A different move within 50 cp is accepted.
- A move between 50 and 100 cp is inconclusive, not incorrect.
- A move at least 100 cp inferior is incorrect if comparisons are otherwise stable.
- Contradictory/shifted search results yield inconclusive.
- Favorable/unfavorable mate scoring follows `06_PRACTICE.md`.
- Illegal move and grader failure save no attempt.
- Promotion suffix is validated.
- Answer/Reveal double submission produces one saved attempt.
- Lost response followed by same request UUID returns the saved result.
- Refresh after answer restores feedback on the same exercise.
- Duplicate Next advances at most once.
- Session total equals accepted + incorrect + inconclusive + revealed after completion.

## Frontend behavioral checks

Automate a few high-value cases with mocked API responses:

1. Switching decision clears the old board index and arrows; a late old network response cannot replace the new selection.
2. Practice hides answer content until a saved result/reveal arrives.
3. A grading failure keeps the staged move and does not mark it wrong.
4. A restored session renders saved feedback rather than an unanswered board.

Manual: keyboard move input, promotion, Black orientation, line toggling, refresh during jobs, 390px viewport, long usernames, and zero-findings state. Use the browser console to confirm no unhandled errors.

## Commands after implementation

```powershell
# backend/
.\.venv\Scripts\python.exe -m pytest -q

# frontend/ in its own terminal
npm run test -- --run
npm run build
```

Define `npm run build` to run TypeScript checking before Vite build. Add an opt-in live-engine test marker rather than making CI depend on a binary download or CPU-specific executable.

## Performance record

Use the same input batch, engine fingerprint, and analysis version when comparing changes. Record:

| Field | Fill with measured data |
| --- | --- |
| Machine / OS / CPU | |
| Engine identity and binary hash | |
| Game count / focal decisions | |
| Candidates confirmed / unstable / mate-skipped | |
| Screening and deep-analysis budgets | |
| Total wall time | |
| Completed-game reuse on second import | |
| Health/progress response time during analysis | |
| Practice answer latency | |

Do not call engine-backed detector outputs "accurate" without independent labels. For this sprint, report fixture coverage and manual review of examples, not a fabricated detection-accuracy percentage.

## Five-minute demo

1. Show a real public username or a saved real PGN, with the player's permission if not your own. Explain the 20-game/report limits.
2. Start analysis; show stages and counted coverage. If waiting would dominate the demo, use a previously completed real batch and show a short new import separately.
3. Open a recurring tactical finding. Point to source games and verified capture evidence.
4. Compare both continuations; show a Black example to demonstrate score perspective.
5. Open a positional suggestion if present, explicitly noting its narrow interpretation. If absent, show a separately labeled feature-test fixture outside the real report, not invented player evidence.
6. Complete a practice item. Demonstrate Reveal and refresh persistence.
7. Reimport the same batch; show deduplication and completed-game reuse.
8. Briefly show tests and measured performance.

## Application README contents

Document installation, exact process commands, environment paths, how to obtain Stockfish, input limits, algorithm rules, unknown/unsupported cases, test commands, actual benchmark results, and dependency licenses.

State these limitations plainly:

- Recent bounded sample, not lifetime coverage.
- Candidate cap can miss additional errors.
- Three narrow categories, not comprehensive tactical/positional understanding.
- Search estimates can change with compute.
- Immediate recapture rules do not prove permanent material gain/loss.
- Positional feature correlation does not establish the cause of a mistake.
- Own-position practice can reward memory; learning transfer is not measured.
- Local single-user build, not a production hosted service.

## Final sign-off

- [ ] Scope acceptance criteria pass.
- [ ] Critical algorithm/API/practice tests pass.
- [ ] Live engine smoke check passes on the development machine.
- [ ] Frontend typecheck/build passes.
- [ ] Demo runs from a clean separate demo database.
- [ ] All displayed examples and metrics are honestly labeled.
- [ ] Unfinished work is listed explicitly; no future feature is presented as shipped.
