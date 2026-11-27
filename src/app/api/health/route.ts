import { readFile } from "node:fs/promises";
import path from "node:path";
export const runtime = "nodejs";
export async function GET() {
  try {
    const manifest = JSON.parse(
      await readFile(path.join(process.cwd(), "engines/manifest.json"), "utf8"),
    );
    return Response.json({
      status: "ready",
      engine: manifest.release,
      analysisVersion: 1,
    });
  } catch {
    return Response.json(
      { status: "engine missing", hint: "Run npm run setup:engine." },
      { status: 503 },
    );
  }
}
