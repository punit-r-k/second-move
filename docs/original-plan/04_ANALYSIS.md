# 04 — Personal analysis algorithms

This file is the algorithm contract. Prefer a small number of defensible findings over broad but unreliable coaching.

## Constants

| Constant | Value | Meaning |
| --- | --- | --- |
| `SCREEN_SECONDS` | 0.05 | Initial engine time per board |
| `SCREEN_LOSS_CP` | 70 | Candidate threshold; not a user-facing mistake label |
| `CONFIRM_SECONDS` | 0.25 | First comparison per root search |
| `VERIFY_SECONDS` | 0.50 | Second comparison per root search |
| `MIN_LOSS_CP` | 100 | Required loss in both comparisons |
| `STABILITY_CP` | 75 | Maximum difference between the two loss estimates |
| `MAX_CANDIDATES` | 6 per game | Deep-search budget cap |
| `ADJACENT_PLIES` | 4 | Suppress nearby examples of the same concept |
| `PRIORITY_CAP_CP` | 300 | Per-game impact cap for report ordering only |
| `PRACTICE_MIN_BEST_CP` | -300 | Exclude already severely unfavorable positions from practice |

Thresholds are initial product choices. They are not official Chess.com classifications or statistically calibrated confidence bounds. Version them together as `ANALYSIS_VERSION=v1`.

## 1. Parse and reconstruct

- Parse the PGN mainline, excluding variations and comments from engine input.
- Reject games with parser errors instead of accepting a valid prefix silently.
- Replay every move against `board.legal_moves`; validate the resulting board.
- Determine focal color by case-insensitive username matching.
- Use one-based half-move `ply`: White's first move is 1; Black's first move is 2.
- A decision consists of the board **before** the focal player's move and the move actually played.
- Reconstruct the full prefix when sending a position to the engine. Preserve castling, en passant, halfmove clock, and repetition history.
- Exclude terminal positions and turns with only one legal move from mistake analysis; count them separately in debug logs.

## 2. Screen the game cheaply

Evaluate each required board with `multipv=1` and the screening budget. Adjacent decisions may reuse the same already-evaluated full game-prefix board **within that game**. Do not add a global FEN cache.

For each focal decision:

```text
before = evaluation before the played move, from focal player's perspective
after  = evaluation after the played move, from focal player's perspective
screen_loss = max(0, before_cp - after_cp)
```

The side to move flips after a move. Explicitly convert each score to the focal player's color before subtracting. Never subtract raw side-to-move scores.

Only compare centipawns when both scores are finite. If either contains a mate score, record `skipped_mate`; do not replace mate with an arbitrary number. Mate exercises are outside this build.

Retain up to six eligible candidates with the highest screening losses of at least 70 cp, breaking ties by earlier ply. Screening is a compute-allocation heuristic, not a reliable final label.

## 3. Confirm each candidate at the same root

For each search budget (0.25 seconds, then 0.50 seconds), perform two searches from the **same before position**:

1. Unrestricted root: find the preferred move and score.
2. Restricted root: use `root_moves=[played_move]` to evaluate the actual move.

Normalize both to the focal player's perspective. Both returned PVs include their own root moves. Store the final verification PVs in full, capped to 12 plies for display.

Engine process state: clear search hash before each independent root comparison search and use the same options. For this small version, send `Clear Hash` through the adapter when the engine exposes it. The search remains time-dependent and not perfectly reproducible; do not claim otherwise.

```python
# Sketch; wrap lifecycle/error handling in services/engine.py.
def compare(board, played_move, seconds, player_color):
    best = analyse(board, seconds=seconds, clear_hash=True)
    actual = analyse(board, seconds=seconds,
                     root_moves=[played_move], clear_hash=True)
    return normalize(best, player_color), normalize(actual, player_color)
```

Keep the candidate only when:

- Both comparisons have finite cp scores and legal PVs.
- Loss is at least 100 cp at both budgets.
- The unrestricted first move is the same at both budgets.
- Absolute difference between loss estimates is at most 75 cp.
- The played score does not exceed the unrestricted score by more than 25 cp; otherwise mark unstable search behavior.

Mark failures `unstable` or `skipped_mate`; do not use them as practice or recurring evidence. A consistently preferred move is supporting evidence, not certainty about objective chess truth.

## 4. Classify only supported evidence

Apply detectors in this order. The first matching detector owns the decision; otherwise it is `unclassified`.

### A. `allowed_unanswered_capture`

Required facts:

1. The actual move is not a capture. This excludes ordinary exchange sequences from this narrow detector.
2. In the actual PV, the next opponent move is a legal capture of the focal player's knight, bishop, rook, or queen.
3. After that capture, the focal player has **no legal capture onto the capturing piece's square** on the next turn.
4. The decision already passed engine confirmation.

Implementation: copy the before board with history, push actual move, validate/push opponent PV reply, enumerate legal captures with destination equal to the reply's destination. Exclude en passant because this detector only concerns captured non-pawn pieces.

