# Frontend design

The main screen is an analysis desk. The board is the anchor. A list of patterns sits beside it, and a panel explains the selected decision. There is no course catalog, chatbot, or marketing landing page.

## Analysis

The header names the project, the player, and how many selected games have finished. A **Recent games** number input defaults to 50, accepts 1–100, and remembers the selection. Lowering it immediately narrows the report; loading public games refreshes the latest window or retrieves missing older games. Import and practice remain easy to reach. Empty state offers public-game import, PGN upload, or two clearly labeled constructed samples. Sample games are actually sent through Stockfish; displayed results are never fabricated.

Pattern rows show a plain-language name, separate-game count, example count, and whether the pattern has repeated. Selecting an example resets the board to before the mistake. Two controls switch between the player's move and the engine alternative. First, Back, Next, Last, and move buttons step through each continuation. The side panel shows the two moves, the supported explanation, the evaluation loss, and expandable verification details.

The phase table appears below the board. It shows decision counts, finite comparisons, mean quick-search loss, and losses of at least 1.00 display units. Coverage explains omitted comparisons and phase rules. It does not call these 'technique ratings.'

## Import

Users enter a public Chess.com username or choose a PGN file. A color selector handles PGNs where the entered name does not match either player. Public import searches the latest completed standard games across time controls, continuing into older archives as needed. It shows the number found while paging. The interface explains the adjustable 1–100 game window, 240-half-move, and 1 MB limits. It also explains that saved data stays in this browser while submitted games go to the app server for engine analysis. Refreshing replaces the report window and reuses matching saved analyses.

One workspace belongs to one player. Switching players requires clearing it. Clearing uses an inline confirmation explaining what will be removed and reminding the user to export first. Import is disabled while games run. Errors name the failing game and let the user retry failed games without rerunning completed ones.

## Practice

The player sees the position before their original move and chooses a legal move. Dragging, clicking a piece and destination, and an ordinary legal-move selector are supported. A promotion asks which piece to use. The selector gives keyboard users a complete path without dragging.

Feedback distinguishes accepted, retry, and inconclusive results. Hint and reveal are explicit actions. Revealing is not recorded as success. Accepted/revealed state and the practice index survive refresh. Up to five supported examples form a set. There are no streaks, mastery claims, or automatic difficulty estimates.

## Appearance and interaction

The original token plan uses Segoe UI, a pale lavender page, white panels, dark blue text, and an indigo action color. The downloaded purple board and cburnett pieces come from pinned Lichess sources. The wordmark and layout are original. Familiar chess controls do not imply affiliation with Chess.com.

Desktop places patterns, board, and evidence in three columns. At medium widths the evidence moves below the board. On phones the board and evidence come first, followed by the pattern list. Tables can scroll within their container. Buttons have visible focus, labels use sentence case, and animation respects reduced-motion preferences. Status and errors use live-region roles. Actual screenshots and browser checks are recorded in VALIDATION.md.

The board itself is visual; its legal-move selector is the accessible input alternative. This is not a full screen-reader chess-position narration system, and the project does not claim a complete accessibility certification.
