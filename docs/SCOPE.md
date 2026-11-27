# Scope

Second Move reads completed games, locates costly decisions, verifies a small candidate set with Stockfish, groups supported recurring patterns across games, and turns those positions into a short practice set.

The current version supports one player per browser workspace and defaults to the most recent 50 eligible completed standard games. The **Recent games** control accepts any whole number from 1–100 and persists across refreshes. Public import includes all time controls and both rated and unrated play. It searches archive months newest first, sorting each month's records by finish time, until it reaches the selected count or exhausts available history. Each server request reads at most three archive months; a stable month cursor lets the browser continue further back without an overall three-month cutoff.

Refreshing replaces the report's game membership and reuses matching saved analysis. Lowering the count immediately restricts the report, statistics, and practice pool to the newest selected subset; increasing it uses saved games when available, and loading public games fetches any missing older games. PGN uploads accept up to 100 games and select the requested newest subset using recorded end/UTC timestamps; absent or tied timestamps retain file order. The maximum game length is 240 half-moves. Longer and unsupported records are skipped rather than silently treated as analyzed. The upload limit is 1 MB; each server analysis request accepts one PGN of at most 50,000 characters.

The supported patterns are leaving a piece to an unanswered capture, missing an unanswered capture, and a narrowly defined quiet rook move to a new open file. The last is a positional opportunity, not a broad explanation of strategic play. Stable costly decisions that match none of these rules remain visible as other costly decisions.

The report includes phase coverage and mean quick-search evaluation loss. It does not estimate a player's opening, middlegame, or endgame rating. Repeated patterns require examples from two distinct games. Practice uses at most five positions and checks submitted alternatives with fresh engine searches.

The application has no LLM dependency, paid API, custom model training, external exercise database, social features, or course content. Stockfish internally uses its own trained NNUE evaluation network; this project builds a deterministic evidence pipeline around that existing engine.

Saved games, analysis results, and attempts live in IndexedDB in the current browser. The Vercel server receives one game or practice position at a time. This version has no account login, synchronization, permanent server job queue, or persistent server database. Clearing browser data removes the saved workspace. Export creates a local JSON backup; automatic backup restore is outside this version.

Closing the browser interrupts the client queue. An unfinished request may continue briefly on the server, but no result is retained there for later retrieval. On returning, unfinished games restart. Previously completed results remain saved.

The project analyzes submitted completed records. Its endpoints are not designed as live-game assistance. It cannot independently prove that arbitrary submitted PGNs are historical or that a supplied Result header is truthful.
