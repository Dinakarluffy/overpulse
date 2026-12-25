// The first model request takes longer than one ball interval and fails.
// Use only a disposable match with a local model stub.
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
let calls = 0,
  failedAt = 0;
const mf = new Miniflare(
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 0,
    cf: false,
    modules: true,
    scriptPath: ".local/bundle/index.js",
    compatibilityDate: "2026-06-01",
    durableObjects: {
      ROOM: { className: "MatchRoom", useSQLite: true },
      AUTH: { className: "Identity", useSQLite: true },
    },
    bindings: { LOCAL_ONLY: "false", LOCAL_PREVIEW: "true" },
    serviceBindings: {
      GRANITE_PREVIEW: async () => {
        calls++;
        await sleep(3800);
        failedAt = Date.now();
        return new Response(null, { status: 503 });
      },
    },
    outboundService: async () => new Response(null, { status: 403 }),
  }),
);
try {
  const res = await mf.dispatchFetch(
    "http://localhost/ws?matchId=demo&since=0",
    { headers: { Upgrade: "websocket" } },
  );
  const ws = res.webSocket;
  assert.ok(ws);
  const balls = [],
    patches = [];
  ws.addEventListener("message", (e) => {
    const event = JSON.parse(e.data);
    if (event.type === "ball") balls.push({ seq: event.seq, at: Date.now() });
    if (event.type === "commentary") patches.push(event);
  });
  ws.accept();
  const deadline = Date.now() + 20000;
  while (balls.length < 6 && Date.now() < deadline) await sleep(100);
  ws.close();
  const data = await (
    await mf.dispatchFetch("http://localhost/api/matches/demo/balls?since=0")
  ).json();
  assert.deepEqual(
    balls.slice(0, 6).map((b) => b.seq),
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    data.balls.slice(0, 6).map((b) => b.seq),
    [1, 2, 3, 4, 5, 6],
  );
  assert.equal(calls, 1, "provider cooldown");
  assert.equal(patches.length, 0);
  assert.ok(data.balls.every((b) => !b.commentary));
  assert.ok(
    balls[2].at < failedAt,
    "third ball reached the fan before provider failure",
  );
  const gap = Math.max(...balls.slice(1).map((b, i) => b.at - balls[i].at));
  console.log("Outage test, maximum arrival gap (ms)", gap);
  assert.ok(gap <= 3000);
  console.log(
    "PASS live scoring, history, factual fallback and backoff with no external calls",
  );
} finally {
  await mf.dispose();
}
