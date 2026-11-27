import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { EventEmitter } from "node:events";
import path from "node:path";
import type { Search } from "./types";
import type { Budget } from "./budgets";
export function parseInfo(line: string): Partial<Search> | null {
  if (!line.startsWith("info ") || !line.includes(" score ")) return null;
  const score = line.match(/score (cp|mate) (-?\d+)/);
  if (!score) return null;
  return {
    cp: score[1] === "cp" ? Number(score[2]) : null,
    mate: score[1] === "mate" ? Number(score[2]) : null,
    depth: Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0),
    nodes: Number(line.match(/\bnodes (\d+)/)?.[1] ?? 0),
    pv:
      line
        .match(/\bpv (.+)$/)?.[1]
        .trim()
        .split(/\s+/) ?? [],
    bound: /\b(?:lowerbound|upperbound)\b/.test(line),
  };
}
/** A request owns one UCI process. No shell, no concurrent searches, no pooled hash state. */
export class Engine {
  private child: ChildProcessWithoutNullStreams;
  private events = new EventEmitter();
  private failed: Error | null = null;
  private closed = false;
  private lifetime: ReturnType<typeof setTimeout>;
  name = "Stockfish 19";
  constructor() {
    const executable = path.join(
      process.cwd(),
      "engines",
      process.platform === "win32" ? "stockfish.exe" : "stockfish",
    );
    this.child = spawn(executable, [], { windowsHide: true, stdio: "pipe" });
    this.child.stderr.resume();
    const reader = createInterface({ input: this.child.stdout });
    reader.on("line", (line) => {
      if (line.startsWith("id name ")) this.name = line.slice(8);
      this.events.emit("line", line);
    });
    const fail = (error: Error) => {
      this.failed = error;
      this.events.emit("failure", error);
    };
    this.child.on("error", fail);
    this.child.on("close", (code) => {
      if (!this.closed)
        fail(new Error("Engine exited unexpectedly (" + code + ")."));
    });
    this.child.stdin.on("error", fail);
    this.lifetime = setTimeout(() => {
      fail(new Error("Analysis time limit reached. Retry this game."));
      this.close();
    }, 55000);
  }
  private send(text: string) {
    if (this.failed) throw this.failed;
    this.child.stdin.write(text + "\n");
  }
  private until(predicate: (line: string) => boolean, timeout: number) {
    return new Promise<string>((resolve, reject) => {
      if (this.failed) {
        reject(this.failed);
        return;
      }
      const cleanup = () => {
        clearTimeout(timer);
        this.events.off("line", onLine);
        this.events.off("failure", onFail);
      };
      const onLine = (line: string) => {
        if (predicate(line)) {
          cleanup();
          resolve(line);
        }
      };
      const onFail = (error: Error) => {
        cleanup();
        reject(error);
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("Engine response timed out."));
      }, timeout);
      this.events.on("line", onLine);
      this.events.once("failure", onFail);
    });
  }
  async init() {
    const ready = this.until((line) => line === "uciok", 10000);
    this.send("uci");
    await ready;
    this.send("setoption name Threads value 1");
    this.send("setoption name Hash value 16");
    const settled = this.until((line) => line === "readyok", 10000);
    this.send("isready");
    await settled;
  }
  async search(
    initialFen: string,
    prefix: string[],
    budget: Budget,
    root?: string,
  ): Promise<Search> {
    // All arguments have already passed chess.js validation; defensive protocol boundary too.
    if (
      /[\r\n]/.test(initialFen) ||
      prefix.some((m) => !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) ||
      (root && !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(root))
    )
      throw new Error("Invalid engine input.");
    this.send("ucinewgame");
    const ready = this.until((l) => l === "readyok", 10000);
    this.send("isready");
    await ready;
    this.send(
      "position fen " +
        initialFen +
        (prefix.length ? " moves " + prefix.join(" ") : ""),
    );
    let latest: Partial<Search> = {};
    const capture = (line: string) => {
      const parsed = parseInfo(line);
      if (parsed) latest = parsed;
    };
    this.events.on("line", capture);
    try {
      const done = this.until(
        (l) => l.startsWith("bestmove "),
        budget.maxMs + 10000,
      );
      this.send(
        "go nodes " +
          budget.nodes +
          " movetime " +
          budget.maxMs +
          (root ? " searchmoves " + root : ""),
      );
      const last = await done;
      return {
        cp: null,
        mate: null,
        pv: [],
        depth: 0,
        nodes: 0,
        bound: false,
        ...latest,
        budgetReached: (latest.nodes ?? 0) >= budget.nodes,
        best: last.split(" ")[1],
      };
    } finally {
      this.events.off("line", capture);
    }
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.lifetime);
    this.child.kill();
  }
}
export async function withEngine<T>(action: (engine: Engine) => Promise<T>) {
  const engine = new Engine();
  try {
    await engine.init();
    return await action(engine);
  } finally {
    engine.close();
  }
}
