import { it, expect } from "vitest";
import { advance, draw, points, simulateBall } from "./cricket";
import {
  initial,
  eligible,
  buckets,
  runRate,
  deliveryLabel,
} from "../shared/cricket";
const play = (m = initial(), r = 0.2) =>
  advance(m, simulateBall(m, r), 1000).match;
it("rounds half hundredths up for both actual and required run rates", () => {
  expect(runRate(133, 80)).toBe(9.98);
  expect(runRate(129, 80)).toBe(9.68);
  expect(runRate(2, 0)).toBe(0);
});
it("labels wides and no-balls with the next legal slot, including the sixth ball", () => {
  let m = initial();
  const labels = [0.01, 0.03, 0.2, 0.2, 0.2, 0.2, 0.2, 0.01, 0.2, 0.01].map(
    (r) => {
      const next = advance(m, draw(m.freeHit, r), 1000);
      m = next.match;
      return deliveryLabel(next.ball);
    },
  );
  expect(labels).toEqual([
    "0.1",
    "0.1",
    "0.1",
    "0.2",
    "0.3",
    "0.4",
    "0.5",
    "0.6",
    "0.6",
    "1.1",
  ]);
  expect(m.score.overs).toBe("1.0");
});
it("counts legal balls and changes ends at six", () => {
  let m = initial();
  for (let i = 0; i < 35; i++) m = play(m);
  expect(m.score.overs).toBe("5.5");
  const wide = play(m, 0.01);
  expect(wide.score.overs).toBe("5.5");
  expect(wide.striker).toBe(1);
  const end = play(wide, 0.6);
  expect(end.score).toEqual({
    runs: 2,
    wickets: 0,
    legalBalls: 36,
    overs: "6.0",
    runRate: 0.33,
  });
  expect(end.striker).toBe(1);
  expect(end.lastOverRuns).toBe(2);
});
it("closes prediction on first wide and credits free hits correctly", () => {
  const m = play(initial(), 0.03);
  expect(m.freeHit).toBe(true);
  expect(m.score.runRate).toBe(0);
  expect(eligible(m)?.over).toBe(2);
  const wide = play(m, 0.01);
  expect(wide.freeHit).toBe(true);
  expect(play(wide, 0.09).score.wickets).toBe(0);
  expect(play(wide, 0.09).freeHit).toBe(false);
});
it.each([
  [0.4, 1],
  [0.72, 2],
  [0.81, 3],
  [0.84, 4],
  [0.96, 6],
])("bat outcome %f", (r, n) => {
  const m = play(initial(), r);
  expect(m.batters[0].runs).toBe(n);
  expect(m.striker).toBe(n % 2);
  expect(m.score.runRate).toBe(6 * n);
});
it("excludes byes from bowler and batter figures", () => {
  const m = play(play(initial(), 0.05), 0.06);
  expect(m.extras).toBe(2);
  expect(m.bowlers[0].runs).toBe(0);
  expect(m.batters[0].runs).toBe(0);
});
it("changes scoring only after six and fifteen legal overs, even with wides", () => {
  let m = initial();
  for (let i = 0; i < 35; i++) m = play(m);
  m = play(m, 0.01);
  expect(simulateBall(m, 0.96).batRuns).toBe(6);
  m = play(m);
  expect(simulateBall(m, 0.96).batRuns).toBe(4);
  for (let i = 36; i < 89; i++) m = play(m);
  m = play(m, 0.03);
  expect(simulateBall(m, 0.945).batRuns).toBe(4);
  expect(simulateBall(m, 0.08).wicket).toBe(false);
  m = play(m);
  expect(simulateBall(m, 0.945).batRuns).toBe(6);
});
it("opens the chase and the next match with powerplay probabilities", () => {
  for (const innings of [1, 2]) {
    const m = initial(1, innings);
    m.ended = m.freeHit = true;
    m.score.legalBalls = 120;
    expect(simulateBall(m, 0.945).batRuns).toBe(4);
    expect(simulateBall(m, 0.08).wicket).toBe(true);
  }
});
it.each([
  [0, 130, 50],
  [36, 100, 30],
  [90, 150, 60],
])(
  "keeps the expected boundary mix at %i legal balls",
  (legal, fours, sixes) => {
    const outcomes = Array.from({ length: 1000 }, (_, i) =>
      draw(false, (i + 0.5) / 1000, legal),
    );
    expect(outcomes.filter((b) => b.batRuns === 4)).toHaveLength(fours);
    expect(outcomes.filter((b) => b.batRuns === 6)).toHaveLength(sixes);
    expect(outcomes.filter((b) => b.wicket)).toHaveLength(44);
    expect(outcomes.filter((b) => b.extraType)).toHaveLength(66);
  },
);
it("ends on ten wickets, wins via wide, loops without resetting seq", () => {
  let m = initial();
  for (let i = 0; i < 10; i++) m = play(m, 0.08);
  expect(m.ended).toBe(true);
  m = play(m, 0.01);
  expect(m.result).toBe("Australia win");
  expect(play(m)).toMatchObject({ lastSeq: 12, cycle: 2, innings: 1 });
});
it("ties after two innings of 120 dots", () => {
  let m = initial();
  for (let i = 0; i < 240; i++) m = play(m);
  expect(m.result).toBe("Match tied");
});
it.each([0, 5, 6, 10, 11, 55])("scores every bucket for %i runs", (runs) => {
  expect(buckets.map((b) => points(b, runs))).toEqual(
    runs <= 5 ? [10, 3, 0] : runs <= 10 ? [3, 10, 3] : [0, 3, 10],
  );
});
