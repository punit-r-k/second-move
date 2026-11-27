# Reuse, artwork, and skill audit

Repository popularity was checked through GitHub's public API on 2026-11-27. Every repository selected for chess behavior, artwork, or skill guidance exceeded the requested 1,000-star threshold. Stars establish popularity, not security or suitability. [repositories.json](research/repositories.json) records exact counts, observation times, revisions, and intended uses.

| Upstream | Stars observed | Reused element | Terms |
| --- | ---: | --- | --- |
| [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish) | 17,514 | Unmodified official Stockfish 19 executable, UCI protocol and search | GPL-3.0; exact source release linked below |
| [jhlywa/chess.js](https://github.com/jhlywa/chess.js) | 4,467 | PGN parsing, legal moves, SAN, attack queries, replay | BSD-2-Clause |
| [lichess-org/chessground](https://github.com/lichess-org/chessground) | 1,391 | Board, click/drag movement, animation | GPL-3.0-or-later; maintained @lichess-org/chessground npm scope |
| [lichess-org/lila](https://github.com/lichess-org/lila) | 19,035 | cburnett pieces and purple board artwork only | Per-asset exceptions below; no Lichess logos |
| [github/awesome-copilot](https://github.com/github/awesome-copilot) | 41,633 | README-writing instructions | MIT repository; reviewed pinned instruction file |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 35,032 | React/Next.js guidance | React skill declares MIT |

Package versions and registry integrity hashes are in package-lock.json. The observed master revision for Chessground records the research snapshot; it is not a claim that master is exactly the installed npm package's source revision. Runtime dependency resolution is pinned by the lockfile.

## Engine

The official [sf_19 source tree](https://github.com/official-stockfish/Stockfish/tree/edb0d9db6731067ec50ce619ff372b463bc4dd5d), [release binaries](https://github.com/official-stockfish/Stockfish/releases/tag/sf_19), and [license](https://github.com/official-stockfish/Stockfish/blob/sf_19/Copying.txt) provide provenance. The project does not modify Stockfish or redistribute a binary through Git. The build installer downloads the matching release and verifies pinned archive SHA-256 digests. Its local manifest records the selected binary hash. No engine archive is extracted before digest verification.

## Artwork

The [artwork manifest](research/artwork-manifest.json) contains every downloaded asset's source URL, author, license, size, SHA-256, and checks applied. All artwork came from Lila revision `3e2f075403046f1b5a1ec315d7769b56ecd03058`.

- `public/pieces/*.svg`: Colin M. L. Burnett's cburnett pieces, GPL-2.0-or-later. This project uses the compatible later-version option within its AGPL application.
- `public/board/purple.png`: Lila authors and pirouetti, AGPL-3.0-or-later.
- Original product wordmark and layout: Second Move project, AGPL-3.0-or-later.

The upstream [COPYING notice](research/LILA-COPYING.md) is preserved, along with the full AGPL text. SVGs were checked for scripts, event handlers, foreign objects, resource references, entities, and executable embeds. The board PNG signature, size, and dimensions were checked. Files are served as static images, not injected as untrusted HTML. These checks do not guarantee the absence of every possible vulnerability; they establish reviewed origin and a small static asset surface. No Chess.com logo, proprietary piece set, sound, board image, or branding was copied.

## Skills installed

The existing OpenAI skill-installer helper installed two skills into the user's Codex skills directory. It was used at the user's request. The source files were inspected before installation and read again locally before use.

| Skill | Pinned revision | Audit / application |
| --- | --- | --- |
| [GitHub create-readme](https://github.com/github/awesome-copilot/blob/93fc8b9ee3ef56b9b5e7261e6ce92d314cb2c1cf/skills/create-readme/SKILL.md) | 93fc8b9ee3ef56b9b5e7261e6ce92d314cb2c1cf | Markdown-only instructions. Requested reviewing the project, concise GFM layout, and examples. Used structure, quick start, screenshot and document links. User's no-emoji instruction takes precedence. |
| [Vercel React best practices](https://github.com/vercel-labs/agent-skills/blob/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/react-best-practices/SKILL.md) | 5a37a6329fbad3666c3207392a6a7c0110e92efb | Reviewed instruction/rule files. Used dynamic browser-only board loading, versioned storage with error handling, bounded serialization and derived report data. No skill-supplied executable was run. |

The skills are instruction sources, not runtime dependencies and not a reason to grant application privileges. No credential, repository secret, or personal data is included in their audit. The existing local frontend-design skill informed the token plan and screenshot review. The existing find-skills workflow was used to check source reputation and the skills.sh directory before selection.

## Other development tools

Next.js/React supply application routing and rendering; Zod supplies request schemas; Vitest supplies algorithm tests; Playwright supplies browser testing; Prettier formats source. Registry install scripts were disabled during initial dependency installation. Playwright's official browser installer was invoked explicitly for testing. The lockfile allows dependency audit and repeatable package resolution. No code from random chess download sites was executed.

## Original work

The top-k implementation, queue, evidence pipeline, ordered concept rules, recurrence ranking, phase report, practice decisions, application UI, and backend paper were created for this repository. Existing libraries supply legal chess mechanics, engine evaluation, and board rendering. The project does not claim to have implemented Stockfish, trained NNUE, invented chess tactics, or discovered an exclusive product category.
