import type { GameInput } from "./types";
export const GAME_STYLES = ["rapid", "blitz", "bullet", "other"] as const;
export type GameStyle = (typeof GAME_STYLES)[number];
export type StyleFilter = "all" | GameStyle;
export const STYLE_LABELS: Record<StyleFilter, string> = {
  all: "All styles",
  rapid: "Rapid",
  blitz: "Blitz",
  bullet: "Bullet",
  other: "Other",
};
export function providerStyle(value: string): GameStyle {
  return GAME_STYLES.includes(value as GameStyle)
    ? (value as GameStyle)
    : "other";
}
export function normalizeStyle(value: unknown): StyleFilter {
  return value === "all" || GAME_STYLES.includes(value as GameStyle)
    ? (value as StyleFilter)
    : "all";
}
function tag(pgn: string, name: string) {
  return pgn.match(
    new RegExp("^\\[" + name + '\\s+"([^"\\r\\n]*)"\\]', "m"),
  )?.[1];
}
export function clockStyle(control: string | undefined): GameStyle {
  if (!control) return "other";
  const match = control.match(/^(\d+)(?:\+(\d+))?$/);
  if (!match) return "other";
  const seconds = Number(match[1]) + 40 * Number(match[2] ?? 0);
  if (!Number.isFinite(seconds) || seconds <= 0) return "other";
  return seconds < 180 ? "bullet" : seconds < 600 ? "blitz" : "rapid";
}
export function gameStyle(game: GameInput): GameStyle {
  // The provider's classification takes precedence over clock inference.
  if (game.timeClass) return providerStyle(game.timeClass);
  return clockStyle(game.timeControl ?? tag(game.pgn, "TimeControl"));
}
export function matchesStyle(game: GameInput, filter: StyleFilter) {
  return filter === "all" || gameStyle(game) === filter;
}
export function styleLabel(game: GameInput) {
  const style = gameStyle(game);
  return game.timeClass === "daily"
    ? "Other · Daily"
    : style === "other" &&
        !game.timeClass &&
        !game.timeControl &&
        !tag(game.pgn, "TimeControl")
      ? "Other · Clock unknown"
      : STYLE_LABELS[style];
}
