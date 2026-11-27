import { Chess } from "chess.js";
import { play } from "./chess";
import type { Concept, Search } from "./types";
const valuable = (p: string | undefined) => !!p && "nbrq".includes(p);
function unanswered(board: Chess, move: string) {
  const captured = play(board, move);
  if (!valuable(captured.captured)) return false;
  return !board
    .moves({ verbose: true })
    .some((m) => m.to === captured.to && m.isCapture());
}
function quietLine(fen: string, line: string[]) {
  if (line.length < 4) return false;
  const board = new Chess(fen);
  for (const move of line.slice(0, 4)) {
    const m = play(board, move);
    if (m.isCapture() || m.promotion || board.isCheck()) return false;
  }
  return true;
}
function newOpenFile(fen: string, move: string) {
  const board = new Chess(fen);
  const m = play(board, move);
  if (
    m.piece !== "r" ||
    m.from[0] === m.to[0] ||
    m.isCapture() ||
    board.isCheck()
  )
    return false;
  const before = new Chess(fen);
  const file = m.to[0];
  const pieces = before
    .board()
    .flat()
    .filter((p) => p !== null);
  return (
    !pieces.some((p) => p.type === "p" && p.square[0] === file) &&
    !pieces.some(
      (p) => p.type === "r" && p.color === m.color && p.square[0] === file,
    )
  );
}
/** Ordered conservative rules; an engine improvement alone never proves a positional cause. */
export function classify(
  fen: string,
  actual: string,
  best: Search,
  played: Search,
): { concept: Concept; explanation: string } {
  const original = new Chess(fen);
  const actualBoard = new Chess(fen);
  const actualMove = play(actualBoard, actual);
  if (
    !actualMove.isCapture() &&
    !actualMove.promotion &&
    played.pv[0] === actual &&
    played.pv[1] &&
    unanswered(actualBoard, played.pv[1])
  )
    return {
      concept: "allowed_unanswered_capture",
      explanation:
        "After your move, the engine’s next reply captures a knight, bishop, rook, or queen. You have no immediate legal recapture on that square. Compare the continuation; compensation elsewhere is still possible.",
    };
  if (best.best !== actual && unanswered(new Chess(fen), best.best))
    return {
      concept: "missed_unanswered_capture",
      explanation:
        "The preferred move takes a knight, bishop, rook, or queen, and the opponent has no immediate legal recapture on that square. The engine also prefers this move at both verification budgets.",
    };
  if (
    !original.isCheck() &&
    !actualMove.isCapture() &&
    !actualMove.promotion &&
    newOpenFile(fen, best.best) &&
    !newOpenFile(fen, actual) &&
    quietLine(fen, best.pv) &&
    quietLine(fen, played.pv)
  )
    return {
      concept: "missed_open_file_rook_move",
      explanation:
        "The preferred quiet move puts a rook on a new file with no pawns. Both suggested continuations stay free of checks and captures for four half-moves. This is a rook-activity opportunity to review, not proof that the open file caused the entire score difference.",
    };
  return {
    concept: "unclassified",
    explanation:
      "The engine consistently prefers another move. The supported tactical and rook-activity rules do not explain this position, so no specific weakness is assigned.",
  };
}
