// Deterministic fan journey with the built React app, real Worker and SQLite.
// The local subclass controls only the clock and simulator draws. No live APIs.
import { chromium } from "playwright-core";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { randomBytes } from "node:crypto";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
mkdirSync(".local", { recursive: true });
const bindings = {
  JWT_SECRET: randomBytes(48).toString("hex"),
  LOCAL_ONLY: "true",
};
const modules = [
  {
    type: "ESModule",
    path: "fixture.js",
    contents: `
    import {MatchRoom as RealRoom} from "./app.js";
    export {default,Identity} from "./app.js";
    const draws = [.01,.03,.01,.08,.5,.82,.05,.06,.2,...Array(10).fill(.08),.99,.82,.03,.5];
    export class MatchRoom extends RealRoom {
      async ensure() {}
      async alarm() {}
      tick(){
        const random = Math.random;
        Math.random = () => draws[this.history.match.lastSeq] ?? .2;
        try { return super.tick(); } finally { Math.random = random; }
      }
    }
  `,
  },
  {
    type: "ESModule",
    path: "app.js",
    contents: readFileSync(".local/bundle/index.js", "utf8"),
  },
];
const config = () =>
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 0,
    modules,
    cf: false,
    compatibilityDate: "2026-06-01",
    assets: {
      directory: "dist",
      run_worker_first: ["/api/*", "/ws"],
      routerConfig: { has_user_worker: true },
    },
    durableObjects: {
      ROOM: { className: "MatchRoom", useSQLite: true },
      AUTH: { className: "Identity", useSQLite: true },
    },
    bindings: { ...bindings },
    outboundService: () => new Response(null, { status: 403 }),
  });
