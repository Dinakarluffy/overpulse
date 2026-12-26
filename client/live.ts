import { useEffect, useState } from "react";
import { eligible, type Snapshot, type Ball } from "../shared/cricket";
import { advance } from "../shared/scoring";
import type { Message, Rank } from "../shared/api";
export type View = Snapshot & { local: boolean; ai: boolean; granite: boolean };
export const path = "/api/matches/demo";
export async function api<T>(
  url: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok) throw Error(data.error?.message || "Please try again.");
  return data;
}
let cache: Promise<IDBDatabase> | undefined;
async function saved(match?: View) {
  cache ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("krikbuzz", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("public");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const db = await cache;
  return new Promise<View | undefined>((resolve, reject) => {
    const table = db
      .transaction("public", match ? "readwrite" : "readonly")
      .objectStore("public");
    if (match) {
      table.put(match, "demo");
      resolve(undefined);
      return;
    }
    const req = table.get("demo");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export function useLive() {
  const [match, set] = useState<View>(),
    [status, setStatus] = useState("Connecting");
  const [messages, chat] = useState<Message[]>([]),
    [ranks, rank] = useState<Rank[]>([]);
  const [history, feed] = useState<Ball[]>([]);
  const [revision, retry] = useState(0);
  useEffect(() => {
    let active = true,
      ws: WebSocket | undefined,
      current: View | undefined,
      timer: number,
      cursor = 0,
      inningsStart = 0,
      rankingRevision = 0,
      attempt = 0,
      started = false,
      last = performance.now(),
      earliestOffset = Infinity,
      fallback: number | undefined;
    // A long TCP stall can leave a socket open. Make one independent request
    // for the missing balls after a late tick, never poll a healthy feed.
    function armRecovery(s: WebSocket, occurredAt?: string) {
      clearTimeout(fallback);
      if (!active || !navigator.onLine || document.hidden) return;
      const from = cursor;
      // Use the fastest recent arrival to estimate the next delivery. A slow
      // preceding frame must not postpone recovery by another full interval.
      let delay = 2850;
      if (occurredAt) {
        const offset = performance.now() - Date.parse(occurredAt);
        earliestOffset = Math.min(earliestOffset, offset);
        delay -= Math.min(2000, offset - earliestOffset);
      }
      fallback = window.setTimeout(async () => {
        if (
          !active ||
          ws !== s ||
          s.readyState !== WebSocket.OPEN ||
          from !== cursor ||
          document.hidden
        )
          return;
        try {
          const { balls } = await api<{ balls: Ball[] }>(
            path + "/balls?since=" + from,
          );
          if (
            !active ||
            ws !== s ||
            from !== cursor ||
            !balls.length ||
            !current
          )
            return;
          // Let the authoritative snapshot handle innings boundaries.
          if (
            balls.some(
              (b) =>
                b.cycle !== current!.cycle || b.innings !== current!.innings,
            )
          ) {
            reconnect();
            return;
          }
          for (const ball of balls) {
            if (!applyBall(ball)) {
              reconnect();
              return;
            }
          }
          // A delayed original or the next live event will clear this timer.
          // Otherwise switch connections while we still have a fresh cursor.
          fallback = window.setTimeout(() => {
            if (active && ws === s) reconnect();
          }, 650);
        } catch {
          // The independent watchdog still reconnects an unresponsive socket.
        }
      }, delay);
    }
    function applyBall(b: Ball) {
      if (!current || current.ended || !current.overLog || b.seq !== cursor + 1)
        return false;
      const { match: next } = advance(current, b, Date.parse(b.occurredAt));
      if (
        next.score.runs !== b.score.runs ||
        next.score.legalBalls !== b.score.legalBalls ||
        next.score.wickets !== b.score.wickets ||
        b.innings !== next.innings ||
        b.cycle !== next.cycle
      ) {
        started = false;
        return false;
      }
      cursor = b.seq;
      snapshot({
        ...current,
        ...next,
        score: b.score,
        recent: [...current.recent, b].slice(-18),
        predictionTarget: eligible(next),
      });
      return true;
    }
    function snapshot(m: View) {
      current = m;
      inningsStart = m.startSeq;
      set(m);
      void saved(m).catch(() => {});
      feed((old) =>
        [
          ...old.filter(
            (b) =>
              b.seq >= m.startSeq && b.seq < (m.recent[0]?.seq ?? Infinity),
          ),
          ...m.recent,
        ].slice(-250),
      );
    }
    function sync() {
      const revision = ++rankingRevision;
      api<{ messages: Message[] }>(path + "/chat")
        .then((d) => {
          if (active)
            chat((old) =>
              [
                ...new Map(
                  [...d.messages, ...old].map((x) => [x.id, x]),
                ).values(),
              ]
                .sort((a, b) => a.id - b.id)
                .slice(-60),
            );
        })
        .catch(() => {});
      api<{ leaderboard: Rank[] }>(path + "/leaderboard")
        .then((d) => {
          if (active && revision === rankingRevision) rank(d.leaderboard);
        })
        .catch(() => {});
    }
    function reconnect() {
      if (!active) return;
      // Do not wait for a close handshake on a broken connection. Late
      // messages from this socket are ignored by the identity check.
      const old = ws;
      ws = undefined;
      old?.close();
      clearTimeout(fallback);
      clearTimeout(timer);
      setStatus(navigator.onLine ? "Reconnecting" : "Offline");
      if (navigator.onLine)
        timer = window.setTimeout(
          start,
          Math.min(8000, 500 * 2 ** attempt++) + Math.random() * 350,
        );
    }
    async function start() {
      if (!active || !navigator.onLine) return reconnect();
      try {
        if (!started) {
          const fresh = await api<View>(path);
          if (!active) return;
          snapshot(fresh);
          cursor = fresh.lastSeq;
          started = true;
          if (cursor > fresh.startSeq)
            api<{ balls: Ball[] }>(
              path + "/balls?since=" + (fresh.startSeq - 1),
            )
              .then((d) => {
                // A slow history request may finish after the next innings starts.
                if (active && inningsStart === fresh.startSeq)
                  feed((old) =>
                    [
                      ...new Map(
                        [
                          ...d.balls.filter((b) => b.seq <= fresh.lastSeq),
                          ...old,
                        ].map((b) => [b.seq, b]),
                      ).values(),
                    ]
                      .sort((a, b) => a.seq - b.seq)
                      .slice(-250),
                  );
              })
              .catch(() => {});
        }
        if (ws && ws.readyState < 2) return;
        const s = (ws = new WebSocket(
          location.origin.replace(/^http/, "ws") +
            "/ws?matchId=demo&since=" +
            cursor,
        ));
        let ready = false;
        earliestOffset = Infinity;
        last = performance.now();
        s.onmessage = (e) => {
          if (!active || ws !== s || e.data === "pong") return;
          const item = JSON.parse(e.data);
          if (item.type === "ball") {
            last = performance.now();
            if (item.seq <= cursor) {
              if (ready && item.seq === cursor) armRecovery(s);
              return;
            }
            if (item.seq !== cursor + 1) {
              reconnect();
              return;
            }
            // Replay ends in a canonical state. Don't flash intermediate scores.
            // During a rolling deployment an older room sends the entire state
            // after every ball and has no over log for incremental updates.
            if (!ready || !current?.overLog || current.ended) {
              cursor = item.seq;
              feed((old) => [...old, item].slice(-250));
              return;
            }
            if (!applyBall(item)) {
              reconnect();
              return;
            }
            armRecovery(s, item.occurredAt);
          }
          if (item.type === "state") {
            if (item.snapshot.lastSeq !== cursor) {
              reconnect();
              return;
            }
            snapshot(item.snapshot);
            last = performance.now();
            armRecovery(s);
            if (!ready) {
              sync();
              setStatus("Live");
              attempt = 0;
              ready = true;
            }
          }
          if (item.type === "chat")
            chat((old) =>
              old.some((x) => x.id === item.message.id)
                ? old
                : [...old, item.message].slice(-60),
            );
          if (item.type === "leaderboard") {
            rankingRevision++;
            rank(item.leaderboard);
          }
          if (
            item.type === "innings_summary" &&
            current &&
            item.cycle === current.summaryCycle &&
            item.innings === current.summaryInnings
          ) {
            current = {
              ...current,
              summary: item.summary,
              summaryAI: true,
              summaryCycle: item.cycle,
              summaryInnings: item.innings,
            };
            void saved(current).catch(() => {});
            set(current);
          }
          if (item.type === "commentary") {
            if (current)
              current = {
                ...current,
                recent: current.recent.map((b) =>
                  b.seq === item.ballSeq
                    ? {
                        ...b,
                        commentary: item.commentary,
                        source: item.source,
                        provider: item.provider,
                      }
                    : b,
                ),
              };
            feed((old) =>
              old.map((x) =>
                x.seq === item.ballSeq
                  ? {
                      ...x,
                      commentary: item.commentary,
                      source: item.source,
                      provider: item.provider,
                    }
                  : x,
              ),
            );
          }
        };
        s.onclose = () => {
          if (ws === s) reconnect();
        };
        s.onerror = () => {
          if (!ready) started = false;
        };
      } catch {
        reconnect();
      }
    }
    saved()
      .then((m) => {
        if (active && !started && m) {
          set(m);
          feed(m.recent);
        }
      })
      .catch(() => {});
    const offline = () => {
      reconnect();
    };
    const online = () => {
      clearTimeout(timer);
      void start();
    };
    const watchdog = window.setInterval(() => {
      if (ws && performance.now() - last > 5300) reconnect();
    }, 500);
    const visible = () => {
      if (
        !document.hidden &&
        ws?.readyState === WebSocket.OPEN &&
        performance.now() - last > 3100
      )
        reconnect();
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    void start();
    return () => {
      active = false;
      clearTimeout(fallback);
      document.removeEventListener("visibilitychange", visible);
      ws?.close();
      clearTimeout(timer);
      clearInterval(watchdog);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, [revision]);
  return {
    match,
    status,
    messages,
    ranks,
    history,
    retry: () => retry((v) => v + 1),
  };
}
