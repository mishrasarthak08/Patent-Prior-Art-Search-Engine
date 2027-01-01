import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CLAIM, login } from "./helpers";

async function audit(page: Page, name: string) {
  const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const serious = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (serious.length) {
    console.log(
      `${name}:\n` +
        serious.map((v) => `  ${v.id} (${v.impact}): ${v.help}\n    ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n    ")}`).join("\n"),
    );
  }
  expect(serious, `${name} has serious/critical accessibility violations`).toEqual([]);
}

test("public pages", async ({ page }) => {
  for (const path of ["/", "/login", "/register", "/forgot-password", "/documentation", "/security", "/privacy"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await audit(page, path);
  }
});

test("workbench pages", async ({ page }) => {
  await login(page, "owner");
  for (const path of ["/app", "/app/searches", "/app/matters", "/app/explorer", "/app/saved", "/app/team", "/app/audit", "/app/settings"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await audit(page, path);
  }
  await page.goto("/app/search");
  await page.getByLabel("Claim text").fill(CLAIM);
  await page.getByRole("button", { name: "Search prior art" }).click();
  await expect(page.getByRole("region", { name: "Search results" })).toBeVisible({ timeout: 60_000 });
  await audit(page, "/app/search (results)");
  await page.locator('a[href^="/app/documents/EP"]').first().click();
  await expect(page.getByRole("heading", { name: "Provenance" })).toBeVisible();
  await audit(page, "/app/documents/[id]");
});
