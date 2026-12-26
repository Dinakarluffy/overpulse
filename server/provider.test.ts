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
it("caches a verified intent, never a score", async () => {
  const { provider, ai } = setup();
  provider.mockResolvedValueOnce(response({ intent: "leader" }));
  expect(await ai.intent("Who scored most?")).toBe("leader");
  expect(await ai.intent("who scored most")).toBe("leader");
  expect(provider).toHaveBeenCalledTimes(1);
});
it("preserves Gemini capacity for paraphrases and moderation", async () => {
  const { provider, ai } = setup();
  expect(await ai.intent("Who is the top scorer?")).toBe("leader");
  expect(await ai.intent("What is the current score?")).toBe("score");
  expect(await ai.intent("which teams are playing")).toBe("teams");
  expect(provider).not.toHaveBeenCalled();
});
it.each([100, 500])(
  "reserves separate daily quotas with a %i request ceiling",
  async (limit) => {
    const { provider, ai } = setup();
    const exec = vi.fn(() => ({ toArray: () => [{ n: 1 }] }));
    const hybrid = new Gemini(
      { ...ai.env, GEMINI_DAILY_LIMIT: String(limit) },
      { exec } as unknown as SqlStorage,
      true,
    );
    provider
      .mockResolvedValueOnce(response({ intent: "score" }))
      .mockResolvedValueOnce(response({ allowed: true }))
      .mockResolvedValueOnce(response({ indices: [0, 1, 2] }));
    await hybrid.intent("Tell me how the batting side is doing");
    await hybrid.moderate("Good match");
    await hybrid.highlights(match);
    await hybrid.lines([ball]);
    expect(provider).toHaveBeenCalledTimes(3);
    expect(exec).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      expect.stringMatching(/\/ask$/),
      limit * 0.3,
    );
    expect(exec).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      expect.stringMatching(/\/chat$/),
      limit * 0.5,
    );
    expect(exec).toHaveBeenNthCalledWith(
      3,
      expect.any(String),
      expect.stringMatching(/\/summary$/),
      limit * 0.1,
    );
  },
);
it("recovers a timed-out summary and stops after one retry on service failure", async () => {
  const { provider, ai } = setup();
  provider
    .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"))
    .mockResolvedValueOnce(response({ indices: [0, 1, 2] }));
  expect(await ai.highlights(match)).toHaveLength(3);
  expect(provider).toHaveBeenCalledTimes(2);
  const second = setup();
  second.provider.mockResolvedValue(new Response(null, { status: 503 }));
  expect(await second.ai.highlights(match)).toBeNull();
  expect(second.provider).toHaveBeenCalledTimes(2);
});
it("separates fresh lines from equivalent cached outcomes when quota runs out", async () => {
  const { provider, ai } = setup();
  provider
    .mockResolvedValueOnce(response({ ball_1: "Six for {batter}!" }))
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
    .mockResolvedValueOnce(response({ ball_1: "Hundred for Rao!" }))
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
  const schema = JSON.parse(provider.mock.calls[0][1].body).generationConfig
    .responseSchema;
  expect(schema.required).toEqual(["intent"]);
  expect(schema.properties.intent.enum).toEqual(
    expect.arrayContaining(["leader", "batting", "unsupported"]),
  );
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
it("requires one fact-constrained field per sequence, even for repeated outcomes", async () => {
  const { provider, ai } = setup();
  const batch = Array.from({ length: 8 }, (_, i) => ({ ...ball, seq: i + 1 }));
  const keys = batch.map((b) => "ball_" + b.seq);
  provider.mockResolvedValueOnce(
    response(Object.fromEntries(keys.map((key) => [key, "Six for {batter}!"]))),
  );
  const lines = await ai.lines(batch);
  const schema = JSON.parse(provider.mock.calls[0][1].body).generationConfig
    .responseSchema;
  expect(schema.required).toEqual(keys);
  expect(schema.properties.ball_8.enum).not.toContain("Four for {batter}!");
  expect(lines.map((l) => l.ballSeq)).toEqual(batch.map((b) => b.seq));
  expect(lines.every((l) => l.source === "fresh")).toBe(true);
});
