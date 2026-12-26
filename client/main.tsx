import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  MessagesSquare,
  Trophy,
  UserRound,
  Radio,
  WifiOff,
} from "lucide-react";
import { useLive, api, path } from "./live";
import {
  Auth,
  Ask,
  Chat,
  Dialog,
  Predict,
  Rankings,
  type Session,
  failure,
} from "./Actions";
import { Tables, Feed, Hero, Stale } from "./Match";
import "./style.css";
function App() {
  const { match: m, status, messages, ranks, history, retry } = useLive();
  const [tab, setTab] = useState("Overview");
  const [session, sign] = useState<Session>();
  const [dialog, open] = useState("");
  const [alertOn, enable] = useState(false);
  const [note, notify] = useState("");
  const offline = status !== "Live";
  const login = () => open("Fan account");
  const props = { session, offline, login };
  const page = (name: string) => {
    setTab(name);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .then(async () => {
          const reg = await navigator.serviceWorker.ready;
          if (reg.pushManager)
            enable(!!(await reg.pushManager.getSubscription()));
        })
        .catch(() => {});
  }, []);
  async function alerts() {
    try {
      if (m?.local) {
        notify(
          "Background notifications are disabled in this local preview. You can still follow wickets in the live feed.",
        );
        open("Wicket alerts");
        return;
      }
      if (!session) return login();
      if (!("PushManager" in window) || !("serviceWorker" in navigator))
        throw Error("Push notifications are unavailable in this browser.");
      const { key } = await api<{ key: string }>(path + "/push");
      if (!key) throw Error("Wicket alerts are unavailable.");
      const reg = await navigator.serviceWorker.ready;
      const prev = await reg.pushManager.getSubscription();
      if (prev) {
        await api(
          path + "/push",
          { ...prev.toJSON(), remove: true },
          session.token,
        );
        await prev.unsubscribe();
        enable(false);
        return;
      }
      if ((await Notification.requestPermission()) !== "granted")
        throw Error("Allow notifications in your browser to receive alerts.");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      try {
        await api(path + "/push", sub.toJSON(), session.token);
        enable(true);
      } catch (e) {
        await sub.unsubscribe();
        throw e;
      }
    } catch (e) {
      notify(failure(e));
      open("Wicket alerts");
    }
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <button
            className="brand"
            aria-label="OverPulse home"
            onClick={() => page("Overview")}
          >
            <img src="/icon.svg" alt="" />
            Over<span>Pulse</span>
          </button>
          <nav aria-label="Main">
            {(
              [
                ["Match centre", Radio],
                ["Fan chat", MessagesSquare],
                ["Leaderboard", Trophy],
              ] as const
            ).map(([name, Icon]) => (
              <button
                key={name}
                className={
                  (
                    name === "Match centre"
                      ? !["Fan chat", "Leaderboard"].includes(tab)
                      : name === tab
                  )
                    ? "current"
                    : ""
                }
                onClick={() =>
                  page(name === "Match centre" ? "Overview" : name)
                }
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <button
            className="account"
            onClick={() => open(session ? "My profile" : "Fan account")}
          >
            <UserRound />
            <span>{session?.user.name || "Sign in"}</span>
          </button>
        </div>
      </header>
      <main className="wrap">
        <h1 className="sr">India vs Australia · T20 match centre</h1>
        {m ? (
          <>
            {offline && <Stale m={m} retry={retry} />}
            <Hero m={m} status={status} notify={alerts} on={alertOn} />
            <div className="grid">
              <div className="column">
                <div className="tabs">
                  {["Overview", "Scorecard", "Commentary"].map((name) => (
                    <button
                      key={name}
                      aria-pressed={name === tab}
                      onClick={() => setTab(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {["Overview", "Scorecard"].includes(tab) && (
                  <Tables m={m} full={tab === "Scorecard"} />
                )}
                {tab === "Fan chat" && (
                  <Chat {...props} messages={messages} local={m.local} />
                )}
                {tab === "Leaderboard" && (
                  <Rankings ranks={ranks} id={session?.user.id} />
                )}
                {m.summary && m.summaryCycle && (
                  <article className="panel">
                    <h2>
                      {m.summaryCycle !== m.cycle ? "Previous match · " : ""}
                      {m.summaryInnings === 1 ? "India" : "Australia"}{" "}
                      highlights
                    </h2>
                    {m.summary.map((s) => (
                      <p key={s}>{s}</p>
                    ))}
                  </article>
                )}
                {tab !== "Scorecard" && (
                  <Feed
                    history={history}
                    all={tab === "Commentary"}
                    expand={() => setTab("Commentary")}
                  />
                )}
              </div>
              <aside>
                <Predict
                  m={m}
                  {...props}
                  openRanks={() => page("Leaderboard")}
                />
                <Ask offline={offline} ai={m.ai} />
              </aside>
            </div>
            <footer>
              Simulated T20 · Match {m.cycle} · Delivery #{m.lastSeq} ·{" "}
              {m.granite && "Granite commentary · "}
              {m.ai ? "Gemini enabled" : "Recorded match data · Gemini off"}
            </footer>
          </>
        ) : (
          <section className="panel loading">
            {status === "Connecting" ? (
              <>
                <Radio />
                Connecting to the match…
              </>
            ) : (
              <>
                <WifiOff />
                Unable to reach the match.{" "}
                <button onClick={retry}>Retry</button>
              </>
            )}
          </section>
        )}
      </main>
      {dialog && (
        <Dialog title={dialog} close={() => open("")}>
          {dialog === "Wicket alerts" ? (
            <p>{note}</p>
          ) : session ? (
            <>
              <p>Signed in as {session.user.name}</p>
              <details>
                <summary>Account ID</summary>
                <code>{session.user.id}</code>
              </details>
              <button
                className="primary"
                onClick={() => {
                  sign(undefined);
                  open("");
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <Auth
              done={(s) => {
                sign(s);
                open("");
              }}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
