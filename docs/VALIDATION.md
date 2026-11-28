# Validation record

## Compact layout and game styles

The update passes **34 algorithm/import/engine tests** and **13 browser checks**, plus the production build, its TypeScript check, and Prettier. The browser suite's initial primary-flow failure exposed a test race with the dynamically loaded board; the test now waits for the board to mount before measuring it. The other 12 checks passed together, and the corrected primary flow passed separately against the same final production build.

Viewport checks cover **1280×720** and **1440×900**: collapsed setup, review, initial practice, and revealed practice have document heights no greater than the viewport and no horizontal overflow. Finish practice is fully in view after revealing. The real-engine sample workflow also runs at 1280×720, checks review/initial practice height including the sample banner, and confirms that Next position remains fully visible after an accepted answer. Expanding optional material, active progress/errors, phone layouts, and browser zoom may require scrolling; there is no claim that all content always fits every screen.

Mouse and native touch tests cover the supplied screenshot position, visible piece tracking, legal captures, rejected illegal/opponent drags, Black orientation, castling, and underpromotion. These use explicit UI fixtures; their invented evidence fields are not engine accuracy measurements. The separate primary flow uses real Stockfish for analysis, retry and accepted grading. The move dropdown is absent; keyboard entry is exercised through the help disclosure.

Style checks cover the 180/600-second boundaries, the 40-increment clock estimate, provider-class precedence, daily/unknown controls, PGN clock retention, finding older matching games before filling the count, saved report/phase/practice scope, import request style, persisted preferences, empty filtered reports, and cached-analysis reuse. Public archive responses are mocked for deterministic import tests. The primary constructed-game analysis and grading remain real engine calls.

The [screen map](SCREEN_LAYOUT.md), [1280 px practice](screenshots/practice-1280.png), [1280 px review](screenshots/review-1280.png), [1440 px practice](screenshots/practice-1440.png), and [1440 px review](screenshots/review-1440.png) record the layout. These four layout images use UI fixtures. The main README image and practice/completion images use actual engine results on constructed sample games. Desktop/mobile screenshots were visually inspected. Local Markdown link checks found no missing targets. Earlier sections below describe previous releases.

## Guided interface update

The current version passes **30 algorithm/import/engine tests** and **4 browser workflows**, plus the production Next.js build and TypeScript check. The primary workflow runs real Stockfish analysis and grading: initial setup, sample report, move comparison, pointer move selection, retry feedback, accepted move, saved choice after reload, hint, reveal, completion recap, mobile board, and sample-to-personal transition. An inconclusive grading response is explicitly mocked once to verify that uncertainty gives a next action; it is not treated as an engine-accuracy measurement.

The other browser workflows check corrective username errors and focus, an empty practice step with a setup action, mixed PGN upload with an unsupported variant skipped, a no-pattern report without an empty board, browser Back behavior, malformed requests, adjustable game counts, and reused analysis. The main flow reports no browser page errors and the 390 px mobile layout has no horizontal overflow.

Desktop and mobile setup/report screenshots, accepted practice, and completion screenshots were visually reviewed. Their source is constructed games processed by the engine. No user study, coaching-outcome study, or complete accessibility certification is claimed. The earlier records below describe previous releases.

## Adjustable recent-game window update

The current suite passes **27 algorithm/import/engine tests** and **3 browser tests**. The added checks cover the default 50-game selection, custom counts, descending finish times, rated/unrated fast time controls, continuation beyond three months, unsupported-record skips, exhausted history, invalid bounds, PGN timestamp ordering, the 100-game upload ceiling, and cached analysis reuse.

The browser test starts with one imported game, refreshes at a 50-game limit, and confirms that the matching result is reused (two games require only two total analysis requests). Lowering the count to one immediately removes the older game from report counts; reloading retains that custom setting. The original real-engine practice/persistence workflow and mobile board assertions continue to pass. Production build and TypeScript checks pass. Screenshots were refreshed from the local production build for this update. Earlier validation below describes the initial release and its historical rapid-only import scope.

