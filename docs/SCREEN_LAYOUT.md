# Screen space and controls

The board and the next useful action have priority. The desktop layout is checked at 1280×720 and 1440×900. Browser zoom, long expanded content, errors, active analysis progress, and smaller screens may require scrolling; the page is never forcibly clipped.

| Region | Space and purpose |
| --- | --- |
| Header | 60 px; project name and the three workflow destinations |
| Context | Compact title and player/count; review puts the style selector and settings on the same row |
| Review workspace | Pattern list on the left, height-aware square board in the center, explanation and one practice action on the right |
| Board controls | Two continuation choices, Previous/Next and one slider; no Reset or separate button for every ply |
| Practice workspace | Height-aware board on the left; chosen move, Undo when applicable, and Check on the right |
| Optional content | Phase statistics, engine details, additional examples, hints and typed move entry expand on demand |
| Footer | Small source/storage text; no action competing with practice |

The CSS uses 100dvh and available column width to constrain the square board, including its coordinate gutter. The review board track is capped at min(590 px, viewport height minus 366 px); practice is capped at min(640 px, viewport height minus 288 px). The 22 px coordinate gutter is included in the track width. Sample mode reserves an extra 64 px for its banner and spacing. This avoids a board that grows with a wide screen while ignoring a short viewport.

Long evidence, extra pattern examples, and expanded help can scroll inside their desktop panels. The normal practice state exposes Check immediately; accepted/revealed states expose Next position or Finish practice. On phones, the board and action panel stack, remain full-width, and use page scrolling. Neither overflow nor reduced motion interferes with Chessground's pointer geometry or touch handling.

The move dropdown is removed. A player can drag, click two squares, or expand Hint and other options and enter legal SAN/UCI with Enter. Game style uses one selector instead of five buttons. Selecting a saved style updates all analysis aggregates; Add games fetches the latest requested count of that style.

Screenshots and the executed checks are listed in [VALIDATION.md](VALIDATION.md). Every material choice is recorded in [DECISIONS.md](DECISIONS.md).
