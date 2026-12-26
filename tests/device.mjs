// Isolated Worker and browser context. No account keys, real microphone or
// external notification endpoints are used. Outbound fetches end in this file.
import { chromium } from "playwright-core";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { createECDH, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const keys = createECDH("prime256v1");
keys.generateKeys();
const browserKey = createECDH("prime256v1");
browserKey.generateKeys();
const endpoint = "https://fcm.googleapis.com/fcm/send/local-fixture";
const subscription = {
  endpoint,
  keys: {
    p256dh: browserKey.getPublicKey().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  },
};
const sent = [];
let status = 201;
const bindings = {
  JWT_SECRET: randomBytes(48).toString("hex"),
  LOCAL_ONLY: "false",
  VAPID_PUBLIC_KEY: keys.getPublicKey().toString("base64url"),
  VAPID_PRIVATE_KEY: keys.getPrivateKey().toString("base64url"),
  VAPID_SUBJECT: "mailto:notifications@example.test",
};
const config = () =>
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 0,
    cf: false,
    compatibilityDate: "2026-06-01",
    modules: [
      {
        type: "ESModule",
        path: "fixture.js",
        contents:
          'import {MatchRoom as Room} from "./app.js";export {Identity,default} from "./app.js";' +
          "export class MatchRoom extends Room {async ensure(){} async alarm(){} tick(){const old=Math.random;Math.random=()=>.08;try{return super.tick()}finally{Math.random=old}}}",
      },
      {
        type: "ESModule",
        path: "app.js",
        contents: readFileSync(".local/bundle/index.js", "utf8"),
      },
    ],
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
    outboundService: async (req) => {
      if (req.url !== endpoint) return new Response(null, { status: 403 });
      sent.push({
        size: (await req.arrayBuffer()).byteLength,
        encoding: req.headers.get("content-encoding"),
        signed: req.headers.has("authorization"),
      });
      return new Response(null, { status });
    },
  });
