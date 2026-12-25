# AI use and limits

## Development assistance

Codex helped translate the brief into a design and generated source, UI, tests and documentation. The implementation uses a custom SVG stadium and simulated player names. Review the source, reproduce the checks and make changes you understand before making any personal authorship declaration. No contest interview or submission was performed.

## App behavior

- **Offline development mode** with `LOCAL_ONLY=true` keeps outbound Gemini and Web Push requests off. Chat applies a limited text filter. Commentary is factual text rendered from deliveries. Ask uses supported patterns and recorded statistics. No locally generated line is credited as a Gemini call.
- **Gemini adapter** is server-side. It needs explicit model, daily request limit, requests per minute and secret key settings. It reserves quota for interactive tasks. Model results are parsed with Zod. Unit tests intercept the transport. A separate opt-in live suite uses a key at the HTTPS boundary, while the real local preview uses the private Wrangler binding.
- **Commentary** groups up to eight deliveries. Each sequence has a required field. Gemini selects an allowed phrase for each field. The server rejects unsupported phrases, substitutes player names and may reuse a previously accepted phrase for matching outcomes. Late patches carry the original ball sequence. Unmatched deliveries retain a factual line.
- **Quota example** with a daily cap of 100 requests. Commentary and highlights stop requesting Gemini once total usage reaches 60. Even if all 60 requests cover eight deliveries each, that permits at most 480 fresh selections, or about 20 minutes of play at 2.5 seconds per ball. Interactive use, partial batches, highlights and retries can reduce coverage. The remaining budget is reserved for questions and moderation.
- **Ask** allows one known aggregate intent. The model cannot issue SQL or supply the numerical result. The server calculates the answer from the same state as the scoreboard. An incorrect intent remains possible and requires evaluation against a real model.
- **Chat** rejects obvious insults and sensitive patterns before a remote moderation decision. In remote mode an unavailable verdict yields 503, never a broadcast. Do not use the local filter as production moderation. Review region, age, privacy and consent requirements before enabling any external data flow.
- **Summaries** use Gemini to select three distinct verified highlights from an innings. In local mode no summary is attributed to Gemini.

## Bugs and decisions worth explaining

1. The React page initially assumed the JSON response type. The first type check failed. The snapshot now has a typed response and UI errors have recovery states.
2. A Worker hot reload encountered an incomplete import while server modules were being created. A separate Wrangler instance isolated test accounts and verified clean startup.
3. A per-delivery score write, a separate game-state write and a scheduled alarm would exceed the planned daily SQLite allowance. Each 64-delivery block carries its own checkpoint. Commentary patches are also grouped by block.
4. The first version of the picker cleared the selection when an over finished, even when the eligible target stayed the same. Selection now resets only when the actual target changes.
5. The admin test runs in an isolated emulator. It grants a fixture user the configured ID, advances a ball, revokes access and checks that the old token cannot advance play again.
6. An HTTP 200 from Gemini initially yielded just two valid lines for four deliveries. Each delivery now has its own required schema field with only fact-compatible phrases, followed by server validation. Identical outcomes cannot share an ID. The final preview test observed eight fresh lines for eight consecutive balls.
7. A transient timeout interrupted a summary at the innings boundary. Commentary and highlights now run sequentially in the background. Optional work retries a timeout or server error at most once after checking quota. A real timeout can still cause missing highlights or factual fallback.
