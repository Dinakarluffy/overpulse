# OverPulse implementation plan

**Full Stack Developer · Build | 25 December 2026 | Local implementation**

The original plan below is organized into [five local gates](STEPS.md). The [live application](https://overpulse.dinakarans862.workers.dev) runs on Cloudflare Workers. See the [test record](docs/TESTING.md) for local and public results and open risks. The app uses React hooks, native fetch and custom responsive CSS. The emulator and test credentials stay local.

**AI follow-up.** The [private hybrid preview](docs/LOCAL_SETUP.md#local-ai-preview) now uses Cloudflare Workers AI for commentary and reserves Gemini for moderation, questions and summaries. That design replaces the earlier Gemini-only commentary plan in this document. Offline development and the original Gemini-only mode remain available. See [measured usage and limitations](docs/TESTING.md#cloudflare-workers-ai-and-gemini).

Read [ARCHITECTURE.md](ARCHITECTURE.md) for data flow, invariants, HTTP and WebSocket contracts, failure handling and scaling. The Round 2 brief supplied in the candidate portal governs the technical requirements.

## 1. What is needed for a ₹0 build

**Hard limit — ₹0 through 31 January 2027.** Use only free plans with billing off. No paid instances, credit cards, expiring credits, paid trials, overages, artificial traffic or accounts created to bypass limits. If a provider asks for payment, stop that integration and use the documented free fallback. Record any gap in the [evaluator notes](ARCHITECTURE.md#evaluator-notes). A plan or a local test is never evidence that the public link passes.

| Stage | What Dinakaran provides | What the project handles |
|---|---|---|
| Local work | Nothing | Local Wrangler runtime, SQLite fixtures, mocked Gemini responses, unit and integration tests. No accounts needed. |
| Public repository | Sign in to [GitHub](https://github.com/) on this machine | Create an empty public repository named `overpulse` and push the existing incremental history. |
| Free deployment | Sign in to a [Cloudflare](https://dash.cloudflare.com/) account on Workers Free and authorize Wrangler locally | One free `workers.dev` URL, React assets, API, WebSocket, persistent SQLite and simulator alarms. Enable only free resources. |
| Live AI | Create a dedicated **unbilled** [Google AI Studio project and Gemini key](https://aistudio.google.com/apikey). Check [active free limits](https://aistudio.google.com/rate-limit) and model availability. | Configure the key privately, test structured responses and record the exact model and quotas used. No model with paid-only access. |
| Final review | Use a supported phone for optional microphone and push checks if available. Verify authorship and submit the locked links personally. | Prepare the public demo, evidence, honest limitations and three submission lines under 600 characters. |

No Vercel, Render, Neon, managed Redis, custom domain, cricket API or external database account is required. No development laptop has to remain on after deployment. There is no assumption of free service availability beyond measured behavior.

### Credentials and configuration

- Never share keys, passwords, tokens, login codes or payment details in chat. Use ignored `.dev.vars` for local secrets and Wrangler secret prompts for production. Commit only blank examples. Keep secrets out of browser variables, logs and screenshots.
- Dinakaran supplies only `GEMINI_API_KEY` privately. We select `GEMINI_MODEL` and set conservative request and token budgets from the actual free project.
- Generate `JWT_SECRET` and optional VAPID keys locally. Store private material as Worker secrets, expose only the public push key, and use the public project URL as the push contact. Set `APP_ORIGIN` and SQLite Durable Object bindings in deployment configuration.
- Bootstrap a verified admin by configuring a known account ID privately after signup. Never accept a registration role, ship default admin credentials or expose a promotion endpoint.

## 2. Selected stack

| Layer | Free implementation | Purpose |
|---|---|---|
| UI | React, TypeScript, Vite, custom CSS, Lucide | Mobile-first scoreboard and accessible controls |
| State | Native fetch and the useLive hook | Replay events through a contiguous cursor and refresh the card on state updates |
| Hosting | [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/), Workers Free, Wrangler | Deploy the compiled UI, `/api/*` and `/ws` at one origin. Give the API and WS paths routing priority. |
| Backend | TypeScript Worker, Hono, Zod, native WebSockets | Keep the HTTP contract, JSON event format and validation. Node.js is used for local tooling and load tests. |
| Realtime and persistence | [SQLite-backed Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/), built-in SQL, WebSocket Hibernation API and alarms | One match owner coordinates generation, atomic SQLite changes, replay and broadcast without a rented process. |
| Identity | Separate identity Durable Object, bcryptjs, `jose` | Isolate password hashing from live ticks. Benchmark secure hashing on deployed runtime before relying on it. |
| AI | Gemini free tier via server-side HTTPS, [structured outputs](https://ai.google.dev/gemini-api/docs/structured-output), Zod | Guard model use. Keep all statistics and eligibility decisions in code. |
| Optional G1 | Local Redis plus two Node `ws` processes, only after core tests | Demonstrate Pub/Sub with local fixtures. Public deployment uses one match owner. Never claim live two-instance Redis based on local results. |
| Bonus | Service worker, IndexedDB, browser speech recognition and Web Push with VAPID | Test availability and permissions separately |
| Tooling | npm, Wrangler, Vitest, Miniflare, Playwright and Node `ws` | Use local Worker APIs in integration tests. See the test report for runnable commands. |

### Go/no-go checks before building the full UI

1. Deploy a small Worker with the public routes and a SQLite Durable Object on Workers Free. Confirm the dashboard shows free plans and no paid bindings. Use a real simulated delivery every 2.5 seconds and verify timing after at least 20 minutes with every client disconnected. Do not keep a sleeping service awake with artificial requests.
2. Compare actual row writes, reads, active duration, alarm lag, storage growth and CPU with the [quota calculations](ARCHITECTURE.md#free-tier-capacity). Measure both idle and 50-client use. Check at least one full daily quota window if time permits. State the actual test duration.
3. Confirm the deployed signup and login work under CPU limits. Verify WSS in two browsers. Exercise a restart, a duplicate alarm and an over boundary. A missed three-second interval is a recorded failure even if the next delivery arrives successfully.
4. Run a free Gemini request for each task. Test exhausted quota with a stub. Track per-ball generated, cached, pending and fallback commentary separately. Do not advertise full AI coverage without evidence.

## 3. Scoring and evidence checklist

The grading categories total 100 base points. The brief lists a bonus of up to 30 without specifying a split. Every box starts open.

| Done | Brief | Deliverable | Required evidence |
|---|---|---|---|
| [ ] | M1 · 10 | Signup, login, protected actions, admin-only simulation | Exact contract tests, tampered/expired token and role escalation rejection |
| [ ] | M2 · 12 | Persistent `demo`, legal balls, wickets, overs, rate and match restart | Recompute score from stored deliveries, compare with snapshot and UI, measure maximum interval |
| [ ] | M3 · 20 | Fan-out, gap-free replay and reconnect | Public 50-client report with every live delivery under one second and no missing, duplicate or out-of-order balls |
| [ ] | M4 · 15 | Next-over locks, unique entries, 10/3/0 scoring and live rank | Concurrent requests, first wide, all bucket pairs, two browsers and retry after restart |
| [ ] | M5 · 10 | Per-match chat, rolling five per ten seconds, AI moderation | Cross-client broadcast, sixth message 429, abuse 422, rejected text never broadcast |
| [ ] | M6 · 18 | Gemini commentary per ball and grounded Q&A | Delayed Gemini cannot stall balls. Compare statements against fixtures and show safe refusal. |
| [ ] | M7 / engineering · 15 | Responsive, accessible UI, tests, docs, genuine commits | Mobile and keyboard walkthrough, CI, public smoke test, README and architecture review |
| [ ] | G1 | Optional two-instance Redis experiment | Record local results separately. Public G1 remains unmet unless two real instances and Redis are verified on the submitted deployment. |
| [ ] | G2 | AI innings summary with exactly three supported highlights | Validate against a frozen innings and display after closure |
| [ ] | Bonus | Offline PWA, voice questions, wicket push | Offline reload, real microphone interaction and background push on a supported device. Record each separately. |

## 4. Implementation order

**25 December — Establish the working vertical slice.** These are priorities, not completion claims.

1. Create a fresh repository, configure TypeScript, validation, CI and migrations. Deploy health check and a real WSS smoke test early. Verify the alarm runs with zero viewers. Check Gemini quota in parallel with local work.
2. Seed a fictional India vs Australia T20 simulation, implement pure scoring and unit tests, then commit the match state and delivery together. Prove repeatable restarts across both innings.
3. Render the mobile scoreboard with snapshot, feed, reconnect and replay. Run the first 50-client test against deployment. Fix delivery gaps before adding secondary views.
4. Add signup, login, role checks, next-over predictions, transactional settlement and live leaderboard. Race submissions against the alarm in the Workers runtime and on the live deployment.

**26 December — Complete the mandatory flows and protect submission time.**

5. Add chat moderation, rolling limits, commentary jobs and grounded Q&A. Verify the Gemini integration with live requests and injected timeouts. Finish loading, error, empty, locked and offline states.
6. Run the full mandatory checklist. Reserve time to fix failures and rehearse the walkthrough. If the core is stable, ship independently testable extras in this order — offline scorecard, voice, three-highlight summary, push and local Redis experiment. Skip an unverified extra if it risks the submission.
7. Freeze risky changes at least two hours before the earlier deadline. Test the actual public URL from a clean browser, repeat the 50-client check and verify docs and links. Leave time for the one-attempt walkthrough.

**Deadline discrepancy.** The [official rules](https://acciojob.com/aiopen/rules) say **26 December 2026, 11:59 PM IST**. The [event timeline](https://acciojob.com/aiopen) and supplied dashboard indicate 27 December. Use the earlier time as the working deadline. Check the signed-in portal for a formal update. Do not depend on an extra day.

## 5. Code organization

Create files only as responsibilities appear. Use a shared TypeScript package for public contracts and keep private storage inside the Worker.

```text
client/src/
  api/                         HTTP client and authenticated writes
  features/                    auth, scoreboard, commentary, predictions, leaderboard, chat, ask
  realtime/                    useMatchSocket, matchReducer, recovery
  offline/                     scorecard cache, service worker and push
  components/                  reusable controls
  pages/MatchPage.tsx          compose the mobile and desktop layouts
server/
  wrangler.jsonc               asset paths, bindings and SQLite class migrations
  src/
    index.ts                   HTTP routes, WS upgrade, health and origin checks
    objects/Identity.ts        users, password checks and token issuance
    objects/MatchRoom.ts       demo alarms, transaction boundaries and connected fans
    storage/                   versioned SQLite schema and parameterized queries
    modules/                   auth, predictions, rankings, chat, ask and push
    cricket/                   pure scoring, innings, delivery generator and stats
    realtime/                  ordered replay, session state and broadcast
    ai/                        Gemini adapter, quotas, validation and cache
shared/                        public request, response and event schemas
tests/                         contract, integration, e2e, load, AI evaluation and fixtures
experiments/redis/             optional local G1 test, isolated from deployed code
docs/                          measured performance, model use and limitations
```

Use a route and a business function for a simple feature. Do not add factories, repositories or service classes by default. Keep scoring free of I/O. Pass time and randomness into the simulator for repeatable tests. Share validated public data shapes, never server credentials or private database rows. Keep a single implementation of each scoring rule.

## 6. Testing plan and file locations

Test pure behavior beside the source. Use real services when correctness depends on transactions, clocks, sockets or browser behavior.

| Planned file or suite | Cases and pass criteria |
|---|---|
| `server/src/cricket/applyDelivery.test.ts` | Dot, 1/2/3/4/6, dismissal, wides, no-ball with bat runs, bye, leg bye, legal count, free hit, odd run on sixth legal ball, no double rotation |
| `server/src/cricket/innings.test.ts` | 5.5 to 6.0, tenth wicket, 120 legal balls, chase completed by an extra, tie, next cycle with increasing sequence |
| `server/src/cricket/stats.test.ts` | Zero legal balls, run rate from legal count, target, remaining balls, batter attribution, totals equal bat runs plus extras |
| `server/src/cricket/scoring.test.ts` | Boundaries 0, 5, 6, 10, 11, large totals, all nine bucket pairs and partial over policy |
| `server/src/ai/*.test.ts` | Malformed outputs, invalid players, invented figures, unsupported intent, injection, missing IDs, duplicated highlights and provider timeout |
| `client/src/realtime/matchReducer.test.ts` | Duplicate seq, gap, stale snapshot, late commentary, reconnect, match restart and restored cache |
| `client/src/features/**/*.test.tsx` | Loading, empty, retry, locked, logged-out, 422/429 feedback, keyboard use, form labels and disabled offline writes |
| `tests/contract/` | Every row of the [API table](ARCHITECTURE.md#http-and-websocket-contract), including public raw WebSocket and exact required JSON keys |
| `tests/integration/` | Unique email, 20 concurrent predictions yield one accepted entry, start/submit race, repeated settlement, rolling window at 9.999 and 10 seconds, object restart, duplicate alarm, alarm recovery, block rollover, identity CPU, quota rejection, cached commentary provenance and a separate local Redis failover test if attempted |
| `tests/e2e/` | Two fans, chat and prediction result, throttled network, disconnect during replay, offline reload, denied microphone, 360px mobile and desktop keyboard flows |
| `tests/ai-evaluation/` | Fixed match dataset, expected answers and refusals, multilingual abuse and cricket banter. Keep live Gemini tests separate from mocked CI. Report errors and false positives. |
| `tests/load/` | Fan-out, parallel reconnect, replay during a live boundary, per-client gaps, maximum latency and simulation cadence |

### Public performance experiment

1. Use our own deployment within free quotas. Capture match ID, deployment revision, region, test duration and clock uncertainty. Run a warm-up, then connect 50 independent clients from the same current snapshot boundary.
2. For at least 100 new balls, record server event timestamp and each client's receive time. Synchronize clocks and bound clock offset with repeated time probes. Flag inconclusive measurements if uncertainty crosses 1 second. Compare each sequence list with committed database rows and the REST history for the same window.
3. For 100 balls and 50 continuously connected clients expect 5,000 receipts, zero misses, zero duplicates, strict order, maximum measured live latency below 1 second including clock uncertainty, and no delivery interval above 3 seconds. Report p50, p95, p99 and maximum. Averages cannot prove compliance.
4. Separately disconnect a subset for ten deliveries, reconnect with each last sequence and generate another ball during replay. Verify exact ordered catch-up and measure recovery separately from live latency. Repeat across a match restart and object restart. Record any two-instance experiment as a separate local result.
5. Keep optional 100- and 500-client stress runs local to protect the free deployment. Keep raw results and honest limitations in `docs/PERFORMANCE.md`. Do not imply that a small test establishes 100,000-client capacity.

## 7. Release and fair-play checklist

- [ ] One entrant, one account and one track. Confirm the selected Build level fits the eligibility rules. Work solo in the allowed window with original work and an honest commit history.
- [ ] Use AI openly. Record what it generated, what failed, which tests caught it and what Dinakaran verified. Be able to explain every submitted line and decision.
- [ ] Run type checks, unit, contract and integration suites locally and in free CI when available. Run browser, real Gemini and live performance checks before claiming success.
- [ ] Verify no keys, access tokens, personal application details, passwords or private logs are in files or Git history. Confirm the public repo was freshly created after the brief unlocked on 21 December.
- [ ] Publish `README.md` with setup, blank environment example, run and test commands, live link, limitations and evidence. Link the [evaluator notes](ARCHITECTURE.md#evaluator-notes) near the top. Update each row with observed public behavior, date, revision and evidence. Identify free-limit failures separately from unfinished code.
- [ ] Open both links signed out, verify HTTPS, WSS, anonymous match access, signup, Gemini responses, simulator cadence and recovery. Check the live app without a developer laptop running.
- [ ] Prepare exactly three lines within 600 characters covering what works, how it was built and what comes next. Verify links before locking and complete the authorship declaration personally.
- [ ] Rehearse a 15–20 minute, one-attempt walkthrough with camera and microphone. Demonstrate a dropped connection, an unsupported question, one real failure and fix, and the 100,000-fan trade-offs.
- [ ] Keep the live service running through **31 January 2027**. Review alarm history, uptime, Gemini limits, database growth and restarts using free dashboards. Recheck after daily quota resets. Keep billing disabled even if the service is throttled.
