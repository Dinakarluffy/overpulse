export const teams = ["IND", "AUS"] as const;
export const names = [
  [
    "A. Rao",
    "V. Shah",
    "I. Singh",
    "R. Nair",
    "S. Iyer",
    "N. Patel",
    "R. Khan",
    "D. Bose",
    "K. Yadav",
    "M. Ali",
    "A. Dev",
  ],
  [
    "J. Finch",
    "T. Wells",
    "O. Gray",
    "H. Miller",
    "L. Ward",
    "A. Carter",
    "S. Marsh",
    "M. Wood",
    "W. Cook",
    "D. Blake",
    "J. Bell",
  ],
];
export type Extra = "wide" | "no-ball" | "bye" | "leg-bye" | null;
export type Outcome = {
  batRuns: number;
  extras: number;
  extraType: Extra;
  wicket: boolean;
};
export type Score = {
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
};
export type Ball = Outcome & {
  type: "ball";
  matchId: "demo";
  seq: number;
  cycle: number;
  innings: number;
  over: number;
  deliveryInOver: number;
  legal: boolean;
  batter: string;
  bowler: string;
  score: Score;
  occurredAt: string;
  commentary?: string;
  source?: "fresh" | "cached" | "facts";
  provider?: "Granite" | "Gemini";
};
export type Target = { cycle: number; innings: number; over: number };
export const buckets = ["0-5", "6-10", "11+"] as const;
export type Bucket = (typeof buckets)[number];
// Phase of the upcoming legal delivery, including retries after an extra.
export function phase(legalBalls: number) {
  return legalBalls < 36
    ? "Powerplay"
    : legalBalls < 90
      ? "Middle overs"
      : "Death overs";
}
export type Over = { runs: number; wickets: number; legal: number };
export type Fall = { name: string; total: number; over: string };
export const overs = (n: number) => Math.floor(n / 6) + "." + (n % 6);
// Round in hundredths before converting to a decimal (133 off 80 is 9.975).
export const runRate = (runs: number, balls: number) =>
  balls ? Math.round((runs * 600) / balls) / 100 : 0;
export function deliveryLabel(b: Ball) {
  // Illegal attempts share the following legal delivery's slot.
  const before = b.score.legalBalls - Number(b.legal);
  return Math.floor(before / 6) + "." + ((before % 6) + 1);
}
export function initial(cycle = 1, innings = 1, lastSeq = 0, target = 0) {
  return {
    id: "demo" as const,
    cycle,
    innings,
    lastSeq,
    target,
    team: teams[innings - 1],
    opponent: teams[2 - innings],
    startSeq: lastSeq + 1,
    score: { runs: 0, wickets: 0, legalBalls: 0, overs: "0.0", runRate: 0 },
    batters: names[innings - 1].map((name) => ({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
    })),
    bowlers: names[2 - innings]
      .slice(6)
      .map((name) => ({ name, runs: 0, balls: 0, wickets: 0 })),
    striker: 0,
    partner: 1,
    bowler: 0,
    attempt: 0,
    overRuns: 0,
    lastOverRuns: 0,
    extras: 0,
    partnership: 0,
    overLog: [] as Over[],
    falls: [] as Fall[],
    partnershipBalls: 0,
    bestOver: { over: 0, runs: 0 },
    dots: 0,
    freeHit: false,
    ended: false,
    result: "",
    lastAt: 0,
  };
}
export type Match = ReturnType<typeof initial>;
export type FinishedMatch = { first: Match; second: Match };
export type Snapshot = Match & {
  firstInnings?: Match;
  previousMatch?: FinishedMatch;
  recent: Ball[];
  predictionTarget: Target | null;
  summary?: string[];
  summaryAI?: boolean;
  summaryCycle?: number;
  summaryInnings?: number;
};
export function resultLine(m: Match) {
  if (!m.ended || !m.target) return m.result;
  const margin = m.target - 1 - m.score.runs;
  if (!margin) return "Match tied";
  const wickets = 10 - m.score.wickets;
  return margin > 0
    ? "India win by " + margin + (margin === 1 ? " run" : " runs")
    : "Australia win by " + wickets + (wickets === 1 ? " wicket" : " wickets");
}
export function lastFive(m: Match) {
  return m.overLog.filter((o) => o.legal === 6).slice(-5);
}
// Also used to fill stats missing from old SQLite checkpoints.
export function recordBall(m: Match, b: Ball) {
  const o = (m.overLog[b.over - 1] ??= { runs: 0, wickets: 0, legal: 0 });
  o.runs += b.batRuns + b.extras;
  o.legal += Number(b.legal);
  if (b.wicket) {
    o.wickets++;
    m.falls.push({
      name: b.batter,
      total: b.score.runs,
      over: deliveryLabel(b),
    });
    m.partnershipBalls = 0;
  } else m.partnershipBalls += Number(b.legal);
}
export function nextInnings(m: Match) {
  return m.innings === 1
    ? initial(m.cycle, 2, m.lastSeq, m.score.runs + 1)
    : initial(m.cycle + 1, 1, m.lastSeq);
}
export function eligible(m: Match): Target | null {
  if (m.ended) return eligible(nextInnings(m));
  const over = Math.floor(m.score.legalBalls / 6) + 1 + Number(m.attempt > 0);
  if (over > 20)
    return m.innings === 1 ? { cycle: m.cycle, innings: 2, over: 1 } : null;
  return { cycle: m.cycle, innings: m.innings, over };
}
export function facts(b: Ball) {
  if (b.wicket) return b.bowler + " dismisses " + b.batter + ".";
  if (b.extraType)
    return (
      b.bowler +
      " · " +
      b.extraType +
      " · " +
      (b.extras + b.batRuns) +
      " total."
    );
  if (!b.batRuns) return b.bowler + " to " + b.batter + ". No run.";
  return (
    b.batter +
    " scores " +
    b.batRuns +
    (b.batRuns === 1 ? " run" : " runs") +
    " off " +
    b.bowler +
    "."
  );
}
