import { fromPgn, parseGame } from "./chess";
import type { GameInput } from "./types";
import { DEFAULT_GAME_LIMIT, MAX_GAME_LIMIT } from "./game-window";
import {
  gameStyle,
  providerStyle,
  STYLE_LABELS,
  type StyleFilter,
} from "./game-style";
const MONTHS_PER_REQUEST = 3;
async function get(url: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Second-Move/0.1 (https://github.com/punit-r-k/second-move)",
    },
    signal: AbortSignal.timeout(12000),
    redirect: "error",
    cache: "no-store",
  });
  if (response.status === 404)
    throw new Error("That public Chess.com profile was not found.");
  if (response.status === 429)
    throw new Error(
      "Chess.com is limiting requests. Try again later or upload a PGN.",
    );
  if (!response.ok)
    throw new Error(
      "Chess.com could not provide these games. Try a PGN upload.",
    );
  const text = await response.text();
  if (text.length > 8_000_000)
    throw new Error("This archive is too large. Upload selected games as PGN.");
  return JSON.parse(text);
}
export async function importGames(
  username: string,
  limit = DEFAULT_GAME_LIMIT,
  before?: string,
  style: StyleFilter = "all",
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_GAME_LIMIT)
    throw new Error(`Choose between 1 and ${MAX_GAME_LIMIT} games.`);
  const name = username.toLowerCase();
  const listing = await get(
    "https://api.chess.com/pub/player/" + name + "/games/archives",
  );
  if (!Array.isArray(listing.archives))
    throw new Error("Chess.com returned an invalid archive list.");
  const archives = [
    ...new Set(
      (listing.archives as unknown[]).filter(
        (a): a is string =>
          typeof a === "string" &&
          a.startsWith(
            "https://api.chess.com/pub/player/" + name + "/games/",
          ) &&
          /\/\d{4}\/(0[1-9]|1[0-2])$/.test(a) &&
          (!before || a.slice(-7) < before),
      ),
    ),
  ]
    .sort()
    .reverse();
  const games: GameInput[] = [];
  let skipped = 0,
    duplicates = 0;
  const seen = new Set<string>();
  const reasons: Record<string, number> = {};
  const skip = (reason: string) => {
    skipped++;
    reasons[reason] = (reasons[reason] ?? 0) + 1;
  };
  let monthsRead = 0;
  for (const archive of archives.slice(0, MONTHS_PER_REQUEST)) {
    if (games.length >= limit) break;
    const month = await get(archive);
    monthsRead++;
    if (!Array.isArray(month.games))
      throw new Error("Chess.com returned an invalid monthly archive.");
    const recent = month.games.sort(
      (a: { end_time?: number }, b: { end_time?: number }) =>
        (b.end_time ?? 0) - (a.end_time ?? 0),
    );
    for (const g of recent) {
      if (games.length >= limit) break;
      if (g.rules !== "chess") {
        skip("Outside standard chess");
        continue;
      }
      if (
        style !== "all" &&
        typeof g.time_class === "string" &&
        providerStyle(g.time_class) !== style
      ) {
        skip("Different game style");
        continue;
      }
      if (typeof g.pgn !== "string") {
        skip("Missing PGN");
        continue;
      }
      if (
        typeof g.end_time !== "number" ||
        !Number.isFinite(g.end_time) ||
        g.end_time < 0
      ) {
        skip("Missing finish time");
        continue;
      }
      if (seen.has(g.pgn)) {
        duplicates++;
        continue;
      }
      try {
        const { headers } = parseGame(g.pgn);
        if (!["1-0", "0-1", "1/2-1/2"].includes(headers.Result)) {
          skip("Game is not marked complete");
          continue;
        }
        const white = String(g.white?.username ?? "").toLowerCase(),
          black = String(g.black?.username ?? "").toLowerCase();
        if (white !== name && black !== name) {
          skip("Player did not match");
          continue;
        }
        const input: GameInput = {
          ...fromPgn(g.pgn, name),
          ...(typeof g.time_class === "string"
            ? { timeClass: g.time_class.slice(0, 30) }
            : {}),
          ...(typeof g.time_control === "string"
            ? { timeControl: g.time_control.slice(0, 100) }
            : {}),
          player: black === name ? "b" : "w",
          ...(typeof g.end_time === "number" &&
          Number.isFinite(g.end_time) &&
          g.end_time >= 0
            ? { endedAt: g.end_time }
            : {}),
          source:
            typeof g.url === "string" ? g.url : "Chess.com public archive",
        };
        if (style !== "all" && gameStyle(input) !== style) {
          skip("Different game style");
          continue;
        }
        seen.add(g.pgn);
        games.push(input);
      } catch (error) {
        skip(error instanceof Error ? error.message : "Invalid game");
      }
    }
  }
  return {
    games,
    skipped,
    duplicates,
    reasons,
    monthsRead,
    nextBefore:
      games.length < limit && monthsRead < archives.length
        ? archives[monthsRead - 1].slice(-7)
        : null,
    requestedLimit: limit,
    style,
    notice: `Most recent ${limit} eligible completed standard games: ${STYLE_LABELS[style]}. Continue with nextBefore when supplied. Chess.com may cache public data.`,
  };
}