Date: 2026-11-27. Checks below distinguish executed behavior from unmeasured claims.

## Local checks

- Production Next.js build completed successfully on Windows x64 with Node 24.12.0.
- All 19 algorithm and native-engine tests passed after replacing time-only budgets with fixed node counts. The suite covers top-k selection, FIFO compaction, variation sharing, score uncertainty, incomplete budgets, capture rules, rook opportunities, attack graph, phase assignment, Black perspective, recurrence, root restriction, game analysis, and grading.
- Browser workflow passed against a local production server: two constructed games actually analyzed, saved after reload, a good alternative graded, revealed practice state retained, and a 390 px mobile page without horizontal overflow.
- Malformed-request browser/API checks passed for illegal positions, newline injection, cross-origin submission, and incomplete-game records.
- npm audit reported zero known production dependency vulnerabilities at the time run. This is a registry advisory check, not a security certification.
- Downloaded artwork has a pinned origin, per-file hash, license record, and static-content checks. The engine archive digest matched upstream release metadata.

## Issues found during verification

The original sample position accidentally allowed forced mate. Mate abstention correctly withheld it, so the fixture was changed. The time-only engine implementation also changed sample outcomes under different process load. Fixed node counts, state resets, safety caps, and an explicit budget-reached condition replaced it. An initial board mount from the starting position plus responsive resize left transient piece drawings; actual-FEN initialization and a ResizeObserver redraw were added. Screenshots and browser assertions were then rerun.

## Screenshots

[Desktop analysis](screenshots/analysis-desktop.png) and [mobile analysis](screenshots/analysis-mobile.png) are captured from real local engine results on constructed examples. Exact scores can vary with engine build/platform or abstain when a node budget hits its safety cap. The screenshots are not performance or coaching-accuracy evidence.

## Not measured

No natural-game labeled precision/recall study, user-learning study, rating-gain study, global-load test, complete accessibility audit, or end-to-end security review has been performed. The narrow positional rule is a review suggestion. The warm-instance load guards do not establish a global quota.

## Hosted checks

The public production URL is [second-move-punit-kothakondas-projects.vercel.app](https://second-move-punit-kothakondas-projects.vercel.app), owned by the user's Vercel team. Source is [punit-r-k/second-move](https://github.com/punit-r-k/second-move). The first deployment built successfully with the Linux Stockfish archive and traced native executable.

The [recorded deployment smoke test](research/deployment-smoke.json) checked:

| Request | Observed result | Single-request wall time |
| --- | --- | ---: |
| GET / | 200, application HTML | 629 ms |
| GET /api/health | 200, sf_19 manifest | 281 ms |
| POST /api/analyze | 200, Stockfish 19; 2 own decisions screened, 1 candidate checked, 1 supported finding | 2,261 ms |
| POST /api/grade | 200, preferred move accepted | 2,130 ms |
| POST /api/import | 200; public test account hikaru, 3 archive months inspected, 1,598 out-of-scope games skipped, 0 eligible rapid games | 512 ms |

These are smoke observations from one small constructed game, not a latency benchmark or evidence that a maximum-length game finishes in the same time. The zero-game import result confirms the scoped empty-state path; it does not validate importing an account with 20 eligible games.

GitHub Actions [run 46081398025](https://github.com/punit-r-k/second-move/actions/runs/46081398025) completed successfully on Ubuntu with dependency installation, engine setup, type check, all 19 tests, and production build. This separately exercises the Linux binary rather than only the Windows development binary.

The same two Playwright workflow/API checks also passed against the public production URL (12.0 seconds total). The actual hosted UI completed both sample analyses, persisted the report after reload, accepted the capture alternative, retained revealed practice state, rendered the correct nine pieces after a mobile resize, and rejected malformed/cross-origin requests. The checked-in screenshots are from this hosted run.

Documentation checks found no missing local Markdown links or unbalanced fenced code blocks. All 13 checked-in artwork files matched their recorded SHA-256 values. The main README contained no emoji characters in the tested Unicode range. The backend paper contains approximately 4,137 whitespace-separated words.
