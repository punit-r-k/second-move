# Second Move

Personal chess analysis that turns repeated mistakes into positions to practice.

[Live app](https://second-move-punit-kothakondas-projects.vercel.app) · [Backend paper](docs/BACKEND_PAPER.md) · [Design decisions](docs/DECISIONS.md) · [Build guide](docs/README.md) · [Validation](docs/VALIDATION.md)

![Analysis workspace showing a constructed game, repeated tactical pattern, board, and engine evidence](docs/screenshots/analysis-desktop.png)

## What it does

Import completed public Chess.com games or upload a PGN. Stockfish screens your decisions, checks a bounded set more deeply, and groups supported patterns across separate games. Practice returns you to those positions and checks your alternatives with the engine.

The current patterns are unanswered captures, missed captures, and a narrow quiet-rook opportunity. Other stable costly decisions remain available for review. Phase statistics show where evaluation losses appeared, with coverage and limits explained.

## Use the tool

1. **Add games:** choose a game style and recent-game count, then start analysis.
2. **Review:** begin with the recommended pattern, compare the moves, and read what to notice.
3. **Practice:** drag a piece and check the move, then take a reminder into your next game.

Progress is saved, and each stage names the next action. The board adapts to screen height; extra statistics and help expand when needed. See the [screen layout](docs/SCREEN_LAYOUT.md) and [interface design](docs/UX_REDESIGN.md).

## Run locally

Requires Node.js 22+ on x64 Windows/Linux or supported macOS.

```sh
npm ci
npm run setup:engine
npm run dev
```

Open http://localhost:3000. Enter your username and choose **Analyze my games**, or choose **Try two sample games**. Samples are constructed and analyzed by the real engine.

```sh
npm test
npm run typecheck
npm run build
```

For browser checks, run `npx playwright install chromium`, then `npm run test:e2e`.

## Engineering focus

| Area | Implementation |
| --- | --- |
| Move evaluation | Request-owned native Stockfish, legal history replay, same-root restricted comparisons |
| Uncertainty | Two-budget agreement, finite-score checks, conservative loss, inconclusive practice verdicts |
| Data structures | Bounded min-heap, FIFO queue, Maps/Sets, variation prefix tree, attack/defense adjacency list |
| Recurrence | Distinct-game evidence, nearby duplicate suppression, capped per-game ranking |
| Delivery | Next.js/TypeScript, bounded Node routes on Vercel, IndexedDB progress and results |

The [technical paper](docs/BACKEND_PAPER.md) includes formulas, algorithms, complexity, CSCE 221 connections, and limitations. The [decision log](docs/DECISIONS.md) explains the choices and alternatives. [Sources and licenses](docs/SOURCES.md) document reused repositories above 1,000 stars, installed skills, and downloaded artwork.

## Scope and limits

The report defaults to your **50 most recent completed standard games**. Choose **All styles, Rapid, Blitz, Bullet, or Other** and adjust **Recent games** from **1–100**. Public imports search older archives until they fill that style's window or reach the end of history. Filtering a saved report only uses games already loaded; use Add games to refresh the latest window for that style. Other includes daily games and unknown clocks. Matching saved analyses are reused.

The limit remains 240 half-moves per game; longer or otherwise unsupported games are skipped and counted. PGN uploads select the most recent games by their recorded dates. Saved data stays in this browser; submitted games go to the app server for analysis. Export a backup before clearing browser data.

Short engine searches and narrow rules can miss mistakes. Positional suggestions describe evidence rather than establish a complete cause. The phase table is not a technique rating. There is no LLM API or custom model training; Stockfish supplies its existing search and NNUE evaluation.

Independent project, not affiliated with Chess.com. Free board/piece assets and movement behavior are credited in [third-party notices](THIRD_PARTY_NOTICES.md). See [operations](docs/OPERATIONS.md) for hosting and the public-compute limits of this version.
