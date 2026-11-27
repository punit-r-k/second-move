import { createHash } from "node:crypto";
import { Chess } from "chess.js";
import { attackGraph, parseGame, phase, play, replay, uci } from "./chess";
import { classify } from "./concepts";
import { withEngine } from "./engine";
import { TopK, variationTree } from "./structures";
import type {
  Analysis,
  GameInput,
  Search,
  Phase,
  PhaseStats,
  Evidence,
} from "./types";
import { BUDGETS } from "./budgets";
const finite = (s: Search): s is Search & { cp: number } =>
  s.cp !== null && !s.bound && s.budgetReached !== false;
export function stablePair(a: Search, b: Search, c: Search, d: Search) {
  if (![a, b, c, d].every(finite)) return null;
  const l1 = a.cp! - b.cp!,
    l2 = c.cp! - d.cp!;
  if (a.best !== c.best || l1 < 100 || l2 < 100 || Math.abs(l1 - l2) > 75)
    return null;
  return { loss: Math.min(l1, l2), losses: [l1, l2] as [number, number] };
}
export async function analyze(input: GameInput): Promise<Analysis> {
  const start = Date.now();
  const { moves, initialFen } = parseGame(input.pgn);
  const game = {
    ...input,
    id: createHash("sha256")
      .update(input.pgn + "|" + input.player)
      .digest("hex")
      .slice(0, 24),
  };
  return withEngine(async (engine) => {
    const empty = (): PhaseStats => ({
      decisions: 0,
      finiteComparisons: 0,
      screeningLossSum: 0,
      screeningLargeLosses: 0,
    });
    const phases: Record<Phase, PhaseStats> = {
      opening: empty(),
      middlegame: empty(),
      endgame: empty(),
    };
    const candidates = new TopK<{ index: number; loss: number }>(
      6,
      (c) => c.loss,
    );
    let screened = 0,
      mateSkipped = 0;
    let before = await engine.search(initialFen, [], BUDGETS.screen);
    const prefix: string[] = [];
    const board = new Chess(initialFen);
    for (let i = 0; i < moves.length; i++) {
      const own = board.turn() === input.player;
      const currentPhase = phase(board, i);
      const move = uci(moves[i]);
      prefix.push(move);
      play(board, move);
      // Terminal positions have no legal bestmove. Materialize a finite draw only for true draws.
      const after: Search = board.isGameOver()
        ? {
            cp: board.isCheckmate() ? null : 0,
            mate: board.isCheckmate() ? 0 : null,
            best: "0000",
            pv: [],
            depth: 0,
            nodes: 0,
            bound: false,
          }
        : await engine.search(initialFen, prefix, BUDGETS.screen);
      if (own) {
        screened++;
        const stats = phases[currentPhase];
        stats.decisions++;
        if (finite(before) && finite(after)) {
          const loss = Math.max(0, before.cp + after.cp);
          stats.finiteComparisons++;
          stats.screeningLossSum += loss;
          if (loss >= 100) stats.screeningLargeLosses++;
          if (loss >= 70) candidates.push({ index: i, loss });
        } else mateSkipped++;
      }
      before = after;
    }
    const findings: Evidence[] = [];
    let checked = 0,
      unstable = 0,
      unclassified = 0;
    const allMoves = moves.map(uci);
    for (const candidate of candidates.values()) {
      const history = allMoves.slice(0, candidate.index);
      const actual = allMoves[candidate.index];
      const position = replay(initialFen, history);
      const fen = position.fen();
      checked++;
      const a = await engine.search(initialFen, history, BUDGETS.verify);
      const b =
        a.best === actual
          ? a
          : await engine.search(initialFen, history, BUDGETS.verify, actual);
      const c = await engine.search(initialFen, history, BUDGETS.confirm);
      const d =
        c.best === actual
          ? c
          : await engine.search(initialFen, history, BUDGETS.confirm, actual);
      const verified = stablePair(a, b, c, d);
      if (!verified) {
        unstable++;
        continue;
      }
      const label = classify(fen, actual, c, d);
      if (label.concept === "unclassified") unclassified++;
      if (
        findings.some(
          (f) =>
            f.concept === label.concept &&
            Math.abs(f.ply - (candidate.index + 1)) <= 4,
        )
      )
        continue;
      // Materialize a prefix tree to deduplicate overlapping PVs, checked by tests and available in exports through the two leaf paths.
      const tree = variationTree([c.pv.slice(0, 8), d.pv.slice(0, 8)]);
      if (!tree.children.length) {
        unstable++;
        continue;
      }
      findings.push({
        id: game.id + ":" + (candidate.index + 1),
        gameId: game.id,
        ply: candidate.index + 1,
        fen,
        initialFen,
        prefix: history,
        played: actual,
        playedSan: moves[candidate.index].san,
        best: c.best,
        bestSan: play(new Chess(fen), c.best).san,
        ...verified,
        ...label,
        bestLine: c.pv.slice(0, 8),
        playedLine: d.pv.slice(0, 8),
        variations: tree,
        depths: [a.depth, b.depth, c.depth, d.depth],
        nodes: [a.nodes, b.nodes, c.nodes, d.nodes],
        phase: phase(position, candidate.index),
        graph: attackGraph(position).summary,
      });
    }
    return {
      version: 1,
      game,
      engine: engine.name,
      elapsedMs: Date.now() - start,
      plies: moves.length,
      screened,
      checked,
      unstable,
      mateSkipped,
      unclassified,
      findings: findings.sort((a, b) => a.ply - b.ply),
      phases,
    };
  });
}
export function gradeScores(a: Search, b: Search, c: Search, d: Search) {
  if (![a, b, c, d].every(finite))
    return { verdict: "inconclusive" as const, loss: null };
  const losses = [a.cp! - b.cp!, c.cp! - d.cp!];
  const loss = Math.max(0, losses[1]);
  if (
    a.best !== c.best ||
    Math.abs(losses[0] - losses[1]) > 75 ||
    Math.min(...losses) < -25
  )
    return { verdict: "inconclusive" as const, loss };
  if (losses.every((l) => l <= 50))
    return { verdict: "accepted" as const, loss };
  if (losses.every((l) => l >= 100)) return { verdict: "retry" as const, loss };
  return { verdict: "inconclusive" as const, loss };
}
export async function grade(
  initialFen: string,
  prefix: string[],
  move: string,
) {
  const board = replay(initialFen, prefix);
  if (board.isGameOver()) throw new Error("The position has already ended.");
  play(board, move);
  return withEngine(async (e) => {
    const a = await e.search(initialFen, prefix, BUDGETS.verify),
      b =
        a.best === move
          ? a
          : await e.search(initialFen, prefix, BUDGETS.verify, move),
      c = await e.search(initialFen, prefix, BUDGETS.confirm),
      d =
        c.best === move
          ? c
          : await e.search(initialFen, prefix, BUDGETS.confirm, move);
    return { ...gradeScores(a, b, c, d), best: c.best, line: c.pv.slice(0, 8) };
  });
}
