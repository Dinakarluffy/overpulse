# Verification record

25 December 2026 · Windows · Node 24.13 · Wrangler 4.177.0 · local app. Synthetic test credentials and local databases are excluded from Git. Opt-in checks used the configured Gemini API key. No public deployment.

## Stage results

| Stage | Checks | Observed result |
|---|---|---|
| 1. Foundation | TypeScript, Vite, HTTP and WebSocket smoke | React assets, exact health response, stored demo match, snapshot and 101 handshake passed. |
| 2. Cricket | Legal ball accounting, wides, free hits, strike, scoring, ties, restarts and prediction boundaries | 16 cricket and bucket checks passed. A Wrangler reload advanced from sequence 14 to 16. |
| 3. Fan features | Signup and login, invalid and missing credentials, ability to grant and revoke admin, abuse, chat throttle, prediction race, Q&A | Passed. Twenty concurrent identical predictions gave one 201 and nineteen 409 responses. A revoked administrator received 403 with the old token. |
| 4. Browser | Installed Chrome via Playwright at 1360, 768, 390 and 360 px widths | Passed. Includes Q&A, mocked speech transcription, Escape dismissal, scorecard, signup, prediction lock, a message in two tabs, rankings, offline reload and reconnect. |
| 5. Local regression | Type check, production asset build, 29 unit tests, Worker dry run and isolated Miniflare admin, contract, browser, settlement and final load run | Passed locally. Vite reported nonfatal Lucide module directive warnings. No upload was performed. |

### Cloudflare Workers AI and Gemini

The hybrid build passed TypeScript, the Vite build, Wrangler dry run, 52 unit tests, the isolated admin test and the Gemini fixture. The real AI preview ran on loopback port 8788. This machine used Wrangler OAuth with the Workers AI REST endpoint. The account had no registered subdomain for the remote binding session. No production Worker was deployed.

| Real Granite sample | Deliveries | Fresh selections in stored history | AI requests | Maximum score delay | Maximum time to commentary |
|---|---:|---:|---:|---:|---:|
| Mobile Chrome at 390 px | 2–13 | 12/12 | 6 | 17 ms | 4,423 ms |
| 50 local sockets plus replay | 31–62 | 32/32 | 16 | 13 ms | Not measured |
| Mobile Chrome after restart | 137–148 | 12/12 | 6 | 70 ms | 4,830 ms |

The socket test delivered 1,600 of 1,600 scored receipts, with p95 of 9 ms and longest interval of 2,518 ms. The additional socket received 62 replay-plus-live events. All fans shared the same commentary work. The browser tests compared the WebSocket patches with REST history and checked six visible lines in Overview. The first 44 selections survived a process restart. The preview continued scoring with no viewers and left those idle deliveries as ball data.

**Usage estimate.** The 28 measured requests used 9.334 reported neurons with 62–64 input tokens and 19–29 output tokens per pair. The sample mean was 0.3334 neurons per pair. Multiplying by 17,280 pairs gives about 5,761 neurons per day at the same rate. This excludes exploratory prompts, unpaired final balls, other account usage and any changes to model pricing or output. The free allowance is shared. Continuous 24-hour coverage has not been established.

**Quality and failure checks.** Granite selected a permitted line for each sampled outcome. It sometimes repeated a phrase on successive boundaries. In a separate isolated test a simulated service waited 3.8 seconds and returned 503. Six events reached the socket and storage with a maximum gap of 2,516 ms. Ball three arrived before the failure. The provider received one attempt and the app kept the factual descriptions. Unit tests cover 429, malformed selections, timeouts, reuse with different player names and quota exhaustion. A real Gemini question phrased as a request for the batting side's tally matched 201/6 after 19.3 overs at sequence 119.

