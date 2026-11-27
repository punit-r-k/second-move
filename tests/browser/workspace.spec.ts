import { test, expect } from "@playwright/test";
import { fromPgn } from "../../src/lib/chess";
import { SAMPLE_PGNS } from "../../src/lib/samples";
test("analyzes real sample positions, persists results and records a graded attempt", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("spinbutton", { name: "Recent games", exact: true }),
  ).toHaveValue("50");
  await page
    .getByRole("button", { name: "Try sample games", exact: true })
    .click();
  await expect(
    page.getByText("SamplePlayer · 2 of 2 games analyzed"),
  ).toBeVisible({ timeout: 60000 });
  await expect(
    page.getByText("Repeated pattern", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Chessboard, White at bottom" }),
  ).toBeVisible();
  await page.screenshot({
    path: "docs/screenshots/analysis-desktop.png",
    fullPage: true,
  });
  await page.reload();
  await expect(
    page.getByText("SamplePlayer · 2 of 2 games analyzed"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Practice these positions", exact: true })
    .click();
  const winningMove = (
    await page
      .getByLabel("Choose a legal move")
      .locator("option")
      .allTextContents()
  ).find((s) => /^Rx[ab]8\+?$/.test(s));
  expect(winningMove).toBeTruthy();
  await page
    .getByLabel("Choose a legal move")
    .selectOption({ label: winningMove! });
  await page
    .getByRole("button", { name: "Check my move", exact: true })
    .click();
  await expect(page.getByText("Good choice.", { exact: false })).toBeVisible({
    timeout: 20000,
  });
  await page.reload();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Next position", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Analysis", exact: true }).click();
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390);
  await expect(page.locator("cg-board piece.knight")).toHaveCount(0);
  await expect(page.locator("cg-board piece")).toHaveCount(9);
  await page.screenshot({
    path: "docs/screenshots/analysis-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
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
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Import games", exact: true })
    .click();
  const count = page.getByRole("spinbutton", {
    name: "Recent games",
    exact: true,
  });
  await count.fill("1");
  await page.getByLabel("Chess.com username").fill("SamplePlayer");
  await page
    .getByRole("button", { name: "Load public games", exact: true })
    .click();
  await expect(
    page.getByText("SamplePlayer · 1 of 1 games analyzed"),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Repeated pattern", { exact: true })).toHaveCount(
    0,
  );
  await expect(count).toBeEnabled();
  await count.fill("50");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Import games", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Load public games", exact: true })
    .click();
  await expect(
    page.getByText("SamplePlayer · 2 of 2 games analyzed"),
  ).toBeVisible({ timeout: 30000 });
  expect(limits).toEqual([1, 50]);
  expect(analysisRequests).toBe(2);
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
  await expect(count).toHaveValue("1");
  await expect(
    page.getByText("SamplePlayer · 1 of 1 games analyzed"),
  ).toBeVisible();
});
