import { readFile, writeFile } from "node:fs/promises";
import { Chess } from "chess.js";
const base = process.argv[2];
if (!base)
  throw new Error(
    "Usage: node scripts/smoke.mjs https://your-deployment.vercel.app",
  );
const record = { base, at: new Date().toISOString(), checks: [] };
async function request(route, data) {
  const start = Date.now();
  const response = await fetch(
    base + route,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: base },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(65000),
        }
      : { signal: AbortSignal.timeout(15000) },
  );
  const text = await response.text();
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    value = text.slice(0, 100);
  }
  const result = {
    route,
    status: response.status,
    elapsedMs: Date.now() - start,
  };
  record.checks.push(result);
  if (!response.ok) throw new Error(route + ": " + JSON.stringify(value));
  return { value, result };
}
try {
  await request("/");
  const health = await request("/api/health");
  health.result.engine = health.value.engine;
  const source = await readFile("src/lib/samples.ts", "utf8");
  const pgn = source.match(/`(\[Event[\s\S]*?)`/)?.[1];
  if (!pgn) throw new Error("Sample PGN not found.");
  const board = new Chess();
  board.loadPgn(pgn);
  const game = {
    id: "smoke",
    pgn,
    player: "w",
    white: "SamplePlayer",
    black: "SampleOpponentA",
    date: "2026.01.01",
    source: "Constructed deployment smoke test",
  };
  const analysis = await request("/api/analyze", game);
  Object.assign(analysis.result, {
    engine: analysis.value.engine,
    screened: analysis.value.screened,
    checked: analysis.value.checked,
    findings: analysis.value.findings.length,
    engineElapsedMs: analysis.value.elapsedMs,
  });
  const finding = analysis.value.findings.find(
    (f) => f.concept === "allowed_unanswered_capture",
  );
  if (!finding)
    throw new Error(
      "No supported finding returned for the sample: " +
        JSON.stringify({
          unstable: analysis.value.unstable,
          checked: analysis.value.checked,
          screened: analysis.value.screened,
          mateSkipped: analysis.value.mateSkipped,
        }),
    );
  const grade = await request("/api/grade", {
    initialFen: finding.initialFen,
    prefix: finding.prefix,
    move: finding.best,
  });
  grade.result.verdict = grade.value.verdict;
  if (grade.value.verdict !== "accepted")
    throw new Error("Preferred move was not accepted: " + grade.value.verdict);
  const imported = await request("/api/import", { username: "hikaru" });
  Object.assign(imported.result, {
    publicTestAccount: "hikaru",
    games: imported.value.games.length,
    skipped: imported.value.skipped,
    monthsRead: imported.value.monthsRead,
  });
  record.passed = true;
} catch (error) {
  record.passed = false;
  record.error = error.message;
  process.exitCode = 1;
}
await writeFile(
  "docs/research/deployment-smoke.json",
  JSON.stringify(record, null, 2),
);
console.log(JSON.stringify(record, null, 2));
