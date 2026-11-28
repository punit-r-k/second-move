import { test, expect } from "@playwright/test";
import { fromPgn } from "../../src/lib/chess";
import { SAMPLE_PGNS } from "../../src/lib/samples";
test("analyzes real sample positions, persists results and records a graded attempt", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Start with your recent games" }),
  ).toBeVisible();
  await expect(page.locator("cg-board")).toHaveCount(0);
  await expect(
    page.getByRole("spinbutton", { name: "Recent games", exact: true }),
  ).toHaveValue("50");
  await page
    .getByRole("button", { name: "Try two sample games", exact: true })
    .click();
  await expect(
    page.getByText("SamplePlayer · 2 of 2 games analyzed", { exact: false }),
  ).toBeVisible({ timeout: 60000 });
  await expect(
    page.getByText("Repeated pattern", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Chessboard, White at bottom" }),
  ).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
    .toBeLessThanOrEqual(720);
  await page.screenshot({
    path: "docs/screenshots/analysis-desktop.png",
    fullPage: true,
  });
  await page.reload();
  await expect(
    page.getByText("SamplePlayer · 2 of 2 games analyzed", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Better choice/ }).click();
  await page.getByRole("button", { name: "Next move", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Black to move", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Practice this pattern", exact: true })
    .click();
  await expect(page.getByLabel("Choose a legal move")).toHaveCount(0);
  await expect(page.getByLabel("Selected move")).toBeVisible();
  await expect(page.locator("cg-board")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
    .toBeLessThanOrEqual(720);
  const box = await page.locator("cg-board").boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(
    box!.x + (box!.width * 7.5) / 8,
    box!.y + (box!.height * 6.5) / 8,
  );
  await page.mouse.click(
    box!.x + (box!.width * 7.5) / 8,
    box!.y + (box!.height * 5.5) / 8,
  );
  await expect(page.getByLabel("Selected move")).toHaveAttribute(
    "data-uci",
    "h2h3",
  );
  await page
    .getByRole("button", { name: "Check my move", exact: true })
    .click();
  await expect(
    page.getByText("Try another choice", { exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await page.route(
    "**/api/grade",
    (route) =>
      route.fulfill({
        json: {
          verdict: "inconclusive",
          loss: 75,
          best: "a1a8",
          line: ["a1a8"],
        },
      }),
    { times: 1 },
  );
  await page.getByText("Hint and other options", { exact: true }).click();
  await page.getByLabel("Type a move", { exact: true }).fill("h4");
  await page.getByLabel("Type a move", { exact: true }).press("Enter");
  await page
    .getByRole("button", { name: "Check my move", exact: true })
    .click();
  await expect(
    page.getByText("The result is uncertain", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Type a move", { exact: true }).fill("Rxa8+");
  await page.getByLabel("Type a move", { exact: true }).press("Enter");
  await page
    .getByRole("button", { name: "Check my move", exact: true })
    .click();
  await expect(
    page.getByText("Your move passed both checks", { exact: true }),
  ).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByText("Progress saved", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next position", exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await page.screenshot({
    path: "docs/screenshots/practice-desktop.png",
    fullPage: true,
  });
  await page.reload();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Next position", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Next position", exact: true })
    .click();
  await page.getByText("Hint and other options", { exact: true }).click();
  await expect(page.getByText("Look for this", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Show answer and explanation", exact: true })
    .click();
  await expect(
    page.getByText("Answer revealed for review", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Finish practice", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Take this into your next game" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "You found a strong move in 1 and reviewed the answer in 1.",
      { exact: false },
    ),
  ).toBeVisible();
  await page.screenshot({
    path: "docs/screenshots/practice-complete.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Review", exact: true }).click();
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await expect(page.locator("cg-board piece.knight")).toHaveCount(0);
  await expect(page.locator("cg-board piece")).toHaveCount(9);
  await page.screenshot({
    path: "docs/screenshots/analysis-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
  await page
    .getByRole("button", { name: "Analyze my own games", exact: true })
    .click();
  await expect(page.getByLabel("Chess.com username")).toHaveValue("");
  await expect(
    page.getByRole("button", { name: "Analyze my games", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "docs/screenshots/setup-mobile.png",
    fullPage: true,
  });
});

test("shows a next action for setup errors, empty reports, and an empty practice step", async ({
  page,
}) => {
  await page.goto("/?view=practice");
  await expect(
    page.getByRole("heading", {
      name: "Your practice positions come from your report",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Start with your recent games" }),
  ).toBeVisible();
  await page.screenshot({
    path: "docs/screenshots/setup-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Enter a valid Chess.com username" }),
  ).toContainText("Enter a valid Chess.com username");
  await expect(page.getByLabel("Chess.com username")).toBeFocused();
  await page.getByText("Upload a PGN instead", { exact: true }).click();
  const pgn =
    '[Event "Quiet sample"]\n[White "QuietPlayer"]\n[Black "Opponent"]\n[Result "1/2-1/2"]\n\n1. e4 e5 1/2-1/2';
  await page.getByLabel("Upload and analyze a PGN file").setInputFiles({
    name: "quiet.pgn",
    mimeType: "text/plain",
    buffer: Buffer.from(
      '[Event "Unsupported variant"]\n[Variant "Chess960"]\n[Result "1/2-1/2"]\n\n1. e4 e5 1/2-1/2\n\n' +
        pgn,
    ),
  });
  await expect(
    page.getByRole("heading", { name: "No clear pattern found in this set" }),
  ).toBeVisible({ timeout: 30000 });
  await page.getByText("Change games or game count", { exact: true }).click();
  await expect(page.getByText(/Skipped 1 unsupported game/)).toBeVisible();
  await expect(page.locator("cg-board")).toHaveCount(0);
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Analyze my games", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Start with your recent games" }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", {
      name: "Your practice positions come from your report",
    }),
  ).toBeVisible();
});
test("rejects illegal moves, active games, cross-origin requests and protocol injection", async ({
  request,
}) => {
  const bad = await request.post("/api/grade", {
    data: { initialFen: "8/8/8/8/8/8/8/8 w - - 0 1", prefix: [], move: "e2e4" },
  });
  expect(bad.status()).toBe(400);
  const injection = await request.post("/api/grade", {
    data: { initialFen: "x\nquit", prefix: [], move: "e2e4" },
  });
  expect(injection.status()).toBe(400);
  const external = await request.post("/api/import", {
    headers: { Origin: "https://unrelated.example" },
    data: { username: "x" },
  });
  expect(external.status()).toBe(403);
  const active = await request.post("/api/analyze", {
    data: {
      id: "x",
      player: "w",
      white: "A",
      black: "B",
      date: "",
      source: "upload",
      pgn: '[Event "x"]\n[Result "*"]\n\n1. e4 e5 *',
    },
  });
  expect(active.status()).toBe(400);
  for (const limit of [0, 101, 2.5, "50"]) {
    const invalid = await request.post("/api/import", {
      data: { username: "tester", limit },
    });
    expect(invalid.status()).toBe(400);
  }
});

test("changes the report window, reuses analysis on refresh, and remembers the custom count", async ({
  page,
}) => {
  const limits: number[] = [];
  let analysisRequests = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/analyze") analysisRequests++;
  });
  await page.route("**/api/import", async (route) => {
    const { limit } = route.request().postDataJSON();
    limits.push(limit);
    const games = [...SAMPLE_PGNS]
      .reverse()
      .slice(0, limit)
      .map((pgn) => fromPgn(pgn, "SamplePlayer"));
    await route.fulfill({
      json: { games, monthsRead: 1, skipped: 0, nextBefore: null },
    });
  });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Your improvement steps" })
    .getByRole("button", { name: "Add games", exact: true })
    .click();
  const count = page.getByRole("spinbutton", {
    name: "Recent games",
    exact: true,
  });
  await count.fill("1");
  await page.getByLabel("Chess.com username").fill("SamplePlayer");
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page.getByText("SamplePlayer · 1 of 1 games analyzed"),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Repeated pattern", { exact: true })).toHaveCount(
    0,
  );
  await page.getByText("Change games or game count", { exact: true }).click();
  await expect(count).toBeEnabled();
  await count.fill("50");
  await page
    .getByRole("navigation", { name: "Your improvement steps" })
    .getByRole("button", { name: "Add games", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page.getByText("SamplePlayer · 2 of 2 games analyzed"),
  ).toBeVisible({ timeout: 30000 });
  expect(limits).toEqual([1, 50]);
  expect(analysisRequests).toBe(2);
  await page.getByText("Change games or game count", { exact: true }).click();
  await expect(count).toBeEnabled();
  await count.fill("1");
  await expect(
    page.getByText("SamplePlayer · 1 of 1 games analyzed"),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const open = indexedDB.open("second-move-v1", 1);
            open.onsuccess = () => {
              const db = open.result;
              const read = db
                .transaction("workspace")
                .objectStore("workspace")
                .get("current");
              read.onsuccess = () => {
                resolve(read.result?.gameLimit);
                db.close();
              };
            };
          }),
      ),
    )
    .toBe(1);
  await page.reload();
  await page.getByText("Change games or game count", { exact: true }).click();
  await expect(count).toHaveValue("1");
  await expect(
    page.getByText("SamplePlayer · 1 of 1 games analyzed"),
  ).toBeVisible();
});
