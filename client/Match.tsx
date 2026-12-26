import { useState } from "react";
import { Flag, Stadium } from "./Art";
import {
  overs,
  facts,
  type Ball,
  type Match,
  resultLine,
  lastFive,
  deliveryLabel,
  runRate,
  phase,
} from "../shared/cricket";
import type { View } from "./live";
import {
  Radio,
  Bell,
  BellRing,
  ArrowRight,
  Clock3,
  Trophy,
  ChevronDown,
  X,
  FlagTriangleRight,
} from "lucide-react";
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
  const first = m.firstInnings?.score;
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
        <span>Fast demo · 2.5s/ball</span>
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
                  <strong>
                    {m.target - 1}
                    {first && (
                      <>
                        <span>/</span>
                        {first.wickets}
                      </>
                    )}
                  </strong>
                  <span>{first ? first.overs + " ov" : "1st innings"}</span>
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
            ? resultLine(m)
            : chase
              ? "Australia need " +
                remaining +
                " from " +
                left +
                (left === 1 ? " ball" : " balls")
              : active + " batting · 1st innings"}
        </div>
        <div className="rates">
          <span>
            CRR <b>{s.runRate.toFixed(2)}</b>
          </span>
          {chase && left > 0 && !m.ended && (
            <span>
              RRR <b>{runRate(remaining, left).toFixed(2)}</b>
            </span>
          )}
          {m.freeHit && !m.ended && <b>Free hit</b>}
        </div>
        <div className="recent">
          <span>Last 6</span>
          {m.recent.slice(-6).map((b) => (
            <Dot key={b.seq} b={b} />
          ))}
        </div>
      </div>
      <OverRecap m={m} />
    </section>
  );
}
function OverRecap({ m }: { m: View }) {
  const number = Math.floor(m.score.legalBalls / 6);
  const over = m.overLog?.[number - 1];
  return (
    <div className="over-recap">
      <b>
        {m.ended
          ? m.innings === 1
            ? "Innings closed"
            : "Match complete"
          : phase(m.score.legalBalls)}
      </b>
      {over ? (
        <span>
          Over {number} · {over.runs} {over.runs === 1 ? "run" : "runs"} ·{" "}
          {over.wickets} {over.wickets === 1 ? "wicket" : "wickets"}
        </span>
      ) : (
        <span>{m.ended ? "No completed overs" : "Opening over"}</span>
      )}
    </div>
  );
}

// Keep the recap through the next five deliveries. The server clock also
// makes a refresh or replay show only the unexpired part of the recap.
export function MatchRecap({ m }: { m: View }) {
  const [closed, dismiss] = useState<number>();
  const card = m.ended
    ? m
    : m.innings === 2
      ? m.firstInnings
      : m.previousMatch?.second;
  if (
    !card ||
    card.lastSeq === closed ||
    m.lastSeq - card.lastSeq > 5 ||
    m.lastAt - card.lastAt >= 15000
  )
    return null;
  const result = card.innings === 2;
  const first =
    card.cycle === m.cycle ? m.firstInnings : m.previousMatch?.first;
  const top = card.batters
    .filter((b) => b.balls)
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const best = card.bowlers
    .filter((b) => b.balls || b.runs)
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const target = card.score.runs + 1;
  const score = (team: Match) => team.score.runs + "/" + team.score.wickets;
  return (
    <section
      className={"recap" + (result ? " final" : "")}
      aria-label={result ? "Match result" : "Innings summary"}
    >
      <div className="recap-symbol" aria-hidden="true">
        {result ? <Trophy /> : <FlagTriangleRight />}
      </div>
      <div>
        <span className="recap-label">
          {result
            ? "Match " + card.cycle + " · Final"
            : "India · " + score(card) + " in " + card.score.overs + " overs"}
        </span>
        <h2 role="status">
          {result ? resultLine(card) : "Australia chasing " + target}
        </h2>
        <div className="recap-stats">
          {result ? (
            <>
              {first && (
                <span>
                  India <b>{score(first)}</b>
                </span>
              )}
              <span>
                Australia <b>{score(card)}</b>
              </span>
            </>
          ) : (
            <>
              <span>
                Starting rate <b>{runRate(target, 120).toFixed(2)}/over</b>
              </span>
              {top && (
                <span>
                  Top scorer{" "}
                  <b>
                    {top.name} {top.runs} ({top.balls})
                  </b>
                </span>
              )}
              {best && (
                <span>
                  Best bowling{" "}
                  <b>
                    {best.name} {best.wickets}/{best.runs}
                  </b>
                </span>
              )}
            </>
          )}
        </div>
      </div>
      <button
        aria-label="Dismiss summary"
        onClick={() => dismiss(card.lastSeq)}
      >
        <X />
      </button>
    </section>
  );
}
export function PreviousMatch({ m }: { m: View }) {
  const [expanded, toggle] = useState(false);
  const previous = m.previousMatch;
  if (!previous) return null;
  const { first, second } = previous;
  return (
    <section className="previous">
      <button
        aria-expanded={expanded}
        onClick={() => toggle(!expanded)}
        aria-label="Previous match scorecard"
      >
        <Trophy size={18} />
        <span>
          Previous match<span className="archive-label"> scorecard</span>
        </span>
        <strong>{resultLine(second)}</strong>
        <ChevronDown size={17} />
      </button>
      {expanded && <Tables m={{ ...second, firstInnings: first }} full />}
    </section>
  );
}

