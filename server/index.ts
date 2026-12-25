import { Hono } from "hono";
import { MatchRoom } from "./room";
export { MatchRoom };
export type Env = { ROOM: DurableObjectNamespace<MatchRoom> };
const app = new Hono<{ Bindings: Env }>();
app.all("*", (c) => c.env.ROOM.getByName("demo").fetch(c.req.raw));
export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env) {
    await env.ROOM.getByName("demo").fetch("https://internal/init");
  },
};
