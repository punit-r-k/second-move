# 01 — Scope and acceptance

## Product question

Which supported mistakes recur in my recent games, what evidence supports that finding, and can I make a better decision when I see the position again?

Audience: one improving player studying their own completed games. No opponents, coaches, clubs, or other users are required.

## One workflow

1. Enter your public Chess.com username or upload PGN with that username.
2. Start import and analysis. See honest stage and game counts.
3. Read at most three finding categories, ranked by their observed impact.
4. Select a category and inspect its evidence on the board.
5. Compare the actual move with an engine-supported alternative and their continuations.
6. Start a short practice session containing your own positions from that category.
7. Make one decision per exercise, inspect feedback, and move to the next position.

The application has an import screen, an analysis workspace, and a practice view. It does not have a separate games product, course library, leaderboard, or chatbot.

## Mandatory scope

| Area | Required behavior |
| --- | --- |
| Input | Username import and PGN upload share one parser and deduplication path |
| Selection | Most recent eligible 20 games; standard chess; finished; focal player present |
| Chess.com eligibility | Rated rapid games only; provider `rules=chess`, `time_class=rapid`, nonempty completed result |
| PGN eligibility | Completed standard games with matching White/Black header; time control/rated status may be unknown and is disclosed |
| Work bounds | Three newest available archive months; 240 plies per accepted game; 2 MiB PGN upload; 20 accepted games per job |
| Analysis coverage | Screen every nonterminal, non-forced decision by the focal player in accepted games |
| Deeper work | Confirm up to six highest provisional-loss decisions per game |
| Evidence | Store scores, search settings, legal continuations, concept facts, and source game context |
| Recurrence | At least two distinct source games support a recurring finding |
| Sparse data | One game produces an isolated example, never a recurring diagnosis |
| Practice | Own confirmed positions; server-side grading; attempts survive refresh |
| Reliability | Duplicate import is harmless; worker restart reuses completed game analysis |

If a PGN game exceeds 240 plies, skip that game and show why. Do not silently analyze an incomplete prefix and label it a fully analyzed game.

Repeated imports can accumulate more than 20 games in the local library. Each job still accepts at most 20; the report shows the **latest 20 successfully analyzed games**, not all imported history.

## Supported categories

The canonical identifiers and rules are in [04_ANALYSIS.md](04_ANALYSIS.md).

1. `allowed_unanswered_capture`: the played move allowed an immediate capture of a non-pawn piece, without an immediate legal recapture on that square, in a confirmed inferior line.
2. `missed_unanswered_capture`: the player declined an engine-supported immediate capture of a non-pawn piece without an immediate legal recapture.
3. `missed_open_file_rook_move`: a quiet rook move to a newly occupied open file was an engine-supported alternative; the positional interpretation remains deliberately narrow.

These categories are **evidence labels**, not psychological diagnoses. They do not comprehensively cover forks, sacrifices, pawn breaks, all positional errors, or all material tactics.

Unclassified engine losses remain accessible in the workspace's other-decisions list. Do not force every mistake into a supported category.

## Deliberate reductions from the long-term idea

- Analyze a recent batch, not every lifetime game.
- Retry actual positions, not a newly trained semantic puzzle recommender.
- Report one limited positional opportunity, not a general strategic understanding score.
- Show evidence counts and loss estimates, not estimated opening/middlegame/endgame Elo.
- Show practice results, not claims that practice caused an improvement in game strength.
- Run locally, rather than adding authentication and infrastructure work.

These reductions protect the core personal-analysis experience. They are not optional features to add back on day two.

## Acceptance criteria

- [ ] A real username can produce a bounded batch, or a real PGN can complete the same pipeline offline.
- [ ] Import displays accepted, duplicate, skipped, and failed counts with reasons.
- [ ] A nonexistent username has a useful error and a PGN fallback.
- [ ] Worker progress remains visible across browser refresh.
- [ ] Confirmed findings point to exact source decisions and playable legal continuations.
- [ ] A Black example has correctly oriented scores and board.
- [ ] Recurrence counts distinct games and suppresses adjacent duplicate consequences.
- [ ] Findings distinguish isolated examples, repeated tactical evidence, and positional suggestions.
- [ ] Practice does not reveal the original move or solution before submission/reveal.
- [ ] Multiple sound practice moves can be accepted; exact best-move matching is not the scoring rule.
- [ ] Refreshing a graded exercise restores its feedback without another attempt.
- [ ] Importing the same game twice does not inflate findings.
- [ ] Restarting the worker does not lose the batch or duplicate findings.
- [ ] No supported patterns yields an honest empty state, not invented advice.
- [ ] Runtime and correctness limitations are documented next to actual demo measurements.

## Definition of done

All acceptance criteria pass, the critical tests in `08_TESTING_AND_DEMO.md` pass, frontend typecheck/build pass, and the five-minute demonstration works from a clean local database.

Two days is a planning budget, not a guarantee. The order of work and fallback checkpoints in `07_BUILD_CHECKLIST.md` protect a finishable result.
