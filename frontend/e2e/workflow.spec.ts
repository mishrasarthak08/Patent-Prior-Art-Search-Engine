import { expect, test } from "@playwright/test";
import { CLAIM, login } from "./helpers";

test("login page is not prefilled and lists demo accounts only in demo mode", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toHaveValue("");
  await expect(page.getByLabel("Password")).toHaveValue("");
  await expect(page.getByRole("heading", { name: /Demo accounts/ })).toBeVisible();
});

test("wrong password shows an error and no session is created", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("researcher@demo.example.com");
  await page.getByLabel("Password").fill("not-the-password-1A");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  const me = await page.request.get("/api/v1/auth/me");
  expect(me.status()).toBe(401);
});

test("unauthenticated visit to the app redirects to login", async ({ page }) => {
  await page.goto("/app/search");
  await page.waitForURL(/\/login\?next=/);
});

test("researcher: search, inspect evidence, review, export, open document", async ({ page }) => {
  await login(page, "researcher");
  // No credential material in browser storage.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toMatch(/token|eyJ/i);

  await page.goto("/app/search");
  await page.getByLabel("Claim text").fill(CLAIM);
  await page.getByRole("button", { name: "Search prior art" }).click();
  const results = page.getByRole("region", { name: "Search results" });
  await expect(results).toBeVisible({ timeout: 60_000 });
  await expect(results.getByText(/results · \d+ ms · corpus of 573 documents/)).toBeVisible();
  await expect(results.getByText("0 external calls")).toBeVisible();
  // Real EPO records with verified verbatim quotes.
  await expect(results.getByText("EPO source").first()).toBeVisible();
  await expect(results.getByText("verbatim").first()).toBeVisible();
  await expect(page.getByRole("table", { name: /Automated match level/ })).toBeVisible();

  await page.getByRole("link", { name: /Review evidence/ }).click();
  await page.waitForURL(/\/app\/searches\//);
  await expect(page.getByRole("heading", { name: "Search review" })).toBeVisible();

  // Record a partial acceptance with a note; it must show in the cell and in history.
  const firstNotes = page.getByPlaceholder("Reviewer notes (optional)").first();
  await firstNotes.fill("Covers the cathode only");
  await page.getByRole("button", { name: "Partially accepted" }).first().click();
  await expect(page.getByText(/by researcher@demo\.example\.com/).first()).toBeVisible();
  await page.getByRole("button", { name: /Review history \(1\)/ }).first().click();
  await expect(page.getByText("“Covers the cathode only”").first()).toBeVisible();

  // Markdown export preview carries the disclaimer and the review state.
  await page.getByRole("tab", { name: "Export" }).click();
  await page.getByText("Markdown", { exact: true }).click();
  await page.getByRole("button", { name: "Preview" }).click();
  const pre = page.locator("pre").first();
  await expect(pre).toContainText("PARTIAL");
  await expect(pre).toContainText("Nothing in this export is a legal opinion");

  // Document page with provenance.
  await page.getByRole("tab", { name: "Evidence review" }).click();
  await page.locator('a[href^="/app/documents/EP"]').first().click();
  await expect(page.getByRole("heading", { name: "Provenance" })).toBeVisible();
  await expect(page.getByText("EPO European Publication Server").or(page.getByText(/EPO/)).first()).toBeVisible();
});

test("confidential mode sends the header and the search reports no external AI", async ({ page }) => {
  await login(page, "researcher");
  await page.getByRole("switch", { name: /Confidential/ }).click();
  await expect(page.getByText(/Confidential mode: searches in this tab make no external AI calls/)).toBeVisible();
  await page.goto("/app/search");
  await page.getByLabel("Claim text").fill(CLAIM);
  await page.getByLabel(/Don’t save this search/).check();
  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/v1/search") && r.method() === "POST"),
    page.getByRole("button", { name: "Search prior art" }).click(),
  ]);
  expect(req.headers()["x-confidential-mode"]).toBe("true");
  expect(req.postDataJSON().claim).toBe(CLAIM);
  expect(req.url()).not.toContain("lithium");
  const results = page.getByRole("region", { name: "Search results" });
  await expect(results.getByText("no external AI")).toBeVisible({ timeout: 60_000 });
  await expect(results.getByText("not saved")).toBeVisible();
  await expect(page.getByRole("link", { name: /Review evidence/ })).toHaveCount(0);
});

test("viewer cannot search and does not see confidential matter content", async ({ page }) => {
  await login(page, "viewer");
  await page.goto("/app/search");
  await expect(page.getByText("Not available with your role")).toBeVisible();
  // Walled matters the viewer is not on are not even listed.
  await page.goto("/app/matters");
  await expect(page.getByRole("heading", { name: "High-nickel cathode landscape" })).toBeVisible();
  await expect(page.getByText("Solid electrolyte FTO (confidential)")).toHaveCount(0);
  // The server refuses too, not just the UI.
  const csrf = (await page.context().cookies()).find((c) => c.name === "pase_csrf")?.value ?? "";
  const r = await page.request.post("/api/v1/search", { data: { claim: CLAIM }, headers: { "X-CSRF-Token": csrf } });
  expect(r.status()).toBe(403);
});

test("session expiry sends the user back to login", async ({ page }) => {
  await login(page, "reviewer");
  await page.context().clearCookies();
  await page.goto("/app/searches");
  await page.waitForURL(/\/login/);
});
