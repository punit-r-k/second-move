export type Color = "w" | "b";
export type Concept =
  | "allowed_unanswered_capture"
  | "missed_unanswered_capture"
  | "missed_open_file_rook_move"
  | "unclassified";
export type Phase = "opening" | "middlegame" | "endgame";
export interface GameInput {
  timeClass?: string;
  timeControl?: string;
  endedAt?: number;
  id: string;
  pgn: string;
  player: Color;
  white: string;
  black: string;
  date: string;
  source: string;
}
export interface Search {
  budgetReached?: boolean;
  cp: number | null;
  mate: number | null;
  best: string;
  pv: string[];
  depth: number;
  nodes: number;
  bound: boolean;
}
export interface Evidence {
  id: string;
  gameId: string;
  ply: number;
  fen: string;
  initialFen: string;
  prefix: string[];
  played: string;
  playedSan: string;
  best: string;
  bestSan: string;
  loss: number;
  losses: [number, number];
  concept: Concept;
  explanation: string;
  bestLine: string[];
  playedLine: string[];
  variations: import("./structures").VariationNode;
  depths: number[];
  nodes: number[];
  phase: Phase;
  graph: { pieces: number; attacks: number; defenses: number };
}
export interface PhaseStats {
  decisions: number;
  finiteComparisons: number;
  screeningLossSum: number;
  screeningLargeLosses: number;
}
export interface Analysis {
  version: 1;
  game: GameInput;
  engine: string;
  elapsedMs: number;
  plies: number;
  screened: number;
  checked: number;
  unstable: number;
  mateSkipped: number;
  unclassified: number;
  findings: Evidence[];
  phases: Record<Phase, PhaseStats>;
}
export interface Attempt {
  id: string;
  findingId: string;
  move: string;
  at: string;
  verdict: "accepted" | "retry" | "inconclusive";
  loss: number | null;
}
export const CONCEPTS: Record<
  Concept,
  { title: string; kind: string; hint: string }
> = {
  allowed_unanswered_capture: {
    title: "Leaving a piece to be taken",
    kind: "Tactical",
    hint: "Before moving, check which of your pieces can be captured.",
  },
  missed_unanswered_capture: {
    title: "Missing a free piece",
    kind: "Tactical",
    hint: "Look at every capture, then check the opponent’s reply.",
  },
  missed_open_file_rook_move: {
    title: "Missing a rook opportunity",
    kind: "Positional",
    hint: "Look for a file with no pawns. Could a rook use it?",
  },
  unclassified: {
    title: "Other costly decisions",
    kind: "Needs review",
    hint: "Compare the two lines. The engine found a better move, but no supported pattern matched.",
  },
};
