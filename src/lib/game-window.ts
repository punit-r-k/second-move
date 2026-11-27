import type { GameInput } from "./types";
import type { Task } from "./storage";

export const DEFAULT_GAME_LIMIT = 50;
export const MAX_GAME_LIMIT = 100;

export function normalizeGameLimit(value: unknown): number {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_GAME_LIMIT
    ? value
    : DEFAULT_GAME_LIMIT;
}

export function gameTimestamp(game: GameInput): number {
  if (typeof game.endedAt === "number" && Number.isFinite(game.endedAt))
    return game.endedAt;
  const parsed = Date.parse(game.date.replaceAll(".", "-") + "T00:00:00Z");
  return Number.isNaN(parsed) ? 0 : parsed / 1000;
}

/** A stable sort preserves supplied order when timestamps are absent or tied. */
export function recentItems<T>(
  items: readonly T[],
  game: (item: T) => GameInput,
  limit: number,
): T[] {
  return [...items]
    .sort((a, b) => gameTimestamp(game(b)) - gameTimestamp(game(a)))
    .slice(0, limit);
}

/** A refreshed window replaces older membership, while matching results keep their engine work. */
export function reconcileTasks(
  existing: Task[],
  incoming: GameInput[],
  limit: number,
): Task[] {
  const key = (g: GameInput) => JSON.stringify([g.pgn, g.player]);
  const saved = new Map(existing.map((t) => [key(t.input), t]));
  const unique = new Map<string, GameInput>();
  for (const game of incoming)
    if (!unique.has(key(game))) unique.set(key(game), game);
  return recentItems([...unique.values()], (g) => g, limit).map((game) => {
    const previous = saved.get(key(game));
    if (previous?.result)
      return {
        ...previous,
        input: { ...game, id: previous.input.id },
        status: "done" as const,
        error: undefined,
      };
    return {
      input: { ...game, id: previous?.input.id ?? crypto.randomUUID() },
      status: "pending" as const,
    };
  });
}
