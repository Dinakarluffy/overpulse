import { DurableObject } from "cloudflare:workers";
import { History, jsonHistory } from "./store";
import { advance, simulateBall } from "./cricket";
import type { Env } from "./index";
import { Fans } from "./fans";
import { Gemini, answer, sensitive, matchAnswer } from "./ai";
import { Granite } from "./granite";
import { authenticate, error } from "./auth";
import { z } from "zod";
import { pushWicket, subscribe, pushEnabled, testAlert } from "./push";
import type { Ball, Match } from "../shared/cricket";
import type { Line } from "../shared/api";
const period = 2500;

export class MatchRoom extends DurableObject<Env> {
  history = new History(this.ctx.storage.sql);
  fans = new Fans(this.ctx.storage.sql);
  granite = new Granite(this.env, this.ctx.storage.sql);
  ai = new Gemini(this.env, this.ctx.storage.sql, this.granite.enabled);
  pending: Ball[] = [];
  summary = this.loadSummary();
  loadSummary() {
    const row = this.fans.sql
      .exec<{ cycle: number; innings: number; body: string }>(
        "SELECT cycle, innings, body FROM summaries ORDER BY cycle DESC, innings DESC LIMIT 1",
      )
      .toArray()[0];
    return row
      ? {
          cycle: row.cycle,
          innings: row.innings,
          lines: JSON.parse(row.body) as string[],
        }
      : undefined;
  }
  snapshot() {
    const m = this.history.match;
    const last = this.summary;
    // Keep a completed chase accessible during the following match's first innings.
    const visible =
      last &&
      (last.cycle === m.cycle ||
        (last.cycle === m.cycle - 1 && last.innings === 2 && m.innings === 1));
    const completed = m.ended
      ? m
      : m.innings === 2
        ? this.history.firstInnings
        : this.history.previousMatch?.second;
    const verified =
      visible &&
      last.cycle === completed?.cycle &&
      last.innings === completed.innings;
    return {
      ...this.history.snapshot(),
      summary: verified
        ? last.lines
        : completed
          ? [
              answer("score", completed),
              answer("leader", completed),
              answer("bestOver", completed),
            ]
          : undefined,
      summaryAI: !!verified,
      summaryCycle: completed?.cycle,
      summaryInnings: completed?.innings,
      local: this.env.LOCAL_ONLY === "true",
      ai: this.ai.enabled,
      granite: this.granite.enabled,
    };
  }
  async enrich(balls: Ball[], repair = false) {
    const lines = await (this.granite.enabled ? this.granite : this.ai).lines(
      balls,
    );
    // One patch per block keeps commentary inside the daily SQLite write budget.
    const byBlock = new Map<number, Line[]>();
    for (const line of lines) {
      const id = Math.floor((line.ballSeq - 1) / 64);
      const group = byBlock.get(id) ?? [];
      group.push(line);
      byBlock.set(id, group);
    }
    for (const [id, group] of byBlock) {
      const row = this.fans.sql
        .exec("SELECT lines FROM notes WHERE block=?", id)
        .toArray()[0];
      const stored: Line[] = row ? JSON.parse(String(row.lines)) : [];
      const merged = new Map(
        [...stored, ...group].map((line) => [line.ballSeq, line]),
      );
      this.fans.sql.exec(
        "INSERT INTO notes VALUES(?,?) ON CONFLICT(block) DO UPDATE SET lines=excluded.lines",
        id,
        JSON.stringify([...merged.values()]),
      );
    }
    for (const line of lines) {
      const b = this.history.recent.find((b) => b.seq === line.ballSeq);
      if (b) {
        this.stateFrame = undefined;
        b.commentary = line.commentary;
        b.source = line.source;
        b.provider = line.provider;
      }
      if (!repair || b) this.broadcast({ type: "commentary", ...line });
    }
  }
  private scanBlock = 0;
  private scanAfter = 0;
  // A restart can drop the in-memory batch between a commit and inference.
  // Revisit small windows in order. Leave the last 12 balls to live AI.
  async repairCommentary() {
    const through = this.history.match.lastSeq - 12;
    if (
      through < 1 ||
      !this.granite.enabled ||
      this.env.LOCAL_PREVIEW === "true" ||
      Date.now() < this.scanAfter
    )
      return;
    const lastBlock = Math.floor((through - 1) / 64);
    const low = this.scanBlock;
    const high = Math.min(lastBlock, low + 15);
    const missing = this.history.missingLines(low, high, through);
    this.scanBlock = high === lastBlock ? 0 : high + 1;
    if (high === lastBlock) this.scanAfter = Date.now() + 300000;
    if (!missing.length) return;
    // Repairs also pass through Granite's regular daily budget and cooldown.
    const day = "repair:" + new Date().toISOString().slice(0, 10);
    const slot = this.fans.sql
      .exec(
        "INSERT INTO usage(day,n) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET n=n+1 WHERE n<96 RETURNING n",
        day,
      )
      .toArray();
    if (!slot.length) return;
    await this.enrich(missing, true);
  }
  async summarize(m: Match) {
    const summary = await this.ai.highlights(m);
    if (!summary) return;
    this.fans.sql.exec(
      "INSERT OR REPLACE INTO summaries VALUES(?,?,?)",
      m.cycle,
      m.innings,
      JSON.stringify(summary),
    );
    this.stateFrame = undefined;
    this.summary = { cycle: m.cycle, innings: m.innings, lines: summary };
    this.broadcast({
      type: "innings_summary",
      summary,
      cycle: m.cycle,
      innings: m.innings,
    });
  }
  async ensure() {
    const storage = this.ctx.storage;
    if ((await storage.getAlarm()) === null)
      await storage.setAlarm(
        Math.max(Date.now() + 50, this.history.match.lastAt + period),
      );
  }
  async alarm() {
    const due = this.history.match.lastAt + period;
    if (Date.now() < due) {
      await this.ctx.storage.setAlarm(due);
      return;
    }
    this.tick();
    await this.ctx.storage.setAlarm(this.history.match.lastAt + period);
    this.ctx.waitUntil(
      this.repairCommentary().catch(() => {
        this.scanAfter = Date.now() + 300000;
        console.warn("Commentary repair deferred");
      }),
    );
  }
  tick() {
    const m = this.history.match;
    const { match, ball, complete } = advance(m, simulateBall(m), Date.now());
    this.ctx.storage.transactionSync(() => {
      this.history.append(match, ball);
      if (complete) this.fans.settle(ball, match.lastOverRuns);
    });
    this.history.committed(match, ball);
    this.stateFrame = undefined;
    this.broadcast(ball);
    // Each ball carries the official score for a client-side consistency check.
    // Boundaries change the archive or the innings. Normal deliveries already
    // carry the official running score, so avoid room-wide snapshot bursts.
    if (ball.seq === match.startSeq || match.ended)
      this.broadcast({ type: "state", snapshot: this.snapshot() });
    if (complete || m.cycle !== match.cycle)
      this.broadcast({
        type: "leaderboard",
        leaderboard: this.fans.ranks(match.cycle),
      });
    // A local dev server may be left running for hours between browser tests.
    const idlePreview =
      this.env.LOCAL_PREVIEW === "true" && !this.ctx.getWebSockets().length;
    if (idlePreview) this.pending = [];
    if ((this.granite.enabled || this.ai.enabled) && !idlePreview) {
      this.pending.push(ball);
      if (
        this.pending.length >= (this.granite.enabled ? 2 : 8) ||
        match.ended
      ) {
        // Keep both tasks off the delivery path. Avoid a burst of simultaneous
        // provider calls at the innings boundary, even if commentary fails.
        const batch = this.enrich(this.pending.splice(0));
        this.ctx.waitUntil(
          match.ended ? batch.finally(() => this.summarize(match)) : batch,
        );
      }
    }
    if (ball.wicket)
      this.ctx.waitUntil(pushWicket(this.env, this.fans.sql, ball));
    return ball;
  }
  // Only an active replay needs exclusion. The replay promise keeps the
  // object awake until catch-up ends; idle sockets need no attachment reads.
  private replaying = new Set<WebSocket>();
  broadcast(event: unknown) {
    const data = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (!this.replaying.has(ws)) ws.send(data);
      } catch {
        ws.close(1011, "Reconnect for replay");
      }
    }
  }
  // A wave of fans joining at the same score can share one serialized view.
  // Every mutation of the score, commentary or highlights invalidates it.
  private stateFrame?: string;
  private currentFrame() {
    return (this.stateFrame ??= JSON.stringify({
      type: "state",
      snapshot: this.snapshot(),
    }));
  }
  // The current card already holds the latest committed deliveries, including
  // their commentary patches. Only older gaps need a SQLite block read.
  private recentSince(since: number) {
    const { recent, match } = this.history;
    const count = match.lastSeq - since;
    if (count === 0) return [];
    if (
      count > 0 &&
      count <= recent.length &&
      recent.at(-count)?.seq === since + 1
    )
      return recent.slice(-count);
  }
  // Resume from durable history in bounded batches. While replaying, newer balls
  // stay in the log. The last check and switch to live run synchronously.
  async replay(ws: WebSocket, since: number) {
    try {
      while (since < this.history.match.lastSeq) {
        if (ws.readyState !== 1) return;
        const high = Math.min(since + 64, this.history.match.lastSeq);
        const before = since;
        for (const b of this.recentSince(since) ??
          this.history.range(since, high)) {
          if (b.seq !== since + 1) throw Error("Sequence gap");
          ws.send(JSON.stringify(b));
          since = b.seq;
        }
        if (since === before) throw Error("Missing range");
        if (since < this.history.match.lastSeq)
          await new Promise((resolve) => setTimeout(resolve, 25));
      }
      ws.send(this.currentFrame());
    } catch {
      ws.close(1011, "Reconnect for replay");
    } finally {
      this.replaying.delete(ws);
    }
  }
  upgrade(since: number) {
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    this.replaying.add(ws);
    this.ctx.waitUntil(this.replay(ws, since));
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) {
    if (msg === "ping") ws.send("pong");
  }
  webSocketClose(ws: WebSocket) {
    ws.close();
  }
  async fetch(req: Request) {
    const url = new URL(req.url),
      path = url.pathname;
    await this.ensure();
    if (path === "/init") return new Response("ok");
    const m = this.history.match;
    if (path === "/api/health") {
      if (m.lastAt && Date.now() - m.lastAt > 10000)
        return error(503, "Waiting for play to resume");
      return Response.json({ status: "ok" });
    }
    if (path === "/api/matches") return Response.json({ matches: [m] });
    if (path === "/api/matches/demo")
      return Response.json(this.snapshot(), {
        headers: {
          "X-Match-Time-Ms": String(Date.now()),
          "Cache-Control": "no-store",
        },
      });
    const route = path.replace(/^\/api\/matches\/demo\//, "");
    if (route === "leaderboard")
      return Response.json({ leaderboard: this.fans.ranks(m.cycle) });
    if (route === "chat" && req.method === "GET")
      return Response.json({ messages: this.fans.messages() });
    if (route === "push" && req.method === "GET")
      return Response.json({
        key: pushEnabled(this.env) ? this.env.VAPID_PUBLIC_KEY : null,
      });
    if (
      [
        "predictions",
        "predictions/me",
        "chat",
        "simulate",
        "ask",
        "push",
        "push/test",
      ].includes(route)
    ) {
      const user = await authenticate(req, this.env);
      if (route !== "ask" && !user) return error(401, "Sign in to continue.");
      if (route === "predictions/me" && user)
        return Response.json({
          predictions: this.fans.own(
            user.id,
            [
              this.history.match,
              this.history.firstInnings,
              this.history.previousMatch?.first,
              this.history.previousMatch?.second,
            ].filter((m): m is Match => !!m),
          ),
        });
      if (req.method !== "POST") return error(405, "POST required");
      if (route === "simulate") {
        if (user?.role !== "admin") return error(403, "Admin only");
        const ball = this.tick();
        await this.ctx.storage.setAlarm(this.history.match.lastAt + period);
        return Response.json(ball);
      }
      const body = await req.json().catch(() => null);
      if (route === "ask") {
        const input = z
          .object({ question: z.string().trim().min(1).max(200) })
          .safeParse(body);
        if (!input.success) return error(400, "Ask a short question.");
        const ip = req.headers.get("CF-Connecting-IP") ?? "local";
        if (!this.fans.reserve("ask:" + ip, Date.now()))
          return error(429, "Try again in a few seconds.");
        const question = input.data.question;
        const scoped = matchAnswer(
          question,
          m,
          this.history.firstInnings,
          this.history.previousMatch,
        );
        if (scoped !== undefined)
          return Response.json({ answer: scoped, asOf: m.lastSeq });
        const intent = await this.ai.intent(question);
        const current = this.history.match;
        return Response.json({
          answer: answer(intent, current, this.history.recent.at(-1)),
          asOf: current.lastSeq,
        });
      }
      if (!user) return error(401, "Sign in first");
      if (route === "predictions")
        return this.fans.predict(user, body, this.history.match);
      if (route === "push")
        return subscribe(this.env, this.fans.sql, user.id, body);
      if (route === "push/test") {
        if (!this.fans.reserve("alert-test:" + user.id, Date.now()))
          return error(429, "Please wait before sending another test alert.");
        return testAlert(this.env, this.fans.sql, user.id, body);
      }
      const parsed = z
        .object({ text: z.string().trim().min(1).max(240) })
        .safeParse(body);
      if (!parsed.success) return error(400, "Write 1–240 characters.");
      if (!this.fans.reserve(user.id, Date.now()))
        return error(429, "Five messages per 10 seconds. Please wait.");
      const { text } = parsed.data;
      if (sensitive(text))
        return error(422, "Keep private information and links out of chat.");
      const ok = await this.ai.moderate(text);
      if (ok === null)
        return error(503, "Moderation unavailable. Try again later.");
      if (!ok) return error(422, "Keep the chat respectful.");
      const message = this.fans.save(user.name, text);
      this.broadcast({ type: "chat", message });
      return Response.json({ message }, { status: 201 });
    }
    if (path === "/ws" || path === "/api/matches/demo/balls") {
      const raw = url.searchParams.get("since") ?? "0",
        since = Number(raw);
      if (
        !/^\d+$/.test(raw) ||
        !Number.isSafeInteger(since) ||
        since > m.lastSeq
      )
        return error(400, "Invalid sequence");
      if (path === "/ws") {
        if (url.searchParams.get("matchId") !== "demo")
          return error(404, "Unknown match");
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket")
          return error(426, "WebSocket required");
        return this.upgrade(since);
      }
      const balls = this.recentSince(since);
      if (balls) return Response.json({ balls });
      return jsonHistory(this.history.range(since, m.lastSeq));
    }
    return error(404, "Not found");
  }
}
