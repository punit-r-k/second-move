import { z } from "zod";
import { body, guarded } from "@/lib/http";
import { importGames } from "@/lib/import";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  return guarded(request, async () => {
    const { username } = z
      .object({ username: z.string().regex(/^[a-zA-Z0-9_-]{1,25}$/) })
      .strict()
      .parse(await body(request, 200));
    return importGames(username);
  });
}
