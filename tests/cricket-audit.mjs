// Read-only second scorer. No imports from the simulator or the React client.
import assert from "node:assert/strict";
const base = new URL(process.env.BASE_URL || "http://127.0.0.1:8788");
assert.ok(
  ["127.0.0.1", "localhost"].includes(base.hostname),
  "Local matches only",
);
async function read(path) {
  const r = await fetch(new URL("/api/matches/demo" + path, base));
  assert.equal(r.status, 200);
  return r.json();
}
const m = await read("");
const balls = (await read("/balls?since=0")).balls.slice(0, m.lastSeq);
assert.equal(balls.length, m.lastSeq);
assert.ok(balls.length, "Wait for the opening ball");
let cycle = 1,
  innings = 1,
  target = 0,
  finished = false,
  runs,
  wkts,
  legal;
let striker,
  other,
  bowler,
  attempt,
  free,
  partnership,
  dots,
  extras,
  overRuns,
  lastOver;
let bat,
  bowl,
  completed = 0,
  freeHits = 0,
  dismissals = 0;
const counts = {};
for (const [i, b] of balls.entries()) {
  const at = "delivery #" + b.seq;
  assert.equal(b.seq, i + 1, at);
  if (finished) {
    completed++;
    if (innings === 2) cycle++;
    innings = 3 - innings;
    target = innings === 2 ? runs + 1 : 0;
  }
  if (!i || finished) {
    runs =
      wkts =
      legal =
      attempt =
      partnership =
      dots =
      extras =
      overRuns =
      lastOver =
        0;
    striker = other = bowler = undefined;
    free = false;
    bat = new Map();
    bowl = new Map();
  }
  assert.deepEqual(
    [b.cycle, b.innings, b.over, b.deliveryInOver],
    [cycle, innings, Math.floor(legal / 6) + 1, ++attempt],
    at,
  );
  if (striker) assert.equal(b.batter, striker, at);
  else assert.ok(!bat.has(b.batter), "Dismissed batter returned at " + at);
  striker = b.batter;
  if (attempt === 1) assert.notEqual(b.bowler, bowler, at);
  else assert.equal(b.bowler, bowler, at);
  bowler = b.bowler;
  const illegal = ["wide", "no-ball"].includes(b.extraType);
  assert.equal(b.legal, !illegal, at);
  if (b.extraType) counts[b.extraType] = (counts[b.extraType] || 0) + 1;
  if (free && !illegal) freeHits++;
  if (free || illegal) assert.equal(b.wicket, false, at);
  if (!illegal) free = false;
  if (b.extraType === "no-ball") free = true;
  const batting = bat.get(striker) || {
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
  };
  const bowling = bowl.get(bowler) || { runs: 0, balls: 0, wickets: 0 };
  bat.set(striker, batting);
  bowl.set(bowler, bowling);
  const total = b.batRuns + b.extras;
  runs += total;
  partnership += total;
  overRuns += total;
  extras += b.extras;
  if (!illegal) {
    legal++;
    bowling.balls++;
  }
  if (!total) dots++;
  batting.runs += b.batRuns;
  if (b.extraType !== "wide") batting.balls++;
  if (b.batRuns === 4) batting.fours++;
  if (b.batRuns === 6) batting.sixes++;
  bowling.runs += ["bye", "leg-bye"].includes(b.extraType) ? b.batRuns : total;
  if (b.wicket) {
    dismissals++;
    wkts++;
    bowling.wickets++;
    batting.out = true;
    partnership = 0;
    striker = undefined;
  } else if ((illegal ? b.batRuns : total) % 2)
    [striker, other] = [other, striker];
  if (!illegal && legal % 6 === 0) {
    [striker, other] = [other, striker];
    lastOver = overRuns;
    overRuns = attempt = 0;
  }
  assert.deepEqual(
    b.score,
    {
      runs,
      wickets: wkts,
      legalBalls: legal,
      overs: [Math.trunc(legal / 6), legal % 6].join("."),
      runRate: legal ? Math.round((runs * 600) / legal) / 100 : 0,
    },
    at,
  );
  finished = wkts === 10 || legal === 120 || (innings === 2 && runs >= target);
}
assert.deepEqual(m.score, balls.at(-1).score);
assert.deepEqual(
  [
    m.cycle,
    m.innings,
    m.target,
    m.ended,
    m.freeHit,
    m.extras,
    m.dots,
    m.partnership,
    m.lastOverRuns,
    m.overRuns,
  ],
  [
    cycle,
    innings,
    target,
    finished,
    free,
    extras,
    dots,
    partnership,
    lastOver,
    overRuns,
  ],
);
for (const [records, table] of [
  [bat, m.batters],
  [bowl, m.bowlers],
]) {
  for (const [name, stats] of records) {
    assert.deepEqual(
      table.find((p) => p.name === name),
      { name, ...stats },
    );
  }
}
console.log("PASS independent score check", {
  deliveries: balls.length,
  completedInnings: completed + Number(finished),
  dismissals,
  freeHits,
  ...counts,
});
