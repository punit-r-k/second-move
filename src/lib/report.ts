import type { Analysis, Concept, Evidence, Phase } from "./types";
import { CONCEPTS } from "./types";
export function report(analyses: Analysis[]) {
  const grouped = new Map<Concept, Evidence[]>();
  for (const a of analyses)
    for (const f of a.findings) {
      const list = grouped.get(f.concept) ?? [];
      list.push(f);
      grouped.set(f.concept, list);
    }
  return [...grouped]
    .map(([concept, examples]) => {
      const perGame = new Map<string, number>();
      for (const f of examples)
        perGame.set(
          f.gameId,
          Math.max(perGame.get(f.gameId) ?? 0, Math.min(300, f.loss)),
        );
      return {
        concept,
        ...CONCEPTS[concept],
        examples: examples.sort((a, b) => b.loss - a.loss),
        games: perGame.size,
        recurring: perGame.size >= 2 && concept !== "unclassified",
        priority: [...perGame.values()].reduce((a, b) => a + b, 0),
      };
    })
    .sort(
      (a, b) =>
        Number(b.recurring) - Number(a.recurring) || b.priority - a.priority,
    );
}
export function phaseReport(analyses: Analysis[]) {
  return (["opening", "middlegame", "endgame"] as Phase[]).map((key) => {
    const stats = analyses.reduce(
      (sum, a) => {
        const s = a.phases[key];
        return {
          decisions: sum.decisions + s.decisions,
          finiteComparisons: sum.finiteComparisons + s.finiteComparisons,
          screeningLossSum: sum.screeningLossSum + s.screeningLossSum,
          screeningLargeLosses:
            sum.screeningLargeLosses + s.screeningLargeLosses,
        };
      },
      {
        decisions: 0,
        finiteComparisons: 0,
        screeningLossSum: 0,
        screeningLargeLosses: 0,
      },
    );
    return {
      phase: key,
      ...stats,
      mean: stats.finiteComparisons
        ? Math.round(stats.screeningLossSum / stats.finiteComparisons)
        : null,
    };
  });
}
