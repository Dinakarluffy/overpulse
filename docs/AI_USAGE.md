# AI use and limits

## Development assistance

Codex helped translate the brief into a design and generated source, UI, tests and documentation. The implementation uses a custom SVG stadium and simulated player names. Review the source, reproduce the checks and make changes you understand before making any personal authorship declaration. No contest interview or submission was performed.

## App behavior

- **Local preview** keeps outbound Gemini and Web Push requests off. Chat applies a limited text filter. Commentary is factual text rendered from deliveries. Ask uses a list of supported patterns, computes the answer from the persisted current state and refuses unknown requests. No locally generated line is credited as a Gemini call.
- **Gemini adapter** is server-side. It needs explicit model, daily request limit, requests per minute and secret key settings. It reserves quota for interactive tasks. Model results are parsed with Zod. Tests intercept the transport with fixtures and never rely on a live key.
- **Commentary** groups up to eight deliveries. Gemini selects an allowed phrase per sequence. The server rejects an unsupported phrase or duplicate ID, substitutes actual player names and may reuse a previously accepted phrase for matching outcomes. This is constrained selection. It does not establish fresh, open-ended generation for every ball. Late patches carry the original ball sequence. Unmatched deliveries retain a factual line.
- **Ask** allows one known aggregate intent. The model cannot issue SQL or supply the numerical result. The server calculates the answer from the same state as the scoreboard. An incorrect intent remains possible and requires evaluation against a real model.
- **Chat** rejects obvious insults and sensitive patterns before a remote moderation decision. In remote mode an unavailable verdict yields 503, never a broadcast. Do not use the local filter as production moderation. Review region, age, privacy and consent requirements before enabling any external data flow.
- **Summaries** use Gemini to select three distinct verified highlights from an innings. In local mode no summary is attributed to Gemini.

## Bugs and decisions worth explaining

1. The React page initially assumed the JSON response type. The first type check failed. The snapshot now has a typed response and UI errors have recovery states.
2. A Worker hot reload encountered an incomplete import while server modules were being created. A separate Wrangler instance isolated test accounts and verified clean startup.
3. A per-delivery score write, a separate game-state write and a scheduled alarm would exceed the planned daily SQLite allowance. Each 64-delivery block carries its own checkpoint. Commentary patches are also grouped by block.
4. The first version of the picker cleared the selection when an over finished, even when the eligible target stayed the same. Selection now resets only when the actual target changes.
5. The admin test runs in an isolated emulator. It grants a fixture user the configured ID, advances a ball, revokes access and checks that the old token cannot advance play again.
