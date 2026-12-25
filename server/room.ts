import { DurableObject } from "cloudflare:workers";
import { History, jsonHistory } from "./store";
import { advance, draw } from "./cricket";
import type { Env } from "./index";
const period = 2500;
export function error(status: number, message: string) {
  return Response.json({ error: { message } }, { status });
}

export class MatchRoom extends DurableObject<Env> {
  history = new History(this.ctx.storage.sql);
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
  }
  tick() {
    const m = this.history.match;
    const { match, ball, complete } = advance(
      m,
      draw(!m.ended && m.freeHit),
      Date.now(),
    );
    this.ctx.storage.transactionSync(() => {
      this.history.append(match, ball);
    });
    this.history.committed(match, ball);
    this.broadcast(ball);
    this.broadcast({ type: "state", snapshot: this.history.snapshot() });
  }
  broadcast(event: unknown) {
    const data = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        if (!ws.deserializeAttachment()?.replaying) ws.send(data);
      } catch {
        ws.close(1011, "Reconnect for replay");
      }
    }
  }
  // Resume from durable history in bounded batches. While replaying, newer balls
  // stay in the log. The last check and switch to live run synchronously.
  async replay(ws: WebSocket, since: number) {
    try {
      while (since < this.history.match.lastSeq) {
        if (ws.readyState !== 1) return;
        const high = Math.min(since + 64, this.history.match.lastSeq);
        const before = since;
        for (const b of this.history.range(since, high)) {
          if (b.seq !== since + 1) throw Error("Sequence gap");
          ws.send(JSON.stringify(b));
          since = b.seq;
        }
        if (since === before) throw Error("Missing range");
        if (since < this.history.match.lastSeq)
          await new Promise((resolve) => setTimeout(resolve, 25));
      }
      ws.serializeAttachment({ replaying: false });
      ws.send(
        JSON.stringify({ type: "state", snapshot: this.history.snapshot() }),
      );
    } catch {
      ws.close(1011, "Reconnect for replay");
    }
  }
  upgrade(since: number) {
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ replaying: true });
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
    if (path === "/api/health") return Response.json({ status: "ok" });
    if (path === "/api/matches") return Response.json({ matches: [m] });
    if (path === "/api/matches/demo")
      return Response.json(this.history.snapshot());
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
      return jsonHistory(this.history.range(since, m.lastSeq));
    }
    return error(404, "Not found");
  }
}
