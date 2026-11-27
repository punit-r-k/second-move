# Run and host

## Local

Use Node.js 22 or newer on x64 Windows/Linux or supported macOS. Git is optional for running the downloaded source.

```sh
npm ci
npm run setup:engine
npm run dev
```

Open http://localhost:3000. The engine installer downloads only the pinned official Stockfish release and verifies its SHA-256 before extracting it. The engine folder is ignored by Git. The first download is about 82 MB. Installed binary size and hash are in `engines/manifest.json`.

```sh
npm test
npm run typecheck
npm run build
npm run start
```

Browser checks need Chromium installed by Playwright:

```sh
npx playwright install chromium
npm run test:e2e
```

The browser suite starts a production server when needed. Set TEST_BASE_URL to run checks against an existing deployment; full analysis checks will consume real engine compute there. Do not run the complete suite repeatedly against a public site without reason.

## Vercel

Deploy as a Next.js project, Node 24.x, with the repository root as the project root. Standard install: `npm ci`; build: `npm run build`. No environment secrets or external database are required. During Linux builds the engine installer selects the Linux x86-64 universal archive and sets executable permission. Next.js outputFileTracingIncludes bundles the engine and manifest with analyze, grade, and health routes.

The analysis function declares maxDuration=60; grading declares 30. Stockfish processes have an independent 55-second lifetime. Typical requested search budgets are much shorter, but actual hosted latency must be measured. Function package size must fit the user's plan. The pinned native engine is the main asset; binaries and dependencies must be checked in deployment output if the platform rejects the bundle.

Use the authenticated Vercel connector or an authenticated Vercel CLI in the user's account. A temporary claimable deployment does not fulfill the requested account ownership. Keep `.vercel` and environment files out of Git. The repo does not need a Vercel token checked into source.

After deployment: load `/`, request `/api/health`, analyze one constructed sample through `/api/analyze`, and grade its preferred move through `/api/grade`. A health manifest alone does not prove the native executable can run. Inspect build/runtime logs if execution fails.

The repeatable smoke command is `node scripts/smoke.mjs https://your-deployment.vercel.app`. It records statuses, synthetic-game counts, grading verdict, and scoped import counts in `docs/research/deployment-smoke.json`; it does not save real player PGNs. It also makes one bounded public archive request sequence for the test account hikaru. The current import defaults to 50 completed standard games across time controls; follow nextBefore when returned to continue older history. Historical validation records may describe the earlier rapid-only selection.

## Persistence and privacy

The app stores its workspace only in the current browser's IndexedDB. There is no server result database. Browser closure can lose the current request result, so the next load restarts unfinished tasks. Clear-browser-data actions delete results and attempts. Export produces a local JSON file with PGNs, analysis, and attempts; treat it as personal game data. Backup export exists; automatic restore is not implemented in this version.

The code does not intentionally log PGNs. Public usernames are sent to Chess.com; submitted PGNs/positions are sent to the app's hosting server. Hosting-provider request metadata and configured logs are separate from application persistence.

## Failure guide

| Symptom | Action |
| --- | --- |
| Engine missing | Run npm run setup:engine or inspect build logs for a checksum/download failure |
| Checksum mismatch | Stop; verify upstream release metadata before changing a pinned digest |
| Timeout / busy | Retry that failed game; keep completed results |
| No public games | Check username and selection scope; upload completed PGNs |
| No findings | Inspect coverage. The short screen, six-candidate cap, finite-score filter, and narrow rules can withhold real mistakes |
| Practice inconclusive | Compare the lines or try another move; no failure is counted as success |
| Storage failure | Export what is currently in memory; browser privacy settings or storage limits may prevent persistence |
| Hosted process fails | Check architecture, executable permission, bundled binary, package size, and runtime logs; do not silently substitute fake results |

## Scaling beyond this version

Before substantial public use, add authenticated ownership, a persistent database, a durable job worker, shared rate limits, and explicit compute budgeting. The current warm-instance counter is not global. Larger histories need resumable server jobs and normalized evidence references. New positional labels need labeled evaluation cases and expert review, not only more engine depth.
