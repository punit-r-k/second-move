import { Chess } from "chess.js";
import { play } from "./chess";
import type { Evidence, GameInput } from "./types";
import type { report } from "./report";
export type Pattern = ReturnType<typeof report>[number];
export type Stage = "import" | "analysis" | "practice";
export type SaveStatus = "saving" | "saved" | "unavailable";
export function recommendedPattern(groups: Pattern[]) {
  return (
    groups.find((g) => g.recurring && g.concept !== "unclassified") ??
    groups.find((g) => g.concept !== "unclassified") ??
    groups[0]
  );
}
export function findingExplanation(f: Evidence) {
  const names: Record<string, string> = {
    p: "pawn",
    n: "knight",
    b: "bishop",
    r: "rook",
    q: "queen",
    k: "king",
  };
  try {
    const board = new Chess(f.fen);
    if (f.concept === "allowed_unanswered_capture" && f.playedLine[1]) {
      play(board, f.played);
      const reply = play(board, f.playedLine[1]);
      return `After your ${f.playedSan}, the engine replies ${reply.san} and takes your ${names[reply.captured ?? ""] ?? "piece"}. You cannot immediately capture that piece back on ${reply.to}. Compare the better choice to see how the position changes.`;
    }
    if (f.concept === "missed_unanswered_capture") {
      const move = play(board, f.best);
      return `${f.bestSan} takes an opponent’s ${names[move.captured ?? ""] ?? "piece"}. They have no immediate legal capture back on ${move.to}. Both engine checks preferred this opportunity to your move.`;
    }
    if (f.concept === "missed_open_file_rook_move")
      return "The engine prefers putting a rook on a file with no pawns. Compare both continuations and notice the rook’s new choices. This is a plan worth reviewing, rather than a complete explanation of the position.";
  } catch {
    /* Older saved evidence can still use its original explanation. */
  }
  return f.concept === "unclassified"
    ? `The engine prefers ${f.bestSan}, but the supported pattern checks do not explain why. Compare the continuations before drawing a conclusion about this mistake.`
    : f.explanation;
}
export function gameDate(game?: GameInput) {
  if (!game) return "";
  const ms =
    game.endedAt !== undefined
      ? game.endedAt * 1000
      : Date.parse(game.date.replaceAll(".", "-") + "T00:00:00Z");
  return Number.isNaN(ms)
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(ms);
}
