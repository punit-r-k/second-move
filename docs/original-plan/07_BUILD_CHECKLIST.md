# 07 — Two-day build checklist

Budget: 16 focused hours across two days, including checks and documentation. This assumes familiarity with Python/React and help from an implementation assistant if available. Install tooling before starting the timed blocks if it is not already available. Do not treat this as a guarantee for someone learning both stacks from scratch.

## Rules for the sprint

1. Follow the sequence. Finish each observable slice before starting the next.
2. Start with one local PGN; connect Chess.com only after the pipeline works.
3. Do not train a model, download millions of puzzles, or build broad positional explanations.
4. Use one local database, one API process, and one worker. Avoid infrastructure work.
5. Treat tests and final demonstration as budgeted work, not optional leftovers.
6. Do not expand the detector taxonomy because a real user's sample lacks a particular pattern.
7. Keep a short implementation log: block completed, check run, measured behavior, remaining issue.

## Day 1: prove the analysis pipeline

### Hours 0–1: skeleton and one legal position

- [ ] Create the application directory and manifests from `02_ARCHITECTURE.md`.
- [ ] Set environment paths and git-ignore local data.
- [ ] Start API and frontend; proxy `/api`.
- [ ] Implement `/health` with database path, worker status, and engine identity.
- [ ] Render a board from a known FEN, orient Black correctly, and verify sizing.
- [ ] Run one Stockfish analysis through python-chess; print a normalized score and legal PV.
- [ ] Save dependency versions after this succeeds.

Gate: board and engine both work. Resolve board-library version mismatches here. Do not build the full layout yet.

### Hours 1–2: schema and PGN import

- [ ] Create the eight tables, uniqueness constraints, and connection pragmas.
- [ ] Implement singleton profile validation and canonical game IDs.
- [ ] Parse a multi-game PGN, validate mainlines, select focal color.
- [ ] Implement result/start-position/ply/file-size restrictions.
- [ ] Save one completed fixture through the same service used by future imports.
- [ ] Reimport it and verify no extra game row.

Gate: one stored game is reconstructable and duplicate-safe.

### Hours 2–4: durable worker and engine comparisons

- [ ] Add job creation/idempotency and `job_games` rows.
- [ ] Implement worker file lock, heartbeat, queue claim, and restart recovery.
- [ ] Screen one game; store only finalized game output in a short transaction.
- [ ] Deeply compare actual and preferred root moves at both budgets.
- [ ] Implement score perspective, finite/mate separation, legal-PV validation, and candidate cap.
- [ ] Add tests for White/Black score direction and lost-worker restart.
- [ ] Expose progress through `/jobs/{id}`.

Gate: PGN upload → persisted job → worker → completed analysis. Refresh/restart does not create duplicate findings.

### Hours 4–5: two tactical detectors

- [ ] Implement one shared helper for legal immediate recaptures onto a square.
- [ ] Implement `allowed_unanswered_capture` and `missed_unanswered_capture`.
- [ ] Store factual evidence, both PVs, and cautious templates.
- [ ] Cover a positive and a conservative negative case for each detector.
- [ ] Keep unmatched decisions unclassified.

Gate: detector tests pass independently of engine strength. Mock comparisons in unit tests; use live engine only for a smoke check.

### Hours 5–6: positional detector and report

- [ ] Implement open-file and quiet-line helpers.
- [ ] Implement `missed_open_file_rook_move` exactly as specified.
- [ ] Test that a pawn on the file, a checking line, or another actual open-file rook move suppresses the label.
- [ ] Implement adjacency suppression, per-game caps, and recurrence counts.
- [ ] Build report/finding/decision response schemas and routes.

Gate: report can contain a truthful positional suggestion, an isolated example, recurring tactical evidence, and unclassified decisions.

### Hours 6–7: Chess.com adapter

- [ ] Fetch archive list and bounded recent monthly archives serially.
- [ ] Validate provider URL patterns and apply source eligibility filters.
- [ ] Cache responses and surface stale/fetched timestamps.
- [ ] Reuse the PGN normalizer and existing job pipeline.
- [ ] Test 404, 429/transient failure, no eligible games, and a duplicate import with mocked HTTP.
- [ ] Try one real username manually without making automated tests depend on it.

Gate: username import works, and PGN remains functional if the provider is unavailable.

### Hours 7–8: visible vertical slice

