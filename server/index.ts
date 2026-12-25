import { Hono } from "hono";
import { MatchRoom } from "./room";
import { Identity, error } from "./auth";
export { MatchRoom, Identity };
export type Env = {
  ROOM: DurableObjectNamespace<MatchRoom>;
  AUTH: DurableObjectNamespace<Identity>;
  JWT_SECRET: string;
  ADMIN_ID?: string;
  AI?: Ai;
  GRANITE_PREVIEW?: Fetcher;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_DAILY_LIMIT?: string;
  GEMINI_RPM?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  LOCAL_ONLY?: string;
  LOCAL_PREVIEW?: string;
};
const app = new Hono<{ Bindings: Env }>();
app.use("*", async (c, next) => {
  const origin = c.req.header("Origin");
  if (origin && origin !== new URL(c.req.url).origin)
    return error(403, "Untrusted origin");
  if (Number(c.req.header("Content-Length") || 0) > 8192)
    return error(413, "Request too large");
  await next();
  if (c.res.status !== 101) c.header("Cache-Control", "no-store");
});
app.all("/api/auth/*", (c) =>
  c.env.AUTH.getByName("accounts").fetch(c.req.raw),
);
app.all("*", (c) => c.env.ROOM.getByName("demo").fetch(c.req.raw));
export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env) {
    await env.ROOM.getByName("demo").fetch("https://internal/init");
  },
};