const mf = new Miniflare(config());
const game = "/api/matches/demo";
let token, browser;
async function request(path, body) {
  const res = await mf.dispatchFetch("http://localhost" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
  });
  assert.ok(res.ok, path + " returned " + res.status);
  return res.json();
}
try {
  const account = {
    email: "umpire@example.test",
    password: crypto.randomUUID(),
  };
  const { user } = await request("/api/auth/signup", {
    ...account,
    name: "Umpire",
  });
  bindings.ADMIN_ID = user.id;
  await mf.setOptions(config());
  token = (await request("/api/auth/login", account)).token;
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 320, height: 740 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const text = (selector) => page.locator(selector).first().innerText();
  const ready = async () => {
    await page.goto((await mf.ready).href);
    await page.locator(".live:not(.waiting)").waitFor();
  };
  async function play(n) {
    for (let i = 0; i < n; i++) await request(game + "/simulate", {});
    const state = await request(game);
    await page
      .locator("footer")
      .filter({ hasText: "Delivery #" + state.lastSeq + " " })
      .waitFor();
    return state;
  }
  async function ask(question, expected) {
    const field = page.getByLabel("Match question");
    await field.fill(question);
    await field.press("Enter");
    await page.locator(".answer").filter({ hasText: "Ball #" }).waitFor();
    assert.match(await text(".answer"), expected, question);
  }
  // Capture the actual server response, then hold it while the socket advances.
  async function delayResponse(pattern) {
    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    await page.route(
      pattern,
      async (route) => {
        const response = await route.fetch();
        held.resolve(await response.json());
        await release.promise;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    return {
      async captured() {
        return Promise.race([
          held.promise,
          new Promise((_, reject) => {
            setTimeout(
              () => reject(Error("Missing request for " + pattern)),
              5500,
            ).unref();
          }),
        ]);
      },
      async deliver() {
        const delivered = page.waitForResponse(pattern);
        release.resolve();
        await (await delivered).finished();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
      },
    };
  }
  await ready();
  assert.match(await text(".topline"), /Fast demo.*2\.5s/);
  assert.match(await text(".over-recap"), /Powerplay/);
  await page.getByText(/Waiting for the opening delivery/).waitFor();
  await play(3);
  assert.match(await text(".score"), /3\/0\s*0\.0 ov/);
  assert.match(await text(".rates"), /Free hit/);
  assert.deepEqual(await page.locator(".delivery .over").allTextContents(), [
    "0.1",
    "0.1",
    "0.1",
  ]);
  assert.ok(await page.locator(".delivery .at").first().isVisible());
  await ask("How many runs this over?", /3 runs from 0 legal balls/);
  await play(2);
  assert.doesNotMatch(await text(".rates"), /Free hit/);
  await ask("Who's on strike?", /V\. Shah is on strike/);
  await play(4);
  await button("Commentary").click();
  assert.deepEqual(await page.locator(".delivery .over").allTextContents(), [
    "0.6",
    "0.5",
    "0.4",
    "0.3",
    "0.2",
    "0.1",
    "0.1",
    "0.1",
    "0.1",
  ]);
  assert.match(await text(".score"), /10\/0\s*1\.0 ov/);
  assert.match(await text(".over-recap"), /Over 1 · 10 runs · 0 wickets/);
  await ask("Last over", /10 runs/);
  await button("Fours").click();
  assert.equal(await page.locator(".delivery").count(), 1);
  await button("Sixes").click();
  await page.getByText("No sixes in this innings yet.").waitFor();
  await button("All").click();
  await request(game + "/predictions", { innings: 1, over: 2, bucket: "0-5" });
  await page.locator(".feed").screenshot({ path: ".local/over-review.png" });
  console.log(
    "PASS opening extras, repeated free hit, strike, legal count, byes and mobile commentary",
  );
  const first = await play(10);
  assert.equal(first.score.wickets, 10);
  await button("Wickets").click();
  assert.equal(await page.locator(".delivery").count(), 10);
  await button("All").click();
  const mine = (await request(game + "/predictions/me")).predictions[0];
  assert.equal(mine.runs, 0);
  assert.equal(mine.points, 10);
  assert.match(await text(".situation"), /Target 11/);
  await ask("How many runs has A. Rao scored?", /A\. Rao .*1 run off/);
  await ask("How many wickets has India lost?", /India .*10 wickets/);
  assert.match(await text(".recap"), /Australia chasing 11/);
  assert.match(await text(".recap"), /Top scorer/);
  assert.match(await text(".recap"), /Best bowling/);
  // A slow first-innings history response lands after the chase is already live.
  const history = await delayResponse("**/balls?since=*");
  await page.reload();
  await page.locator(".live:not(.waiting)").waitFor();
  await button("Commentary").click();
  assert.equal((await history.captured()).balls.length, 19);
  await play(1);
  await history.deliver();
  assert.match(await text(".situation"), /5 from 119 balls/);
  assert.match(await text(".recap"), /Starting rate 0\.55\/over/);
  assert.match(await text(".rates"), /RRR\s*0\.25/);
  assert.equal(
    await page.locator(".delivery").count(),
    1,
    "only chase commentary should remain",
  );
  console.log(
    "PASS delayed first-innings response cannot pollute chase commentary",
  );
  await button("Scorecard").click();
  await button("India 10/10").click();
  assert.equal(await page.locator(".tables small").count(), 10);
  assert.match(await text(".cardfoot"), /Extras 5/);
  assert.equal(await page.locator(".wickets>div").count(), 10);
  assert.equal(await page.locator(".form-bars>div").count(), 2);
  assert.equal(await page.locator(".highlights p").count(), 3);
  await page.locator(".tables").screenshot({ path: ".local/new-stats.png" });
  assert.equal(await page.locator(".strike").count(), 0);
  await play(1);
  assert.equal(
    await button("India 10/10").getAttribute("aria-pressed"),
    "true",
  );
  for (const width of [320, 360, 390, 768, 1024, 1360]) {
    await page.setViewportSize({ width, height: 850 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    assert.ok(
      await page
        .locator(".tables")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      "clipped table at " + width,
    );
    if (width === 360) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: ".local/chase-review.png" });
    }
  }
  await button("Australia 10/0").click();
  // The public question route allows five requests per ten seconds.
  await page.waitForTimeout(10100);
  await button("Dismiss summary").click();
  assert.equal(await page.locator(".recap").count(), 0);
  assert.equal(await page.locator(".strike").count(), 1);
  await ask("What is the target?", /Target 11\. 1 needed from 118 balls/);
  await ask("Who will win?", /verify/);
  // A cold Worker must recover the same completed innings from SQLite.
  await page.goto("about:blank");
  await mf.setOptions(config());
  assert.deepEqual((await request(game)).firstInnings.score, first.score);
  const board = await delayResponse("**/leaderboard");
  await ready();
  assert.equal((await board.captured()).leaderboard[0].points, 10);
  await button("Scorecard").click();
  await button("India 10/10").click();
  await play(1);
  assert.match(await text(".situation"), /Australia win/);
  assert.match(await text(".recap.final"), /Australia win by 10 wickets/);
  assert.doesNotMatch(await text(".rates"), /RRR|Free hit/);
  const next = await play(1);
  assert.equal(next.cycle, 2);
  assert.equal(next.firstInnings, undefined);
  assert.equal(next.previousMatch.second.score.runs, 11);
  assert.match(await text(".recap.final"), /Australia 11\/0/);
  assert.match(await text(".previous"), /Previous match scorecard/);
  await button("Previous match scorecard").click();
  await page.locator(".previous .innings button").first().click();
  assert.equal(await page.locator(".previous .wickets>div").count(), 10);
  await button("Previous match scorecard").click();
  assert.equal(await page.locator(".innings").count(), 0);
  assert.match(await text(".score"), /1\/0\s*0\.1 ov/);
  await board.deliver();
  await button("Leaderboard").click();
  assert.equal(await page.getByText("Umpire", { exact: true }).count(), 0);
  await page.getByText(/Make a prediction to enter/).waitFor();
  console.log(
    "PASS late rankings from the previous match cannot overwrite the new leaderboard",
  );
  assert.deepEqual(errors, []);
  await page.goto("about:blank");
  await mf.setOptions(config());
  await ready();
  assert.match(await text(".recap.final"), /Australia win by 10 wickets/);
  await ask(
    "What did Australia score in the previous match?",
    /Previous match .*Australia finished on 11\/0/,
  );
  await page.setViewportSize({ width: 360, height: 840 });
  await page.screenshot({ path: ".local/new-home.png", fullPage: true });
  await button("Dismiss summary").click();
  assert.match(await text(".previous"), /Australia win by 10 wickets/);
  await play(1);
  assert.equal(await page.locator(".recap").count(), 0);
  await play(34);
  assert.match(await text(".over-recap"), /Middle overs/);
  await play(54);
  assert.match(await text(".over-recap"), /Death overs/);
  await play(30);
  assert.match(await text(".recap"), /Australia chasing 2/);
  await play(5);
  assert.match(await text(".recap"), /Australia chasing 2/);
  await play(1);
  assert.equal(await page.locator(".recap").count(), 0);
  console.log(
    "PASS phase, completed over, target, chase, winner, dismissal and recap expiry",
  );
  console.log(
    "PASS filters, over chart, fall of wickets, prediction totals, archive after restart",
  );
  console.log(
    "PASS ten wickets, chase, both cards, reload, target, refusal, victory on a no-ball and clean next match",
  );
} finally {
  await browser?.close();
  await mf.dispose();
}
