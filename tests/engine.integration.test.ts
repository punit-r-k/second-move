import { BUDGETS } from "../src/lib/budgets";
import { it, expect } from "vitest";
import { withEngine, parseInfo } from "../src/lib/engine";
import { analyze, grade } from "../src/lib/analysis";
import { fromPgn } from "../src/lib/chess";
import { SAMPLE_PGNS } from "../src/lib/samples";
it("parses negative scores, mates and bound flags", () => {
  expect(
    parseInfo("info depth 12 score cp -123 nodes 1234 pv e2e4 e7e5"),
  ).toMatchObject({ cp: -123, mate: null, depth: 12, bound: false });
  expect(
    parseInfo("info depth 10 score mate -3 lowerbound pv a1a8"),
  ).toMatchObject({ cp: null, mate: -3, bound: true });
});
it("executes official Stockfish and honors a restricted root move", async () => {
  await withEngine(async (engine) => {
    const a = await engine.search(
      "r5k1/5pp1/8/8/8/8/5PPP/R5K1 w - - 0 1",
      [],
      BUDGETS.verify,
    );
    const b = await engine.search(
      "r5k1/5pp1/8/8/8/8/5PPP/R5K1 w - - 0 1",
      [],
      BUDGETS.verify,
      "h2h3",
    );
    expect(a.best).toBe("a1a8");
    expect(b.best).toBe("h2h3");
    expect(a.cp!).toBeGreaterThan(b.cp! + 100);
  });
});
it("keeps Black root scores in the mover perspective", async () => {
  await withEngine(async (engine) => {
    const fen = "r5k1/5ppp/8/8/8/8/5PP1/R5K1 b - - 0 1";
    const best = await engine.search(fen, [], BUDGETS.verify);
    const actual = await engine.search(fen, [], BUDGETS.verify, "h7h6");
    expect(best.best).toBe("a8a1");
    expect(best.cp!).toBeGreaterThan(actual.cp! + 100);
  });
});
it("analyzes a constructed game and grades an alternative from the same position", async () => {
  const result = await analyze(fromPgn(SAMPLE_PGNS[0], "SamplePlayer"));
  expect(result.screened).toBe(2);
  expect(
    result.findings.some((f) => f.concept === "allowed_unanswered_capture"),
  ).toBe(true);
  const f = result.findings[0];
  const accepted = await grade(f.initialFen, f.prefix, f.best);
  expect(accepted.verdict).toBe("accepted");
  const wrong = await grade(f.initialFen, f.prefix, f.played);
  expect(wrong.verdict).toBe("retry");
});
