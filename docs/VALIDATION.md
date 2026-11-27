# Validation record

Date: 2026-11-27. Checks below distinguish executed behavior from unmeasured claims. Final deployment evidence will be added after publishing.

## Local checks

- Production Next.js build completed successfully on Windows x64 with Node 24.12.0.
- Algorithm and native-engine tests passed after replacing time-only budgets with fixed node counts. The suite covers top-k selection, FIFO compaction, variation sharing, score uncertainty, incomplete budgets, capture rules, rook opportunities, attack graph, phase assignment, Black perspective, recurrence, root restriction, game analysis, and grading.
- Browser workflow passed against a local production server: two constructed games actually analyzed, saved after reload, a good alternative graded, revealed practice state retained, and a 390 px mobile page without horizontal overflow.
- Malformed-request browser/API checks passed for illegal positions, newline injection, cross-origin submission, and incomplete-game records.
- npm audit reported zero known production dependency vulnerabilities at the time run. This is a registry advisory check, not a security certification.
- Downloaded artwork has a pinned origin, per-file hash, license record, and static-content checks. The engine archive digest matched upstream release metadata.

## Issues found during verification

The original sample position accidentally allowed forced mate. Mate abstention correctly withheld it, so the fixture was changed. The time-only engine implementation also changed sample outcomes under different process load. Fixed node counts, state resets, safety caps, and an explicit budget-reached condition replaced it. An initial board mount from the starting position plus responsive resize left transient piece drawings; actual-FEN initialization and a ResizeObserver redraw were added. Screenshots and browser assertions were then rerun.

## Screenshots

[Desktop analysis](screenshots/analysis-desktop.png) and [mobile analysis](screenshots/analysis-mobile.png) are captured from real local engine results on constructed examples. Exact scores can vary with engine build/platform or abstain when a node budget hits its safety cap. The screenshots are not performance or coaching-accuracy evidence.

## Not measured

No natural-game labeled precision/recall study, user-learning study, rating-gain study, global-load test, complete accessibility audit, or end-to-end security review has been performed. The narrow positional rule is a review suggestion. The warm-instance load guards do not establish a global quota. Public-archive import and hosted native-process execution require separate smoke checks; those results will be recorded below once observed.