const mf = new Miniflare(config());
let browser;
const game = "/api/matches/demo/";
const account = { email: "alerts@example.test", password: crypto.randomUUID() };
async function post(path, data, token, expected = 200) {
  const response = await mf.dispatchFetch("http://localhost" + path, {
    method: "POST",
    body: JSON.stringify(data),
    headers: {
      "content-type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
  });
  assert.equal(response.status, expected, path);
  return response.json();
}
try {
  const { user } = await post(
    "/api/auth/signup",
    { ...account, name: "Alert fixture" },
    null,
    201,
  );
  bindings.ADMIN_ID = user.id;
  await mf.setOptions(config());
  const { token } = await post("/api/auth/login", account);
  const other = await post(
    "/api/auth/signup",
    { ...account, email: "other@example.test", name: "Other" },
    null,
    201,
  );
  await post(game + "push/test", { endpoint }, null, 401);
  await post(game + "push/test", { endpoint }, token, 404);
  await post(
    game + "push",
    { ...subscription, keys: { auth: "bad", p256dh: "bad" } },
    token,
    400,
  );
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    headless: true,
  });
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 800 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.addInitScript((sub) => {
    window.SpeechRecognition = class {
      start() {
        window.recognizer = this;
      }
      abort() {
        this.onend();
      }
    };
    Object.defineProperty(Notification, "permission", {
      get: () => window.mockPermission ?? "denied",
    });
    Notification.requestPermission = async () => {
      if (!navigator.userActivation.isActive) throw Error("Missing user tap");
      window.prompted = true;
      return (window.mockPermission = "granted");
    };
    let current;
    PushManager.prototype.getSubscription = async () => current;
    PushManager.prototype.subscribe = async (options) => {
      if (!options.userVisibleOnly || !options.applicationServerKey)
        throw Error("Missing subscription parameters");
      return (current = {
        endpoint: sub.endpoint,
        toJSON: () => sub,
        unsubscribe: async () => {
          current = null;
          return true;
        },
      });
    };
    // Drop one live message without closing TCP. Release the late original
    // after HTTP recovery to check that the client never displays it twice.
    window.sockets = [];
    window.WebSocket = class extends WebSocket {
      constructor(url) {
        super(url);
        window.sockets.push(this);
      }
      set onmessage(fn) {
        super.onmessage = (e) => {
          if (window.dropNext && JSON.parse(e.data).type === "ball") {
            window.dropNext = false;
            window.release = () => fn(e);
            return;
          }
          fn(e);
        };
      }
    };
  }, subscription);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  await page.goto((await mf.ready).href);
  await page.locator(".live:not(.waiting)").waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await post(game + "simulate", {}, token);
  await page.locator("footer").filter({ hasText: "Delivery #1 " }).waitFor();
  await page.evaluate(() => (window.dropNext = true));
  const recovery = page.waitForResponse("**/balls?since=1");
  await post(game + "simulate", {}, token);
  await recovery;
  await page.locator("footer").filter({ hasText: "Delivery #2 " }).waitFor();
  await page.evaluate(() => window.release());
  assert.equal(await page.locator(".delivery").count(), 2);
  console.log("PASS silent WebSocket stall, HTTP recovery and late duplicate");
  await page.evaluate(() => {
    const old = window.sockets.at(-1);
    window.closeOriginal = old.close.bind(old);
    old.close = () => {};
  });
  await page.waitForFunction(
    () => window.sockets.length >= 2 && window.sockets.at(-1).readyState === 1,
  );
  await page.locator(".live:not(.waiting)").waitFor();
  assert.equal(
    await page.evaluate(() =>
      new URL(window.sockets.at(-1).url).searchParams.get("since"),
    ),
    "2",
  );
  await page.evaluate(() => window.closeOriginal());
  console.log(
    "PASS stalled close handshake does not prevent a new connection at the last verified sequence",
  );
  await btn("Voice question").click();
  await btn("Cancel voice input").waitFor();
  await page.evaluate(() =>
    window.recognizer.onerror({ error: "not-allowed" }),
  );
  await page.getByText(/Microphone access is blocked/).waitFor();
  await btn("Voice question").click();
  await page.evaluate(() => window.recognizer.onend());
  await page.getByText(/No speech detected/).waitFor();
  await btn("Voice question").click();
  await page.evaluate(() => window.recognizer.onerror({ error: "network" }));
  await page.getByText(/Speech recognition could not connect/).waitFor();
  await btn("Voice question").click();
  await btn("Cancel voice input").click();
  await page.evaluate(() =>
    window.recognizer.onresult({ results: [[{ transcript: "late result" }]] }),
  );
  assert.equal(await page.getByLabel("Match question").inputValue(), "");
  await btn("Voice question").click();
  await page.evaluate(() =>
    window.recognizer.onresult({
      results: [[{ transcript: "Who is on strike?" }]],
    }),
  );
  await btn("Voice question").waitFor();
  assert.equal(
    await page.getByLabel("Match question").inputValue(),
    "Who is on strike?",
  );
  assert.equal(await page.locator(".answer").count(), 0);
  await btn("Ask").click();
  await page
    .locator(".answer")
    .filter({ hasText: /is on strike/ })
    .waitFor();
  console.log(
    "PASS simulated speech denial, cancel, stale transcript, editable question and verified answer",
  );
  await btn("Sign in").click();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await btn("Alert fixture").waitFor();
  await btn("Wicket alerts").click();
  await btn("Enable wicket alerts").click();
  await page.getByText(/Allow notifications in site settings/).waitFor();
  await page.evaluate(() => (window.mockPermission = "default"));
  await btn("Enable wicket alerts").click();
  await btn("Send test alert").waitFor();
  assert.equal(await page.evaluate(() => window.prompted), true);
  // Keep this window together so the test is independent of browser startup.
  for (let i = 0; i < 5; i++)
    await post(game + "push/test", { endpoint }, other.token, 404);
  await post(game + "push/test", { endpoint }, other.token, 429);
  assert.equal(sent.length, 0);
  const reply = page.waitForResponse("**/push/test");
  await btn("Send test alert").click();
  const res = await reply;
  assert.equal(res.status(), 200, await res.text());
  await page.getByText(/Push service accepted/).waitFor();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].encoding, "aes128gcm");
  assert.ok(sent[0].size > 100 && sent[0].signed);
  await page
    .getByRole("dialog")
    .screenshot({ path: ".local/alert-dialog.png" });
  await btn("Turn off alerts").click();
  await btn("Enable wicket alerts").waitFor();
  await post(game + "push/test", { endpoint }, token, 404);
  await btn("Enable wicket alerts").click();
  await btn("Send test alert").waitFor();
  assert.deepEqual(errors, []);
  // Exercise the real installed service worker, capturing the notification
  // at the OS boundary. This browser has no real push subscription.
  const worker = ctx.serviceWorkers()[0];
  await worker.evaluate(() => {
    self.shown = [];
    self.registration.showNotification = async (title, options) => {
      self.shown.push({ title, options });
    };
  });
  const control = await ctx.newPage();
  await control.goto((await mf.ready).origin + "/icon.svg");
  const cdp = await ctx.newCDPSession(control);
  let registration;
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    registration =
      registrations.find((r) => r.scopeURL === page.url()) ?? registration;
  });
  await cdp.send("ServiceWorker.enable");
  for (let i = 0; i < 25 && !registration; i++)
    await new Promise((resolve) => setTimeout(resolve, 80));
  assert.ok(registration, "Service worker registration unavailable");
  await page.close();
  for (const data of [
    { text: "Test received", test: true },
    { seq: 3, text: "Wicket at 0.3" },
  ]) {
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: (await mf.ready).origin,
      registrationId: registration.registrationId,
      data: JSON.stringify(data),
    });
  }
  for (
    let i = 0;
    i < 25 && (await worker.evaluate(() => self.shown.length)) < 2;
    i++
  )
    await new Promise((resolve) => setTimeout(resolve, 80));
  const shown = await worker.evaluate(() => self.shown);
  assert.equal(shown.length, 2);
  assert.ok(
    shown.some(
      (n) =>
        n.options.tag === "overpulse-test" && n.title.includes("Test alert"),
    ),
  );
  assert.ok(
    shown.some(
      (n) => n.options.tag === "wicket-3" && n.options.body === "Wicket at 0.3",
    ),
  );
  console.log(
    "PASS Chrome background push events with the match page closed, intercepted before OS display",
  );
  assert.equal((await post(game + "simulate", {}, token)).wicket, true);
  for (let i = 0; i < 30 && sent.length < 2; i++)
    await new Promise((r) => setTimeout(r, 100));
  assert.equal(sent.length, 2);
  assert.equal(sent[1].encoding, "aes128gcm");
  assert.ok(sent[1].size > 100 && sent[1].signed);
  status = 410;
  await post(game + "push/test", { endpoint }, token, 410);
  await post(game + "push/test", { endpoint }, token, 404);
  console.log(
    "PASS permissions, opt-in/out, owner-only test, signed encrypted send to mock transport after tab closed, 410 cleanup",
  );
} finally {
  await browser?.close();
  await mf.dispose();
}
