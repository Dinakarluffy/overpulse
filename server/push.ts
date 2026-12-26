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
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
  remove: z.boolean().optional(),
});
// Reserve some subrequests for commentary and match summaries on Workers Free.
const capacity = 40;
export function pushEnabled(env: Env) {
  return (
    env.LOCAL_ONLY !== "true" &&
    !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT)
  );
}
export function subscribe(
  env: Env,
  sql: SqlStorage,
  uid: string,
  input: unknown,
) {
  if (!pushEnabled(env)) return error(503, "Push disabled here");
  const data = subscription.safeParse(input);
  if (!data.success) return error(400, "Unsupported subscription");
  if (data.data.remove)
    sql.exec(
      "DELETE FROM subscriptions WHERE endpoint=? AND uid=?",
      data.data.endpoint,
      uid,
    );
  else {
    const existing = sql
      .exec(
        "SELECT uid FROM subscriptions WHERE endpoint=?",
        data.data.endpoint,
      )
      .toArray()[0];
    if (
      !existing &&
      Number(sql.exec("SELECT count(*) AS n FROM subscriptions").one().n) >=
        capacity
    )
      return error(
        503,
        "Wicket alerts are full for this free demo. Try again later.",
      );
    sql.exec(
      "INSERT OR REPLACE INTO subscriptions VALUES(?,?,?)",
      data.data.endpoint,
      uid,
      JSON.stringify(data.data),
    );
  }
  return Response.json({ ok: true });
}
type Registration = { endpoint: string; details: string };
async function deliver(
  env: Env,
  sql: SqlStorage,
  row: Registration,
  data: string,
) {
  try {
    const init = await buildPushPayload(
      { data, options: { ttl: 60 } },
      JSON.parse(row.details),
      {
        publicKey: env.VAPID_PUBLIC_KEY!,
        privateKey: env.VAPID_PRIVATE_KEY!,
        subject: env.VAPID_SUBJECT!,
      },
    );
    const res = await fetch(row.endpoint, {
      ...init,
      // Never forward a signed push to a redirect target. A 3xx fails res.ok.
      redirect: "manual",
      signal: AbortSignal.timeout(4500),
    });
    await res.body?.cancel();
    if (res.status === 404 || res.status === 410) {
      sql.exec(
        "DELETE FROM subscriptions WHERE endpoint=? AND details=?",
        row.endpoint,
        row.details,
      );
      return "expired";
    }
    return res.ok ? "accepted" : "failed";
  } catch {
    return "failed";
  }
}
export async function testAlert(
  env: Env,
  sql: SqlStorage,
  uid: string,
  input: unknown,
) {
  if (!pushEnabled(env)) return error(503, "Push disabled here");
  const parsed = z.object({ endpoint: z.string().max(1500) }).safeParse(input);
  if (!parsed.success) return error(400, "Select this device first.");
  const row = sql
    .exec<Registration>(
      "SELECT endpoint,details FROM subscriptions WHERE uid=? AND endpoint=?",
      uid,
      parsed.data.endpoint,
    )
    .toArray()[0];
  if (!row)
    return error(
      404,
      "No active alert for this account. Turn alerts off and on again.",
    );
  const result = await deliver(
    env,
    sql,
    row,
    JSON.stringify({
      test: true,
      text: "Test alert received. Wicket alerts are ready on this device.",
    }),
  );
  if (result === "expired")
    return error(410, "Subscription expired. Turn alerts off and on again.");
  if (result === "failed")
    return error(
      502,
      "The push service rejected the test or timed out. Please retry.",
    );
  return Response.json({ accepted: true });
}
export async function pushWicket(env: Env, sql: SqlStorage, b: Ball) {
  if (!pushEnabled(env)) return;
  const rows = sql
    .exec<Registration>(
      "SELECT endpoint,details FROM subscriptions LIMIT ?",
      capacity,
    )
    .toArray();
  const data = JSON.stringify({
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
  for (let i = 0; i < rows.length; i += 4) {
    const results = await Promise.all(
      rows.slice(i, i + 4).map((row) => deliver(env, sql, row, data)),
    );
    if (results.includes("failed"))
      console.warn("Wicket notification unavailable");
  }
}
