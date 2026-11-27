import { mkdir, writeFile } from "node:fs/promises";
const entries = [
  [
    "official-stockfish/Stockfish",
    "sf_19",
    "UCI search and NNUE evaluation; official release binary, unmodified",
  ],
  [
    "jhlywa/chess.js",
    "v1.4.0",
    "PGN parsing, legal move generation, SAN, repetition-aware replay",
  ],
  [
    "lichess-org/chessground",
    "master",
    "Board rendering, click/drag movement, animation; package version locked in package-lock.json",
  ],
  [
    "lichess-org/lila",
    "3e2f075403046f1b5a1ec315d7769b56ecd03058",
    "12 cburnett piece SVGs and purple board PNG, with separate asset licenses",
  ],
  [
    "github/awesome-copilot",
    "93fc8b9ee3ef56b9b5e7261e6ce92d314cb2c1cf",
    "Reviewed create-readme skill; documentation structure only",
  ],
  [
    "vercel-labs/agent-skills",
    "5a37a6329fbad3666c3207392a6a7c0110e92efb",
    "Reviewed React/Next.js performance guidance; no runtime dependency",
  ],
];
const headers = { "User-Agent": "Second-Move-provenance" };
const records = [];
for (const [repo, ref, use] of entries) {
  const response = await fetch("https://api.github.com/repos/" + repo, {
    headers,
  });
  if (!response.ok) throw new Error("Repository metadata unavailable: " + repo);
  const data = await response.json();
  if (data.stargazers_count <= 1000)
    throw new Error("Repository below requested star threshold: " + repo);
  const commitResponse = await fetch(
    "https://api.github.com/repos/" + repo + "/commits/" + ref,
    { headers },
  );
  if (!commitResponse.ok) throw new Error("Revision unavailable: " + repo);
  const commit = await commitResponse.json();
  records.push({
    repo,
    url: data.html_url,
    stars: data.stargazers_count,
    observedAt: new Date().toISOString(),
    ref,
    revision: commit.sha,
    repositoryLicense: data.license?.spdx_id ?? "See per-skill LICENSE",
    use,
  });
}
await mkdir("docs/research", { recursive: true });
await writeFile(
  "docs/research/repositories.json",
  JSON.stringify(records, null, 2),
);
console.log(
  "Recorded provenance for " +
    records.length +
    " repositories above 1,000 stars.",
);
