import { analyze } from "@/lib/analysis";
import { body, guarded } from "@/lib/http";
import { gameSchema } from "@/lib/schemas";
import { parseGame } from "@/lib/chess";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  return guarded(
    request,
    async () => {
      const game = gameSchema.parse(await body(request));
      const { headers } = parseGame(game.pgn);
      if (!headers.Result || headers.Result === "*")
        throw new Error("Upload completed games with a Result header.");
      return analyze(game);
    },
    true,
  );
}
