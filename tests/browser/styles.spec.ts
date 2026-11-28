import { test, expect } from "@playwright/test";
import { fromPgn } from "../../src/lib/chess";
test("style selection scopes saved reports, imports, and persisted settings", async ({
  page,
}) => {
  const styles = ["rapid", "blitz", "bullet", "daily"];
  const games = styles.map((style, i) => ({
    ...fromPgn(
      `[Event "Style ${style}"]\n[White "StylePlayer"]\n[Black "Opponent"]\n[Result "1-0"]\n\n1. e4 e5 1-0`,
      "StylePlayer",
    ),
    timeClass: style,
    timeControl: ["600", "300", "60", "1/86400"][i],
    endedAt: 100 - i,
  }));
  const requests: string[] = [];
  let analysisRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/analyze")) analysisRequests++;
  });
  await page.route("**/api/import", async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body.style);
    const selected =
      body.style === "all"
        ? games
        : games.filter((g) => g.timeClass === body.style);
    await route.fulfill({
      json: { games: selected, monthsRead: 1, skipped: 0, nextBefore: null },
    });
  });
  await page.goto("/?view=import");
  await page.getByLabel("Chess.com username").fill("StylePlayer");
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page.getByText("StylePlayer · 4 of 4 games analyzed", { exact: false }),
  ).toBeVisible({ timeout: 30000 });
  for (const style of ["rapid", "blitz", "bullet", "other"]) {
    await page.getByLabel("Game style", { exact: true }).selectOption(style);
    await expect(
      page.getByText("StylePlayer · 1 of 1 games analyzed", { exact: false }),
    ).toBeVisible();
  }
  expect(analysisRequests).toBe(4);
  await page.getByLabel("Game style", { exact: true }).selectOption("rapid");
  await page.getByRole("button", { name: "Add games", exact: true }).click();
  await expect(page.getByLabel("Game style", { exact: true })).toHaveValue(
    "rapid",
  );
  await page
    .getByRole("button", { name: "Analyze my games", exact: true })
    .click();
  await expect(
    page.getByText("StylePlayer · 1 of 1 games analyzed · Rapid", {
      exact: true,
    }),
  ).toBeVisible();
  expect(requests).toEqual(["all", "rapid"]);
  expect(analysisRequests).toBe(4);
  await page.reload();
  await expect(page.getByLabel("Game style", { exact: true })).toHaveValue(
    "rapid",
  );
  await page.getByLabel("Game style", { exact: true }).selectOption("bullet");
  await expect(
    page.getByRole("heading", { name: "No Bullet games in this saved window" }),
  ).toBeVisible();
  await page.getByLabel("Game style", { exact: true }).selectOption("all");
  await expect(
    page.getByText("StylePlayer · 1 of 1 games analyzed · All styles", {
      exact: true,
    }),
  ).toBeVisible();
});
