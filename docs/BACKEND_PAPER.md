# Second Move: an evidence pipeline for personal chess analysis and targeted practice

Technical implementation paper. Version 1, 2026-11-27.

This document describes the accompanying implementation. It is a design and validation report, not a peer-reviewed study or a claim of measured coaching effectiveness. Stockfish supplies search and evaluation. The project's contribution is the bounded analysis pipeline, explicit uncertainty rules, recurrence aggregation, evidence representation, and practice grading around that engine.

## Abstract

A chess engine can identify a better move without explaining which recurring behavior a player should practice. Second Move converts completed games into a small set of inspectable findings. It first screens decisions using short Stockfish searches, selects a bounded candidate set with a priority queue, and re-evaluates the player's move against an unrestricted search from the same historical position. Findings survive only when two search budgets agree on the preferred move and show a sufficiently stable loss. Rule-based detectors then describe two tactical patterns and one narrow positional opportunity. A concept becomes recurring only after appearing in separate games. Practice returns the player to a recorded decision and accepts alternative moves that remain close to the engine's preference at both budgets. The implementation uses arrays, stacks, a FIFO queue, a binary heap, hash-based maps and sets, a variation prefix tree, and an attack/defense adjacency list. It runs bounded Node.js requests on Vercel and persists the single-user workspace in the browser.

## 1. Problem definition

Let a completed game contain positions $s_0, s_1, \ldots, s_n$ and legal moves $a_0, \ldots, a_{n-1}$. A player is interested in their own decisions, rather than every decision made by either side. The desired output is a list of positions worth reviewing, a supported description of the behavior visible in each position, and a small practice set drawn from repeated patterns.

There are three separate questions:

1. Did the chosen move lose engine evaluation relative to an available alternative?
2. Does a recognizable feature of that alternative or continuation support a useful description?
3. Has the same described pattern appeared in more than one game?

These questions need different evidence. A numerical evaluation difference addresses the first. A local chess rule can support a restricted answer to the second. A distinct-game count addresses the third. None alone establishes that the player has a particular cognitive weakness or that practice will cause a rating increase.

The system deliberately avoids training a classifier without labeled examples. It also avoids generating plausible strategic narratives from an LLM. Existing Stockfish search is much more useful for move quality, while inspectable rules make the supported explanation easy to audit. Stockfish itself uses NNUE, a trained neural-network evaluation; 'no custom ML' does not mean the engine contains no machine learning.

## 2. Architecture and execution model

```mermaid
flowchart LR
    A[Public Chess.com archives or PGN upload] --> B[Browser workspace]
    B --> C[FIFO game queue]
    C --> D[POST /api/analyze]
    D --> E[Validate and replay with chess.js]
    E --> F[Request-owned Stockfish process]
    F --> G[Screen and verify]
    G --> H[Rules and evidence]
    H --> I[IndexedDB results]
    I --> J[Distinct-game pattern report]
    J --> K[Practice position]
    K --> L[POST /api/grade]
    L --> F
```

The client sends one game per analysis request. A request owns one Stockfish process and terminates it on success, failure, or a 55-second lifetime limit. The Vercel analysis route declares a 60-second maximum duration. The browser processes games sequentially and commits each result to IndexedDB. This bounds lost work to an unfinished game if the tab closes.

This execution model is a deliberate adaptation of the earlier local Python/SQLite worker design. Vercel functions do not provide a permanent application worker or a durable local database across instances. A durable server queue and authenticated database would be preferable for many users or full historical archives. For a two-day single-user project, a bounded request plus browser persistence is a concrete deployable tradeoff. It has no synchronization or server recovery guarantee.

The browser record contains the input game, a task state, the result, and any failure message. States are pending, running, done, and failed. On page load, running tasks return to pending because the browser has no durable server job identifier to query. Failed tasks wait for an explicit retry. Completed results are not recomputed automatically.

## 3. Input integrity and position history

Chess.com import uses documented public archive endpoints. It needs a public username, not an account password or a write-capable account connection. The import request accepts a restricted username syntax, constructs the archive-list URL itself, and validates returned monthly URLs against the same player and host. The selected count defaults to 50 and can be any integer from 1–100. It includes completed standard games across time controls and rated/unrated play. Redirects are rejected. The application does not scrape undocumented pages.

