# 06 — Targeted practice and move grading

## Purpose

Retry a decision associated with a supported finding. Practice is anchored in the analysis, not a separate course or generic puzzle feed.

This version measures replay performance only. It does not establish transfer to unfamiliar positions or an improvement in chess strength.

## Exercise eligibility

A decision can enter practice only if:

- It is retained after adjacency suppression and belongs to a supported concept.
- Its game is in the current report scope.
- Its analysis version and engine fingerprint match the active configuration.
- Both confirmed root scores are finite; the preferred score is at least -300 cp.
- The original position is legal, nonterminal, and offers more than one legal move.
- Its preferred and actual lines are validated.

Do not turn every engine loss into an exercise. Unstable, mate-valued, unclassified, and unsupported-start decisions remain outside this queue.

## Session selection

`POST /api/practice/sessions`

```json
{ "concept": "allowed_unanswered_capture", "size": 5 }
```

Selection algorithm:

1. Filter eligible decisions to the chosen concept.
2. Prefer never-attempted decisions, then previous incorrect/revealed, then inconclusive, then accepted.
3. Within each group, older last attempt first; then higher confirmed loss; then decision ID.
4. First select at most one position per source game.
5. Fill remaining slots from the remaining ordered decisions, excluding duplicate position/history-and-color identities.
6. Snapshot the ordered IDs into the session. Later imports must not reorder an active session.

If there are fewer than five, use the available count. If zero, return `422 no_practice_positions` with an explanation; do not substitute unrelated exercises.

Deduplicate exercise identity using canonical starting state plus UCI game prefix and focal color. Do not mirror boards or rewrite positions to manufacture more exercises.

## Current-item response

Unattempted:

```json
{
  "id": "session-uuid",
  "status": "active",
  "current_index": 0,
  "total": 3,
  "item": {
    "decision_id": "decision-uuid",
    "before_fen": "valid FEN",
    "player_color": "black",
    "prompt": "Find a sound move.",
    "attempt": null
  }
}
```

Do not include the original move, preferred move, SAN line, explanation, score, opponent name, or source-game link before answering. The parent concept is naturally known from session selection, but the specific solution is withheld.

This is a learning interaction, not a secure exam. The same local user can inspect the review API; do not build elaborate anti-inspection measures.

## Answer and reveal requests

```json
{
  "decision_id": "decision-uuid",
  "move_uci": "g8f6",
  "request_id": "client-generated-uuid"
}
```

Reveal sends only decision ID and request ID to the Reveal route.

The backend:

1. Returns a stored result for the same request ID if already committed.
2. Verifies this is the current session item and has not been answered.
3. Reconstructs original history; validates UCI legality.
4. Acquires the grading-engine mutex without waiting. Busy means retryable 429, with no attempt.
5. Evaluates unrestricted root and submitted root under the same 0.35-second budget, from the focal player's perspective.
6. Releases the engine lock and commits exactly one attempt in a short transaction; recheck that no concurrent attempt won the race.

Do not hold a database transaction while searching. Use unique `(session_id, decision_id)` to resolve concurrent answer/reveal requests. The losing request returns `409 already_answered`; frontend reloads the saved result.

## Grade rules

For two finite cp scores:

```text
loss = max(0, current_best_cp - submitted_cp)
loss <= 50 cp        -> accepted
50 cp < loss < 100   -> inconclusive
loss >= 100 cp      -> incorrect
```

If submitted evaluation exceeds unrestricted evaluation by more than 25 cp, mark inconclusive rather than relying on contradictory searches. If the newly unrestricted score differs from the stored best score by more than 100 cp, also mark inconclusive: the reference has shifted materially.

Mate handling during grading:

- Submitted root finds a favorable forced mate: accept.
- Submitted root allows an unfavorable forced mate while reference remains finite: incorrect.
- Unrestricted root now has a mate score: inconclusive, since this exercise was admitted under finite scores and search interpretation changed.
- The API must treat score types explicitly; never cast mate to a huge cp number.

No exact-move requirement. A move within tolerance can be accepted even if it differs from the stored preferred move. The gap band communicates bounded-search uncertainty instead of mislabeling a borderline choice.

Timeout/crash: restart grading engine once; return 503 if search still fails, and save no attempt. User retains their staged move. Grading searches happen in the API thread pool, not in an async event-loop-blocking handler.

## Feedback response

Return the saved outcome, submitted SAN/UCI, reference move/score, submitted score/loss where finite, fresh reference/submitted lines, original detector explanation and caution, and source decision review data.

Keep fresh grading lines distinct from the stored game-analysis lines. An arbitrary accepted alternative is not necessarily explained by the original detector template. Say `This move keeps the engine estimate within the accepted range`, then show its continuation; do not fabricate a new strategic rationale.

Suggested copy:

| Outcome | Copy |
| --- | --- |
| accepted | `Sound choice within the search tolerance.` |
| incorrect | `The analyzed continuation gives up a significant advantage compared with the reference.` |
| inconclusive | `Close or unstable engine comparison. Inspect both lines; this is not counted as wrong.` |
| revealed | `Explanation revealed. This does not count as a solved position.` |

For Reveal, save `revealed` with no submitted move; use the stored confirmed explanation/lines and no grading search.

## Session state machine

```text
Current item pending
  -> answer -> feedback saved (accepted / incorrect / inconclusive)
  -> reveal -> feedback saved (revealed)

Feedback saved -> Next -> next pending item
                      -> session complete if no items remain
```

The current index does not change when answering. Therefore GET after refresh can restore feedback for that same item. Next supplies the expected current decision ID. On duplicate Next, return current state without incrementing twice. An unrelated decision ID gets 409.

The frontend waits for explicit Next instead of immediately advancing when an answer arrives. URL contains the session ID so refresh restores state. On completion, show counts whose sum equals session length; inconclusive and revealed are separate from incorrect.

## Required edge cases

- User promotes a pawn: require an explicit piece selection; UCI includes suffix.
- User enters illegal or malformed move: 422, no saved attempt.
- Double-click Check: same request ID yields one result/attempt.
- Network response lost after commit: same request ID returns the saved result.
- Answer and Reveal race: one attempt wins, UI restores it.
- Browser refresh during scoring: GET may still show pending; resubmit the persisted request ID if needed.
- Fewer than five eligible positions: session uses the true number.
- No positional examples: do not generate fake ones.
- Repeat source position: avoid duplicate exercises within the session.

For a pending network submission only, persist `{session_id, decision_id, move_uci, request_id}` in sessionStorage before sending it, and clear it after receiving a saved result. Do not persist solutions there. This small outbox lets refresh/retry reuse the same UUID. Reveal uses the same mechanism with an action field and no move.

## Deferred

Spaced-repetition scheduling, unfamiliar puzzle retrieval, hints, playing a full continuation against an engine, confidence prediction, streaks, mastery, and learning-transfer claims. Keep the schema simple enough to extend later, but do not implement these now.
