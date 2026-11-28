import { afterEach, describe, expect, it, vi } from "vitest";
import { importGames } from "../src/lib/import";
import { fromPgn, splitPgn } from "../src/lib/chess";
import {
  normalizeGameLimit,
  recentItems,
  reconcileTasks,
} from "../src/lib/game-window";
import type { Task } from "../src/lib/storage";
import type { Analysis } from "../src/lib/types";
import {
  clockStyle,
  gameStyle,
  matchesStyle,
  normalizeStyle,
  styleLabel,
} from "../src/lib/game-style";

const base = "https://api.chess.com/pub/player/tester/games/";
function pgn(id: number, date = "2026.11.27", time = "12:00:00") {
  return `[Event "Game ${id}"]\n[White "Tester"]\n[Black "Opponent"]\n[UTCDate "${date}"]\n[UTCTime "${time}"]\n[Result "1-0"]\n\n1. e4 e5 1-0`;
}
function game(id: number) {
  return {
    rules: "chess",
    time_class: id % 2 ? "blitz" : "bullet",
    rated: id % 2 === 0,
    pgn: pgn(id),
    end_time: id,
    white: { username: "Tester" },
    black: { username: "Opponent" },
    url: "https://www.chess.com/game/live/" + id,
  };
}
function upstream(months: Record<string, unknown[]>) {
  const fetcher = vi.fn(async (url: string) => {
    if (url === base + "archives")
      return Response.json({
        archives: Object.keys(months).map((month) => base + month),
      });
    const month = url.slice(base.length);
    if (!(month in months)) throw new Error("Unexpected upstream URL: " + url);
    return Response.json({ games: months[month] });
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
afterEach(() => vi.unstubAllGlobals());
describe("most recent adjustable public-game window", () => {
  it("fills a style-specific window from older archives rather than filtering the newest mixed window", async () => {
    upstream({
      "2026/10": [{ ...game(1), time_class: "rapid", time_control: "600" }],
      "2026/11": [
        game(4),
        game(5),
        { ...game(3), time_class: "rapid", time_control: "600" },
      ],
    });
    const result = await importGames("tester", 2, undefined, "rapid");
    expect(result.games.map((g) => g.endedAt)).toEqual([3, 1]);
    expect(result.games.every((g) => gameStyle(g) === "rapid")).toBe(true);
    expect(result.games[0].timeControl).toBe("600");
    expect(result.style).toBe("rapid");
  });
  it("includes daily and unknown controls in Other, while using the provider class first", async () => {
    upstream({
      "2026/11": [
        { ...game(1), time_class: "daily", time_control: "1/86400" },
        { ...game(2), time_class: "rapid", time_control: "60" },
        { ...game(3), time_class: undefined, time_control: "?" },
      ],
    });
    const result = await importGames("tester", 3, undefined, "other");
    expect(result.games.map((g) => g.endedAt)).toEqual([3, 1]);
    expect(styleLabel(result.games[1])).toBe("Other · Daily");
  });
  it("defaults to exactly 50 newest games, including rated and unrated fast time controls", async () => {
    upstream({ "2026/11": Array.from({ length: 70 }, (_, i) => game(i)) });
    const data = await importGames("TESTER");
    expect(data.games).toHaveLength(50);
    expect(data.games.map((g) => g.endedAt)).toEqual(
      Array.from({ length: 50 }, (_, i) => 69 - i),
    );
    expect(data.nextBefore).toBeNull();
  });
  it("obeys a custom count and stops before older months once enough games exist", async () => {
    const fetcher = upstream({
      "2026/10": [game(1)],
      "2026/11": [game(4), game(7), game(5)],
    });
    const data = await importGames("tester", 2);
    expect(data.games.map((g) => g.endedAt)).toEqual([7, 5]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("returns a stable cursor and continues beyond three archive months", async () => {
    const fetcher = upstream({
      "2026/08": [game(1)],
      "2026/09": [game(2)],
      "2026/10": [game(3)],
      "2026/11": [game(4)],
    });
    const first = await importGames("tester", 4);
    expect(first.games).toHaveLength(3);
    expect(first.nextBefore).toBe("2026/09");
    const second = await importGames("tester", 1, first.nextBefore!);
    expect(second.games[0].endedAt).toBe(1);
    expect(second.nextBefore).toBeNull();
    expect(
      fetcher.mock.calls.filter(([url]) => url === base + "2026/11"),
    ).toHaveLength(1);
  });
  it("skips variants, incomplete records and duplicates while filling the count", async () => {
    const source = game(10);
    upstream({
      "2026/11": [
        { ...game(15), rules: "chess960" },
        { ...game(14), pgn: pgn(14).replaceAll("1-0", "*") },
        source,
        source,
        game(9),
      ],
    });
    const data = await importGames("tester", 2);
    expect(data.games.map((g) => g.endedAt)).toEqual([10, 9]);
    expect(data.duplicates).toBe(1);
    expect(data.skipped).toBe(2);
  });
  it("returns fewer games when history is exhausted and validates count bounds", async () => {
    upstream({ "2026/11": [game(1)] });
    const data = await importGames("tester", 50);
    expect(data.games).toHaveLength(1);
    expect(data.nextBefore).toBeNull();
    for (const limit of [0, 101, 2.5])
      await expect(importGames("tester", limit)).rejects.toThrow(
        "Choose between",
      );
  });
});
describe("game styles for public and uploaded games", () => {
  it("uses the 40-move clock estimate at the bullet/blitz/rapid boundaries", () => {
    expect(clockStyle("179")).toBe("bullet");
    expect(clockStyle("180")).toBe("blitz");
    expect(clockStyle("599")).toBe("blitz");
    expect(clockStyle("600")).toBe("rapid");
    expect(clockStyle("120+12")).toBe("rapid");
    for (const clock of ["?", "-", "0", "1/86400", "40/7200:3600"])
      expect(clockStyle(clock)).toBe("other");
  });
  it("retains PGN clocks and gives existing records an honest fallback", () => {
    const rapid = fromPgn(
      pgn(1).replace("[Result", '[TimeControl "600"]\n[Result'),
      "tester",
    );
    expect(rapid.timeControl).toBe("600");
    expect(matchesStyle(rapid, "rapid")).toBe(true);
    expect(gameStyle({ ...rapid, timeClass: "blitz" })).toBe("blitz");
    expect(styleLabel(fromPgn(pgn(2), "tester"))).toBe("Other · Clock unknown");
    expect(normalizeStyle(undefined)).toBe("all");
    expect(normalizeStyle("invalid")).toBe("all");
  });
});
describe("saved report window", () => {
  it("migrates missing limits to 50 and retains valid custom values", () => {
    expect(normalizeGameLimit(undefined)).toBe(50);
    expect(normalizeGameLimit(25)).toBe(25);
    expect(normalizeGameLimit(101)).toBe(50);
  });
  it("replaces older membership and reuses matching analysis without duplicate queue jobs", () => {
    const old = fromPgn(pgn(1), "tester");
    const recent = fromPgn(pgn(2), "tester");
    const result = { game: recent, findings: [] } as unknown as Analysis;
    const saved: Task[] = [
      { input: old, status: "pending" },
      { input: recent, status: "done", result },
    ];
    const incoming = [
      { ...recent, endedAt: 20 },
      { ...old, endedAt: 10 },
      { ...recent, endedAt: 20 },
    ];
    const tasks = reconcileTasks(saved, incoming, 1);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].result).toBe(result);
    expect(tasks[0].input.id).toBe(recent.id);
    expect(tasks[0].input.endedAt).toBe(20);
  });
  it("sorts uploaded PGNs by timestamp rather than file order", () => {
    const games = [
      fromPgn(pgn(1, "2026.11.27", "10:00:00"), "tester"),
      fromPgn(pgn(2, "2026.11.27", "18:00:00"), "tester"),
    ];
    expect(recentItems(games, (g) => g, 1)[0].pgn).toBe(games[1].pgn);
    expect(
      splitPgn(Array.from({ length: 50 }, (_, i) => pgn(i)).join("\n\n")),
    ).toHaveLength(50);
    expect(() =>
      splitPgn(Array.from({ length: 101 }, (_, i) => pgn(i)).join("\n\n")),
    ).toThrow("100 games");
  });
});
