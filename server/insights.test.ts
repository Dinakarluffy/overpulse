import { it, expect } from "vitest";
import { initial, lastFive, resultLine } from "../shared/cricket";
import { advance, draw } from "./cricket";
import { answer, matchAnswer, refusal } from "./ai";
const play = (m = initial(), r = 0.5) =>
  advance(m, draw(m.freeHit, r), 123).match;
it("answers the named batter even when the leader is someone else", () => {
  const m = initial();
  Object.assign(m.batters[0], { runs: 5, balls: 3, out: true, fours: 1 });
  Object.assign(m.batters[2], { runs: 58, balls: 36 });
  for (const question of [
    "How many runs has A. Rao scored?",
    "How many runs did A. Rao make?",
    "What is A Rao's score?",
    "Rao’s runs?",
    "How much did A.Rao score?",
  ]) {
    expect(matchAnswer(question, m)).toBe("A. Rao — 5 runs off 3 balls, out.");
  }
  expect(matchAnswer("How many fours has A. Rao hit?", m)).toContain("1 four");
  expect(matchAnswer("A. Rao's strike rate?", m)).toContain("166.67");
  expect(matchAnswer("How many runs did V. Shah make?", m)).toContain(
    "not faced",
  );
  expect(answer("leader", m)).toContain("I. Singh — 58 runs");
  for (const question of [
    "How many runs did Z. Rao make?",
    "Rao or Singh for top scorer?",
    "What did Smith score?",
    "How fast was A. Rao bowling?",
    "A. Rao's career average?",
    "How many runs did A. Rao and I. Singh make?",
  ])
    expect(matchAnswer(question, m)).toBe(refusal);
});
it("separates team wickets, previous-match runs and a current chase", () => {
  const first = { ...play(initial(), 0.08), ended: true };
  const second = play(initial(1, 2, 1, 1), 0.5);
  const active = play(initial(2), 0.99);
  const prev = { first, second };
  expect(matchAnswer("How many wickets has India lost?", second, first)).toBe(
    "India · 1 wicket down.",
  );
  expect(
    matchAnswer("How many wickets have Australia lost?", second, first),
  ).toBe("Australia · 0 wickets down.");
  expect(
    matchAnswer(
      "What did Australia score in the previous match?",
      active,
      undefined,
      prev,
    ),
  ).toContain("Previous match · Australia finished on 1/0");
  expect(
    matchAnswer("What did Australia score in the previous match?", active),
  ).toContain("No previous match");
  expect(
    matchAnswer(
      "How many runs did A. Rao make last match?",
      active,
      undefined,
      prev,
    ),
  ).toContain("0 runs off 1 ball");
  expect(
    matchAnswer("How many runs did A. Rao make?", active, undefined, prev),
  ).toContain("6 runs off 1 ball");
  expect(
    matchAnswer("How many runs did A. Rao make?", second, first),
  ).toContain("0 runs off 1 ball");
  expect(matchAnswer("How many runs did A. Rao make?", second)).toBe(refusal);
  expect(
    matchAnswer(
      "How many runs did A. Rao make in this innings?",
      second,
      first,
    ),
  ).toBe(refusal);
  expect(matchAnswer("How many runs did A. Rao make?", second, active)).toBe(
    refusal,
  );
});
it("counts only legal partnership balls and logs wickets at the correct delivery", () => {
  let m = play(initial(), 0.01);
  m = play(m, 0.08);
  expect(m.falls).toEqual([{ name: "A. Rao", total: 1, over: "0.1" }]);
  m = play(play(m, 0.03), 0.82);
  expect(m.partnershipBalls).toBe(1);
  expect(m.overLog[0]).toEqual({ runs: 6, legal: 2, wickets: 1 });
  expect(answer("partnership", m)).toContain("5 runs from 1 legal ball");
});
it("answers from five complete overs, ignoring partial overs", () => {
  let m = initial();
  for (let i = 0; i < 36; i++) m = play(m, i < 6 ? 0.2 : 0.5);
  m = play(m, 0.99);
  expect(lastFive(m)).toHaveLength(5);
  expect(
    matchAnswer("How many runs were scored in the last five overs?", m),
  ).toContain("30 runs");
  expect(matchAnswer("What happened in the previous over?", m)).toContain(
    "Over 6 · 6 runs",
  );
});
it("answers match-wide questions using both cards and refuses absent players", () => {
  const first = play(initial(), 0.99);
  const chase = play(initial(1, 2, 1, 7), 0.82);
  expect(
    matchAnswer("Who scored the most runs in this match?", chase, first),
  ).toContain("A. Rao — 6 runs");
  expect(matchAnswer("Who hit the most sixes?", chase, first)).toContain(
    "A. Rao — 1 six",
  );
  expect(
    matchAnswer("Which bowler has the best economy?", chase, first),
  ).toContain("R. Khan");
  expect(
    matchAnswer("How many boundaries has this batsman hit?", chase, first),
  ).toContain("J. Finch · 1 boundary");
  expect(matchAnswer("How many boundaries has XYZ hit?", chase, first)).toBe(
    refusal,
  );
  expect(
    matchAnswer(
      "How many runs does Australia need from each remaining over?",
      chase,
      first,
    ),
  ).toContain("3 needed");
});
it("computes margins for both sides, ties and a prior match", () => {
  const first = play(initial(), 0.99);
  let second = initial(1, 2, 1, 7);
  for (let i = 0; i < 10; i++) second = play(second, 0.08);
  expect(resultLine(second)).toBe("India win by 6 runs");
  expect(
    matchAnswer("Who won the previous match?", initial(2), undefined, {
      first,
      second,
    }),
  ).toContain("India win by 6 runs");
  expect(resultLine({ ...second, target: 1 })).toBe("Match tied");
  expect(resultLine(play(initial(1, 2, 1, 1), 0.5))).toBe(
    "Australia win by 10 wickets",
  );
});
