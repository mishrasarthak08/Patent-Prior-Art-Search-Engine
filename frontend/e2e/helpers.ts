import { expect, type Page } from "@playwright/test";

export const CLAIM =
  "1. A lithium secondary battery comprising: a positive electrode including a lithium nickel manganese cobalt oxide " +
  "having a nickel content of at least 80 mol%; a negative electrode comprising graphite; and an electrolyte solution " +
  "comprising fluoroethylene carbonate in an amount of 1 to 5 wt%.";

export async function demoPassword(page: Page): Promise<string> {
  const meta = await (await page.request.get("/api/v1/meta")).json();
  if (!meta.demo_mode) throw new Error("Backend is not in demo mode; e2e tests need the seeded demo accounts.");
  return meta.demo_password as string;
}

export async function login(page: Page, who: "owner" | "researcher" | "reviewer" | "viewer" | "partner") {
  const password = await demoPassword(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill(`${who}@demo.example.com`);
  await page.getByLabel("Password").fill(password);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/v1/auth/login") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
  if (response.status() === 429) {
    throw new Error(
      "Login was rate-limited. The e2e suite signs in many times from one address: start the backend " +
        "with AUTH_RATE_LIMIT=300/minute (rate limiting itself is covered by tests/api/test_auth.py).",
    );
  }
  expect(response.status(), "login response").toBe(200);
  await page.waitForURL(/\/app/);
  // Dismiss first-run onboarding if shown.
  const skip = page.getByRole("button", { name: "Skip" });
  if (await skip.isVisible({ timeout: 3000 }).catch(() => false)) await skip.click();
  await expect(page.locator("main#main")).toBeVisible();
}
