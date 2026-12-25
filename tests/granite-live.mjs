// Opt-in loopback test against npm run dev:ai. No real accounts or chat needed.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
if (!process.argv.includes("--live"))
  throw Error(
    "Start npm run dev:ai, then npm run granite-test -- --live (uses real Cloudflare quota).",
  );
const base = "http://127.0.0.1:8788";
const game = base + "/api/matches/demo";
const current = await (await fetch(game)).json();
assert.equal(current.granite, true, "Run the private AI preview first");
const browser = await chromium.launch({
  channel: process.env.BROWSER || "chrome",
  headless: true,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const balls = [],
    patches = new Map(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (payload === "pong") return;
      const obj = JSON.parse(String(payload));
      if (obj.type === "ball")
        balls.push({ ...obj, delay: Date.now() - Date.parse(obj.occurredAt) });
      if (obj.type === "commentary")
        patches.set(obj.ballSeq, { ...obj, at: Date.now() });
    }),
  );
  await page.goto(base);
  const start = Date.now();
  const n = 12;
  while (
    Date.now() - start < 41000 &&
    (balls.length < n || !patches.has(balls[n - 1].seq))
  )
    await new Promise((r) => setTimeout(r, 100));
  assert.ok(balls.length >= n, "Missing live balls");
  const sample = balls.slice(0, n);
  const { balls: stored } = await (
    await fetch(game + "/balls?since=" + (sample[0].seq - 1))
  ).json();
  const fresh = sample.filter(
    (b) =>
      patches.get(b.seq)?.provider === "Granite" &&
      patches.get(b.seq)?.source === "fresh",
  );
  const worst = Math.max(...sample.map((b) => b.delay));
  const visible = await page
    .locator(".delivery small")
    .filter({ hasText: "Granite" })
    .count();
  console.log(
    "Fresh",
    fresh.length,
    "of",
    n,
    "visible",
    visible,
    "max score delay (ms)",
    worst,
  );
  console.log(
    "Max commentary delay (ms)",
    Math.max(
      ...fresh.map((b) => patches.get(b.seq).at - Date.parse(b.occurredAt)),
    ),
  );
  for (const b of sample) {
    const note = patches.get(b.seq);
    console.log(
      b.seq,
      b.wicket ? "wicket" : b.extraType || b.batRuns,
      note?.commentary ?? "factual only",
    );
  }
  assert.equal(fresh.length, n);
  assert.ok(visible > 0);
  assert.ok(worst < 1000);
  assert.deepEqual(errors, []);
  for (const [i, b] of sample.entries()) {
    assert.equal(b.seq, sample[0].seq + i);
    assert.equal(stored[i].seq, b.seq);
    assert.equal(stored[i].commentary, patches.get(b.seq).commentary);
    assert.equal(stored[i].provider, "Granite");
    assert.equal(stored[i].source, "fresh");
    assert.ok(!/[{}]|\b[BP]\b(?!\.)/.test(stored[i].commentary));
  }
  console.log("PASS mobile UI, WebSocket, persistence and delivery sequence");
} finally {
  await browser.close();
}
