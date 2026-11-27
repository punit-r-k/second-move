import { NextResponse } from "next/server";
import { ZodError } from "zod";
const buckets = new Map<string, { at: number; count: number }>();
let active = 0;
export class HttpError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export async function body(request: Request, max = 100_000) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    throw new HttpError("Use this app to submit requests.", 403);
  if (!request.headers.get("content-type")?.includes("application/json"))
    throw new HttpError("Send JSON.", 415);
  if (Number(request.headers.get("content-length") ?? 0) > max)
    throw new HttpError("Request is too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError("Request body is missing.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > max) {
      await reader.cancel();
      throw new HttpError("Request is too large.", 413);
    }
    chunks.push(chunk.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError("The request contains invalid JSON.");
  }
}
/** Warm-instance guard only; a global quota requires a shared store or Vercel Firewall. */
export async function guarded(
  request: Request,
  action: () => Promise<unknown>,
  engine = false,
) {
  try {
    const key = (request.headers.get("x-forwarded-for") ?? "local").split(
      ",",
    )[0];
    const now = Date.now();
    for (const [k, v] of buckets) if (now - v.at > 60000) buckets.delete(k);
    if (buckets.size > 1000) buckets.delete(buckets.keys().next().value!);
    const current = buckets.get(key) ?? { at: now, count: 0 };
    if (++current.count > 30)
      throw new HttpError("Too many requests. Wait a minute, then retry.", 429);
    buckets.set(key, current);
    if (engine && active >= 2)
      throw new HttpError(
        "The analysis server is busy. Retry this game shortly.",
        429,
      );
    if (engine) active++;
    try {
      return NextResponse.json(await action(), {
        headers: { "Cache-Control": "no-store" },
      });
    } finally {
      if (engine) active--;
    }
  } catch (error) {
    const status =
      error instanceof HttpError
        ? error.status
        : error instanceof ZodError
          ? 400
          : 400;
    const message =
      error instanceof ZodError
        ? "Check the request fields."
        : error instanceof Error
          ? error.message
          : "The request could not be completed.";
    return NextResponse.json(
      { error: message },
      {
        status,
        headers: {
          "Cache-Control": "no-store",
          ...(status === 429 ? { "Retry-After": "60" } : {}),
        },
      },
    );
  }
}
