import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const ref = "3e2f075403046f1b5a1ec315d7769b56ecd03058";
await mkdir("public/pieces", { recursive: true });
await mkdir("public/board", { recursive: true });
await mkdir("docs/research", { recursive: true });
const items = [];
for (const color of ["w", "b"])
  for (const piece of ["P", "N", "B", "R", "Q", "K"])
    items.push({
      source: `public/piece/cburnett/${color}${piece}.svg`,
      dest: `public/pieces/${color}${piece}.svg`,
      license: "GPL-2.0-or-later",
      author: "Colin M. L. Burnett",
    });
// Board artwork is kept separate from product identity. The SVG is reviewed below.
items.push({
  source: "public/images/board/purple.png",
  dest: "public/board/purple.png",
  license: "AGPL-3.0-or-later",
  author: "Lila authors and pirouetti",
});
const manifest = [];
for (const item of items) {
  const url = `https://raw.githubusercontent.com/lichess-org/lila/${ref}/${item.source}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("Artwork download failed: " + url);
  const buffer = Buffer.from(await response.arrayBuffer());
  const svg = buffer.toString("utf8");
  // Only static, self-contained SVG. Reject active content and any resource references.
  const png = item.dest.endsWith(".png");
  if (png) {
    if (
      buffer.length > 1000000 ||
      buffer.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      buffer.readUInt32BE(16) > 4096 ||
      buffer.readUInt32BE(20) > 4096
    )
      throw new Error("Invalid board PNG.");
  } else if (
    !/<svg\b/.test(svg) ||
    /<(?:script|foreignObject|iframe|image|use)\b|\bon\w+\s*=|(?:href|src)\s*=|url\s*\(|<!DOCTYPE|<!ENTITY/i.test(
      svg,
    )
  )
    throw new Error("SVG requires manual security review: " + item.source);
  await writeFile(item.dest, buffer);
  manifest.push({
    ...item,
    url,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    bytes: buffer.length,
    review: png
      ? "PNG signature, dimensions and size checked."
      : "Static SVG; no scripts, event handlers, embedded resources, entity declarations, or external references.",
  });
}
await writeFile(
  "docs/research/artwork-manifest.json",
  JSON.stringify({ revision: ref, items: manifest }, null, 2),
);
for (const [source, dest] of [
  ["COPYING.md", "LILA-COPYING.md"],
  ["LICENSE", "AGPL-3.0.txt"],
]) {
  const r = await fetch(
    `https://raw.githubusercontent.com/lichess-org/lila/${ref}/${source}`,
  );
  if (!r.ok) throw new Error("License download failed.");
  await writeFile("docs/research/" + dest, await r.text());
}
console.log(
  "Reviewed and downloaded " +
    manifest.length +
    " artwork assets. Hashes recorded.",
);
