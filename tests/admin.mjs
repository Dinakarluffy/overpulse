// Exercise real identity and role resolution against a disposable local Worker.
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const bindings = {
  JWT_SECRET: randomBytes(48).toString("hex"),
  LOCAL_ONLY: "true",
};
const options = {
  modules: true,
  scriptPath: ".local/bundle/index.js",
  compatibilityDate: "2026-06-01",
  durableObjects: {
    ROOM: { className: "MatchRoom", useSQLite: true },
    AUTH: { className: "Identity", useSQLite: true },
  },
  bindings,
};
const config = (worker) => convertV4MiniflareOptions({ ...worker, cf: false });
const mf = new Miniflare(config(options));
const login = { email: "admin@example.test", password: crypto.randomUUID() };
async function post(endpoint, data, token, code) {
  const r = await mf.dispatchFetch("http://localhost/api/" + endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(data),
  });
  assert.equal(r.status, code, endpoint);
  return r.json();
}
try {
  const fan = await post(
    "auth/signup",
    { ...login, name: "Operator" },
    null,
    201,
  );
  const path = "matches/demo/simulate";
  await post(path, {}, fan.token, 403);
  await mf.setOptions(
    config({ ...options, bindings: { ...bindings, ADMIN_ID: fan.user.id } }),
  );
  const admin = await post("auth/login", login, null, 200);
  assert.equal(admin.user.role, "admin");
  const b = await post(path, {}, admin.token, 200);
  assert.equal(b.type, "ball");
  await mf.setOptions(config(options));
  await post(path, {}, admin.token, 403);
  const res = await mf.dispatchFetch(
    "http://localhost/api/matches/demo/balls?since=" + (b.seq - 1),
  );
  assert.deepEqual((await res.json()).balls[0], b);
  console.log(
    "PASS fan rejected, configured admin simulated, revoked admin rejected and history persisted across Worker reload",
  );
} finally {
  await mf.dispose();
}
