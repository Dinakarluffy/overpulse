import { buildPushPayload } from "@block65/webcrypto-web-push";
import { z } from "zod";
import { error } from "./auth";
import type { Env } from "./index";
import type { Ball } from "../shared/cricket";
const subscription = z.object({
  endpoint: z
    .string()
    .max(1500)
    .refine((s) =>
      /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//.test(
        s,
      ),
    ),
  keys: z.object({ auth: z.string().max(150), p256dh: z.string().max(150) }),
  remove: z.boolean().optional(),
});
export function subscribe(
  env: Env,
  sql: SqlStorage,
  uid: string,
  input: unknown,
) {
  if (env.LOCAL_ONLY === "true" || !env.VAPID_PUBLIC_KEY)
    return error(503, "Push disabled here");
  const data = subscription.safeParse(input);
  if (!data.success) return error(400, "Unsupported subscription");
  if (data.data.remove)
    sql.exec(
      "DELETE FROM subscriptions WHERE endpoint=? AND uid=?",
      data.data.endpoint,
      uid,
    );
  else
    sql.exec(
      "INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)",
      data.data.endpoint,
      uid,
      JSON.stringify(data.data),
    );
  return Response.json({ ok: true });
}
export async function pushWicket(env: Env, sql: SqlStorage, b: Ball) {
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = env;
  if (env.LOCAL_ONLY === "true" || !privateKey || !publicKey || !subject)
    return;
  const rows = sql.exec("SELECT * FROM subscriptions LIMIT 40").toArray();
  for (const row of rows) {
    try {
      const message = JSON.stringify({
        text:
          b.batter +
          " out! " +
          b.score.runs +
          "/" +
          b.score.wickets +
          " · " +
          b.score.overs +
          " overs",
        seq: b.seq,
      });
      const init = await buildPushPayload(
        { data: message, options: { ttl: 60 } },
        JSON.parse(String(row.details)),
        { publicKey, privateKey, subject },
      );
      const res = await fetch(String(row.endpoint), {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(3000),
      });
      if ([404, 410].includes(res.status))
        sql.exec("DELETE FROM subscriptions WHERE endpoint=?", row.endpoint);
    } catch {
      console.warn("Wicket notification unavailable");
    }
  }
}
