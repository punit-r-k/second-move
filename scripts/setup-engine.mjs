// Official release only. Verify the release archive before extracting or running it.
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  copyFile,
  chmod,
  rm,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
const assets = {
  win32: [
    "stockfish-windows-x86-64-universal.zip",
    "3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7",
  ],
  linux: [
    "stockfish-linux-x86-64-universal.tar.gz",
    "9defc0d4e55d49c65a6d042f3e571a39fcea499ade6dbe741b53b8c65e03611f",
  ],
  darwin: [
    "stockfish-macos-universal.tar.gz",
    "a1f0e3bcc5a6927a11fe6fc8e54a779754645f3c2bae2cf13420fd1957adaa77",
  ],
};
if (process.arch !== "x64" && process.platform !== "darwin")
  throw new Error(
    "This release installer supports x64 Linux/Windows and universal macOS. See docs/OPERATIONS.md.",
  );
const asset = assets[process.platform];
if (!asset) throw new Error("Unsupported operating system.");
const root = path.resolve("engines");
await mkdir(root, { recursive: true });
const target = path.join(
  root,
  process.platform === "win32" ? "stockfish.exe" : "stockfish",
);
try {
  const m = JSON.parse(
    await readFile(path.join(root, "manifest.json"), "utf8"),
  );
  const b = await readFile(target);
  if (
    m.archiveSha256 === asset[1] &&
    m.binarySha256 === createHash("sha256").update(b).digest("hex")
  ) {
    console.log("Verified cached Stockfish 19.");
    process.exit(0);
  }
} catch {}
console.log("Downloading official Stockfish 19 release archive…");
const response = await fetch(
  "https://github.com/official-stockfish/Stockfish/releases/download/sf_19/" +
    asset[0],
  { signal: AbortSignal.timeout(180000) },
);
if (!response.ok)
  throw new Error("Stockfish download failed: " + response.status);
const buffer = Buffer.from(await response.arrayBuffer());
if (createHash("sha256").update(buffer).digest("hex") !== asset[1])
  throw new Error("Stockfish checksum mismatch. No files extracted.");
const archive = path.join(root, asset[0]);
await writeFile(archive, buffer);
const stage = path.join(root, "extracted");
await mkdir(stage, { recursive: true });
// tar on supported platforms reads both .zip (Windows bsdtar) and .tar.gz.
const entries = execFileSync("tar", ["-tf", archive], { encoding: "utf8" })
  .trim()
  .split(/\r?\n/);
if (entries.some((e) => e.startsWith("/") || e.split(/[\\/]/).includes("..")))
  throw new Error("Unsafe archive path.");
execFileSync("tar", ["-xf", archive, "-C", stage]);
async function walk(p) {
  const out = [];
  for (const entry of await readdir(p, { withFileTypes: true })) {
    const f = path.join(p, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(f)));
    else if (entry.isFile()) out.push(f);
  }
  return out;
}
const files = await walk(stage);
const candidates = files.filter(
  (f) =>
    /stockfish.*(?:\.exe)?$/.test(path.basename(f)) &&
    !/\.(?:md|txt|cpp|h|nnue)$/.test(f),
);
// Universal archives may contain a launcher plus ISA variants: prefer baseline x86-64.
console.log(
  "Engine executables:",
  candidates.map((f) => path.relative(stage, f)).join(", "),
);
const selected =
  candidates.find((f) => /x86-64(?:\.exe)?$/.test(f)) ??
  candidates.find(
    (f) =>
      path.basename(f) ===
      (process.platform === "win32" ? "stockfish.exe" : "stockfish"),
  ) ??
  candidates[0];
if (!selected) throw new Error("No Stockfish executable found.");
await copyFile(selected, target);
if (process.platform !== "win32") await chmod(target, 0o755);
const binary = await readFile(target);
await writeFile(
  path.join(root, "manifest.json"),
  JSON.stringify(
    {
      release: "sf_19",
      archive: asset[0],
      archiveSha256: asset[1],
      binarySha256: createHash("sha256").update(binary).digest("hex"),
      selected: path.relative(stage, selected),
    },
    null,
    2,
  ),
);
console.log(
  execFileSync(target, ["compiler"], {
    encoding: "utf8",
    timeout: 15000,
  }).slice(0, 1000),
);
// Remove only the known staging directory inside engines, never a computed parent path.
if (path.dirname(stage) !== root) throw new Error("Invalid staging path.");
await rm(stage, { recursive: true, force: true });
await rm(archive);
