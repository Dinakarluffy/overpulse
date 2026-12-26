import { useEffect, useState } from "react";
import type { Snapshot, Ball } from "../shared/cricket";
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
      timer: number,
      cursor = 0,
      inningsStart = 0,
      rankingRevision = 0,
      attempt = 0,
      started = false,
      last = Date.now();
    function snapshot(m: View) {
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
        last = Date.now();
        s.onmessage = (e) => {
          if (!active || ws !== s || e.data === "pong") return;
          const item = JSON.parse(e.data);
          if (item.type === "ball") {
            if (item.seq <= cursor) return;
            if (item.seq !== cursor + 1) {
              s.close();
              return;
            }
            cursor = item.seq;
            last = Date.now();
            feed((old) => [...old, item].slice(-250));
          }
          if (item.type === "state") {
            if (item.snapshot.lastSeq !== cursor) {
              s.close();
              return;
            }
            snapshot(item.snapshot);
            last = Date.now();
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
          if (item.type === "commentary")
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
      ws?.close();
      reconnect();
    };
    const online = () => {
      clearTimeout(timer);
      void start();
    };
    const watchdog = window.setInterval(() => {
      if (ws && Date.now() - last > 9000) ws.close();
    }, 3000);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    void start();
    return () => {
      active = false;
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
