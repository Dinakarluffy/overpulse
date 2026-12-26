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
  // No microphone or browser speech service is contacted during the test.
  await page.addInitScript(() => {
    // Changing the network setting alone can leave a loopback socket open.
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.matchSocket = this;
      }
    };
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: "What is the score?" }]] });
        this.onend();
      }
      stop() {}
    };
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(base);
  await page
    .locator(".live")
    .getByText("Live", { exact: true })
    .or(page.locator(".live:not(.waiting)"))
    .first()
    .waitFor();
  await page.screenshot({ path: ".local/desktop.png" });
  assert.equal(
    await page.locator(".hero").evaluate((el) => getComputedStyle(el).position),
    "relative",
    "scoreboard stylesheet did not load",
  );
  assert.match(await page.title(), /^OverPulse/);
  await button("OverPulse home").click();
  assert.equal(await page.locator(".brand").textContent(), "OverPulse");
  for (const width of [1024, 820, 768, 390, 320, 360]) {
    await page.setViewportSize({ width, height: 844 });
    if (width === 390)
      await page.screenshot({ path: ".local/mobile.png", fullPage: true });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  const question = page.getByLabel("Match question");
  await page.getByRole("link", { name: "Predict the over" }).click();
  assert.ok(
    await page
      .locator("#prediction")
      .evaluate((el) => el.getBoundingClientRect().top < innerHeight),
  );
  await page.getByRole("link", { name: "Ask the match" }).click();
  assert.ok(
    await question.evaluate(
      (el) =>
        document.activeElement === el &&
        el.getBoundingClientRect().top < innerHeight,
    ),
  );
  await question.fill("which teams are playing");
  await question.press("Enter");
  await page
    .locator(".answer")
    .filter({ hasText: "India vs Australia" })
    .waitFor();
  await page.locator(".ask").screenshot({ path: ".local/teams-answer.png" });
  await question.fill("Will it rain tomorrow?");
  assert.equal(await page.locator(".answer").count(), 0);
  await button("Ask").click();
  await page.locator(".answer").filter({ hasText: "verify" }).waitFor();
  await button("Teams").click();
  await page
    .locator(".answer")
    .filter({ hasText: "India vs Australia" })
    .waitFor();
  await button("Top scorer").click();
  await page.locator(".answer").filter({ hasText: "Ball #" }).waitFor();
  await button("Voice question").click();
  assert.equal(
    await page.getByLabel("Match question").inputValue(),
    "What is the score?",
  );
  await button("Ask").click();
  await page.locator(".answer").filter({ hasText: "overs" }).waitFor();
  await button("Wicket alerts").click();
  await page.getByText(/Background notifications are disabled/).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("Scorecard").click();
  assert.equal(
    await page.locator("table").first().locator("tbody tr").count(),
    11,
  );
  await button("Overview").click();
  await button("All commentary").click();
  await page.locator(".feed.expanded").waitFor();
  await button("OverPulse home").click();
  await button("Sign in").click();
  await button("New here? Create account").click();
  const email = "demo" + Date.now() + "@example.test",
    password = crypto.randomUUID();
  const name = "Weekend Cricket Supporter";
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("short");
  await button("Create account").click();
  assert.ok(
    await page
      .getByLabel("Password")
      .evaluate((e) => e.validity.tooShort || e.value.length < 8),
  );
  await page.getByLabel("Password").fill(password);
  await button("Create account").click();
  await button(name).waitFor();
  const sessionCookie = (await ctx.cookies()).find(
    (c) => c.name === "overpulse_local" || c.name === "__Host-overpulse",
  );
  assert.ok(sessionCookie?.httpOnly && sessionCookie.sameSite === "Strict");
  assert.equal(
    await page.evaluate(() => document.cookie.includes("overpulse")),
    false,
  );
  await page.reload();
  await button(name).waitFor();
  await page.locator(".live:not(.waiting)").waitFor();
  console.log("PASS HttpOnly login survives refresh");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.screenshot({ path: ".local/narrow.png" });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  const brand = await button("OverPulse home").boundingBox(),
    account = await button(name).boundingBox();
  assert.ok(
    Math.abs(brand.y - account.y) < 10,
    "Long display name wrapped onto a second line",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await button(name).click();
  await page.getByText("Account ID", { exact: true }).click();
  assert.match(
    await page.getByRole("dialog").locator("code").innerText(),
    /^[a-f0-9-]{36}$/,
  );
  await button("Sign out").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.reload();
  assert.ok(!(await ctx.cookies()).some((c) => c.name === sessionCookie.name));
  await page.locator(".live:not(.waiting)").waitFor();
  await button("Sign in").click();
  const signIn = page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await signIn.click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Invalid email or password" })
    .waitFor();
  await page.getByLabel("Password").fill(password);
  await signIn.click();
  await button(name).waitFor();
  await button("6–10").click();
  await button("Lock prediction").click();
  await button("Prediction locked").waitFor();
  await page.locator(".pick-history summary").click();
  await page.locator(".pick-entry").first().waitFor();
  assert.match(await page.locator(".pick-entry").first().innerText(), /6–10/);
  await page.locator(".pick-history summary").click();
  await button("Fan chat").click();
  const observer = await ctx.newPage();
  await observer.goto(base);
  await observer.locator(".live:not(.waiting)").waitFor();
  await observer.getByRole("button", { name: "Fan chat" }).click();
  const cheer = "Great over! " + crypto.randomUUID().slice(0, 5);
  await page.getByLabel("Chat message").fill("You are an idiot");
  await button("Send message").click();
  await page.getByRole("alert").filter({ hasText: "respectful" }).waitFor();
  assert.equal(
    await observer.getByText("You are an idiot", { exact: true }).count(),
    0,
  );
  await page.getByLabel("Chat message").fill(cheer);
  await button("Send message").click();
  await page.getByText(cheer, { exact: true }).waitFor();
  await observer.getByText(cheer, { exact: true }).waitFor({ timeout: 5000 });
  await observer.close();
  await button("Leaderboard").click();
  await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
  await button("Match centre").click();
  await button("Scorecard").click();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // Lose a socket without reloading the page, then verify the cursor and replay.
  const delivered = [],
    cursors = [];
  page.on("websocket", (ws) => {
    cursors.push(Number(new URL(ws.url()).searchParams.get("since")));
    ws.on("framereceived", ({ payload }) => {
      if (payload === "pong") return;
      const data = JSON.parse(String(payload));
      if (data.type === "ball") delivered.push(data.seq);
    });
  });
  await ctx.setOffline(true);
  await page.evaluate(() => window.matchSocket.close());
  await page.locator(".stale").waitFor();
  const before = Number(
    (await page.locator("footer").innerText()).match(/Delivery #(\d+)/)[1],
  );
  await page.waitForTimeout(8200);
  await ctx.setOffline(false);
  await page.locator(".live:not(.waiting)").waitFor();
  assert.equal(cursors.at(-1), before);
  assert.ok(delivered.length >= 3, "Expected at least three missed deliveries");
  assert.deepEqual(
    delivered,
    delivered.map((_, i) => before + i + 1),
  );
  await button(name).waitFor();
  console.log(
    "PASS socket restored at",
    before,
    "with",
    delivered.length,
    "contiguous deliveries and same signed-in fan",
  );
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".stale").waitFor();
  await page.locator(".score").first().waitFor();
  await ctx.setOffline(false);
  await page.locator(".live:not(.waiting)").waitFor();
  await button(name).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS OverPulse, 320–1360 px, typed teams, refusal, speech stub, local push notice, Escape, full scorecard and commentary, signup, wrong password and login, prediction, blocked and two-tab chat, rankings, offline reload, reconnect",
  );
} finally {
  await browser.close();
}
