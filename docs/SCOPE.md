# Scope

Second Move reads completed games, locates costly decisions, verifies a small candidate set with Stockfish, groups supported recurring patterns across games, and turns those positions into a short practice set.

The initial version supports one player per browser workspace and up to 20 games. Chess.com import reads up to three newest available archive months, selects completed standard rated rapid games, and keeps the 20 newest eligible games encountered. PGN uploads support other completed standard games, including setup positions, with an explicit color fallback. The maximum game length is 240 half-moves. The upload limit is 1 MB; each server analysis request accepts one PGN of at most 50,000 characters.

The supported patterns are leaving a piece to an unanswered capture, missing an unanswered capture, and a narrowly defined quiet rook move to a new open file. The last is a positional opportunity, not a broad explanation of strategic play. Stable costly decisions that match none of these rules remain visible as other costly decisions.

The report includes phase coverage and mean quick-search evaluation loss. It does not estimate a player's opening, middlegame, or endgame rating. Repeated patterns require examples from two distinct games. Practice uses at most five positions and checks submitted alternatives with fresh engine searches.

The application has no LLM dependency, paid API, custom model training, external exercise database, social features, or course content. Stockfish internally uses its own trained NNUE evaluation network; this project builds a deterministic evidence pipeline around that existing engine.

Saved games, analysis results, and attempts live in IndexedDB in the current browser. The Vercel server receives one game or practice position at a time. This version has no account login, synchronization, permanent server job queue, or persistent server database. Clearing browser data removes the saved workspace. Export creates a local JSON backup; automatic backup restore is outside this version.

Closing the browser interrupts the client queue. An unfinished request may continue briefly on the server, but no result is retained there for later retrieval. On returning, unfinished games restart. Previously completed results remain saved.

The project analyzes submitted completed records. Its endpoints are not designed as live-game assistance. It cannot independently prove that arbitrary submitted PGNs are historical or that a supplied Result header is truthful.