- [ ] Implement ImportForm and JobProgress.
- [ ] Fetch report, select a finding, and display its first decision.
- [ ] Render factual explanation and source context beside the board.
- [ ] Keep selected concept/decision in URL.
- [ ] Run backend tests and commit the working slice.

**Day 1 exit:** real input reaches a visible, engine-supported report. Do not finish day one with only disconnected backend modules.

## Day 2: complete investigation and practice

### Hours 8–10: evidence workspace

- [ ] Build the final board-centered layout and tokens from `05_FRONTEND.md`.
- [ ] Implement finding/evidence selection and unclassified list.
- [ ] Play both analyzed lines, reset correctly on selection/toggle, and render SAN.
- [ ] Add loading/error/empty/sparse-data/partial-job states.
- [ ] Add coverage disclosure and score-perspective labels.
- [ ] Check keyboard navigation, small widths, long text, and Black orientation.

Gate: every finding is inspectable without relying on a screenshot or a static report.

### Hours 10–12: practice API

- [ ] Implement eligible-position selection and immutable session snapshots.
- [ ] Implement pending-item response with solutions omitted.
- [ ] Add separate grading engine, mutex, bounded searches, and tolerant outcome rules.
- [ ] Implement Answer, Reveal, Next, refresh recovery, and first-attempt persistence.
- [ ] Test duplicate Answer, answer/reveal conflict, and duplicate Next.

Gate: TestClient can complete a session, refresh after feedback, and accept a non-identical sound move through a mocked engine response.

### Hours 12–13: practice frontend

- [ ] Add pointer and SAN/UCI move entry, explicit submit, reset, and promotion.
- [ ] Hide solutions before answer/reveal.
- [ ] Display all four outcomes distinctly and preserve feedback on refresh.
- [ ] Complete a session and return to its original finding.
- [ ] Preserve submission UUID across a network retry.

Gate: one full import → report → evidence → practice → completion flow works.

### Hours 13–14: integration and failure checks

- [ ] Execute all critical tests in `08_TESTING_AND_DEMO.md`.
- [ ] Stop/restart worker halfway through a batch; verify recovery.
- [ ] Simulate provider failure and grade-engine failure.
- [ ] Verify no stale board/solution after rapid selection changes.
- [ ] Run frontend typecheck/build and behavioral tests.
- [ ] Verify progress counts, empty reports, and sample-data disclosure.

### Hours 14–15: performance and truthful reporting

- [ ] Benchmark one representative batch and record machine, games, decisions, confirmed candidates, and elapsed time.
- [ ] Confirm API health/progress stays responsive during analysis.
- [ ] Record search instability/skipped-mate counts in logs and documentation.
- [ ] Document limitations and dependency versions in the application README.
- [ ] Preserve the exact input and engine settings for reproducing the demo.

### Hours 15–16: finish

- [ ] Fix correctness blockers; do not add features.
- [ ] Run the five-minute demo from a clean demo database.
- [ ] Verify fresh setup instructions and test/build commands.
- [ ] Capture one report screenshot and one practice screenshot if convenient.
- [ ] Prepare an honest résumé description with only measured numbers.

## Stop/go checkpoints

| Checkpoint | If behind | Do not sacrifice |
| --- | --- | --- |
| Hour 4 | Reduce first demonstration to three games, keeping configured 20-game cap available | Score perspective, game validation, persistent jobs |
| Hour 8 | Use a simpler two-column workspace before final rail styling | Real evidence, source context, visible progress |
| Hour 12 | Practice starts with up to three items; same schema supports five | Server grading, alternative-move tolerance, persistence |
| Hour 14 | Freeze layout and scope; remove decorative work and optional screenshots | Tests, legal lines, truthful labels, duplicate protection |

The positional detector is limited on purpose. If it produces no real examples, show none. Do not weaken the rules or invent a diagnosis to populate the screen. If a mandatory acceptance criterion remains broken at hour 16, state the remaining work rather than calling the project complete.

## Features you must not start in this sprint

- Full-history batch management or provider account login.
- Phase Elo/accuracy dashboards or a new graphing library.
- Lichess puzzle ingestion, semantic embeddings, a training pipeline, or a vector database.
- General pawn-structure explanations, sacrifices, or plan-ranking research.
- A chat assistant, voice coach, or generated chess prose.
- Spaced repetition, notifications, streaks, themes, or achievements.
- Public multi-user hosting, OAuth, subscriptions, social features, or cheating detection.