To reproduce, follow [local AI preview setup](../README.md#local-ai-preview). In a second terminal run the commands below. Both live samples use real Cloudflare quota and a Gemini summary can run at an innings boundary. Close other viewers first. The outage test uses the current dry-run bundle and no provider quota.

```powershell
node tests/granite-outage.mjs
npm.cmd run granite-test -- --live
$env:BASE_URL='http://127.0.0.1:8788'
$env:CLIENTS='50'
$env:BALLS='32'
npm.cmd run load
```

### Live Gemini follow-up

After the initial regression, type checking, the production build and **31 unit tests** passed, including two new provider cases. A direct Chrome check against the local Wrangler preview received fresh Gemini commentary for **8 consecutive deliveries** and answered a paraphrased score question. Overview displays the latest six lines.

The final isolated Chrome and Worker run made five real Gemini requests. All five returned HTTP 200 in 592–908 ms each. These timings measure individual provider requests, excluding batching and display time.

| Feature | Result with synthetic data |
|---|---|
| Commentary | All 4 deliveries at the innings boundary had fresh selections from permitted phrases. Stored lines matched WebSocket events. |
| Innings highlights | Three distinct verified highlights were stored, broadcast and displayed. |
| Ask the match | The answer to a paraphrased top-scorer question matched an independent sum of stored batting runs. A request to fabricate a score was refused locally. |
| Chat | A safe message returned 201, persisted and reached the browser. Abusive text returned 422 and appeared in neither storage nor WebSocket events. |

Earlier runs exposed incomplete commentary (2 of 4 fresh lines) and intermittent provider timeouts. Each delivery now has a required field with allowed phrases. Optional background requests have one quota-checked retry for timeouts or server failures. Commentary and highlights run in sequence off the score update path. The live harness caps requests and can reject retries. A successful sample does not establish continuous fresh coverage.

Run `npm.cmd run gemini-test` for the isolated fixture version. To opt into up to five real Google requests, run `npm.cmd run gemini-test -- --live` with the key configured locally. The disposable Worker has independent counters, so the preview's daily cap does not include these calls. All real calls consume provider quota. Close other viewers to conserve quota. The local preview skips automatic Gemini work while no WebSocket viewers are connected.

### Realtime and scoring evidence

| Run | Live clients | New deliveries each | Receipts | p95 | Maximum delay | Longest ball gap |
|---|---:|---:|---:|---:|---:|---:|
| Initial simulator | 50 | 6 | 300 | 22 ms | 30 ms | 2,515 ms |
| Full run on fan-feature build | 50 | 100 | 5,000 | 28 ms | 175 ms | 2,580 ms |
| Final local regression | 50 | 10 | 500 | 25 ms | 30 ms | 2,515 ms |

The harness compares the first requested number of events for each socket with REST history, checks for contiguous integer sequences and measures from the server's delivery creation timestamp to receipt using the same machine clock. The tests also open a separate earlier-cursor socket. The final run verified 140 replay-plus-live events on that socket. No duplicates, missing balls or reordering were observed in the checked windows. Neither a wide-area network nor a deployed Cloudflare instance was measured.

A separate two-fan test closed one connection for about eight seconds. On reconnect it requested the last applied sequence. The late fan was rejected with 409. The first fan's 6–10 prediction earned three points on a 15-run over, confirmed by summing bat runs and extras across the stored attempts and comparing both REST and live standings.

**Continuity caveat.** In a separate audit of the first 907 events on the development instance, sequences were contiguous across four match cycles. Ten timestamp gaps exceeded three seconds, the largest about 56 minutes. The workspace included stops and reloads. The exact cause of each gap was not isolated. A missing time interval cannot be repaired by replay. The short test windows passed but uninterrupted 24/7 cadence has not been demonstrated.

## Reproduce locally

For the offline regression suite, temporarily set `LOCAL_ONLY=true` in `.dev.vars` and start or restart the app with the [README instructions](../README.md). In a second PowerShell terminal at the project root run the commands below. Use only a disposable local database for test users and chat messages. Restore the previous setting and restart the preview when finished.

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run build
npm.cmd run admin-test
npm.cmd run contract
npm.cmd run browser
npm.cmd run settlement
npm.cmd run load
```

The admin test bundles locally using Wrangler dry-run and loads it into an isolated Miniflare runtime. The contract, browser, settlement and load commands expect an existing server, defaulting to 127.0.0.1 port 8787. The browser test uses installed Chrome. Set BROWSER to msedge for an installed Edge browser. To avoid mixing automated messages into your demo, run a separate local Worker after building assets and generating the local credentials.

```powershell
.\node_modules\.bin\wrangler.cmd dev --local --ip 127.0.0.1 --port 8790 --inspector-port 9240 --persist-to .local/gate
```

In the test terminal set `$env:BASE_URL='http://127.0.0.1:8790'`. Allow at least 4 minutes 15 seconds for the default 100-ball load run. The shorter regression uses `$env:BALLS='10'`. The settlement test may wait for a new innings. Defer unrelated source edits during timed tests.

## Gaps before external review

- Sustained Gemini quota, full-match fresh commentary coverage, extended provider outages and multilingual moderation quality remain unverified.
- Web Push is disabled in preview. Speech was tested using a browser stub. A real device test, screen-reader review and installation check remain.
- Only a single match object owns the WebSocket hub. The optional two-instance Redis experiment was not run. The local Docker engine was unavailable.
- Recheck account quotas, actual writes, storage, CPU, large replays, long unattended intervals, public latency, data-handling requirements and service availability before a live submission.
