import { expect, it, vi } from "vitest";
import { initial } from "../shared/cricket";
import { advance, draw } from "./cricket";
import { Granite, graniteInput } from "./granite";
import type { Env } from "./index";

const six = advance(initial(), draw(false, 0.98), 0).ball;
const dot = { ...six, seq: 2, batRuns: 0 };
const good = {
  response: JSON.stringify({ a: "Six for B!", b: "Dot ball from P." }),
};
function fixture() {
  const run = vi.fn().mockResolvedValue(good);
  const exec = vi.fn().mockReturnValue({ toArray: () => [{ n: 16 }] });
  const provider = new Granite(
    { AI: { run } } as unknown as Env,
    { exec } as unknown as SqlStorage,
  );
  return { run, exec, provider };
}

it("binds commentary to its original pair, using no names in the model request", async () => {
  const { run, provider } = fixture();
  const notes = await provider.lines([six, dot]);
  expect(notes.map((n) => n.commentary)).toEqual([
    "Six for " + six.batter + "!",
    "Dot ball from " + dot.bowler + ".",
  ]);
  expect(notes.map((n) => n.ballSeq)).toEqual([1, 2]);
  expect(
    notes.every((n) => n.source === "fresh" && n.provider === "Granite"),
  ).toBe(true);
  const request = JSON.stringify(run.mock.calls[0][1]);
  expect(request).not.toContain(six.batter);
  expect(request).not.toContain(six.bowler);
});
it("validates each slot independently and ignores extra content", async () => {
  const { run, provider } = fixture();
  run.mockResolvedValueOnce({
    choices: [
      {
        message: {
          content: JSON.stringify({
            a: "B scores 999!",
            b: "Dot ball from P.",
            c: "Six for B!",
          }),
        },
      },
    ],
  });
  expect(await provider.lines([six, dot])).toEqual([
    {
      ballSeq: 2,
      source: "fresh",
      provider: "Granite",
      commentary: "Dot ball from " + dot.bowler + ".",
    },
  ]);
  run.mockResolvedValueOnce({ response: { a: "Dot ball from P." } });
  expect(await provider.lines([six])).toEqual([]);
});
it("preserves slots on identical outcomes and flushes a single final delivery", async () => {
  const { run, provider } = fixture();
  run.mockResolvedValueOnce({
    response: { a: "Six for B!", b: "A maximum for B!" },
  });
  expect(await provider.lines([six, { ...six, seq: 2 }])).toHaveLength(2);
  expect(await provider.lines([six])).toHaveLength(1);
  expect(run.mock.calls[1][1].response_format.json_schema.required).toEqual([
    "a",
  ]);
});
it.each([0.01, 0.03, 0.05, 0.06, 0.08, 0.2, 0.45, 0.7, 0.81, 0.86, 0.98])(
  "renders each offered option for outcome %f without placeholders",
  async (r) => {
    const { run, provider } = fixture();
    const { ball } = advance(initial(), draw(false, r), 0);
    for (const a of graniteInput([ball]).response_format.json_schema.properties
      .a.enum) {
      run.mockResolvedValueOnce({ response: { a } });
      const [line] = await provider.lines([ball]);
      expect(line.source).toBe("fresh");
      expect(line.commentary).not.toMatch(/[{}]|\b[BP]\b(?!\.)/);
    }
  },
);
it("backs off after a timeout, reuses only equivalent outcomes, and recovers", async () => {
  vi.useFakeTimers();
  try {
    const { run, provider } = fixture();
    await provider.lines([six]);
    run.mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    const lines = await provider.lines([{ ...six, batter: "Test" }, dot]);
    expect(lines).toEqual([
      {
        ballSeq: 1,
        provider: "Granite",
        source: "cached",
        commentary: "Six for Test!",
      },
    ]);
    expect(await provider.lines([dot])).toEqual([]);
    expect(run).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(60001);
    expect((await provider.lines([six]))[0].source).toBe("fresh");
  } finally {
    vi.useRealTimers();
  }
});
it("handles a preview rate limit without calling Gemini or the native binding", async () => {
  const { run, provider } = fixture();
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
  provider.env.GRANITE_PREVIEW = { fetch } as unknown as Fetcher;
  expect(await provider.lines([six])).toEqual([]);
  expect(await provider.lines([dot])).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(run).not.toHaveBeenCalled();
});
it("reserves once per 16 calls and falls back when the database refuses more", async () => {
  const { run, provider, exec } = fixture();
  for (let i = 0; i < 16; i++) await provider.lines([six]);
  expect(exec).toHaveBeenCalledTimes(1);
  exec.mockReturnValue({ toArray: () => [] });
  expect((await provider.lines([six]))[0].source).toBe("cached");
  expect(run).toHaveBeenCalledTimes(16);
});
it("stays offline by default in Wrangler and when explicitly disabled", async () => {
  const { run, provider, exec } = fixture();
  provider.env.LOCAL_PREVIEW = "true";
  expect(await provider.lines([six])).toEqual([]);
  provider.env.LOCAL_ONLY = "true";
  provider.env.LOCAL_PREVIEW = "false";
  expect(await provider.lines([six])).toEqual([]);
  expect(exec).not.toHaveBeenCalled();
  expect(run).not.toHaveBeenCalled();
});
