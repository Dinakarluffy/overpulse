import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir(".local", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER || "chrome",
  headless: true,
});
const base = process.env.BASE_URL || "http://127.0.0.1:8787";
try {
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 960 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base);
  await page
    .locator(".live")
    .getByText("Live", { exact: true })
    .or(page.locator(".live:not(.waiting)"))
    .first()
    .waitFor();
  await page.screenshot({ path: ".local/desktop.png" });
  for (const width of [768, 390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    if (width === 390)
      await page.screenshot({ path: ".local/mobile.png", fullPage: true });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await button("Top scorer").click();
  await page.locator(".answer").filter({ hasText: "Ball #" }).waitFor();
  await button("Scorecard").click();
  assert.equal(
    await page.locator("table").first().locator("tbody tr").count(),
    11,
  );
  await button("Overview").click();
  await button("Sign in").click();
  await button("New here? Create account").click();
  await page.getByLabel("Display name").fill("Demo fan");
  await page.getByLabel("Email").fill("demo" + Date.now() + "@example.com");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await button("Create account").click();
  await button("Demo fan").waitFor();
  await button("Fan chat").click();
  await page.getByLabel("Chat message").fill("Great over!");
  await button("Send message").click();
  await page.getByText("Great over!", { exact: true }).last().waitFor();
  await button("Leaderboard").click();
  await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
  await button("Match centre").click();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".stale").waitFor();
  await page.locator(".score").first().waitFor();
  await ctx.setOffline(false);
  await page.locator(".live:not(.waiting)").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS desktop and mobile layout, Q&A, scorecard, signup, chat, rankings, offline reload, reconnect",
  );
} finally {
  await browser.close();
}
