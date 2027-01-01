import { expect, test, type Page } from "@playwright/test";
import { CLAIM, login } from "./helpers";

// For each width: no horizontal page overflow. With SCREENSHOTS=1, also writes
// docs/screenshots/<page>-<width>.png (full page) for the README and the report.
const WIDTHS = [360, 390, 768, 1024, 1440, 1920];
const SHOOT = process.env.SCREENSHOTS === "1";

async function check(page: Page, name: string, width: number) {
  await page.waitForLoadState("networkidle");
  const overflow = await page.evaluate(() => {
    // The workbench scrolls inside <main>; public pages scroll the document.
    const main = document.querySelector("main");
    const doc = document.documentElement.scrollWidth - window.innerWidth;
    const inner = main ? main.scrollWidth - main.clientWidth : 0;
    return Math.max(doc, inner);
  });
  expect(overflow, `${name} overflows horizontally at ${width}px`).toBeLessThanOrEqual(1);
  if (SHOOT) {
    await page.waitForTimeout(400); // let entrance motion settle
    // Public pages scroll the document, so capture it all; the workbench scrolls inside <main>, so capture the viewport.
    const publicPage = name === "landing" || name === "login";
    if (publicPage) {
      // Sections animate in when scrolled into view; a full-page capture never scrolls, so walk the page first.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 600) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(150);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);
    }
    await page.screenshot({ path: `../docs/screenshots/${name}-${width}.png`, fullPage: publicPage });
  }
}

for (const width of WIDTHS) {
  test(`public pages at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await check(page, "landing", width);
    await page.goto("/login");
    await check(page, "login", width);
  });

  test(`workbench at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, "owner");
    await check(page, "overview", width);
    await page.goto("/app/search");
    await page.getByLabel("Claim text").fill(CLAIM);
    await page.getByRole("button", { name: "Search prior art" }).click();
    await expect(page.getByRole("region", { name: "Search results" })).toBeVisible({ timeout: 60_000 });
    await check(page, "search-results", width);
    await page.getByRole("link", { name: /Review evidence/ }).click();
    await expect(page.getByRole("heading", { name: "Search review" })).toBeVisible();
    await check(page, "search-review", width);
    await page.locator('a[href^="/app/documents/EP"]').first().click();
    await expect(page.getByRole("heading", { name: "Provenance" })).toBeVisible();
    await check(page, "document", width);
    await page.goto("/app/matters");
    await check(page, "matters", width);
    await page.goto("/app/explorer");
    await check(page, "explorer", width);
  });
}
