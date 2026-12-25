import assert from "node:assert/strict";
import WebSocket from "ws";
import { once } from "node:events";
const base = process.env.BASE_URL || "http://127.0.0.1:8787",
  path = "/api/matches/demo";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function get(endpoint, body, token, status = 200) {
  const r = await fetch(base + endpoint, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, status, endpoint);
  return r.json();
}
const signup = async (name) =>
  get(
    "/api/auth/signup",
    {
      email: crypto.randomUUID() + "@example.test",
      name,
      password: crypto.randomUUID(),
    },
    null,
    201,
  );
const a = await signup("Run tracker"),
  b = await signup("Late pick");
const until = Date.now() + 120000;
let m = await get(path);
while (
  !m.predictionTarget ||
  m.score.legalBalls % 6 >= 4 ||
  m.ended ||
  m.score.wickets >= 9 ||
  m.score.legalBalls > 100 ||
  (m.target && m.target - m.score.runs < 40)
) {
  if (Date.now() > until) throw Error("No suitable over in test window");
  await pause(1000);
  m = await get(path);
}
const target = { ...m.predictionTarget, bucket: "6-10" };
await get(path + "/predictions", target, a.token, 201);
const socket = (seq) =>
  new WebSocket(base.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + seq);
const before = socket(m.lastSeq);
const seqs = [];
before.on("message", (raw) => {
  const event = JSON.parse(raw);
  if (event.type === "ball") seqs.push(event.seq);
});
while (!seqs.length && Date.now() < until) await pause(100);
assert.ok(seqs.length);
before.close();
await once(before, "close");
await pause(7900);
const after = socket(seqs.at(-1));
let result,
  started = false;
after.on("message", (raw) => {
  const event = JSON.parse(raw);
  if (event.type === "ball") {
    seqs.push(event.seq);
    if (event.over === target.over && event.innings === target.innings)
      started = true;
  }
  if (event.type === "leaderboard")
    result = event.leaderboard.find((r) => r.id === a.user.id);
});
try {
  while (!started && Date.now() < until) await pause(150);
  assert.ok(started);
  await get(path + "/predictions", target, b.token, 409);
  while (!result && Date.now() < until) await pause(150);
  assert.ok(result, "No leaderboard event after completion");
  const { balls } = await get(path + "/balls?since=" + m.lastSeq);
  assert.deepEqual(
    seqs,
    balls.slice(0, seqs.length).map((x) => x.seq),
  );
  assert.equal(seqs.length, seqs.at(-1) - m.lastSeq);
  const over = balls.filter(
    (x) => x.over === target.over && x.innings === target.innings,
  );
  assert.equal(over.filter((x) => x.legal).length, 6);
  const runs = over.reduce((sum, x) => sum + x.batRuns + x.extras, 0);
  assert.equal(result.points, runs >= 6 && runs <= 10 ? 10 : 3);
  assert.equal(result.picks, 1);
  assert.equal(
    (await get(path + "/leaderboard")).leaderboard.find(
      (r) => r.id === a.user.id,
    ).points,
    result.points,
  );
  console.log(
    "PASS disconnected socket recovery, late pick rejection and settled leaderboard",
    { runs, points: result.points, delivered: seqs.length },
  );
} finally {
  after.close();
}
