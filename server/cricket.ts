import {
  type Outcome,
  type Ball,
  type Match,
  nextInnings,
  overs,
  buckets,
  type Bucket,
} from "../shared/cricket";
export function points(bucket: Bucket, runs: number) {
  const distance = Math.abs(
    buckets.indexOf(bucket) - (runs <= 5 ? 0 : runs <= 10 ? 1 : 2),
  );
  return [10, 3, 0][distance];
}
export function draw(freeHit: boolean, r = Math.random()): Outcome {
  const extraType =
    r < 0.026
      ? "wide"
      : r < 0.043
        ? "no-ball"
        : r < 0.053
          ? "bye"
          : r < 0.066
            ? "leg-bye"
            : null;
  const wicket = !freeHit && !extraType && r < 0.11;
  const batRuns =
    extraType || wicket || r < 0.34
      ? 0
      : r < 0.65
        ? 1
        : r < 0.77
          ? 2
          : r < 0.79
            ? 3
            : r < 0.935
              ? 4
              : 6;
  return { extraType, extras: extraType ? 1 : 0, wicket, batRuns };
}
// Only caught/bowled dismissals are simulated. A free hit survives illegal attempts.
export function advance(previous: Match, outcome: Outcome, now: number) {
  const m = previous.ended ? nextInnings(previous) : structuredClone(previous);
  const { extraType, batRuns, extras } = outcome;
  const legal = extraType !== "wide" && extraType !== "no-ball";
  const wicket = legal && !m.freeHit && outcome.wicket;
  const total = batRuns + extras;
  const s = m.score,
    over = Math.floor(s.legalBalls / 6) + 1;
  const batter = m.batters[m.striker],
    bowler = m.bowlers[m.bowler];
  m.attempt++;
  m.lastSeq++;
  m.lastAt = now;
  m.extras += extras;
  m.partnership += total;
  m.overRuns += total;
  s.runs += total;
  s.legalBalls += Number(legal);
  s.wickets += Number(wicket);
  s.overs = overs(s.legalBalls);
  s.runRate = s.legalBalls
    ? Number(((6 * s.runs) / s.legalBalls).toFixed(2))
    : 0;
  batter.balls += Number(extraType !== "wide");
  batter.runs += batRuns;
  batter.fours += Number(batRuns === 4);
  batter.sixes += Number(batRuns === 6);
  bowler.balls += Number(legal);
  bowler.wickets += Number(wicket);
  bowler.runs += batRuns + (legal ? 0 : extras);
  m.dots += Number(legal && total === 0);
  m.freeHit = extraType === "no-ball" || (!legal && m.freeHit);
  const ball: Ball = {
    ...outcome,
    wicket,
    type: "ball",
    matchId: "demo",
    seq: m.lastSeq,
    cycle: m.cycle,
    innings: m.innings,
    over,
    deliveryInOver: m.attempt,
    legal,
    batter: batter.name,
    bowler: bowler.name,
    score: { ...s },
    occurredAt: new Date(now).toISOString(),
  };
  if (wicket) {
    batter.out = true;
    m.partnership = 0;
    if (s.wickets < 10) m.striker = s.wickets + 1;
  } else if ((total - Number(!legal)) % 2 === 1) swap(m);
  const complete = legal && s.legalBalls % 6 === 0;
  if (complete) {
    if (!m.bestOver.over || m.overRuns > m.bestOver.runs)
      m.bestOver = { over, runs: m.overRuns };
    m.lastOverRuns = m.overRuns;
    m.overRuns = 0;
    m.attempt = 0;
    swap(m);
    m.bowler = over % m.bowlers.length;
  }
  m.ended =
    s.wickets >= 10 ||
    s.legalBalls >= 120 ||
    (m.target > 0 && s.runs >= m.target);
  if (m.ended) {
    m.result =
      m.innings === 1
        ? "Innings break · Target " + (s.runs + 1)
        : s.runs >= m.target
          ? "Australia win"
          : s.runs === m.target - 1
            ? "Match tied"
            : "India win";
  }
  return { match: m, ball, complete };
}
function swap(m: Match) {
  [m.striker, m.partner] = [m.partner, m.striker];
}
