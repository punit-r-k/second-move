import { expect, it } from "vitest";
import {
  findingExplanation,
  recommendedPattern,
  type Pattern,
} from "../src/lib/learning";
import type { Evidence } from "../src/lib/types";
import { fromPgn } from "../src/lib/chess";
it("rejects unfinished upload records before starting analysis", () => {
  expect(() =>
    fromPgn('[Event "unfinished"]\n[Result "*"]\n\n1. e4 e5 *', "player"),
  ).toThrow("completed games");
});
it("explains the actual captured piece and square without inventing a wider cause", () => {
  const f = {
    concept: "allowed_unanswered_capture",
    fen: "r5k1/5pp1/8/8/8/8/5PPP/R5K1 w - - 0 1",
    played: "h2h3",
    playedSan: "h3",
    playedLine: ["h2h3", "a8a1"],
    explanation: "fallback",
  } as Evidence;
  expect(findingExplanation(f)).toContain("Rxa1+ and takes your rook");
  expect(findingExplanation(f)).toContain("back on a1");
});
it("recommends supported recurring evidence ahead of unclassified or isolated decisions", () => {
  const groups = [
    { concept: "unclassified", recurring: false },
    { concept: "missed_open_file_rook_move", recurring: false },
    { concept: "allowed_unanswered_capture", recurring: true },
  ] as Pattern[];
  expect(recommendedPattern(groups)?.concept).toBe(
    "allowed_unanswered_capture",
  );
  expect(recommendedPattern(groups.slice(0, 2))?.concept).toBe(
    "missed_open_file_rook_move",
  );
  expect(recommendedPattern([])).toBeUndefined();
});
