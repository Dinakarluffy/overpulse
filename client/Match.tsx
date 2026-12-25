import { Flag, Stadium } from "./Art";
import { overs, facts, type Ball } from "../shared/cricket";
import type { View } from "./live";
import { Radio, Bell, BellRing, ArrowRight, Clock3 } from "lucide-react";
const mark = (b: Ball) =>
  b.wicket
    ? "W"
    : b.extraType === "wide"
      ? "Wd"
      : b.extraType === "no-ball"
        ? "Nb"
        : b.extraType === "bye"
          ? "B"
          : b.extraType === "leg-bye"
            ? "Lb"
            : String(b.batRuns);
function Dot({ b }: { b: Ball }) {
  const value = mark(b);
  return (
    <span
      className={"dot ball-" + value}
      aria-label={facts(b)}
      title={facts(b)}
    >
      {value}
    </span>
  );
}
export function Hero({
  m,
  status,
  notify,
  on,
}: {
  m: View;
  status: string;
  notify: () => void;
  on: boolean;
}) {
  const { score: s } = m;
  const chase = m.innings === 2;
  const remaining = m.target - s.runs;
  const left = 120 - s.legalBalls;
  const active = chase ? "Australia" : "India";
  return (
    <section className="hero" aria-label="Match score">
      <Stadium />
      <div className="topline">
        <span className={"live " + (status === "Live" ? "" : "waiting")}>
          <i />
          {status}
        </span>
        <span>T20</span>
        <span className="faint">/</span>
        <span>Simulated match</span>
        <button
          onClick={notify}
          className="bell"
          aria-label="Wicket alerts"
          title="Wicket alerts"
        >
          {on ? <BellRing /> : <Bell />}
          <span>{on ? "Alerts on" : "Wicket alerts"}</span>
        </button>
      </div>
      <div className="teams">
        {[true, false].map((india) => {
          const batting = india !== chase;
          return (
            <div
              className={"team " + (india ? "india" : "aussie")}
              key={String(india)}
            >
              <div className="country">
                <Flag india={india} />
                <span>{india ? "India" : "Australia"}</span>
              </div>
              {batting ? (
                <div className="score">
                  <strong>
                    {s.runs}
                    <span>/</span>
                    {s.wickets}
                  </strong>{" "}
                  <span>{s.overs} ov</span>
                </div>
              ) : chase ? (
                <div className="score">
                  <strong>{m.target - 1}</strong>
                  <span>1st innings</span>
                </div>
              ) : (
                <div className="notyet">Yet to bat</div>
              )}
            </div>
          );
        })}
        <div className="versus">VS</div>
      </div>
      <div className="scorebar">
        <div aria-live="polite" className="situation">
          <Radio size={17} />
          {m.ended
            ? m.result
            : chase
              ? "Australia need " + remaining + " from " + left + " balls"
              : active + " batting · 1st innings"}
        </div>
        <div className="rates">
          <span>
            CRR <b>{s.runRate.toFixed(2)}</b>
          </span>
          {chase && left > 0 && !m.ended && (
            <span>
              RRR <b>{((remaining * 6) / left).toFixed(2)}</b>
            </span>
          )}
          {m.freeHit && <b>Free hit</b>}
        </div>
        <div className="recent">
          <span>Last 6</span>
          {m.recent.slice(-6).map((b) => (
            <Dot key={b.seq} b={b} />
          ))}
        </div>
      </div>
    </section>
  );
}
export function Tables({ m, full }: { m: View; full: boolean }) {
  const batters = full
    ? m.batters
    : [m.batters[m.striker], m.batters[m.partner]];
  const bowlers = full ? m.bowlers : [m.bowlers[m.bowler]];
  return (
    <section className="panel tables">
      <table aria-label="Batting">
        <thead>
          <tr>
            <th>Batting</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
            <th>SR</th>
          </tr>
        </thead>
        <tbody>
          {batters.map((p) => (
            <tr key={p.name}>
              <th>
                <span>{p.name}</span>
                {p === m.batters[m.striker] && !m.ended && (
                  <span
                    className="strike"
                    title="On strike"
                    aria-label="On strike"
                  >
                    ◆
                  </span>
                )}
                {p.out && <small> out</small>}
              </th>
              <td>
                <b>{p.runs}</b>
              </td>
              <td>{p.balls}</td>
              <td>{p.fours}</td>
              <td>{p.sixes}</td>
              <td>{p.balls ? ((100 * p.runs) / p.balls).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table aria-label="Bowling">
        <thead>
          <tr>
            <th>Bowling</th>
            <th>O</th>
            <th>R</th>
            <th>W</th>
            <th>Econ</th>
          </tr>
        </thead>
        <tbody>
          {bowlers.map((p) => (
            <tr key={p.name}>
              <th>{p.name}</th>
              <td>{overs(p.balls)}</td>
              <td>{p.runs}</td>
              <td>
                <b>{p.wickets}</b>
              </td>
              <td>{p.balls ? ((6 * p.runs) / p.balls).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {full && (
        <div className="cardfoot">
          Extras <b>{m.extras}</b> · Partnership <b>{m.partnership}</b> · Dot
          balls <b>{m.dots}</b>
        </div>
      )}
    </section>
  );
}
export function Feed({
  history,
  expand,
  all,
}: {
  history: Ball[];
  expand: () => void;
  all: boolean;
}) {
  return (
    <section className={"panel feed " + (all ? "expanded" : "")}>
      <div className="line">
        <h2>Ball by ball</h2>
        {!all && (
          <button className="link" onClick={expand}>
            All commentary <ArrowRight size={15} />
          </button>
        )}
      </div>
      {!history.length && (
        <p className="empty">Waiting for the opening delivery…</p>
      )}
      {history
        .slice(all ? 0 : -6)
        .reverse()
        .map((b) => (
          <div key={b.seq} className="delivery">
            <span className="over">
              {b.over - 1}.
              {b.legal ? b.score.legalBalls % 6 || 6 : b.score.legalBalls % 6}
            </span>
            <Dot b={b} />
            <div>
              <strong>
                {b.bowler} to {b.batter}
              </strong>{" "}
              <span>{b.commentary || description(b)}</span>
              {b.source === "fresh" && (
                <small> · {b.provider ?? "Gemini"}</small>
              )}
              {b.source === "cached" && <small> · Reused AI line</small>}
              {!b.commentary && <small> · Ball data</small>}
            </div>
            <span className="at">
              {b.score.runs}/{b.score.wickets}
            </span>
          </div>
        ))}
    </section>
  );
}
function description(b: Ball) {
  if (b.wicket) return "Wicket! " + b.batter + " is out.";
  if (b.extraType)
    return (
      {
        wide: "Wide",
        "no-ball": "No-ball · Free hit follows",
        bye: "Bye",
        "leg-bye": "Leg bye",
      }[b.extraType] +
      " · " +
      b.extras +
      " extra"
    );
  return [
    "Dot ball. No change to the score.",
    "Single. One more on the board.",
    "Two runs added.",
    "Three runs.",
    "Four! A boundary for " + b.batter + ".",
    "",
    "Six! Over the boundary.",
  ][b.batRuns];
}
export function Stale({ m, retry }: { m: View; retry: () => void }) {
  return (
    <div className="stale">
      <Clock3 size={16} /> Saved score ·{" "}
      {new Date(m.lastAt || Date.now()).toLocaleTimeString()}{" "}
      <button onClick={retry}>Retry</button>
    </div>
  );
}
