# AI use and limits

## Development assistance

Codex helped translate the brief into a design and generated source, UI, tests and documentation. The implementation uses a custom SVG stadium and simulated player names. Review the source, reproduce the checks and make changes you understand before making any personal authorship declaration. No contest interview or submission was performed.

## App behavior

- **Team questions** use the named side's scorecard. The app reads both cards for match-wide comparisons and the previous completed match for the last result. If the relevant data is unavailable it declines the question. Common questions use recorded statistics directly. The Gemini classifier keeps up to 128 successful question-to-intent mappings in memory and recomputes the answer on every request. The highlights panel labels whether Gemini selected the facts or the scorecard provided the fallback.

- **Offline development mode** with `LOCAL_ONLY=true` keeps outbound Gemini and Web Push requests off. Chat applies a limited text filter. Commentary is factual text rendered from deliveries. Ask uses supported patterns and recorded statistics. No locally generated line is credited as a Gemini call.
- **Gemini adapter** is server-side. It needs explicit model, daily request limit, requests per minute and secret key settings. It reserves quota for interactive tasks. Model results are parsed with Zod. Unit tests intercept the transport. A separate opt-in live suite uses a key at the HTTPS boundary, while the real local preview uses the private Wrangler binding.
- **Hybrid commentary** uses two real consecutive deliveries per Workers AI request, or one at an innings boundary. Granite selects one fact-compatible phrase per delivery. The request uses slot labels, outcome facts and placeholders. Names are inserted on the server after checking the selection. Late patches carry the original sequence. A line labeled Granite is a fresh constrained selection and can repeat earlier phrasing. A previously approved choice for the same outcome is labeled reused. A missing match leaves the immediate ball data in place. No Gemini commentary calls are made in this mode, even on a Granite outage.
- **Hybrid Gemini budget** uses the smaller of the configured daily limit and 500 requests. It allocates 50% to moderation, 30% to questions and 10% to highlights, rounded down. The final 10% is left unused. With the local limit of 100 the caps are 50, 30 and 10. The screenshot's 500-request allowance would permit 250, 150 and 50 with corresponding configuration. All tasks share the configured minute limit. The daily keys use Pacific time for Gemini and UTC for Granite. Independent previews and external calls can consume the same provider quota.
- **Gemini-only mode** on port 8787 groups up to eight deliveries per request. With a daily limit of 100, background calls stop when total usage reaches 60. That allows at most 480 fresh selections in this mode.
- **Ask** handles common, exactly supported questions locally and sends unfamiliar wording to Gemini for a single approved intent. The model cannot issue SQL or supply the numerical result. The server calculates the answer from the same state as the scoreboard. A wrong intent remains possible.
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
8. The remote binding session required a registered workers.dev subdomain. The private preview instead uses the [Workers AI REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) and the existing Wrangler login. A synthetic unconstrained response echoed multiple choices. The constrained version returns one field per ball, checked again before persistence and broadcast. The native binding path still needs a deployed test.
