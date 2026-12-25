import { phrases, validateLine } from "./ai";
import type { Env } from "./index";
import type { Ball } from "../shared/cricket";
import type { Line } from "../shared/api";

// Compact placeholders avoid sending player names or wasting output tokens.
function options(ball: Ball) {
  return phrases(ball).map((p) =>
    p
      .replace("{batter}", "B")
      .replace("{bowler}", "P")
      .replace("{extra}", ball.extraType ?? "")
      .replace("{runs}", String(ball.batRuns)),
  );
}

export function graniteInput(balls: Ball[]) {
  const keys = balls.map((_, i) => (i === 0 ? "a" : "b"));
  const facts = balls.map(
    (b, i) =>
      keys[i] +
      ": " +
      (b.wicket ? "wicket" : b.extraType || b.batRuns + " runs"),
  );
  return {
    messages: [
      {
        role: "user",
        content:
          "Cricket commentary. One line per ball. Vary wording. B bats, P bowls. Compact JSON only.\n" +
          facts.join("\n"),
      },
    ],
    response_format: {
      type: "json_schema" as const,
      json_schema: {
        type: "object",
        properties: Object.fromEntries(
          balls.map((b, i) => [keys[i], { type: "string", enum: options(b) }]),
        ),
        required: keys,
        additionalProperties: false,
      },
    },
    temperature: 0.85,
    max_tokens: 38,
  };
}

// REST currently returns choices. Some versions of the binding unwrap response.
function selections(result: unknown): Record<string, unknown> {
  const data = result as {
    response?: unknown;
    choices?: { message?: { content?: string } }[];
  };
  const raw = data.response ?? data.choices?.[0]?.message?.content;
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw Error("Missing commentary");
  return parsed;
}

export class Granite {
  private cached = new Map<string, string>();
  private day = "";
  private remaining = 0;
  private retryAt = 0;
  constructor(
    readonly env: Env,
    readonly sql: SqlStorage,
  ) {}
  get enabled() {
    return (
      this.env.LOCAL_ONLY !== "true" &&
      !!(
        this.env.GRANITE_PREVIEW ||
        (this.env.LOCAL_PREVIEW !== "true" && this.env.AI)
      )
    );
  }
  // Reserve 16 attempts at a time. A restart loses unused slots, never grants
  // extras. A per-pair quota write would exceed the free SQLite write budget.
  private reserve() {
    const day = "granite:" + new Date().toISOString().slice(0, 10);
    if (this.day !== day) {
      this.day = day;
      this.remaining = 0;
    }
    if (!this.remaining) {
      const grant = this.sql
        .exec(
          "INSERT INTO usage(day,n) VALUES(?,16) ON CONFLICT(day) DO UPDATE SET n=n+16 WHERE n+16<=18000 RETURNING n",
          day,
        )
        .toArray();
      if (!grant.length) return false;
      this.remaining = 16;
    }
    this.remaining--;
    return true;
  }
  private async request(balls: Ball[]): Promise<Record<string, unknown>> {
    if (Date.now() < this.retryAt || !this.reserve()) return {};
    try {
      const input = graniteInput(balls);
      const signal = AbortSignal.timeout(6000);
      if (this.env.GRANITE_PREVIEW) {
        const res = await this.env.GRANITE_PREVIEW.fetch(
          "https://granite.local/run",
          {
            method: "POST",
            body: JSON.stringify(input),
            signal,
          },
        );
        if (!res.ok) throw Error("Preview unavailable");
        return selections(await res.json());
      }
      return selections(
        await this.env.AI!.run("@cf/ibm-granite/granite-4.0-h-micro", input, {
          signal,
        }),
      );
    } catch {
      this.retryAt = Date.now() + 60000;
      return {};
    }
  }
  async lines(balls: Ball[]): Promise<Line[]> {
    if (!this.enabled || !balls.length) return [];
    if (balls.length > 2) throw Error("Granite accepts at most two deliveries");
    const picked = await this.request(balls);
    const lines: Line[] = [];
    for (const [i, b] of balls.entries()) {
      const signature = [b.batRuns, b.wicket, b.extraType, b.extras].join("/");
      const choice = picked[i === 0 ? "a" : "b"];
      const index =
        typeof choice === "string" ? options(b).indexOf(choice) : -1;
      const phrase =
        index >= 0 ? phrases(b)[index] : this.cached.get(signature);
      if (!phrase) continue;
      const text = validateLine(b, phrase);
      if (!text) continue; // Keep the immediate, factual ball description.
      if (index >= 0) this.cached.set(signature, phrase);
      lines.push({
        ballSeq: b.seq,
        provider: "Granite",
        source: index >= 0 ? "fresh" : "cached",
        commentary: text,
      });
    }
    return lines;
  }
}