function FormChart({ m }: { m: Match }) {
  const list = lastFive(m);
  if (!list.length) return null;
  const count = Math.floor(m.score.legalBalls / 6);
  const max = Math.max(1, ...list.map((o) => o.runs));
  const runs = list.reduce((n, o) => n + o.runs, 0);
  const wickets = list.reduce((n, o) => n + o.wickets, 0);
  return (
    <div className="form-chart">
      <div className="line">
        <b>
          Last {list.length} {list.length === 1 ? "over" : "overs"}
        </b>
        <strong>
          {runs} runs · {wickets} {wickets === 1 ? "wicket" : "wickets"}
        </strong>
      </div>
      <div className="form-bars">
        {list.map((o, i) => {
          const over = count - list.length + 1 + i;
          return (
            <div
              key={over}
              aria-label={
                "Over " +
                over +
                ", " +
                o.runs +
                " runs and " +
                o.wickets +
                " wickets"
              }
            >
              <b>
                {o.runs}
                {o.wickets > 0 && <em> {o.wickets}W</em>}
              </b>
              <div style={{ height: Math.max(2, (32 * o.runs) / max) }} />
              <span>Ov {over}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Tables({
  m: live,
  full,
}: {
  m: Match & { firstInnings?: Match; recent?: Ball[] };
  full: boolean;
}) {
  const [firstCycle, selectFirst] = useState<number>();
  const first = full ? live.firstInnings : undefined;
  const m = first && firstCycle === live.cycle ? first : live;
  const batters = full
    ? m.batters
    : [m.batters[m.striker], m.batters[m.partner]];
  const bowlers = full ? m.bowlers : [m.bowlers[m.bowler]];
  return (
    <section className="panel tables">
      {first && (
        <div className="innings" role="group" aria-label="Scorecard innings">
          {[first, live].map((card) => (
            <button
              key={card.innings}
              aria-pressed={m === card}
              onClick={() =>
                selectFirst(card === first ? live.cycle : undefined)
              }
            >
              {card.innings === 1 ? "India" : "Australia"} {card.score.runs}/
              {card.score.wickets}
            </button>
          ))}
        </div>
      )}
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
              <td>
                {p.balls
                  ? (Math.round((1000 * p.runs) / p.balls) / 10).toFixed(1)
                  : "–"}
              </td>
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
              <td>
                {p.balls
                  ? (Math.round((60 * p.runs) / p.balls) / 10).toFixed(1)
                  : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!full && m.overLog?.length > 0 && (
        <div className="this-over">
          <b>Over {m.overLog.length}</b>
          <div>
            {live.recent
              ?.filter((b) => b.over === m.overLog.length)
              .map((b) => (
                <Dot key={b.seq} b={b} />
              ))}
          </div>
          <strong>
            {m.overLog.at(-1)?.runs}{" "}
            {m.overLog.at(-1)?.runs === 1 ? "run" : "runs"}
          </strong>
        </div>
      )}
      <div className="cardfoot">
        Partnership{" "}
        <b>
          {m.partnership} ({m.partnershipBalls ?? 0})
        </b>{" "}
        · Extras <b>{m.extras}</b>
        {full && (
          <>
            {" "}
            · Dot balls <b>{m.dots}</b>
          </>
        )}
      </div>
      {full && m.overLog && (
        <>
          <FormChart m={m} />
          <div className="wickets">
            <b>Fall of wickets</b>
            {!m.falls.length && <p>No wickets yet.</p>}
            {m.falls.map((w, i) => (
              <div key={w.name}>
                <strong>
                  {w.total}/{i + 1}
                </strong>
                <span>{w.name}</span>
                <span>{w.over} ov</span>
              </div>
            ))}
          </div>
        </>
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
  const [filter, choose] = useState("All");
  const rows = all
    ? history.filter(
        (b) =>
          filter === "All" ||
          (filter === "Wickets"
            ? b.wicket
            : filter === "Fours"
              ? b.batRuns === 4
              : b.batRuns === 6),
      )
    : history.slice(-6);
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
      {all && (
        <div className="filters" role="group" aria-label="Commentary filters">
          {["All", "Wickets", "Fours", "Sixes"].map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => choose(f)}
            >
              {f}
            </button>
          ))}
        </div>
      )}
      {!!history.length && !rows.length && (
        <p className="empty">No {filter.toLowerCase()} in this innings yet.</p>
      )}
      {!history.length && (
        <p className="empty">Waiting for the opening delivery…</p>
      )}
      {rows.reverse().map((b) => (
        <div key={b.seq} className="delivery">
          <span className="over">{deliveryLabel(b)}</span>
          <Dot b={b} />
          <div>
            <strong>
              {b.bowler} to {b.batter}
            </strong>{" "}
            <span>{b.commentary || description(b)}</span>
            {b.source === "fresh" && <small> · {b.provider ?? "Gemini"}</small>}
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
