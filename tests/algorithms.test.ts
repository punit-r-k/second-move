import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { TopK, Queue, variationTree, paths } from "../src/lib/structures";
import {
  phase,
  attackGraph,
  fromPgn,
  parseGame,
  replay,
  splitPgn,
} from "../src/lib/chess";
import { classify } from "../src/lib/concepts";
import { gradeScores, stablePair } from "../src/lib/analysis";
import { report } from "../src/lib/report";
import { SAMPLE_PGNS } from "../src/lib/samples";
import type { Analysis, Search } from "../src/lib/types";
const search = (cp: number | null, best = "a1a8", pv = [best]): Search => ({
  cp,
  mate: cp === null ? 1 : null,
  best,
  pv,
  depth: 12,
  nodes: 100,
  bound: false,
});
describe("CSCE 221 structures", () => {
  it("top-k matches a full sort across descending, ascending and repeated values", () => {
    for (const numbers of [
      [1, 7, 3, 9, 2, 9, 8],
      Array.from({ length: 100 }, (_, i) => i),
      Array.from({ length: 100 }, (_, i) => 100 - i),
    ]) {
      const heap = new TopK<number>(6, (x) => x);
      numbers.forEach((x) => heap.push(x));
      expect(heap.values()).toEqual(
        [...numbers].sort((a, b) => b - a).slice(0, 6),
      );
    }
  });
  it("queue preserves FIFO through compaction and empty transitions", () => {
    const q = new Queue<number>();
    for (let i = 0; i < 500; i++) q.enqueue(i);
    for (let i = 0; i < 450; i++) expect(q.dequeue()).toBe(i);
    q.enqueue(500);
    for (let i = 450; i <= 500; i++) expect(q.dequeue()).toBe(i);
    expect(q.dequeue()).toBeUndefined();
    expect(q.size).toBe(0);
  });
  it("prefix tree shares a root move and DFS returns both continuations", () => {
    const tree = variationTree([
      ["e2e4", "e7e5"],
      ["e2e4", "c7c5"],
    ]);
    expect(tree.children).toHaveLength(1);
    expect(paths(tree)).toHaveLength(2);
  });
});
describe("search uncertainty", () => {
  it("requires consistent root move, two meaningful losses and stable magnitude", () => {
    expect(
      stablePair(search(210), search(0), search(230), search(0))?.loss,
    ).toBe(210);
    expect(
      stablePair(search(210), search(0), search(230, "a1b1"), search(0)),
    ).toBeNull();
    expect(
      stablePair(search(110), search(0), search(220), search(0)),
    ).toBeNull();
    expect(
      stablePair(search(null), search(0), search(150), search(0)),
    ).toBeNull();
  });
  it("grades alternatives, boundary values, disagreement and contradictions", () => {
    expect(
      gradeScores(search(100), search(50), search(100), search(50)).verdict,
    ).toBe("accepted");
    expect(
      gradeScores(search(100), search(0), search(100), search(0)).verdict,
    ).toBe("retry");
    expect(
      gradeScores(search(100), search(25), search(100), search(25)).verdict,
    ).toBe("inconclusive");
    expect(
      gradeScores(search(100), search(140), search(100), search(140)).verdict,
    ).toBe("inconclusive");
  });
  it("treats score bounds as inconclusive", () => {
    expect(
      stablePair(
        { ...search(200), bound: true },
        search(0),
        search(200),
        search(0),
      ),
    ).toBeNull();
  });
  it("withholds a search that stopped before its fixed node budget", () => {
    expect(
      stablePair(
        { ...search(200), budgetReached: false },
        search(0),
        search(200),
        search(0),
      ),
    ).toBeNull();
  });
});
describe("conservative chess concepts", () => {
  it("finds an unanswered capture after a quiet mistake", () => {
    const { initialFen } = parseGame(SAMPLE_PGNS[0]);
    expect(
      classify(
        initialFen,
        "h2h3",
        search(500, "a1a8", ["a1a8"]),
        search(-500, "h2h3", ["h2h3", "a8a1"]),
      ).concept,
    ).toBe("allowed_unanswered_capture");
  });
  it("does not call a recapturable piece free", () => {
    const fen = "3r2k1/5ppp/8/8/3r4/2B5/3R1PPP/6K1 w - - 0 1";
    expect(
      classify(
        fen,
        "h2h3",
        search(100, "c3d4", ["c3d4"]),
        search(0, "h2h3", ["h2h3"]),
      ).concept,
    ).toBe("unclassified");
  });
  it("labels only quiet new open-file rook opportunities", () => {
    const fen = "6k1/pp3ppp/8/8/8/8/PP3PPP/R4RK1 w - - 0 1";
    expect(
      classify(
        fen,
        "h2h3",
        search(200, "a1d1", ["a1d1", "a7a6", "h2h3", "h7h6"]),
        search(0, "h2h3", ["h2h3", "a7a6", "a2a3", "h7h6"]),
      ).concept,
    ).toBe("missed_open_file_rook_move");
    expect(
      classify(
        fen,
        "h2h3",
        search(200, "a1d1", ["a1d1"]),
        search(0, "h2h3", ["h2h3"]),
      ).concept,
    ).toBe("unclassified");
  });
  it("attack graph counts friendly defense separately from enemy attacks", () => {
    const g = attackGraph(new Chess("6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1"));
    expect(
      g.edges.get("a1")?.some((e) => e.to === "d1" && e.kind === "defense"),
    ).toBe(true);
  });
  it("replays Black moves without changing player point of view", () => {
    expect(replay(new Chess().fen(), ["e2e4"]).turn()).toBe("b");
    expect(
      fromPgn(
        '[Event "x"]\n[White "A"]\n[Black "B"]\n[Result "0-1"]\n\n1. e4 e5 0-1',
        "b",
      ).player,
    ).toBe("b");
  });
  it("separates material-poor games from opening move counts", () => {
    expect(phase(new Chess(), 0)).toBe("opening");
    expect(phase(new Chess(), 20)).toBe("middlegame");
    expect(phase(new Chess("6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"), 0)).toBe(
      "endgame",
    );
  });
  it("parses multiple PGNs and rejects too many plies", () => {
    expect(splitPgn(SAMPLE_PGNS.join("\n\n"))).toHaveLength(2);
    for (const pgn of SAMPLE_PGNS) expect(parseGame(pgn).moves).toHaveLength(4);
  });
});
describe("recurrence is across games", () => {
  const finding = (gameId: string, loss: number) => ({
    id: gameId + loss,
    gameId,
    loss,
    concept: "allowed_unanswered_capture",
  });
  it("caps influence per game and never mistakes duplicates for recurrence", () => {
    const single = [
      { findings: [finding("a", 900), finding("a", 200)] },
    ] as unknown as Analysis[];
    expect(report(single)[0]).toMatchObject({
      games: 1,
      recurring: false,
      priority: 300,
    });
    const multiple = [
      ...single,
      { findings: [finding("b", 150)] },
    ] as unknown as Analysis[];
    expect(report(multiple)[0]).toMatchObject({
      games: 2,
      recurring: true,
      priority: 450,
    });
  });
});
