import { base, wsUrl } from "./smoke.mjs";
import WebSocket from "ws";
import { once } from "node:events";
import assert from "node:assert/strict";
const game = "/api/matches/demo";
const email = "fan" + Date.now() + "@example.com";
const login = { email, password: crypto.randomUUID() };
const signup = { ...login, name: "Test fan" };
async function request(path, data, token) {
  const res = await fetch(base + path, {
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  return { status: res.status, body };
}
async function check(code, path, data, token) {
  const { status, body } = await request(path, data, token);
  assert.equal(status, code, path + " " + (body.error?.message ?? status));
  return body;
}
await check(400, "/api/auth/signup", { ...signup, role: "admin" });
const { token, user } = await check(201, "/api/auth/signup", signup);
assert.ok(token && user.role === "fan" && !user.password);
await check(409, "/api/auth/signup", signup);
await check(401, "/api/auth/login", {
  ...login,
  password: crypto.randomUUID(),
});
assert.equal((await check(200, "/api/auth/login", login)).user.id, user.id);
await check(401, game + "/simulate", {});
await check(403, game + "/simulate", {}, token);
await check(401, game + "/chat", { text: "test" }, token + "x");
await check(400, game + "/balls?since=-2");
await check(404, "/api/matches/missing");
const { lastSeq } = await check(200, game);
const socket = new WebSocket(wsUrl + lastSeq);
const events = [];
socket.on("message", (s) => events.push(JSON.parse(s)));
await once(socket, "open");
await check(422, game + "/chat", { text: "you are an idiot" }, token);
for (let i = 0; i < 4; i++)
  await check(201, game + "/chat", { text: "Good cricket " + i }, token);
await check(429, game + "/chat", { text: "Too many" }, token);
const { answer } = await check(200, game + "/ask", {
  question: "Who is the top scorer?",
});
assert.match(answer, /\bruns?\b|yet/);
assert.match(
  (await check(200, game + "/ask", { question: "which teams are playing" }))
    .answer,
  /India vs Australia/,
);
assert.match(
  (await check(200, game + "/ask", { question: "Will it rain tomorrow?" }))
    .answer,
  /verify/,
);
assert.ok((await check(200, game + "/leaderboard")).leaderboard);
await check(400, game + "/predictions", { bucket: "bad" }, token);
let m = await check(200, game);
while (!m.predictionTarget || m.score.legalBalls % 6 >= 5 || m.ended) {
  await new Promise((r) => setTimeout(r, 800));
  m = await check(200, game);
}
const p = { ...m.predictionTarget, bucket: "6-10" };
const race = await Promise.all(
  Array.from({ length: 20 }, () => request(game + "/predictions", p, token)),
);
assert.equal(race.filter((x) => x.status === 201).length, 1);
assert.equal(race.filter((x) => x.status === 409).length, 19);
assert.equal(
  (await check(200, game + "/predictions/me", undefined, token)).predictions[0]
    .bucket,
  p.bucket,
);
assert.equal(
  events.filter((e) => e.type === "chat" && e.message.name === signup.name)
    .length,
  4,
);
assert.ok(!events.some((e) => e.message?.text.includes("idiot")));
socket.close();
// Ask is limited per address, so the next browser run shares this same window.
// Exercise the boundary, then leave the test origin ready for a new fan.
for (let i = 0; i < 2; i++)
  await check(200, game + "/ask", { question: "Score?" });
await check(429, game + "/ask", { question: "Score?" });
await new Promise((resolve) => setTimeout(resolve, 10100));
console.log(
  "PASS validation, auth, roles, abuse, rolling limit, chat fan-out, Q&A, 20-way prediction race",
);
