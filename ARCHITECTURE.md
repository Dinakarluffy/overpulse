# OverPulse architecture

**[Live OverPulse](https://overpulse.dinakarans862.workers.dev) · Full Stack Developer, Build · 26 December 2026**

The [implementation plan](implementation.md) maps the design to Accio's scoring checklist. See [test results](docs/TESTING.md) for separate public and local observations, and [AI usage](docs/AI_USAGE.md) for provider boundaries.

## Evaluator notes

**Free-tier deployment.** The public app uses Workers AI and Gemini. Quota exhaustion or provider outages can interrupt AI features. The daily limits and measured results below cannot guarantee uninterrupted availability. The [public test record](docs/TESTING.md) takes precedence over earlier emulator results.

| Requirement | Local result | Outstanding evidence |
|---|---|---|
| M1 | Signup, login, fan denial and configured admin access passed. Revoking the admin ID took effect even with the old token. | Deployed authentication CPU usage |
| M2 and M3 | 50 simultaneous clients received 100 consecutive new balls each. Worst local event delay 175 ms, longest gap in that run 2.580 s. Reconnect and replay passed. | **Continuous cadence unproven.** Public latency, including the initial failed one-second test, is tracked in [the release checks](docs/TESTING.md). |
| M4 | A 20-request race accepted one pick. Separate settlement and late-lock tests used actual deliveries. | Production concurrency |
| M5 | Rate limiting and two-tab chat passed. Real Gemini moderation accepted cricket praise and rejected a targeted insult with 422 before storage or fan-out. | Broader moderation quality, multilingual checks and sustained quota |
| M6 | All 56 deliveries across three measured windows received fresh Granite selections. A Gemini paraphrase matched the stored score. | The deployed binding supplied 246 fresh lines in the first public match. Wording can repeat. Full-day coverage remains unverified. |
| M7 | Chrome mobile widths, desktop, dialog keyboard dismissal and offline scorecard reload passed. | Physical-device and screen-reader review |
| G1 and G2 | Single match owner. No two-instance Redis service. A real Gemini response selected three distinct highlights from a test innings. | No Redis claim. A separate summary request timed out. |
| Bonus | Offline reload passed. The project owner confirmed a spoken question received a correct answer and a wicket alert reached a phone. The isolated browser test covered the closed match tab. | Wider device and installation coverage |

### Live verification targets

| Area | Planned public behavior and limits | Evidence to publish before submission |
|---|---|---|
| M1, M4 | Server-enforced roles and transactional predictions. Free compute time could affect password hashing under concurrency. | Report auth status codes, observed sign-in latency and results of racing 20 duplicate predictions. |
| M2, M3 | An alarm targets 2.5 seconds between balls even without viewers. Alarms can be delayed. Exhausted daily limits may interrupt play or replay. No guaranteed uptime or subsecond delivery. | Report test window, longest idle and active ball gaps, sequence continuity, maximum latency across 50 clients, missed counts and disconnect recovery. Disclose any interval over 3 seconds or live latency of 1 second or more. |
| M5 | Gemini screens eligible chat. If quota runs out, unchecked messages are temporarily unavailable. | Show approved fan-out, 422 for abuse, 429 for the sixth attempt and any actual provider outages. |
| M6 | Attempt a grounded Granite selection per delivery asynchronously. Reuse validated wording only for equivalent facts or keep the ball description. Gemini interprets unfamiliar statistical questions. | Report total balls, fresh AI lines, reused lines, pending and fallback counts. Mark any unmet per-ball generation as partial. Include unsupported question tests. |
| M7 | Mobile, desktop, connection state and accessible interaction | Record browsers, mobile widths, keyboard and offline findings, test commands and commit. |
| G1 | **Outside the public design.** One match object handles all fans. No two-instance Redis deployment is claimed. | A local two-process Redis exercise, if completed, is reported separately. This is a topology choice within the free deployment, not a claim that Redis always costs money. |
| G2 | Attempt a summary with three verified highlights if Gemini quota permits | Distinguish AI summaries from recorded score facts. Report coverage per completed innings. |
| Bonuses | Offline public scorecard, opt-in wicket push and voice input on supported devices | Mark each independently with device, permission state and observed result. |

**Public release checklist.** Replace planned behaviors with observations on the public commit and date. Report real limits and failure windows, including any unknown causes. No exception is assumed.

## Boundaries and deployment

Publish the React build and Worker together on one free `workers.dev` hostname. [Static Assets](https://developers.cloudflare.com/workers/static-assets/) serves the UI. Route `/api/*` and `/ws` to the Worker before SPA fallback. Use SQLite-backed Durable Objects on Workers Free. A Durable Object is the server responsible for one named resource with private, persistent storage. Here a single `MatchRoom` owns `demo` and a separate `Identity` handles account operations when needed.

```mermaid
flowchart TD
    Fan["React, mobile or desktop"] -->|"HTTPS and WSS"| Edge["Cloudflare Workers Free"]
    Edge --> Assets["Vite static assets"]
    Edge -->|"Signup and login"| Auth["Identity object and SQLite users"]
    Edge -->|"HTTP and WebSocket upgrade"| Room["MatchRoom named demo"]
    Alarm["Self-scheduled alarm"] --> Room
    Room -->|"schedule next tick"| Alarm
    Room <-->|"atomic changes and replay"| Data[("Private SQLite match history")]
    Room -->|"after commit"| Sockets["Connected fans"]
    Room -->|"outcomes and permitted phrases"| AI["Cloudflare Workers AI · Granite"]
    Room -->|"questions, moderation, highlights"| Gemini["Gemini Flash Lite"]
    Room -->|"opt-in wickets"| Push["Browser push service"]
    Fan <--> Cache[("IndexedDB and cached shell")]
```

The match object verifies signed bearer credentials before protected actions and ignores client-supplied roles. It owns sequence allocation, prediction eligibility and the score. It never waits on a model call inside a delivery transaction. The [WebSocket Hibernation API](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) retains live connections. A temporary set excludes sockets that are still receiving replay. Anonymous viewers do not invoke the identity object.

## Free tier capacity

Estimates below assume an otherwise unused free account, one continuously active match and a 2.5-second schedule. Verify the [Durable Object counters and billing units](https://developers.cloudflare.com/durable-objects/platform/pricing/), [storage limits](https://developers.cloudflare.com/durable-objects/platform/limits/) and [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) against deployment metrics. These are planning estimates.

| Resource | Published free allowance | Forecast and verification |
|---|---|---|
| Worker HTTP requests | 100,000/day, 10 ms CPU per request | Keep the router thin. No repeated score polling. Test actual CPU and subrequests. |
| Durable Object requests | 100,000/day | 34,560 alarms/day before retries. Allow for HTTP, upgrades, inter-object calls, incoming socket traffic and optional recovery checks. Outbound socket sends are excluded from request billing. |
| Durable Object duration | 13,000 GB-s/day | 86,400 seconds × 0.128 GB gives about 11,059 GB-s/day for a continuously resident match. Keep identity short-lived. Two full-time objects would exceed this estimate. |
| SQLite writes | 100,000 rows/day | One block update and one alarm per delivery give 69,120/day. About 17,280 commentary patches and 1,080 quota reservations bring the estimate to 87,480 before boundary splits, indexes, fans, settlements and retries. Measure actual writes before release. |
| SQLite reads | 5 million rows/day | Read indexed ranges of blocks. Keep the current scoreboard in memory and bound historical reads to the requested range. Test large `since=0` joins and count rows read. |
| Storage | 1 GB per object and 5 GB per account | Up to 1,313,280 deliveries over 38 full days. At 400 stored bytes each, about 525 MB before overhead. Measure database size per 10,000 deliveries including metadata and non-ball records. |
| Workers AI | [10,000 neurons/day on Workers Free](https://developers.cloudflare.com/workers-ai/platform/pricing/) | Measured 9.334 neurons for 28 requests covering 56 balls. At 17,280 pairs/day this projects to about 5,761 neurons. More partial batches, usage by other applications or longer output change the result. |
| Gemini | Project and model specific | The supplied Flash Lite dashboard showed 15 requests/minute, 250,000 input tokens/minute and 500 requests/day. The local configuration is stricter. Confirm current [limits](https://ai.google.dev/gemini-api/docs/rate-limits) before release. |

A separate ball insert, scoreboard update and alarm every tick would already cost 103,680 writes/day. Instead append to one small record containing the current checkpoint. Avoid extra per-ball jobs, metrics writes or index updates. Keep a reserve for auth, chat, prediction settlement and replay. When approaching limits, disable optional summaries and nonessential background work first. If core writes fail, report the last confirmed score and degraded service. Verify recovery after limits reset at 00:00 UTC. Never invent missed balls or timestamps, discard history to conceal gaps, enable paid spillover or bypass quotas.

## HTTP and WebSocket contract

Expose these paths at the root of the submitted origin. Use JSON and `Authorization: Bearer <token>` on protected HTTP requests. Preserve required keys exactly. Additional fields shown below are design choices where the brief is silent.

| Method and path | Input and access | Success and contract checks |
|---|---|---|
| `GET /api/health` | Public | 200 with exactly `{"status":"ok"}` when healthy |
| `POST /api/auth/signup` | Public, `{email,password,name}` | 201 with `{token,user}`, user is a fan |
| `POST /api/auth/login` | Public, `{email,password}` | 200 with `{token,user}` |
| `GET /api/matches` | Public | 200 with `{matches:[...]}`, always includes `id: "demo"` |
| `GET /api/matches/:id/balls?since=<seq>` | Public, nonnegative safe integer | 200 with `{balls:[...]}`, every committed sequence strictly greater than cursor through the captured boundary, ascending |
| `WS /ws?matchId=<id>&since=<seq>` | Public, raw JSON over WSS in production | Every ball has top-level `type: "ball"` and increasing integer `seq`. Replay first, live second. |
| `POST /api/matches/:id/predictions` | Fan or admin, `{innings,over,bucket}` | 201 with accepted prediction. Bucket is exactly `"0-5"`, `"6-10"` or `"11+"`. |
| `GET /api/matches/:id/leaderboard` | Public | 200 with `{leaderboard:[...]}` sorted by points and deterministic tiebreakers |
| `POST /api/matches/:id/chat` | Fan or admin, `{text}` | 201 with approved message. Abuse returns 422, sixth message inside 10 seconds returns 429. |
| `POST /api/matches/:id/ask` | Public with usage limit, `{question}` | 200 with `{answer:"..."}` for a grounded response or explicit refusal |
| `POST /api/matches/:id/simulate` | Verified admin only | 200 with the committed delivery using the same transaction as automatic play. Reject missing identity with 401 and a fan with 403. |

**Additional reads.** `GET /api/matches/:id` returns one consistent snapshot containing the scoreboard, current cycle, innings, legal count, recent balls, next eligible prediction target and `lastSeq`. Add reads for scorecard, chat history, summaries, own predictions and `/api/auth/me`. Push subscription creation and removal require a verified account. Never require a login for the official live feed or replay.

**Failure shape.** Use `{error:{code,message}}` with safe messages. Return 400 for invalid inputs, 401 for invalid identity, 403 for insufficient privileges, 404 for unknown match, 409 for duplicates or closed predictions, 422 for abuse, 429 with retry guidance for throttling, 503 for unavailable dependencies and 500 for unexpected failures. Reject invalid upgrades before opening a socket. A future cursor requires a fresh snapshot. Never silently skip a range.

### Ball payload example

This is an illustrative first delivery. Replayed and live balls use the same serializer. Sequence is per match across both innings and all cycles.

```json
{
  "type": "ball",
  "matchId": "demo",
  "seq": 1,
  "cycle": 1,
  "innings": 1,
  "over": 1,
  "deliveryInOver": 1,
  "legal": true,
  "batter": "A. Rao",
  "bowler": "T. Singh",
  "batRuns": 4,
  "extras": 0,
  "extraType": null,
  "wicket": false,
  "score": { "runs": 4, "wickets": 0, "legalBalls": 1, "overs": "0.1", "runRate": 24 },
  "occurredAt": "2026-12-25T12:00:00.000Z"
}
```

Additional event types include `commentary` with `ballSeq`, `chat` with a message ID, `leaderboard`, `innings_end`, `innings_summary`, `match_end` and `match_restart`. Only a ball advances the replay cursor. Key delayed updates to their original cycle and delivery. Refresh chat, leaderboard and pending commentary via HTTP after reconnect. Keep personal results on authenticated reads. Do not broadcast tokens, emails or private prediction choices.

## Database invariants

Use built-in SQLite with versioned schema migrations and bound parameters. The two objects have separate databases. Cross-object references use stable user IDs and public display names. They do not require distributed commits.

| Record | Stored facts and invariants |
|---|---|
| Identity · `users` | ID, unique normalized email, display name, password hash and fan role. Explicit admin identity configured privately. |
| Match · `ball_blocks` | Integer primary key `floor((seq - 1) / 64)`. Each record holds up to 64 compact immutable delivery facts, last sequence, after-ball checkpoint, actual write time and next due time. One insert or update per tick. |
| Match · `innings` | Cycle and innings key, first and last sequence, target, end reason, final score and result. Save at innings boundaries. Current state lives in the latest block. |
| Match · `predictions` | Unique user, cycle, innings and over within this match. Bucket, settlement state, awarded points and time. |
| Match · `chat_messages` and `chat_limits` | Approved text with stable ID and time. Separate short rolling history of submission timestamps per user. Never persist rejected message content. |
| Match · `commentary` | Batched per-block patches keyed by sequence, source, model and version. A ball without a patch remains pending or uses an explicitly identified fallback. |
| Match · `innings_summaries` | One per innings with exactly three verified fact references when generation succeeds |
| Match · `push_subscriptions` | Unique endpoint, account ID and restricted browser subscription keys |

The latest checkpoint contains current cycle, innings, runs, wickets, legal count, open over, striker, non-striker, bowler, free hit and player totals. Store simulated squads as versioned fixtures. Start sequence at 1, append only at the expected offset and reject gaps. No secondary index on the block payload. On restart, read the last block. On replay, seek to the block containing `since + 1`, filter entries by sequence and continue in order. Test 63/64/65 and 127/128/129 plus an innings boundary inside a block. Preserve every delivery. This layout changes storage only. REST still returns individual balls and WSS still sends one JSON message per ball.

## M1 · Auth and roles

Identity validates names, normalizes email, hashes passwords with salted bcryptjs and throttles login attempts. Signup and login still return a bearer token for API clients. Browsers also receive an eight-hour HttpOnly, SameSite=Strict cookie with Secure and a host-only prefix on HTTPS. The browser retrieves the profile from `/api/auth/me` and clears the cookie via `POST /api/auth/logout`. An explicit Authorization header takes precedence. A previously issued bearer token remains valid until expiry. Each protected request verifies the signature, algorithm, issuer, audience and expiry and derives the role from the configured admin ID.

Use TLS, input size limits, parameterized queries and escaped text. Enforce allowed browser origins while supporting non-browser contract clients. Keep secrets on the server. Expose object storage only via private bindings. Log identifiers, durations and failure codes without raw prompts, passwords or tokens.

## M2 · Simulator and scoring

The fast demo preserves the brief's three-second maximum gap as a design target, including changes of innings. Normal play uses a 2.5-second interval. The screen shows the last completed over, alongside the phase of the next delivery. The target recap shows India's final score, leading batter, best bowling figures and the starting required rate. The live chase rate updates separately. Results and target cards stay through the next five deliveries or 15 seconds of match time, whichever comes first. They can be dismissed immediately. No imaginary break, fake deliveries or waits are inserted.

The [simulator](server/cricket.ts) uses a single random draw per delivery with the following probabilities. These are design choices for the demo. Neither the final total nor the winner is predetermined.

| Phase | Overs | Four | Six |
|---|---|---:|---:|
| Powerplay | 1–6 | 13% | 5% |
| Middle overs | 7–15 | 10% | 3% |
| Death overs | 16–20 | 15% | 6% |

Only legal balls advance the phase. A new innings resets it. Wickets, extras and free-hit handling use the same rules across all phases. Existing stored deliveries retain their original outcomes.

1. Seed `demo` and start its first alarm during deployment through a private initialization step. Verify it runs before sharing the link. A free minute-level scheduled check can re-arm a missing alarm after a failure. Include its requests in monitoring. It cannot provide three-second timing by itself.
2. Use [Durable Object alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) to target one committed delivery every 2.5 seconds without spectators. Only one alarm is scheduled at a time. On each handler, check the durable next due time, then schedule the successor. Make retries idempotent. Never overwrite a valid schedule in the constructor. Admin simulation uses the same writer and reschedules the next tick.
3. In a short [SQLite storage transaction](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), recheck the cursor, apply the pure cricket reducer, append `lastSeq + 1` with its checkpoint and settle pending predictions if the over closes. No network calls or arbitrary awaits inside this critical section. Do not advance the in-memory state on rollback.
4. Publish the committed ball immediately, then dispatch asynchronous AI work. Persist final innings facts before switching. Start the next innings or cycle by the next delivery. Keep the sequence increasing forever. Check actual time between commits, including restarts and retries. A delayed alarm is a real timing miss even if replay later succeeds.

**Cricket conventions.** Two 20-over innings, 11 players per side. Use one-based innings and over numbers in predictions. Display completed overs and legal balls already bowled in the current over as `floor(legalBalls / 6).(legalBalls % 6)`, so 35 balls displays 5.5. Run rate is `6 × runs / legalBalls`, with zero before the first legal ball. An attempt within the over counts every delivery, including illegal ones.

Team runs equal bat runs plus extras. Wides and no-balls add extras without legal progress. Byes and leg byes do not credit the batter. Rotate strike for completed odd runs, excluding automatic penalty runs, then swap ends at a completed over. Change bowler each over. Restrict simulation to supported dismissals such as bowled and caught on eligible deliveries. Suppress those dismissals on no-balls and free hits. Carry a free hit through illegal deliveries. End at ten wickets, 120 legal balls or immediately on reaching the target, including via an extra. A level score at the end of a chase is a tie. Unit tests must replay each scenario.

### Scorecard continuity

The scoreboard counts completed legal balls. Commentary shows the delivery being attempted, so a wide after 1.4 is labelled 1.5 and the next legal delivery is also 1.5. Run rates round to hundredths using integer run and ball counts. Replay applies the same calculation to older blocks.

The last delivery of India's innings saves the completed scorecard in the same transaction as the delivery. The single row in `first_innings` is replaced once per match. During the chase the snapshot carries that card only when its cycle matches. Fans can switch between both teams after a reload and see both cards in a saved offline snapshot. The extra row costs one write per completed first innings and adds the first card to chase snapshots. A match already in its chase when the feature was first installed may only have the first total until the next cycle.

The browser merges historical deliveries only for the current innings and up to the initial snapshot sequence. The socket supplies later deliveries. A live leaderboard update invalidates any older pending ranking request. Both races are exercised with deliberately delayed responses in `tests/fan.mjs`.

## M3 · Ordered replay and fan-out

The server publishes each committed ball immediately. The React client applies the same [scoring function](shared/scoring.ts) as the server and checks runs, wickets, innings and legal count against the ball. A mismatch triggers a fresh snapshot. Full state is sent at the end of replay and on the first and last delivery of an innings. A separate commentary event is keyed by sequence. Network delay can still exceed one second even when the simulator meets its cadence.

The current checkpoint contains over totals, partnership balls and fall of wickets. A single `previous_match` row stores the last completed pair of scorecards. Upgrades reconstruct missing statistics from the original events. The previous result remains visible through the next match. These cards are included in public offline snapshots.

Fans who join at the same score share a serialized state frame. A new delivery, a commentary change on the current card or new highlights invalidate it. For a short gap, the server can return the exact suffix of its committed recent deliveries. Older requests and gaps spanning innings still read the ordered SQLite log. The browser bundles the small stylesheet with the app to keep the scorecard readable even if a separate CSS request would fail.

```mermaid
sequenceDiagram
    participant F as Fan
    participant H as WebSocket hub
    participant D as SQLite blocks
    F->>H: subscribe since 100
    H->>H: exclude socket from live broadcasts
    H->>D: capture committed high water mark
    D-->>H: 110
    H->>D: read 101 through 110 ordered
    H->>D: commit incoming 111 during replay
    H-->>F: 101 through 110
    H->>D: read new deliveries after 110
    H-->>F: 111 then current state
    H->>H: switch to live synchronously
    H-->>F: 112 onward
```

- **First visit.** Obtain a snapshot and open the socket with its `lastSeq`. A ball committed between these operations belongs to replay. A client explicitly requesting zero receives the full history.
- **Replay.** Register the socket in a replay set before the first read. Read ordered batches of at most 64 balls and yield for 25 ms between batches. The durable log also holds balls committed during replay. Once caught up, send the state and remove the socket from the set without yielding. A failed send or gap closes the connection for another replay.
- **Client recovery.** A visible tab normally checks `/balls?since=` after 2.85 s of silence against a 2.5 s cadence. If the last delivery was already late compared with the fastest arrival on the same connection, that check moves forward by up to two seconds. Only contiguous, verified deliveries from the same innings are applied. If the socket stays silent for another 650 ms after HTTP recovery, the browser reconnects from the recovered cursor. A gap, innings change during recovery or silence beyond 5.3 s also triggers reconnect with backoff and jitter. The browser detaches the old connection immediately and ignores late duplicates. A stalled close handshake cannot delay the next attempt. This protects the displayed score. It cannot guarantee a one-second WebSocket arrival.
- **Object recovery.** On wake, previously live sockets resume receiving broadcasts. The replay promise keeps the object active during catch-up. If a connection closes, the client supplies its last contiguous sequence again.
- **G1 experiment.** For a separate local exercise, run one simulator, Redis and two Node WebSocket hubs. Subscribe both hubs to one channel and compare deliveries from clients on separate ports. Interrupt one hub and replay from the source. A local success is documented only as a local result.

## M4 · Prediction locking and scoring

The authenticated prediction history covers this match and the previous one. It compares each pick with its recorded over total. An over that never finished is marked void and awards no points. Results are read from the saved innings cards without an extra per-prediction score table.

The snapshot exposes the eligible target. While over 11 is in progress accept over 12 only. In the brief gap after 11 ends, accept 12 until its first attempt. Never accept a completed, active or distant over. When known, expose the next innings' opening over. The client can include a cycle hint to reject an outdated form while the required three-field body remains sufficient.

Run prediction acceptance and simulation on the same match object using synchronous SQLite transactions. Re-read the target inside the transaction, check the first attempt and enforce the unique key. A first wide or no-ball closes the over for predictions even though legal count stays zero.

Sum bat runs and extras for the over. Map totals to ordered buckets `0-5`, `6-10`, `11+`. Award 10 for matching, 3 for one position away and 0 otherwise. Settle only pending entries during the sixth legal delivery transaction. Repeating settlement must never award twice. Publish refreshed standings after commit. Sort by points descending, exact picks descending, then stable user ID.

**Explicit defaults where the brief is silent.** Display standings per cycle, preserve history, and void unplayed or incomplete final overs. Six legal balls completing an innings still settle normally. Keep over numbers separate from the decimal-looking overs display. Verify these assumptions against any portal examples before freezing the contract.

## M5 · Chat and moderation

Authenticate, validate nonempty bounded text and apply a rolling ten-second window per fan per match. Allow five submissions. Count moderation attempts to protect quota and return 429 with retry guidance for the sixth. Within one synchronous storage transaction, remove expired timestamps and reserve a slot before calling Gemini. Test same-user concurrent requests and the exact ten-second boundary. Fail closed if the counter is unavailable.

Use local checks for obvious abuse followed by Gemini classification for remaining messages. Request a bounded decision and category. Validate the schema before use. A blocked message returns 422 without storage or broadcast. A timeout or malformed verdict returns 503 if the message cannot be cleared. Store approved text, then publish only to that match. Check multilingual abuse, obfuscation, normal disappointment and legitimate cricket banter.

## M6 and G2 · Provider boundaries

| Task | Model input | Application validation and failure behavior |
|---|---|---|
| Commentary | Granite receives one or two outcome slots and constrained phrases with placeholders | Map each slot back to its original sequence, validate against that delivery and substitute the actual names. No fan data or player names enter this prompt. |
| Ask the match | Question as untrusted text, approved intents and available entity names | Parse structured intent. Resolve entities, reject unknown requests and query only predefined functions. No generated SQL. Build the final answer from exact returned fields. |
| Moderation | Only the submitted text plus policy | Validate allow/block decision, fail safely and avoid sending account details |
| Innings summary | Frozen innings facts and eligible highlight IDs | Require three distinct supported references, check each and render exact values. Use recorded score, wickets and legal count if the innings is unusually short. |

**Commentary lifecycle.** Commit and broadcast the ball immediately. MatchRoom batches pairs across all viewers, flushing a single remaining delivery at the innings boundary. The first delivery waits up to one normal ball interval for its partner before inference. The server validates each response independently, saves patches by history block and broadcasts `commentary` with `ballSeq`, `provider` and `source`. A restart can lose an in-memory pending pair. Persisted balls and completed patches survive. Local previews skip background AI while no WebSocket viewer is connected.

**Recovery after a restart.** In production a background sweep checks up to 16 SQLite blocks per alarm and leaves the latest 12 deliveries to the live pipeline. Up to two missing lines per window go through the same Granite validation and cache rules as live balls. The next sweep starts after five minutes. The repair cap of 96 attempts per UTC day sits inside the provider budget. A prolonged outage can leave factual descriptions visible until a later sweep. Repairs update the commentary table without rewriting a ball, changing a sequence or sending an old wicket alert. Reproduce the restart test with `npm.cmd run repair-test`.

**Named questions.** The server resolves explicit teams, player names and previous-match references before generic classification. It requires a unique batter on the requested scorecard, checks the cycle and reads that player's runs, balls or boundaries. Unsupported questions about a recognized player or unavailable earlier card are declined. This prevents a generic top-scorer intent from replacing a named batter. The UI shows the ball number used for the answer.

**Free quota policy.** Granite requests allow 38 output tokens. The match object reserves 16 requests at a time in SQLite, up to 18,000 attempts per UTC day. Unused slots are lost on restart. This controls attempts, while Cloudflare meters actual neurons at account level. After a transport error the room waits 60 seconds before trying Granite again. It never transfers this traffic to Gemini. The hybrid Gemini budget allocates 50% to moderation, 30% to unfamiliar questions and 10% to highlights with the remainder held back. Read [AI usage](docs/AI_USAGE.md) for the separate Gemini-only preview.

**Fallback and evidence.** Only identical outcome types with the same runs, extras and wicket flag may reuse a previously validated phrase. Rebind the actual names. The UI distinguishes a fresh provider selection, a reused line and ball data. Report incomplete M6 coverage when a model cannot supply a new selection.

**Provider connections.** On port 8788 the local Worker calls a private Miniflare service that forwards only the commentary request to the fixed [Granite REST endpoint](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/). Node holds the Wrangler OAuth token in memory. The Worker, browser and database never receive it. The deployed Worker uses the native `AI` binding in `wrangler.jsonc`.

**Privacy and access.** Review [Gemini terms for unpaid services](https://ai.google.dev/gemini-api/terms) before enabling live AI. Scope the demo to eligible adult evaluators in supported free regions. Disclose free-tier data handling before submission of chat and questions. Reject personal or sensitive content, minimize and redact text, never forward identity or credentials and disable free model calls when eligibility or safety cannot be established. Use synthetic content in tests. Record resulting restrictions on the public link.

**Grounded Q&A example.** For “Who is the top scorer?”, resolve the match cycle and innings and capture a sequence boundary. Sum bat runs per player through that sequence. Report ties, return the verified name and total and show the boundary in the UI. Handle run rate, required runs, wickets, sixes, recent overs, partnership and player figures similarly. Ask for clarification when ambiguous. Refuse salary, weather, guaranteed outcomes, unavailable speeds and instructions to invent facts. On Gemini failure allow only exact supported deterministic queries or return a clear temporary error.

## M7 and bonus · Fan experience

- Keep score, wickets, overs, run rate, current batters, bowler, chase target and recent balls readable at 360px. Label the match simulated. Put commentary, scorecard, predictions, rankings, chat and Ask within easy reach. Use a second column on wider screens.
- Show loading, empty, retry, reconnect, expired login, AI pending, locked, moderated and rate-limited states. Use semantic controls, keyboard focus, labelled inputs, accessible contrast, text beyond colour, reduced motion and polite concise score announcements. Do not steal focus or auto-scroll while a fan reads older messages.
- Cache a versioned app shell and last public scorecard in IndexedDB. On offline reload show the timestamp, disable writes and reconcile on reconnect. Never cache auth responses or tokens. Keep live HTTP reads network-first.
- **Voice.** A tap starts browser speech recognition in Indian English. It stops on cancellation, timeout (15 seconds), a hidden tab or loss of connectivity. The fan can edit the transcript before pressing send. Browser recognition may use an external speech service. Text still works if recognition is unavailable or permission is denied.
- **Wicket alerts.** A signed-in fan opts in from the bell. The browser registers a subscription through `POST /api/matches/demo/push`. The demo accepts up to 40 endpoints. The server sends signed, encrypted notifications in groups of four after a wicket, without holding up the score. A 404 or 410 from the provider removes the expired record. The service worker tags alerts by sequence and opens or focuses the match on a tap.
- **Test delivery.** `POST /api/matches/demo/push/test` sends a fixed test message only to a subscription registered for this user and endpoint. The limit is five attempts per ten seconds per account. A successful response means the push service accepted the request. Device settings can still prevent display.

## Operations and walkthrough

| Failure | Response and evidence |
|---|---|
| Storage failure or quota exhaustion | Stop publishing uncommitted play, surface degraded health and stale timestamps. Restore from the last durable block after service recovery. |
| Object eviction or socket loss | Restore the last checkpoint, rehydrate session state where available and replay from the client's cursor. |
| Slow Gemini or quota rejection | Feed remains independent. Track coverage and age, honor backoff, refuse unsupported answers and block unreviewed chat. |
| No spectators | Check actual alarm history across a test with all viewers disconnected. Record the longest gap. |
| Deployment outage | Inspect free dashboard and logs. Confirm the alarm is re-armed and disclose downtime. No paid recovery dependency. |

Track maximum delivery interval, commit-to-receive latency, reconnect duration, sequence gaps, buffered bytes, open sockets, rejected requests, AI queue age and storage growth. Retain redacted evidence with commit and test duration.

**At 100,000 fans.** Measure outbound bandwidth, socket memory, TLS overhead and event-loop delay first. A 1 KB payload to 100,000 clients every 2.5 seconds averages about 40 MB/s before protocol overhead, with a roughly 100 MB burst per ball. Serialize once per hub, bound slow queues, distribute connections across hosts, throttle reconnect storms and cache recent replay windows. Partition by match, keep one authoritative writer, and use durable history for recovery. Test these assumptions before claiming capacity.

The walkthrough should demonstrate one replay across a dropped connection, a blocked duplicate prediction, the provenance of every number in one AI answer, a real bug and its regression test, and the first measured bottleneck.