Archives are visited newest first and records within each archive are sorted by finish timestamp. Each bounded request reads at most three archive months. When more history is needed, an exclusive YYYY/MM cursor identifies the next older page. The browser continues until it has the selected number of unique eligible games or history is exhausted; there is no overall three-month cutoff. The cursor is based on the last month read rather than an array offset, so a newly added archive month does not shift continuation membership. Unsupported records remain skipped and counted, so 'most recent' means the most recent eligible completed standard records, not inclusion of variants or games beyond the 240-ply limit.

The report applies the selected style and then the count window before concept aggregation, phase statistics, and practice selection. Refreshing replaces window membership, reusing engine results for identical PGN/player-color pairs rather than letting older imports accumulate. Reducing the count immediately narrows the report and practice pool. PGN uploads use recorded end/UTC timestamps; unknown or tied dates retain supplied order. For a fetched monthly archive of m records, ordering costs O(m log m); sorting at most 100 saved games costs O(w log w), with w ≤ 100. A Map/Set handles content deduplication and cached-result lookup.

The style filter is all, rapid, blitz, bullet, or other. It runs before the import count is filled, so selecting 50 rapid games searches older archives instead of filtering only the newest 50 mixed games. Chess.com's supplied time_class is authoritative. For PGNs with a simple clock b+i, the fallback estimate is T=b+40i seconds: T<180 is bullet, 180≤T<600 is blitz, and T≥600 is rapid. Daily, unknown, and multi-stage controls are conservatively Other. This is a filter classification, not an engine feature or a skill estimate. The thresholds follow [Chess.com's published rating categories](https://support.chess.com/en/articles/8705367-why-are-there-different-ratings-in-live-chess). A filter over an already saved mixed window is explicitly limited to those saved games; a fresh import is required to obtain the newest requested count within the chosen style. The optional importedStyle field records that distinction. Reused analysis retains current import metadata without changing the original evidence IDs.

PGN upload is an alternative input path. chess.js parses the game, generates the legal move history, and rejects illegal sequences. The analysis limit is 240 half-moves. PGNs with a nonstandard Variant header are rejected. Setup positions are allowed through a valid FEN header. A completed Result header is required by the analysis endpoint. A resignation can be a completed game without a checkmate position, so board terminality is not required at the end of the PGN.

For game content $p$ and player color $c$, the server derives a content identifier:

$$I(p,c)=\operatorname{prefix}_{24}(\operatorname{SHA256}(p\Vert \texttt{"|"}\Vert c)).$$

The 24-character hexadecimal prefix is a compact content key, not an authentication token. The browser separately gives queue tasks UUIDs and compares complete PGN text plus player color when avoiding repeated imports. This prevents a short client-side helper hash from being the sole deduplication criterion.

Each evidence record carries the initial FEN, the complete UCI move prefix before the decision, the current FEN, and the move's half-move index. Reconstructing the position by replay preserves history relevant to repetition. An isolated FEN would lose that history. The same initial position and prefix are sent to every comparison search at that decision.

## 4. Evaluation units and perspective

Stockfish reports finite centipawn evaluations or mate scores. A finite value is an engine evaluation unit. Dividing by 100 produces pawn-like display units, but it is not a measured probability of winning and is not exactly a count of physical pawns. Mate scores represent a different ordering and are not converted to large centipawn constants in this implementation.

Let $E_b(h)$ denote the finite Stockfish score after searching the position reached by history $h$ for budget $b$. The score is from the side-to-move perspective at the search root. The primary budget is a requested number of engine nodes: 3,000 for screening and 15,000 / 30,000 for verification. A 100 / 500 / 1,000 ms safety cap also applies respectively. Results that do not reach their node budget are ineligible. One-thread fixed-node work reduces sensitivity to machine speed; it does not promise cross-platform bitwise identity or equal search depth.

For a screening comparison, the root side to move changes after the move. If $h a$ is the history after move $a$, a quick approximate loss is therefore:

$$\widehat L(h,a)=\max(0, E_{3000}(h)+E_{3000}(h a)).$$

The plus sign is essential: the second score is from the opponent's perspective. For example, a player starts at +30 cp and leaves an opponent position evaluated at +170 cp. The approximate loss is $30+170=200$ cp. Conversely, +30 followed by -30 suggests no loss. The same formula works when the focal player is Black because it follows root mover perspective rather than hardcoding White-positive scores.

A finite terminal draw can be represented as zero. A checkmate or mate-valued search is excluded from finite comparisons. Scores marked lowerbound or upperbound are also excluded. A bound is useful to search but does not supply the exact scalar needed by this pipeline's thresholds.

## 5. Screening and bounded candidate selection

The engine searches the initial position and then each nonterminal position after a game move, at 3,000 nodes per position, with a 100 ms safety cap. Only decisions where the root player matches the selected player are included in that player's phase statistics and candidate selection.

When both adjacent scores are finite, the system computes $\widehat L$. A candidate needs at least 70 cp of screening loss. The six largest candidates are kept in a binary min-heap. The root is the weakest retained candidate. A new candidate replaces it only when stronger.

The heap invariant is:

> After considering the first $j$ eligible decisions, the heap contains up to six of the greatest screening losses among those decisions, and its root has the smallest retained loss.

The invariant holds initially for the empty heap. Inserting into a nonfull heap preserves the retained set and restores parent ordering by bubbling upward. Once full, discarding a value no larger than the root cannot discard a value needed among the six greatest. Replacing the root with a larger value preserves the set property and restores heap order by bubbling downward.

Selection is approximate in two ways. A short search can misestimate loss, and a game with more than six real errors loses some candidates. The candidate threshold and cap explicitly trade recall for predictable runtime. A result containing no findings is not a certificate of accurate play.

## 6. Same-position verification

Screening compares evaluations at different positions. Verification instead compares move choices from the same historical root. Let $U_b(h)$ be an unrestricted search, returning score $u_b$ and best move $m_b$. Let $R_b(h,a)$ restrict root moves to the player's actual move and return $r_b$. Both use the root mover's perspective, so:

$$L_b(h,a)=u_b-r_b.$$

The engine is configured with one thread and a 16 MB hash table. The ucinewgame command resets search state before each search. Each candidate uses 15,000-node and 30,000-node budgets. A candidate survives only if all four relevant scores are finite, unbounded, and reached their requested node count, and:

$$L_{15000}\ge100,\qquad L_{30000}\ge100,$$
$$m_{15000}=m_{30000},\qquad |L_{15000}-L_{30000}|\le75.$$

The displayed conservative loss is:

$$L_{\text{display}}=\min(L_{15000},L_{30000}).$$

Using the minimum avoids displaying the greater of two estimates. It is not a statistically valid lower confidence bound. The two searches are related, heuristic computations, not independent samples from a known measurement distribution.

When the unrestricted search already chooses the actual move, its result is reused as that move's score for the same budget. Its loss is then zero, as measured within that search. Running a separate restricted search of the identical best move could introduce an artificial difference due to different search effort. Reuse avoids that disagreement without inventing a score. This optimization is particularly useful in practice grading.

The UCI adapter uses a spawned process with argument arrays and no shell. It waits for uciok and readyok, supplies validated position strings, captures the latest scored info line, and resolves a search on bestmove. It records depth and node count. Timeouts, process exits, and failed pipe writes become request failures; process cleanup runs in a finally block. Commands cannot contain unchecked newlines or arbitrary move strings.

## 7. Pattern classification

Classification occurs only after numerical verification. The rules are evaluated in the following order, so a concrete tactical description takes precedence over a positional suggestion. Each rule describes observable evidence; it does not diagnose what the player was thinking.

### 7.1 Leaving a piece to an unanswered capture

The actual move must be quiet: no capture and no promotion. In the root-restricted preferred continuation, the opponent's immediate reply must capture a knight, bishop, rook, or queen. After applying that reply, legal move generation must find no capture back onto that same destination square.

This supports a statement about an unanswered capture. It does not claim that the piece was previously defended, that the move newly created the threat, or that compensation elsewhere is impossible. A loose piece might already have been in danger. The verified loss supplies evidence that the engine prefers another choice, while the rule describes a concrete event in the selected continuation.

### 7.2 Missing an unanswered capture

The preferred root move must capture an enemy knight, bishop, rook, or queen. After applying it, the opponent must have no immediate legal recapture on that square. The actual move differs from this preferred move.

The legal recapture check is essential. A geometric attack may exist but be unusable because the recapturing piece is pinned or the move exposes its king. Conversely, a defended target cannot be called unanswered merely because one chosen continuation avoids a recapture. The rule enumerates all legal immediate captures to that square.

The explanation still avoids 'wins a piece with certainty.' A sacrifice, an attack elsewhere, or a longer combination can matter. The engine's finite preference and two-budget agreement reduce some weak candidates; they do not prove every tactical consequence.

### 7.3 Missing a quiet rook move to a new open file

The initial position must not be check. The preferred move must move a rook to a different file, without capturing or giving check. The destination file must contain no pawns of either color before the move, and must contain no friendly rook already. The actual move must be quiet and must not itself meet the new-open-file rook rule.

The first four half-moves of both preferred continuations must exist and contain no check, capture, or promotion. This filter helps avoid labeling an immediate tactical sequence as a quiet positional example.

The inference is deliberately narrow: 'The engine prefers a quiet rook move onto a new open file.' It is not 'You lost because your rooks were inactive.' A quiet-looking move can have deeper tactical justifications, and a four-ply filter cannot exclude them. This distinction is central to honest positional feedback.

### 7.4 Unclassified decisions

A stable costly decision can fail every rule. It remains visible as an unclassified finding with its two continuations and score evidence. This is a useful outcome, not a classification failure to hide. These positions are excluded from the generated practice set because the current product promises targeted practice around supported patterns.

## 8. Graph and variation representations

For a finding position, the system builds a directed adjacency list on occupied squares. A directed edge from piece square $x$ to occupied square $y$ records that the piece at $x$ geometrically attacks $y$. If the pieces have the same color it is a defense edge; otherwise it is an attack edge. The exported summary records piece, attack, and defense counts.

Pinned pieces may have geometric edges. The graph is not used to decide legal recaptures, static exchange evaluation, or strategic causality. Its role is to preserve a useful structural descriptor and make piece relationships inspectable. The implementation enumerates piece pairs and asks chess.js for attackers. With at most 32 pieces and a fixed 64-square board, this is intentionally straightforward.

Two stored principal variations, each truncated to eight half-moves, also produce a prefix tree. Common initial moves share nodes; divergences create separate branches. The tree is retained in the evidence export. The UI presents the two linear continuations because that is simpler for comparing one's own move with an alternative. A depth-first stack helper can recover leaf paths for tests or future consumers. The tree is not used as an independent search engine.

## 9. Repetition, aggregation, and ranking

Within a game, a retained finding suppresses another of the same concept within four half-moves. Candidates are processed from greater screening loss to smaller, so suppression tends to keep a more severe representative. Findings are sorted back into chronological order for review afterward. A long consequence of one blunder therefore has less chance to dominate the report with nearby duplicate examples.

For concept $c$, let $G_c$ be the distinct game IDs with retained evidence of $c$. A supported concept is recurring exactly when $|G_c|\ge2$. Unclassified decisions never become a named recurring weakness regardless of count.

Each game's contribution is capped:

$$P(c)=\sum_{g\in G_c}\min\left(300,\max_{f\in F(c,g)}L_{\text{display}}(f)\right).$$

Here $F(c,g)$ is the set of examples of concept $c$ in game $g$. The maximum chooses one representative severity per game, and the 300 cp cap keeps one extreme score from dominating every other game. Recurring supported concepts sort before nonrecurring examples; priority breaks ordering within those groups.

This ranking is a study heuristic. It is not a probability, a formal estimate of expected rating gain, or an estimate of how frequently a player fails when that opportunity exists. A proper failure rate would require an opportunity denominator for each concept, which this first version does not compute.

## 10. Phase statistics

The phase function first totals non-pawn material across both sides using knight=3, bishop=3, rook=5, queen=9, king=0. Material at most 13 defines endgame. Otherwise half-move indices below 20 define opening; remaining positions define middlegame. Endgame takes precedence, so a setup position with little material is not called an opening merely because its move counter is low.

For phase $q$, let $D_q$ contain the selected player's decisions with finite screening comparisons. The displayed mean loss is:

$$\overline L_q=\frac{\sum_{i\in D_q}\widehat L_i}{|D_q|}.$$

The table also shows all own decisions assigned to that phase, the eligible finite-comparison denominator, and the count whose screening loss is at least 100 cp. Empty denominators display 'No data.' Mate, bounded-score, and incomplete-budget omissions are counted separately in coverage.

These numbers use quick screening, not deep verification of every move. They describe this sample, search budget, and phase heuristic. They cannot support a phase Elo, opening repertoire quality score, or an endgame-technique rating. Opponent strength, time pressure, position difficulty, and game selection all confound such interpretations.

## 11. Targeted practice and uncertainty

The practice set takes up to five supported findings in report order. A fresh move is checked from the recorded initial position plus move prefix. The server validates legality itself; it does not trust a browser-supplied evaluation or proposed solution.

Let $L_1$ and $L_2$ be the candidate move's losses at the two budgets. The verdict is inconclusive if any score is non-finite or bounded, the two unrestricted best moves differ, the losses differ by more than 75 cp, or either loss is below -25 cp. A materially negative loss is evidence of search inconsistency because a restricted move should not truly outperform the best unrestricted move at equal ideal search strength.

Otherwise:

- Accepted: both losses are at most 50 cp.
- Retry: both losses are at least 100 cp.
- Inconclusive: every other case, including the gap between thresholds or disagreement across the boundary.

The thresholds create an abstention interval and permit more than one good move. A move is not rejected just because its string differs from the stored best move. The UI says 'the engine checks consider this move close,' not that the move is objectively perfect.

An attempt ID combines finding ID and UCI move. Repeating the same move reuses its recorded result instead of adding another independent success. Accepted or revealed positions can advance. Reveal state and practice index persist. This version does not estimate mastery, schedule spaced repetition, or claim that a single correct attempt demonstrates learning.

## 12. Data structures and complexity

Texas A&M's official CSCE 221 description includes abstract data types, stacks, queues, lists, hashing, graphs, and algorithmic complexity; its official qualifying-exam syllabus also lists heaps, priority queues, trees, and traversals. The project applies those structures where they fit, rather than adding unused red-black trees or shortest-path algorithms.

| Structure | Application | Complexity / limit |
| --- | --- | --- |
| Array | Legal move history, game list, results | Indexed access O(1); bounded at 240 plies / 100 saved games, default report window 50 |
| Stack | Move replay/undo in chess.js; explicit DFS helper over variation tree | Push/pop O(1); tree traversal O(V+E) excluding path-copy output size |
| FIFO queue | Serial client game requests | Amortized O(1) enqueue/dequeue through a head index and occasional compaction |
| Binary min-heap | Six greatest screening candidates | O(n log k) selection, O(k) retained memory |
| Map / Set | Import deduplication, concept groups, distinct games | Expected efficient key lookup; JavaScript does not promise a particular hash-table implementation |
| Prefix tree | Shared principal-variation prefixes in evidence | Bounded by 16 stored PV half-moves per finding; child scan is bounded by two branches here |
| Adjacency list | Occupied-piece attack and defense relations | O(V+E) storage; at most 32 occupied vertices and 992 directed inter-piece edges |

Let $n\le240$ be game plies and $k\le6$ verification candidates. The requested node work is bounded approximately by:

$$N_{\text{search}}\approx(n+1)\cdot3000 + k\cdot2(15000+30000).$$

At the maximum values this is about 1,263,000 requested nodes. UCI may overshoot a node threshold slightly before checking its stop condition, so this is an engineering work budget rather than an exact instruction count. The sum of individual safety time caps is approximately $(n+1)100+k\cdot2(500+1000)$ ms, or 42.1 seconds at these maxima. Initialization, search resets, process scheduling, parsing, serialization, and network time add overhead. Reusing a best-move result can reduce searches. A 55-second engine lifetime supplies a separate operational ceiling, so a very slow game can fail and be retried rather than produce a partial result silently.

Bookkeeping outside the engine is small. Heap selection is O(n log k). Saved findings are bounded by k before deduplication. Prefix arrays copied for each finding use O(kn) space in the worst case, intentionally acceptable at these caps. A larger historical system should normalize game prefixes and store ply references rather than repeating them in each record.

## 13. Validation and limits of evidence

Tests compare heap output with full sorting, exercise queue compaction, check shared variation prefixes, distinguish geometric defense from legal recapture, test phase boundaries and player perspective, and verify abstention thresholds. Integration tests execute the downloaded Stockfish binary, check a root restriction, analyze constructed games, and grade candidate moves. Browser checks cover the complete sample analysis loop, persistence after reload, practice grading, responsive layout, and rejected malformed requests. Actual run results belong in [VALIDATION.md](VALIDATION.md).

The constructed examples demonstrate plumbing and selected invariants. They do not measure classifier precision on natural play, identify all false positives, or establish learning benefit. In particular, an early test fixture accidentally created a mating best move. The correct fix was to change the fixture and preserve mate abstention, rather than translating mate into an arbitrary large cp number.

A stronger empirical study would sample completed games across rating and time-control bands, ask independent strong players to label the supported patterns, evaluate precision and recall separately for each rule, measure candidate-selection recall against a deeper engine baseline, and repeat searches across hardware and budgets. That study is outside this two-day implementation. No numerical accuracy rate is asserted without it.

## 14. Operational security and reproducibility

Official Stockfish release archives are downloaded from the upstream repository and checked against pinned release SHA-256 digests before extraction. The setup script rejects archive paths containing traversal segments or absolute Unix paths, selects the executable, records its hash, and marks it executable on Unix. Artifacts and browser SVGs have separate provenance manifests. Piece SVG checks reject active tags, event attributes, resource references, and entity declarations. The PNG is checked for its signature, dimensions, and size. These checks improve provenance and reduce active-content exposure; they are not a universal malware guarantee.

Requests have byte limits and strict schemas. The server rejects mismatched browser origins, invalid moves, illegal histories, and noncompleted analysis inputs. Engine commands use validated values, and no shell interpolates PGNs or usernames. The application adds frame, content-type, referrer, and feature-permission headers. Application code does not intentionally log submitted PGNs or practice histories. Hosting infrastructure may retain request metadata under its own configuration.

The warm-instance rate map and active-process counter are best-effort local guards. Vercel can create multiple function instances, so neither is a global quota. A deliberately abusive public caller can also forge completed-game headers or call a grading endpoint directly. Significant public deployment needs authenticated access and a shared quota or hosting firewall policy. The current demonstration does not claim to solve those problems.

Reproducing exact engine scores across platforms is not guaranteed. The initial time-budget implementation produced differing sample verdicts under changing scheduler load; fixed-node budgets and per-search state resets replaced it. If a safety time cap stops a search before its nodes finish, the comparison abstains. Reproducibility means the code, dependency lockfile, engine release and hashes, node budgets and time caps, PGN inputs, and recorded evidence are available. A later run can legitimately abstain where an earlier run completed its work.

## 15. References

1. Texas A&M, [CSCE 221 official qualifying-exam syllabus](https://engineering.tamu.edu/electrical/academics/degrees/graduate/phd-qualifying-exams/csce221.html) and [undergraduate catalog](https://catalog.tamu.edu/undergraduate/engineering/computer-science/). These support the course-topic mapping, not an assertion that this project is course-approved.
2. Stockfish developers, [Stockfish source and sf_19 release](https://github.com/official-stockfish/Stockfish/tree/sf_19), [UCI protocol and commands](https://github.com/official-stockfish/Stockfish/wiki/UCI-Protocol-and-Stockfish-Commands). Engine behavior and protocol configuration.
3. chess.js maintainers, [chess.js](https://github.com/jhlywa/chess.js). Legal move generation, PGN handling, board replay, attack queries.
4. Lichess, [Chessground](https://github.com/lichess-org/chessground), [Lila artwork licensing](https://github.com/lichess-org/lila/blob/3e2f075403046f1b5a1ec315d7769b56ecd03058/COPYING.md). Board behavior and artwork provenance.
5. Chess.com, [Published Data API](https://www.chess.com/news/view/published-data-api), [PubAPI use and independent branding guidance](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it). Public read-only access and identity constraints.
6. Vercel, [Function limitations](https://vercel.com/docs/functions/limitations), [maximum duration configuration](https://vercel.com/docs/functions/configuring-functions/duration), [project configuration](https://vercel.com/docs/project-configuration). Hosting bounds and traced assets.

The numerical thresholds, three classifiers, aggregation heuristic, phase heuristic, and system design are project choices documented here. They are not claimed to come from those references.
