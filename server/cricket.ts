import {
  type Outcome,
  type Match,
  buckets,
  phase,
  type Bucket,
} from "../shared/cricket";
export { advance } from "../shared/scoring";
export function points(bucket: Bucket, runs: number) {
  const distance = Math.abs(
    buckets.indexOf(bucket) - (runs <= 5 ? 0 : runs <= 10 ? 1 : 2),
  );
  return [10, 3, 0][distance];
}
// Cumulative cutoffs for dot, single, two, three and four. The rest are sixes.
// The common 11% for extras and wicket chances is included in the dot cutoff.
const cutoffs = {
  Powerplay: [0.355, 0.68, 0.8, 0.82, 0.95],
  "Middle overs": [0.39, 0.73, 0.85, 0.87, 0.97],
  "Death overs": [0.34, 0.65, 0.77, 0.79, 0.94],
};
export function simulateBall(m: Match, r = Math.random()) {
  return draw(!m.ended && m.freeHit, r, m.ended ? 0 : m.score.legalBalls);
}
export function draw(
  freeHit: boolean,
  r = Math.random(),
  legalBalls = 0,
): Outcome {
  const [dot, single, two, three, four] = cutoffs[phase(legalBalls)];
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
    extraType || wicket || r < dot
      ? 0
      : r < single
        ? 1
        : r < two
          ? 2
          : r < three
            ? 3
            : r < four
              ? 4
              : 6;
  return { extraType, extras: extraType ? 1 : 0, wicket, batRuns };
}
// Only caught/bowled dismissals are simulated. A free hit survives illegal attempts.
