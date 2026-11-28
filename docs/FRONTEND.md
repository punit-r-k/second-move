# Frontend design

The workflow is **Add games → Review → Practice**. New visitors start with a username form; returning players restore their saved stage. The board appears when there is a real decision to review. There is no course catalog or chatbot. [UX_REDESIGN.md](UX_REDESIGN.md) records the design and next-action rules.

## Analysis

The header names the project, the player, and how many selected games have finished. A **Recent games** number input defaults to 50, accepts 1–100, and remembers the selection. Lowering it immediately narrows the report; loading public games refreshes the latest window or retrieves missing older games. Import and practice remain easy to reach. Empty state offers public-game import, PGN upload, or two clearly labeled constructed samples. Sample games are actually sent through Stockfish; displayed results are never fabricated.

The report recommends one supported focus and a next-game reminder. Pattern rows identify positions by opponent, move, date, and color; choosing one focuses and scrolls to the board. Your move and Better choice display actual moves. Reset, Previous, Next move, and individual move buttons follow a continuation. The turn label follows the displayed position. Piece, reply, and square explanations come from legal saved evidence. Engine gaps and depths are disclosed separately.

The phase overview shows decisions checked, review positions, and View an example actions. Finite comparisons, mean quick-search gaps, and large-gap counts remain under What these checks cover. These are not technique ratings.

## Import

Users enter a public Chess.com username or choose a PGN file. A color selector handles PGNs where the entered name does not match either player. Public import searches the latest completed standard games across time controls, continuing into older archives as needed. It shows the number found while paging. The interface explains the adjustable 1–100 game window, 240-half-move, and 1 MB limits. It also explains that saved data stays in this browser while submitted games go to the app server for engine analysis. Refreshing replaces the report window and reuses matching saved analyses.

One workspace belongs to one player. Switching players requires clearing it. Clearing uses an inline confirmation explaining what will be removed and reminding the user to export first. Import is disabled while games run. Errors name the failing game and let the user retry failed games without rerunning completed ones.

## Practice

Analyze my games starts import and analysis in sequence. A public import with no eligible games keeps the existing report and suggests a PGN. Mixed PGN uploads skip unsupported or unfinished records with a count and reason; supported records still proceed. Sample mode offers Analyze my own games without requiring the user to discover data-management controls. Personal saved data retains export and clear confirmation.

Pointer input and the legal-move selector both preview a choice. Check my move submits it; Choose a different move resets it. Promotions present focused piece-choice buttons. A hint helps without revealing the answer. Show answer and explanation is explicit. The board has a screen-reader description of pieces, squares, and whose turn it is.

Feedback gives a next action for retry and uncertainty. Accepted and revealed positions show the original move, engine alternative, explanation, and a next-game reminder. Next position becomes Finish practice at the end. Completion distinguishes accepted from revealed answers and offers review, another set, updated games, and an external play link. Outcomes and accepted moves survive refresh. Saving/saved/unavailable labels follow actual browser-storage operations. No outcome is called mastery or rating gain.

## Appearance and interaction

The original token plan uses Segoe UI, a pale lavender page, white panels, dark blue text, and an indigo action color. The downloaded purple board and cburnett pieces come from pinned Lichess sources. The wordmark and layout are original. Familiar chess controls do not imply affiliation with Chess.com.

Desktop places patterns, board, and evidence in three columns. At medium widths the evidence moves below the board. On phones the board and evidence come first, followed by the pattern list. Tables can scroll within their container. Buttons have visible focus, labels use sentence case, and animation respects reduced-motion preferences. Status and errors use live-region roles. Actual screenshots and browser checks are recorded in VALIDATION.md.

Stages are reflected in the URL and browser history. A skip link, semantic controls, position descriptions, keyboard move entry, visible focus, live status, and reduced motion support interaction. This is not a complete accessibility certification or an empirical usability study.
