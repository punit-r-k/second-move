import { test, expect, type Page } from "@playwright/test";
import { Chess } from "chess.js";
import { fromPgn, uci } from "../../src/lib/chess";
import type { Analysis, Evidence } from "../../src/lib/types";
import type { Workspace } from "../../src/lib/storage";

// UI input fixture matching the position in the supplied screenshot. No engine verdict is fabricated.
const SCREENSHOT_FEN = "2k5/pp6/5n1p/6p1/6P1/P2r3P/6BB/2r1R1K1 w - - 0 1";
async function position(page: Page, fen = SCREENSHOT_FEN) {
  const board = new Chess(fen);
  const first = board.moves({ verbose: true })[0];
  const pgn = `[Event "Drag interaction fixture"]\n[White "DragPlayer"]\n[Black "Opponent"]\n[Result "1-0"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n${board.turn() === "w" ? "1." : "1..."} ${first.san} 1-0`;
  const game = fromPgn(pgn, "DragPlayer", board.turn());
  game.player = board.turn();
  game.id = "drag-fixture";
  const finding: Evidence = {
    id: "drag-fixture:1",
    gameId: game.id,
    ply: board.turn() === "w" ? 1 : 2,
    fen,
    initialFen: fen,
    prefix: [],
    played: uci(first),
    playedSan: first.san,
    best: uci(first),
    bestSan: first.san,
    loss: 100,
    losses: [100, 100],
    concept: "missed_unanswered_capture",
    explanation: "UI interaction fixture only.",
    bestLine: [uci(first)],
    playedLine: [uci(first)],
    variations: { move: "", children: [] },
    depths: [1, 1, 1, 1],
    nodes: [1, 1, 1, 1],
    phase: "middlegame",
    graph: { pieces: 0, attacks: 0, defenses: 0 },
  };
  const stats = {
    decisions: 1,
    finiteComparisons: 1,
    screeningLossSum: 0,
    screeningLargeLosses: 0,
  };
  const analysis: Analysis = {
    version: 1,
    game,
    engine: "UI interaction fixture",
    elapsedMs: 0,
    plies: 1,
    screened: 1,
    checked: 1,
    unstable: 0,
    mateSkipped: 0,
    unclassified: 0,
    findings: [finding],
    phases: { opening: stats, middlegame: stats, endgame: stats },
  };
  const state: Workspace = {
    version: 1,
    username: "DragPlayer",
    gameLimit: 50,
    mode: "personal",
    view: "practice",
    tasks: [{ input: game, status: "done", result: analysis }],
    attempts: [],
    practice: {
      ids: [finding.id],
      index: 0,
      revealed: false,
      outcomes: {},
      answers: {},
    },
  };
  await page.goto("/?view=import");
  await expect(
    page.getByRole("button", { name: "Analyze my games", exact: true }),
  ).toBeVisible();
  await page.evaluate(
    (state) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("second-move-v1", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("workspace", "readwrite");
          tx.objectStore("workspace").put(state, "current");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    state,
  );
  await page.goto("/?view=practice");
  await expect(page.locator("cg-board")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What would you play here?" }),
  ).toBeVisible();
  return game.player;
}
async function square(page: Page, key: string, color: "w" | "b") {
  const board = page.locator("cg-board");
  await board.scrollIntoViewIfNeeded();
  const box = await board.boundingBox();
  if (!box) throw new Error("Board bounds unavailable.");
  const file = key.charCodeAt(0) - 97,
    rank = Number(key[1]) - 1;
  return {
    x: box.x + (box.width * ((color === "w" ? file : 7 - file) + 0.5)) / 8,
    y: box.y + (box.height * ((color === "w" ? 7 - rank : rank) + 0.5)) / 8,
    size: box.width / 8,
  };
}
async function drag(page: Page, from: string, to: string, color: "w" | "b") {
  const start = await square(page, from, color),
    end = await square(page, to, color);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await page.mouse.up();
}
test("a mouse drag visibly carries the bishop and selects a legal capture", async ({
  page,
}) => {
  const color = await position(page);
  let grades = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/grade")) grades++;
  });
  const start = await square(page, "g2", color),
    end = await square(page, "b7", color);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  const dragged = page.locator("cg-board piece.dragging");
  await expect(dragged).toHaveCount(1);
  await expect
    .poll(async () => {
      const box = await dragged.boundingBox();
      return box
        ? Math.abs(box.x + box.width / 2 - end.x) +
            Math.abs(box.y + box.height / 2 - end.y)
        : 1000;
    })
    .toBeLessThan(6);
  await page.mouse.up();
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "g2b7",
  );
  await expect(
    page.getByRole("button", { name: "Check my move", exact: true }),
  ).toBeEnabled();
  await expect(page.locator("cg-board piece.black.pawn")).toHaveCount(3);
  await expect(
    page.getByRole("img", { name: "Chessboard, White at bottom" }),
  ).toHaveAccessibleDescription(/bishop on b7/);
  expect(grades).toBe(0);
});
test("illegal and opponent-piece drags leave the practice choice empty", async ({
  page,
}) => {
  const color = await position(page);
  await drag(page, "g2", "g3", color);
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "",
  );
  await drag(page, "f6", "e4", color);
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "",
  );
  await expect(
    page.getByRole("button", { name: "Check my move", exact: true }),
  ).toBeDisabled();
});
test("dragging works when Black is at the bottom", async ({ page }) => {
  const color = await position(page, "r5k1/5ppp/8/8/8/8/5PP1/R5K1 b - - 0 1");
  await drag(page, "a8", "a1", color);
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "a8a1",
  );
  await expect(
    page.getByRole("img", { name: "Chessboard, Black at bottom" }),
  ).toHaveAccessibleDescription(/rook on a1/);
});
test("dragging a castling move previews both king and rook", async ({
  page,
}) => {
  const color = await position(page, "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  await drag(page, "e1", "g1", color);
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "e1g1",
  );
  await expect(
    page.getByRole("img", { name: "Chessboard, White at bottom" }),
  ).toHaveAccessibleDescription(/rook on f1/);
});
test("a promotion drag asks which piece to use", async ({ page }) => {
  const color = await position(page, "7k/P7/8/8/8/8/6K1/8 w - - 0 1");
  await drag(page, "a7", "a8", color);
  await expect(
    page.getByRole("heading", { name: "Choose your promotion piece" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Knight", exact: true }).click();
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "a7a8n",
  );
  await expect(
    page.getByRole("img", { name: "Chessboard, White at bottom" }),
  ).toHaveAccessibleDescription(/knight on a8/);
});
for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
])
  test(`core review and practice fit ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/?view=import");
    await expect(
      page.getByRole("button", { name: "Analyze my games", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
      .toBeLessThanOrEqual(viewport.height);
    await position(page);
    await expect(page.getByLabel("Selected move")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Check my move", exact: true }),
    ).toBeInViewport();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
      .toBeLessThanOrEqual(viewport.height);
    await page.screenshot({
      path: `docs/screenshots/practice-${viewport.width}.png`,
      fullPage: true,
    });
    await page.getByText("Hint and other options", { exact: true }).click();
    await page
      .getByRole("button", { name: "Show answer and explanation", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Finish practice", exact: true }),
    ).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
      .toBeLessThanOrEqual(viewport.height);
    await page.getByRole("button", { name: "Review", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Next move", exact: true }),
    ).toBeInViewport();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
      .toBeLessThanOrEqual(viewport.height);
    await page.screenshot({
      path: `docs/screenshots/review-${viewport.width}.png`,
      fullPage: true,
    });
    await expect(page.locator("body")).toHaveJSProperty(
      "scrollWidth",
      viewport.width,
    );
  });

test.describe("touch dragging", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test("a finger drag selects a capture without scrolling the board away", async ({
    page,
    context,
  }) => {
    const color = await position(page);
    const start = await square(page, "g2", color),
      end = await square(page, "b7", color);
    const scroll = await page.evaluate(() => window.scrollY);
    const input = await context.newCDPSession(page);
    await input.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: start.x, y: start.y, id: 1 }],
    });
    for (let i = 1; i <= 12; i++)
      await input.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [
          {
            x: start.x + ((end.x - start.x) * i) / 12,
            y: start.y + ((end.y - start.y) * i) / 12,
            id: 1,
          },
        ],
      });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await input.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.getByLabel("Selected move")).toHaveAttribute(
      "data-uci",
      "g2b7",
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
    await input.detach();
  });
});
