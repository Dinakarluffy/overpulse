import assert from "node:assert/strict";
import WebSocket from "ws";
const base = process.env.BASE_URL || "http://127.0.0.1:8787";
const size = Number(process.env.CLIENTS || 50),
  count = Number(process.env.BALLS || 100);
const snapshot = async () =>
  await (await fetch(base + "/api/matches/demo")).json();
const sleep = (n) => new Promise((r) => setTimeout(r, n));
const start = await snapshot();
await sleep(5600);
const now = await snapshot();
assert.ok(now.lastSeq >= start.lastSeq + 2, "Idle alarm stopped");
const clients = [],
  latencies = [],
  measured = [],
  live = [],
  replay = [];
function connect(since, feed, measure = false) {
  const ws = new WebSocket(
    base.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + since,
  );
  ws.on("message", (raw) => {
    const b = JSON.parse(raw);
    if (b.type !== "ball") return;
    if (measure && feed.length < count) {
      latencies.push(Date.now() - Date.parse(b.occurredAt));
      measured.push(
        performance.timeOrigin + performance.now() - Date.parse(b.occurredAt),
      );
    }
    feed.push(b.seq);
  });
  clients.push(ws);
  return ws;
}
for (let i = 0; i < size; i++) {
  const feed = [];
  live.push(feed);
  connect(now.lastSeq, feed, true);
}
connect(Math.max(0, now.lastSeq - 130), replay);
const deadline = Date.now() + count * 3000 + 7000;
while (Date.now() < deadline && live.some((arr) => arr.length < count))
  await sleep(100);
clients.forEach((c) => c.close());
const { balls } = await (
  await fetch(
    base + "/api/matches/demo/balls?since=" + Math.max(0, now.lastSeq - 130),
  )
).json();
const expected = balls.map((b) => b.seq);
assert.deepEqual(
  expected,
  Array.from(
    { length: balls.length },
    (_, i) => Math.max(0, now.lastSeq - 130) + i + 1,
  ),
);
const seq = expected.filter((n) => n > now.lastSeq).slice(0, count);
assert.equal(seq.length, count);
for (const feed of live) assert.deepEqual(feed.slice(0, count), seq);
assert.deepEqual(
  replay.slice(0, expected.indexOf(seq.at(-1)) + 1),
  expected.slice(0, expected.indexOf(seq.at(-1)) + 1),
);
latencies.sort((a, b) => a - b);
measured.sort((a, b) => a - b);
const window = balls.filter((b) => b.seq >= now.lastSeq && b.seq <= seq.at(-1));
const gaps = window
  .slice(1)
  .map((b, i) => Date.parse(b.occurredAt) - Date.parse(window[i].occurredAt));
console.log({
  size,
  count,
  receipts: latencies.length,
  min: latencies[0],
  negatives: latencies.filter((t) => t < 0).length,
  performanceClockRange: [measured[0], measured.at(-1)],
  p95: latencies[Math.ceil(latencies.length * 0.95) - 1],
  max: latencies.at(-1),
  longestGap: Math.max(...gaps),
  replay: replay.length,
});
assert.equal(latencies.length, size * count);
assert.ok(Math.max(...gaps) <= 3000);
assert.ok(latencies.at(-1) < 1000 && latencies[0] >= 0);
console.log(
  "PASS same-machine timestamps, idle progress, REST, replay and ordered fan-out",
);
