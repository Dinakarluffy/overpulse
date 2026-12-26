import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  X,
  Send,
  Mic,
  Sparkles,
  LockKeyhole,
  Check,
  Target,
  Trophy,
  ArrowRight,
  MessagesSquare,
} from "lucide-react";
import { api, path, type View } from "./live";
import { buckets, type Bucket } from "../shared/cricket";
import type { User, Message, Rank, Pick } from "../shared/api";
export type Session = { user: User };
type Props = { session?: Session; login: () => void; offline: boolean };
export const failure = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong. Please retry.";
export function Dialog({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label={title}
    >
      <div className="dialog-body">
        <div className="line">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Auth({ done }: { done: (auth: Session) => void }) {
  const [mode, toggle] = useState(false),
    [busy, pending] = useState(false),
    [err, fail] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    pending(true);
    fail("");
    try {
      done(
        await api<Session>(
          "/api/auth/" + (mode ? "signup" : "login"),
          Object.fromEntries(new FormData(e.currentTarget)),
        ),
      );
    } catch (e) {
      fail(failure(e));
    } finally {
      pending(false);
    }
  }
  return (
    <form onSubmit={submit} className="auth">
      <p>
        {mode
          ? "Choose a name for chat and rankings."
          : "Sign in to predict runs and join fan chat."}
      </p>
      {mode && (
        <label>
          Display name
          <input required name="name" maxLength={40} autoComplete="nickname" />
        </label>
      )}
      <label>
        Email
        <input required type="email" name="email" autoComplete="email" />
      </label>
      <label>
        Password
        <input
          required
          minLength={8}
          placeholder="At least 8 characters"
          type="password"
          name="password"
          autoComplete={mode ? "new-password" : "current-password"}
        />
      </label>
      <ErrorText text={err} />
      <button disabled={busy} className="primary">
        {busy ? "Please wait…" : mode ? "Create account" : "Sign in"}
      </button>
      <button
        type="button"
        className="link"
        onClick={() => {
          toggle(!mode);
          fail("");
        }}
      >
        {mode ? "Already a fan? Sign in" : "New here? Create account"}
      </button>
    </form>
  );
}
function ErrorText({ text }: { text: string }) {
  return text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null;
}
export function Predict({
  m,
  session,
  login,
  offline,
  openRanks,
}: { m: View; openRanks: () => void } & Props) {
  const [choice, select] = useState<Bucket>(),
    [busy, pending] = useState(false),
    [err, fail] = useState(""),
    [picks, set] = useState<Pick[]>([]);
  const target = m.predictionTarget;
  const id = [target?.cycle, target?.innings, target?.over].join("-");
  const pick = picks.find(
    (p) =>
      p.over === target?.over &&
      p.innings === target?.innings &&
      p.cycle === target?.cycle,
  );
  const last = picks.find((p) => p.cycle === m.cycle && p.points !== null);
  const [refresh, resync] = useState(0);
  useEffect(() => {
    select(undefined);
    fail("");
  }, [id]);
  useEffect(() => {
    let active = true;
    if (session && !offline)
      api<{ predictions: Pick[] }>(path + "/predictions/me")
        .then((r) => {
          if (active) set(r.predictions);
        })
        .catch((e) => {
          if (active) fail(failure(e));
        });
    else if (!session) set([]);
    return () => {
      active = false;
    };
  }, [
    session,
    m.cycle,
    m.innings,
    m.ended,
    Math.floor(m.score.legalBalls / 6),
    offline,
    refresh,
  ]);
  async function submit() {
    if (!session) return login();
    if (!choice || !target) return;
    pending(true);
    try {
      const { prediction } = await api<{ prediction: Pick }>(
        path + "/predictions",
        { ...target, bucket: choice },
      );
      set((old) => [
        prediction,
        ...old.filter(
          (p) =>
            p.cycle !== prediction.cycle ||
            p.innings !== prediction.innings ||
            p.over !== prediction.over,
        ),
      ]);
      fail("");
    } catch (e) {
      fail(failure(e));
    } finally {
      resync((n) => n + 1);
      pending(false);
    }
  }
  return (
    <section className="panel prediction" tabIndex={-1} id="prediction">
      <div className="line">
        <h2>
          <Target />
          Predict the over
        </h2>
        <button
          className="icon cup"
          aria-label="Show leaderboard"
          onClick={openRanks}
        >
          <Trophy />
        </button>
      </div>
      <p>
        {target ? (
          <>
            How many runs in <b>over {target.over}</b>
            {target.cycle !== m.cycle
              ? " of the next match"
              : target.innings !== m.innings
                ? " of the chase"
                : ""}
            ?
          </>
        ) : (
          "Next innings coming up"
        )}
      </p>
      <div className="buckets">
        {buckets.map((b) => (
          <button
            key={b}
            aria-pressed={(pick?.bucket || choice) === b}
            disabled={!!pick || !target || offline || busy}
            onClick={() => select(b)}
          >
            {b.replace("-", "–")}
          </button>
        ))}
      </div>
      <button
        onClick={submit}
        className="primary"
        disabled={
          offline || !!pick || !target || busy || (!!session && !choice)
        }
      >
        {pick ? (
          <>
            <Check />
            Prediction locked
          </>
        ) : busy ? (
          "Locking…"
        ) : (
          <>
            <LockKeyhole />
            Lock prediction
          </>
        )}
      </button>
      <ErrorText text={err} />
      <div className="rewards">
        {last ? (
          <span>
            Over {last.over} · <b>+{last.points} points</b>
          </span>
        ) : (
          <>
            <span>
              <b>+10</b> correct
            </span>
            <span>
              <b>+3</b> adjacent
            </span>
          </>
        )}
      </div>
      {session && (
        <details className="pick-history">
          <summary>My predictions ({picks.length})</summary>
          {!picks.length && (
            <p>Your picks will appear here after you lock one.</p>
          )}
          <div>
            {picks.map((p) => (
              <div
                className="pick-entry"
                key={[p.cycle, p.innings, p.over].join("-")}
              >
                <span>
                  <b>
                    {p.innings === 1 ? "IND" : "AUS"} · Over {p.over}
                  </b>{" "}
                  <small>Match {p.cycle}</small>
                </span>
                <strong>
                  {p.voided
                    ? "Void"
                    : p.points === null
                      ? "Locked"
                      : "+" + p.points + " pts"}
                </strong>
                <span>
                  Pick {p.bucket.replace("-", "–")}
                  {p.runs !== undefined
                    ? " · Actual " + p.runs
                    : p.voided
                      ? " · Over incomplete"
                      : ""}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
type Speech = {
  lang: string;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: (evt?: { error: string }) => void;
  onend: () => void;
};
const voiceErrors: Record<string, string> = {
  "not-allowed":
    "Microphone access is blocked. Allow it in site settings or type your question.",
  "service-not-allowed":
    "Voice recognition is unavailable in this browser. Try your keyboard’s microphone.",
  "audio-capture":
    "No microphone was available. Check your input device and retry.",
  "no-speech": "No speech detected. Tap the microphone and try again.",
  network: "Speech recognition could not connect. Type your question or retry.",
  "language-not-supported":
    "This browser cannot recognize Indian English. Try keyboard dictation.",
};
export function Ask({ offline, ai }: { offline: boolean; ai: boolean }) {
  const [q, edit] = useState(""),
    [reply, show] = useState(""),
    [busy, pending] = useState(false),
    [err, fail] = useState(""),
    [listening, listen] = useState(false);
  const speech = useRef<Speech | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  function cancelVoice() {
    const input = speech.current;
    speech.current = null;
    clearTimeout(timeout.current);
    if (input) {
      listen(false);
      if (input.abort) input.abort();
      else input.stop();
    }
  }
  useEffect(() => {
    const stopHidden = () => {
      if (document.hidden) cancelVoice();
    };
    document.addEventListener("visibilitychange", stopHidden);
    if (offline) cancelVoice();
    return () => {
      document.removeEventListener("visibilitychange", stopHidden);
      cancelVoice();
    };
  }, [offline]);
  function updateQuestion(value: string) {
    edit(value);
    show("");
    fail("");
  }
  function voice() {
    if (speech.current) {
      cancelVoice();
      return;
    }
    const w = window as unknown as Record<string, new () => Speech>;
    const Recognizer = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognizer) {
      fail(
        "Voice input is unavailable here. Try keyboard dictation or type your question.",
      );
      return;
    }
    const input = (speech.current = new Recognizer());
    input.lang = "en-IN";
    function finish(message?: string) {
      if (speech.current !== input) return;
      clearTimeout(timeout.current);
      speech.current = null;
      listen(false);
      if (message) fail(message);
    }
    input.onresult = (e) => {
      if (speech.current !== input) return;
      const transcript = e.results[0]?.[0]?.transcript?.trim();
      if (!transcript) return finish(voiceErrors["no-speech"]);
      updateQuestion(transcript.slice(0, 200));
      finish(
        transcript.length > 200
          ? "Only the first 200 characters fit. Review before sending."
          : undefined,
      );
    };
    input.onend = () => finish(voiceErrors["no-speech"]);
    input.onerror = (event) =>
      finish(
        voiceErrors[event?.error ?? ""] ??
          "Could not hear you. Check microphone access or type instead.",
      );
    try {
      fail("");
      listen(true);
      timeout.current = window.setTimeout(() => {
        cancelVoice();
        fail("Voice input timed out. Tap the microphone to retry.");
      }, 15000);
      input.start();
    } catch {
      input.onerror();
    }
  }
  async function ask(question: string) {
    if (!question.trim() || busy || listening || offline) return;
    pending(true);
    updateQuestion(question);
    try {
      const r = await api<{ answer: string; asOf: number }>(path + "/ask", {
        question,
      });
      show(r.answer + " · Ball #" + r.asOf);
    } catch (e) {
      fail(failure(e));
    } finally {
      pending(false);
    }
  }
  return (
    <section className="panel ask">
      <h2>
        <Sparkles />
        Ask the match
      </h2>
      <p>
        {ai
          ? "Match stats · Gemini helps with questions"
          : "Answers from recorded deliveries"}
      </p>
      <form
        className="entry"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input
          id="match-question"
          aria-label="Match question"
          readOnly={busy || listening}
          maxLength={200}
          value={q}
          onChange={(e) => updateQuestion(e.target.value)}
          placeholder={listening ? "Listening…" : "Ask a question…"}
        />
        <button
          className={"icon " + (listening ? "record" : "")}
          type="button"
          aria-label={listening ? "Cancel voice input" : "Voice question"}
          aria-pressed={listening}
          title={
            listening
              ? "Cancel voice input"
              : "Dictate a question, then review it before sending"
          }
          disabled={busy || offline}
          onClick={voice}
        >
          <Mic />
        </button>
        <button
          aria-label="Ask"
          disabled={busy || listening || offline || !q.trim()}
        >
          <ArrowRight />
        </button>
      </form>
      {listening && (
        <p role="status" className="voice-status">
          Listening in English… Tap the mic to cancel.
        </p>
      )}
      <div className="prompts">
        {["Teams", "Top scorer", "Run rate", "Last over"].map((s) => (
          <button
            key={s}
            disabled={busy || listening || offline}
            onClick={() => ask(s + "?")}
          >
            {s}
          </button>
        ))}
      </div>
      <div role="status">
        {(busy || reply) && (
          <div className="answer">
            {busy ? "Checking the scorecard…" : reply}
          </div>
        )}
      </div>
      <ErrorText text={err} />
    </section>
  );
}
export function Chat({
  session,
  messages,
  offline,
  login,
  local,
}: Props & { messages: Message[]; local: boolean }) {
  const [text, edit] = useState(""),
    [err, fail] = useState(""),
    [busy, pending] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (box.current && follow.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [messages]);
  async function send(e: FormEvent) {
    e.preventDefault();
    if (!session) return login();
    pending(true);
    try {
      await api(path + "/chat", { text });
      edit("");
      fail("");
      follow.current = true;
    } catch (e) {
      fail(failure(e));
    } finally {
      pending(false);
    }
  }
  return (
    <section className="panel chat">
      <h2>
        <MessagesSquare />
        Fan chat
      </h2>
      <div
        className="thread"
        role="log"
        ref={box}
        onScroll={(e) => {
          const b = e.currentTarget;
          follow.current = b.scrollHeight - b.clientHeight - b.scrollTop < 60;
        }}
      >
        {!messages.length ? (
          <p className="empty">No messages yet. Start the conversation.</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id}>
              <b>{msg.name}</b>{" "}
              <small>
                {new Date(msg.created).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
              <div>{msg.text}</div>
            </div>
          ))
        )}
      </div>
      <p>
        {local
          ? "Local text filter · AI moderation off"
          : "Gemini moderation · Avoid personal details"}
      </p>
      {session ? (
        <form className="entry" onSubmit={send}>
          <input
            aria-label="Chat message"
            maxLength={240}
            placeholder="Send a message…"
            value={text}
            onChange={(e) => edit(e.target.value)}
          />
          <button
            disabled={busy || offline || !text.trim()}
            aria-label="Send message"
          >
            <Send />
          </button>
        </form>
      ) : (
        <button onClick={login} disabled={offline} className="primary">
          Sign in to chat
        </button>
      )}
      <ErrorText text={err} />
    </section>
  );
}
export function Rankings({ ranks, id }: { ranks: Rank[]; id?: string }) {
  return (
    <section className="panel rankings">
      <h2>
        <Trophy />
        Leaderboard
      </h2>
      <p>Points from completed overs in this match</p>
      {!ranks.length ? (
        <div className="empty">Make a prediction to enter the rankings.</div>
      ) : (
        ranks.map((r, i) => (
          <div className="rank" key={r.id}>
            <strong>{i + 1}</strong>
            <span>
              {r.name}
              {id === r.id ? " (you)" : ""}
            </span>
            <small>
              {r.correct}/{r.picks} exact
            </small>
            <b>{r.points} pts</b>
          </div>
        ))
      )}
    </section>
  );
}
