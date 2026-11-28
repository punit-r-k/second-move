import { Chess, DEFAULT_POSITION, type Move, type Square } from "chess.js";
import type { Color, GameInput, Phase } from "./types";
import { MAX_GAME_LIMIT } from "./game-window";
export const uci = (m: Move) => m.from + m.to + (m.promotion ?? "");
export function play(board: Chess, move: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))
    throw new Error("Invalid move notation.");
  return board.move({
    from: move.slice(0, 2),
    to: move.slice(2, 4),
    promotion: move[4],
  });
}
export function replay(initialFen: string, prefix: string[]) {
  const board = new Chess(initialFen);
  for (const move of prefix) play(board, move);
  return board;
}
export function parseGame(pgn: string) {
  const game = new Chess();
  game.loadPgn(pgn, { strict: false });
  const headers = game.getHeaders();
  if (headers.Variant && !["Standard", "Chess"].includes(headers.Variant))
    throw new Error("Only standard chess is supported.");
  const moves = game.history({ verbose: true });
  if (!moves.length) throw new Error("The game has no moves.");
  if (moves.length > 240)
    throw new Error("This game exceeds the 240 half-move analysis limit.");
  return { moves, headers, initialFen: headers.FEN ?? DEFAULT_POSITION };
}
export function splitPgn(text: string): string[] {
  if (text.length > 1_000_000)
    throw new Error("Choose a PGN smaller than 1 MB.");
  const games = text
    .trim()
    .split(/\r?\n\s*\r?\n(?=\[Event\s)/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (games.length > MAX_GAME_LIMIT)
    throw new Error(`Upload at most ${MAX_GAME_LIMIT} games at a time.`);
  return games;
}
/** Stable non-secret content ID for browser deduplication; server uses SHA-256 instead. */
export function localId(text: string) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++)
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return (a >>> 0).toString(16);
}
export function fromPgn(
  pgn: string,
  username: string,
  fallback: Color = "w",
): GameInput {
  const { headers } = parseGame(pgn);
  if (!["1-0", "0-1", "1/2-1/2"].includes(headers.Result))
    throw new Error("Choose completed games with a valid Result header.");
  const endedDate = headers.EndDate ?? headers.UTCDate ?? headers.Date;
  const endedTime =
    headers.EndTime ?? headers.UTCTime ?? headers.Time ?? "00:00:00";
  const endedMs = endedDate
    ? Date.parse(endedDate.replaceAll(".", "-") + "T" + endedTime + "Z")
    : NaN;
  const white = headers.White ?? "White",
    black = headers.Black ?? "Black";
  const name = username.trim().toLowerCase();
  const player =
    name && black.toLowerCase() === name
      ? "b"
      : name && white.toLowerCase() === name
        ? "w"
        : fallback;
  return {
    ...(Number.isFinite(endedMs) && endedMs >= 0
      ? { endedAt: endedMs / 1000 }
      : {}),
    ...(headers.TimeControl
      ? { timeControl: headers.TimeControl.slice(0, 100) }
      : {}),
    id: localId(pgn + "|" + player),
    pgn,
    player,
    white,
    black,
    date: headers.UTCDate ?? headers.Date ?? "",
    source: "PGN upload",
  };
}
export function phase(board: Chess, ply: number): Phase {
  let material = 0;
  for (const row of board.board())
    for (const p of row)
      if (p) material += { p: 0, n: 3, b: 3, r: 5, q: 9, k: 0 }[p.type];
  if (material <= 13) return "endgame";
  return ply < 20 ? "opening" : "middlegame";
}
/** Geometric attack graph; pinned pieces still attack geometrically. Not a legal-capture oracle. */
export function attackGraph(board: Chess) {
  const pieces = board
    .board()
    .flat()
    .filter((p) => p !== null);
  const edges = new Map<Square, { to: Square; kind: "attack" | "defense" }[]>();
  let attacks = 0,
    defenses = 0;
  for (const p of pieces) {
    const adjacent: { to: Square; kind: "attack" | "defense" }[] = [];
    for (const target of pieces) {
      if (target.square === p.square) continue;
      if (board.attackers(target.square, p.color).includes(p.square)) {
        const kind = p.color === target.color ? "defense" : "attack";
        adjacent.push({ to: target.square, kind });
        if (kind === "attack") attacks++;
        else defenses++;
      }
    }
    edges.set(p.square, adjacent);
  }
  return { edges, summary: { pieces: pieces.length, attacks, defenses } };
}
export function sanLine(fen: string, line: string[]) {
  const board = new Chess(fen);
  const out: string[] = [];
  for (const move of line) {
    try {
      out.push(play(board, move).san);
    } catch {
      break;
    }
  }
  return out;
}
