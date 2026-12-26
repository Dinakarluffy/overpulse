import { type Outcome, buckets, type Bucket } from "../shared/cricket";
export { advance } from "../shared/scoring";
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
