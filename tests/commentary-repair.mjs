// Simulate a cold restart with two old unannotated balls. No live credentials.
import assert from "node:assert/strict";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";

let calls = 0;
const config = (local) =>
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 0,
    cf: false,
    compatibilityDate: "2026-06-01",
    modules: [
      {
        type: "ESModule",
        path: "fixture.js",
        contents: `
      import { MatchRoom as Room } from "./app.js";
      export { Identity,default } from "./app.js";
      export class MatchRoom extends Room {
        async ensure() {}
        async alarm() {}
        async fetch(req) {
          const path=new URL(req.url).pathname;
          if(path==="/seed") {
            const saved=Math.random;
            Math.random=()=>0.2;
            try{for(let i=0;i<14;i++)this.tick()}finally{Math.random=saved}
            return new Response("ok");
          }
          if(path==="/check") {
            await this.repairCommentary();
            return new Response("ok");
          }
          return super.fetch(req);
        }
      }
    `,
      },
      {
        type: "ESModule",
        path: "app.js",
        contents: readFileSync(".local/bundle/index.js", "utf8"),
      },
    ],
    durableObjects: {
      ROOM: { className: "MatchRoom", useSQLite: true },
      AUTH: { className: "Identity", useSQLite: true },
    },
    bindings: { LOCAL_ONLY: String(local) },
    serviceBindings: {
      GRANITE_PREVIEW: async () => {
        calls++;
        return Response.json({
          response: { a: "Dot ball from P.", b: "Dot ball from P." },
        });
      },
    },
    outboundService: () => new Response(null, { status: 403 }),
  });
const mf = new Miniflare(config(true));
async function read(path) {
  const r = await mf.dispatchFetch("http://localhost" + path);
  assert.equal(r.status, 200, path);
  return r;
}
const history = async () =>
  (await (await read("/api/matches/demo/balls?since=0")).json()).balls;
try {
  await read("/seed");
  const before = await history();
  assert.equal(before.length, 14);
  assert.ok(before.every((b) => !b.commentary));
  await mf.setOptions(config(false));
  await read("/check");
  await read("/check");
  assert.equal(calls, 1);
  await mf.setOptions(config(true));
  const after = await history();
  assert.deepEqual(
    after.filter((b) => b.commentary).map((b) => b.seq),
    [1, 2],
  );
  for (const b of after.slice(0, 2)) {
    assert.equal(b.commentary, "Dot ball from " + b.bowler + ".");
    assert.equal(b.source, "fresh");
  }
  assert.deepEqual(
    after.map(({ commentary, provider, source, ...ball }) => ball),
    before,
  );
  console.log(
    "PASS restart repairs missing commentary once, leaves recent deliveries alone and preserves all scores",
  );
} finally {
  await mf.dispose();
}
