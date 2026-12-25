// Run the built app on loopback. Only the private service callback holds the
// Wrangler session. No workers.dev domain or public proxy is needed.
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { connectGranite } from "./cloudflare.mjs";

const bindings = parseEnv(readFileSync(".dev.vars", "utf8"));
if (bindings.LOCAL_ONLY !== "false" || !bindings.JWT_SECRET)
  throw Error(
    "Live AI requires LOCAL_ONLY=false and local signing keys in .dev.vars.",
  );
const run = connectGranite();
async function granite(req) {
  if (req.method !== "POST" || req.url !== "https://granite.local/run")
    return new Response(null, { status: 403 });
  try {
    const input = await req.json();
    if (input.max_tokens !== 38) return new Response(null, { status: 400 });
    const start = Date.now();
    const result = await run(input);
    const { neurons, prompt_tokens, completion_tokens } = result.usage ?? {};
    console.log(
      "Granite",
      JSON.stringify({
        ms: Date.now() - start,
        neurons,
        prompt_tokens,
        completion_tokens,
        deliveries: input.response_format.json_schema.required.length,
      }),
    );
    return Response.json({
      response: result.response ?? result.choices?.[0]?.message?.content,
    });
  } catch (e) {
    console.warn(
      "Granite unavailable",
      /^Granite HTTP \d+ \(code \d+\)$/.test(e.message) ? e.message : e.name,
    );
    return new Response(null, { status: 503 });
  }
}

const mf = new Miniflare(
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 8788,
    cf: false,
    modules: true,
    scriptPath: ".local/bundle/index.js",
    compatibilityDate: "2026-06-01",
    assets: {
      directory: "dist",
      run_worker_first: ["/api/*", "/ws"],
      routerConfig: { has_user_worker: true },
    },
    resourcePersistencePath: ".local/ai-preview",
    durableObjects: {
      ROOM: { className: "MatchRoom", useSQLite: true },
      AUTH: { className: "Identity", useSQLite: true },
    },
    bindings: { ...bindings, LOCAL_PREVIEW: "true" },
    serviceBindings: { GRANITE_PREVIEW: granite },
  }),
);
console.log("Local AI preview", (await mf.ready).origin);
process.once("SIGINT", () => mf.dispose());