Store: captured piece, capture square, opponent reply, full actual line, stronger alternative, and score comparison.

Template:

> After your move, the analyzed reply captures your {piece} on {square}. There is no immediate legal recapture on that square. Compare this with {alternative_san}.

Do not call every example a hanging piece, say the piece was undefended geometrically, or claim the material cannot ever be recovered. The exact claim is about the immediate legal recapture and the analyzed alternative.

### B. `missed_unanswered_capture`

Required facts:

1. The final preferred move is a legal capture of an enemy knight, bishop, rook, or queen.
2. After that move, the opponent has no legal immediate capture onto the capturing piece's square.
3. The actual move is different and the decision passed engine confirmation.

Use the same legal-recapture helper as detector A. Do not independently implement a static-exchange evaluator in two days.

Template:

> {alternative_san} captures the opponent's {piece} on {square}, without an immediate legal recapture there. Your game continued with {played_san}; inspect the lines to compare the consequences.

Again, delayed recapture, other threats, and sacrifices can complicate the position. Do not use the phrase "wins a free piece" solely from this rule.

### C. `missed_open_file_rook_move`

This is a **positional suggestion**, not a general diagnosis of piece activity.

Required facts:

1. The before position is not check.
2. The preferred move is a non-capturing rook move to a different file.
3. No pawn of either color is on that destination file in the before position.
4. No focal-player rook was already on that file.
5. The actual move is not itself a quiet rook move onto a new open file. Avoid labeling two alternative rook activations as "missed activation."
6. Both final PVs provide at least four plies; in those first four plies there are no captures, checks, or promotions. Validate this by replay, not string matching SAN.
7. The decision passed the same engine confirmation as tactical findings.

Store: rook source/destination, open file, quiet prefixes, score comparison, and caution `positional_interpretation`.

Template:

> A stronger analyzed alternative puts your rook on the open {file}-file. The shown continuations are quiet over the first four plies. This is a rook-activity opportunity to inspect; the file alone does not establish the entire reason for the engine preference.

Four quiet plies do **not** prove that no deeper tactic exists. Do not label this detector as "tactics ruled out" or as a causal explanation of a later loss.

### D. Unclassified

Store the confirmed comparison without an explanatory theme. Show it under `Other decisions to inspect`. It remains reviewable but is excluded from thematic practice and the three finding categories.

Do not introduce a generative text fallback to fill this gap.

## 5. Suppress repeated consequences

Within each game and concept:

1. Sort detected decisions by descending confirmed loss, then earlier ply.
2. Keep a decision only if no already-kept example is within four plies.
3. Report distinct games separately from retained example count.

This is a transparent adjacency heuristic. It does not discover the first causal mistake in a long sequence. Use "examples" instead of "independent failures" in UI text.

## 6. Aggregate and rank

Report scope: latest 20 complete games with matching engine fingerprint and analysis version. Use known played dates newest-first and import order for unknown dates as defined in the data contract.

For each concept:

```text
distinct_games = count(unique source game IDs)
examples = count(retained decisions)
recurrence = recurring if distinct_games >= 2 else isolated
priority = sum over games of min(max confirmed loss for concept in game, 300)
```

Sort recurring findings first, then descending priority, then concept identifier. Do not expose priority as a chess ability score. It is an internal evidence-ordering heuristic.

No error percentages in v1: the denominator of all relevant opportunities is not measured. No confidence percentage: search-budget agreement is not a calibrated statistical probability.

Use `Recurring tactical pattern` for A/B with at least two games, `Repeated positional suggestion` for C with at least two games, and `One example` otherwise. Do not infer a player's intentions, attention, tilt, or understanding.

## 7. Evidence response and board playback

For every finding:

- Source game, date, color, move number, and actual move.
- Position before the decision.
- Finite score estimates from the same player's perspective.
- Actual line and preferred line starting at that same position.
- Highlight squares justified by detector evidence.
- Template explanation and its caution.
- A button to practice supported examples.

Always label score perspective: `For you: +0.4 before the alternative; -1.2 after your move` is potentially misleading because these are root estimates, so use **`Alternative: +0.4 / Your move: -1.2, from your side`**. Display loss as `Estimated difference: 1.6 pawns`; this is engine evaluation, not a guaranteed material count.

Both PVs are representative strong-reply continuations, not predictions of what the historical opponent would have played. The actual game continuation may differ and must not be replaced in the original PGN.

## Compute estimate, not a promise

An illustrative 20-game batch with 40 focal decisions per game might need about 1,600 screening board evaluations (80 seconds at the configured nominal budget), plus at most 120 candidates × 1.5 seconds for confirmation/verification, about 180 seconds. Parsing, subprocess overhead, variable move counts, and machine speed add time.

Measure actual elapsed time on the development machine. The UI shows progress rather than promising completion in a fixed number of minutes.

## Deferred research

General positional explanation, learned similarity, external puzzles, forks/pins as complete taxonomies, missed mates, strategic plan evaluation, phase ratings, empirical learning transfer. These need additional labels, validation, or compute and do not belong in this implementation sprint.
