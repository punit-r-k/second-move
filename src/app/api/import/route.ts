import { z } from "zod";
import { body, guarded } from "@/lib/http";
import { importGames } from "@/lib/import";
import { DEFAULT_GAME_LIMIT, MAX_GAME_LIMIT } from "@/lib/game-window";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  return guarded(request, async () => {
    const { username, limit, before, style } = z
      .object({
        username: z.string().regex(/^[a-zA-Z0-9_-]{1,25}$/),
        style: z
          .enum(["all", "rapid", "blitz", "bullet", "other"])
          .default("all"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_GAME_LIMIT)
          .default(DEFAULT_GAME_LIMIT),
        before: z
          .string()
          .regex(/^\d{4}\/(0[1-9]|1[0-2])$/)
          .optional(),
      })
      .strict()
      .parse(await body(request, 300));
    return importGames(username, limit, before, style);
  });
}
