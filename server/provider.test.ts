import { afterEach, expect, it, vi } from "vitest";
import { Gemini } from "./ai";
import type { Env } from "./index";
import { advance, draw } from "./cricket";
import { initial } from "../shared/cricket";
const { ball, match } = advance(initial(), draw(false, 0.97), 1000);
function setup() {
  const provider = vi.fn();
  vi.stubGlobal("fetch", provider);
  const sql = {
    exec: () => ({ toArray: () => [{ n: 1 }] }),
  } as unknown as SqlStorage;
  const env = {
    GEMINI_MODEL: "test",
    GEMINI_API_KEY: "fake",
    GEMINI_DAILY_LIMIT: "100",
  } as Env;
  return { provider, ai: new Gemini(env, sql) };
}
const response = (value: unknown) =>
  Response.json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
  });
afterEach(() => vi.unstubAllGlobals());
it("separates fresh lines from equivalent cached outcomes when quota runs out", async () => {
  const { provider, ai } = setup();
  provider
    .mockResolvedValueOnce(response([{ seq: 1, phrase: "Six for {batter}!" }]))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  expect((await ai.lines([ball]))[0]).toEqual({
    ballSeq: 1,
    source: "fresh",
    commentary: "Six for A. Rao!",
  });
  const same = { ...ball, seq: 2, batter: "V. Shah" };
  expect(await ai.lines([same, { ...same, seq: 3, batRuns: 0 }])).toEqual([
    { ballSeq: 2, source: "cached", commentary: "Six for V. Shah!" },
  ]);
  expect(await ai.moderate("Good over")).toBeNull();
  expect(provider).toHaveBeenCalledTimes(2);
});
it("drops invented commentary and duplicate highlight references", async () => {
  const { provider, ai } = setup();
  provider
    .mockResolvedValueOnce(response([{ seq: 1, phrase: "Hundred for Rao!" }]))
    .mockResolvedValueOnce(response({ indices: [1, 1, 3] }));
  expect(await ai.lines([ball])).toEqual([]);
  expect(await ai.highlights(match)).toBeNull();
});
it("allows only a supported intent and fails closed on a malformed moderation verdict", async () => {
  const { provider, ai } = setup();
  provider
    .mockResolvedValueOnce(
      response({ intent: "leader", answer: "Invented 500" }),
    )
    .mockResolvedValueOnce(response({ allowed: "yes" }));
  expect(await ai.intent("Who scored most?")).toBe("leader");
  expect(await ai.moderate("Great shot")).toBeNull();
});
it("resolves exactly three selected highlights against a frozen scorecard", async () => {
  const { provider, ai } = setup();
  provider.mockResolvedValueOnce(response({ indices: [0, 1, 2] }));
  const result = await ai.highlights(match);
  expect(result).toHaveLength(3);
  expect(result?.join(" ")).toContain("A. Rao");
});
it("local-only mode never contacts Gemini even when credentials exist", async () => {
  const { provider, ai } = setup();
  ai.env.LOCAL_ONLY = "true";
  expect(await ai.intent("Top scorer?")).toBe("leader");
  expect(await ai.moderate("Nice shot")).toBe(true);
  expect(await ai.lines([ball])).toEqual([]);
  expect(provider).not.toHaveBeenCalled();
});
