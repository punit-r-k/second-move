# Frontend design

The workflow is **Add games → Review → Practice**. New visitors start with a username form; returning players restore their saved stage. The board appears when there is a real decision to review. There is no course catalog or chatbot. [UX_REDESIGN.md](UX_REDESIGN.md) records the design and next-action rules.

## Analysis

The header names the project, the player, and how many selected games have finished. A **Recent games** number input defaults to 50, accepts 1–100, and remembers the selection. Lowering it immediately narrows the report; loading public games refreshes the latest window or retrieves missing older games. Import and practice remain easy to reach. Empty state offers public-game import, PGN upload, or two clearly labeled constructed samples. Sample games are actually sent through Stockfish; displayed results are never fabricated.

The report selects one supported focus and shows its next-game reminder beside the board. Pattern rows identify positions by opponent, move, date, and game style. Two examples appear initially; additional positions expand. Your move and Better choice switch continuations. Previous, Next move, and one keyboard-accessible slider navigate the line. The slider returns to the original position without a separate Reset button. The turn label follows the displayed position. Piece, reply, and square explanations come from legal saved evidence. Engine gaps and depths expand separately. There is one Practice this pattern action beside the explanation.

Opening, middlegame and endgame statistics expand below the workspace. They show decisions checked, review positions, and View an example actions. Finite comparisons, mean quick-search gaps, and large-gap counts remain under What these checks cover. These are not technique ratings.

## Import

Users enter a public Chess.com username or choose a PGN file. A color selector handles PGNs where the entered name does not match either player. Public import searches the latest completed standard games across time controls, continuing into older archives as needed. It shows the number found while paging. The interface explains the adjustable 1–100 game window, 240-half-move, and 1 MB limits. It also explains that saved data stays in this browser while submitted games go to the app server for engine analysis. Refreshing replaces the report window and reuses matching saved analyses.

One workspace belongs to one player. Switching players requires clearing it. Clearing uses an inline confirmation explaining what will be removed and reminding the user to export first. Import is disabled while games run. Errors name the failing game and let the user retry failed games without rerunning completed ones.

## Practice

Analyze my games starts import and analysis in sequence. A public import with no eligible games keeps the existing report and suggests a PGN. Mixed PGN uploads skip unsupported or unfinished records with a count and reason; supported records still proceed. Sample mode offers Analyze my own games without requiring the user to discover data-management controls. Personal saved data retains export and clear confirmation.

Drag a piece or click its starting and destination squares to preview a legal choice. Check my move submits it; an inline Undo resets it. There is no move dropdown. Hint and other options expands a reminder, keyboard SAN/UCI entry (press Enter to select), and Show answer and explanation. Promotions present focused piece-choice buttons. The board has a screen-reader description of pieces, squares, and whose turn it is. Chessground remains responsible for pointer and touch interaction.

Feedback gives a next action for retry and uncertainty. Accepted and revealed positions show the original move, engine alternative, explanation, and a next-game reminder. Next position becomes Finish practice at the end. Completion distinguishes accepted from revealed answers and offers review, another set, updated games, and an external play link. Outcomes and accepted moves survive refresh. Saving/saved/unavailable labels follow actual browser-storage operations. No outcome is called mastery or rating gain.

## Appearance and interaction

The original token plan uses Segoe UI, a pale lavender page, white panels, dark blue text, and an indigo action color. The downloaded purple board and cburnett pieces come from pinned Lichess sources. The wordmark and layout are original. Familiar chess controls do not imply affiliation with Chess.com.

Desktop places patterns, board, and evidence in three columns. Practice uses a board and one action panel. Board size follows both available width and viewport height. On phones the board and evidence come first, followed by the pattern list. Long evidence and optional help can scroll inside a panel on desktop; expanded statistics and phone layouts may need page scrolling. Tables scroll within their container. Buttons have visible focus, labels use sentence case, and animation respects reduced-motion preferences. [SCREEN_LAYOUT.md](SCREEN_LAYOUT.md) records the space budget. Actual screenshots and browser checks are recorded in VALIDATION.md.

One compact Game style selector scopes the report, phase statistics, analysis queue, and practice pool. It also selects the style used for the next import. The saved-window scope and import notice are available under Change games or game count. An empty style filter offers All styles or a new import, rather than displaying another style's findings.

Stages are reflected in the URL and browser history. A skip link, semantic controls, position descriptions, keyboard move entry, visible focus, live status, and reduced motion support interaction. This is not a complete accessibility certification or an empirical usability study.
