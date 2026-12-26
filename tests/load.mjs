import assert from "node:assert/strict";
import WebSocket from "ws";
const base = process.env.BASE_URL || "http://127.0.0.1:8787";
const size = Number(process.env.CLIENTS || 50),
  count = Number(process.env.BALLS || 100);
const snapshot = async () =>
  await (await fetch(base + "/api/matches/demo")).json();
// The server stamped its response sometime between the local send and receive.
// Bound the offset from the same clock that stamps balls. A one-millisecond
// allowance accounts for integer server timestamps. Never assume equal paths.
async function clockWindow() {
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const sent = performance.now();
    const response = await fetch(base + "/api/matches/demo", {
      cache: "no-store",
    });
    const received = performance.now();
    const server = Number(response.headers.get("X-Match-Time-Ms"));
    await response.arrayBuffer();
    assert.ok(
      response.ok && Number.isSafeInteger(server) && server > 0,
      "Missing match clock",
    );
    samples.push({
      low: sent - server - 1,
      high: received - server + 1,
      rtt: received - sent,
    });
  }
  return samples.sort((a, b) => a.rtt - b.rtt)[0];
}
const sleep = (n) => new Promise((r) => setTimeout(r, n));
const start = await snapshot();
await sleep(5600);
const before = await clockWindow();
const now = await snapshot();
assert.ok(now.lastSeq >= start.lastSeq + 2, "Idle alarm stopped");
const clients = [],
  latencies = [],
  arrivals = [],
  traffic = {},
  measured = [],
  live = [],
  replay = [];
function connect(since, feed, measure = false) {
  const ws = new WebSocket(
    base.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + since,
  );
  let ready = false;
  ws.on("message", (raw) => {
    const b = JSON.parse(raw);
    if (measure) {
      const type = (traffic[b.type] ??= { frames: 0, bytes: 0 });
      type.frames++;
      type.bytes += raw.length;
    }
    if (b.type === "state") {
      assert.equal(
        b.snapshot.lastSeq,
        feed.at(-1) ?? since,
        "Stale state frame",
      );
      ready = true;
    }
    if (b.type !== "ball") return;
    if (measure && feed.length < count) {
      latencies.push(Date.now() - Date.parse(b.occurredAt));
      const received = performance.now() - Date.parse(b.occurredAt);
      measured.push(received);
      arrivals.push({ seq: b.seq, received, ready });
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
const after = await clockWindow();
// Use the entire envelope of both probes to include observed clock drift.
// Earliest possible delivery creation gives the largest possible delay.
const earliest = Math.min(before.low, after.low);
const latest = Math.max(before.high, after.high);
const uncertainty = latest - earliest;
assert.ok(
  uncertainty < 1000,
  "Clock calibration too uncertain to verify the SLA",
);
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
const upper = measured.map((t) => t - earliest);
// Did the whole room lag, or did individual connections fall behind others
// receiving the same ball? This diagnostic never replaces the worst-case test.
const firstBySeq = new Map();
for (const a of arrivals) {
  if (a.ready)
    firstBySeq.set(
      a.seq,
      Math.min(firstBySeq.get(a.seq) ?? Infinity, a.received),
    );
}
if (firstBySeq.size)
  console.log("Synchronized connections", {
    sequences: firstBySeq.size,
    worstFirstArrivalUpperMs: Math.max(...firstBySeq.values()) - earliest,
    largestSameBallSpreadMs: Math.max(
      ...arrivals
        .filter((a) => a.ready)
        .map((a) => a.received - firstBySeq.get(a.seq)),
    ),
  });
for (const ready of [false, true]) {
  const group = arrivals.filter((a) => a.ready === ready);
  const slow = group.filter((a) => a.received - earliest >= 1000);
  if (group.length)
    console.log(ready ? "After socket sync" : "Before socket sync", {
      count: group.length,
      aboveOneSecondUpperBound: slow.length,
      confirmedLate: group.filter((a) => a.received - latest >= 1000).length,
      slowSequences: [...new Set(slow.map((a) => a.seq))].slice(0, 15),
      maxUpperMs: Math.max(...group.map((a) => a.received - earliest)),
    });
}
console.log("Traffic for measured clients", traffic);
const window = balls.filter((b) => b.seq >= now.lastSeq && b.seq <= seq.at(-1));
const gaps = window
  .slice(1)
  .map((b, i) => Date.parse(b.occurredAt) - Date.parse(window[i].occurredAt));
console.log({
  size,
  count,
  receipts: latencies.length,
  rawWallRange: [latencies[0], latencies.at(-1)],
  rawWallNegatives: latencies.filter((t) => t < 0).length,
  clockUncertaintyMs: uncertainty,
  minUpperMs: upper[0],
  p50UpperMs: upper[Math.ceil(upper.length * 0.5) - 1],
  p95UpperMs: upper[Math.ceil(upper.length * 0.95) - 1],
  maxUpperMs: upper.at(-1),
  longestGap: Math.max(...gaps),
  replay: replay.length,
});
assert.equal(latencies.length, size * count);
assert.ok(Math.max(...gaps) <= 3000);
assert.ok(
  upper[0] >= 0,
  "Receipt predates even the earliest calibrated creation time",
);
assert.ok(
  upper.at(-1) < 1000,
  "Cannot verify every delivery within one second",
);
console.log(
  "PASS calibrated sub-second delivery, idle progress, REST, replay and ordered fan-out",
);
