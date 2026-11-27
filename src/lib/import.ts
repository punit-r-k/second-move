import { fromPgn, parseGame } from "./chess";
import type { GameInput } from "./types";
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
export async function importGames(username: string) {
  const name = username.toLowerCase();
  const listing = await get(
    "https://api.chess.com/pub/player/" + name + "/games/archives",
  );
  if (!Array.isArray(listing.archives))
    throw new Error("Chess.com returned an invalid archive list.");
  const archives = (listing.archives as unknown[])
    .filter(
      (a): a is string =>
        typeof a === "string" &&
        a.startsWith("https://api.chess.com/pub/player/" + name + "/games/") &&
        /\/\d{4}\/\d{2}$/.test(a),
    )
    .sort()
    .reverse()
    .slice(0, 3);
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
  for (const archive of archives) {
    if (games.length >= 20) break;
    const month = await get(archive);
    monthsRead++;
    if (!Array.isArray(month.games))
      throw new Error("Chess.com returned an invalid monthly archive.");
    const recent = month.games.sort(
      (a: { end_time?: number }, b: { end_time?: number }) =>
        (b.end_time ?? 0) - (a.end_time ?? 0),
    );
    for (const g of recent) {
      if (games.length >= 20) break;
      if (g.rules !== "chess" || g.time_class !== "rapid" || g.rated !== true) {
        skip("Outside standard rated rapid");
        continue;
      }
      if (typeof g.pgn !== "string") {
        skip("Missing PGN");
        continue;
      }
      if (seen.has(g.pgn)) {
        duplicates++;
        continue;
      }
      try {
        const { headers } = parseGame(g.pgn);
        if (!headers.Result || headers.Result === "*") {
          skip("Game is not marked complete");
          continue;
        }
        const white = String(g.white?.username ?? "").toLowerCase(),
          black = String(g.black?.username ?? "").toLowerCase();
        if (white !== name && black !== name) {
          skip("Player did not match");
          continue;
        }
        seen.add(g.pgn);
        games.push({
          ...fromPgn(g.pgn, name),
          player: black === name ? "b" : "w",
          source:
            typeof g.url === "string" ? g.url : "Chess.com public archive",
        });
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
    notice:
      "Up to 20 completed standard rated rapid games from the three newest available archive months. Chess.com may cache public data.",
  };
}
