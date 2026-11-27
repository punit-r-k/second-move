import { grade } from "@/lib/analysis";
import { body, guarded } from "@/lib/http";
import { gradeSchema } from "@/lib/schemas";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(request: Request) {
  return guarded(
    request,
    async () => {
      const input = gradeSchema.parse(await body(request, 10000));
      return grade(input.initialFen, input.prefix, input.move);
    },
    true,
  );
}
