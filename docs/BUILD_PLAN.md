# Two-day build plan

Use this as a sequence, not a reason to add more features. The working repository may already contain completed steps; validate them before changing scope.

## Day one: evidence pipeline

1. Read SCOPE.md and DECISIONS.md. Keep the supported patterns and input caps fixed.
2. Install locked dependencies and the checksum-verified official engine.
3. Validate PGNs, color selection, move prefixes, and setup FENs with chess.js.
4. Implement the request-owned UCI adapter. Verify handshake, root restriction, scores, mates, bounds, timeout, and cleanup.
5. Add 3,000-node screening and top-six heap selection.
6. Add paired 15,000/30,000-node verification with safety time caps. Test perspective, thresholds, changing best move, score disagreement, incomplete budgets, and abstention.
7. Add capture rules and the quiet new-open-file rook rule. Verify recapture legality rather than geometric defense.
8. Add evidence IDs, variation tree, graph counts, phase aggregates, nearby deduplication, and distinct-game ranking.
9. Run algorithm and real-engine tests. Update the paper and decision log when behavior changes.

Completion gate: one completed PGN produces inspectable evidence or an honest no-findings result, with bounded resources and no fabricated positional explanation.

## Day two: usable loop and delivery

1. Connect public-game import and PGN upload to the serial queue.
2. Save queue state and completed results in IndexedDB; recover interrupted tasks on refresh.
3. Connect the pattern list, board, continuation comparison, evidence inspector, and phase table.
4. Add up to five practice positions, legal move input, engine grading, hint/reveal, and persistent attempts.
5. Run the actual browser analysis-to-practice workflow and inspect desktop/mobile screenshots.
6. Run malformed-request tests, production build, type check, dependency audit, and documentation link review.
7. Complete README, source/skill/license audit, backend paper, and actual validation results.
8. Commit and push to the user's GitHub. Create the project under the user's Vercel account, deploy, inspect logs, and smoke-test engine execution on the hosted site.

Completion gate: public URL loads; the deployed server executes Stockfish; a sample game produces a report; a legal alternative can be graded; GitHub includes code, source notices, and current documentation.

## If time is tight

Keep abstention, legality checks, same-position comparisons, readable errors, persistent completed results, and the paper. Reduce visual polish or extra practice controls first. Do not replace engine verification with fake data or add unvalidated concept labels to make the dashboard look full.
