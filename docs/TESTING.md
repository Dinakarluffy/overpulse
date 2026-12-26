# Verification record

25–26 December 2026 · Windows · Node 24.13 · Wrangler 4.177.0. Synthetic test credentials and local databases are excluded from Git. Opt-in checks used the configured model services.

## Named players, commentary and recovery on 26 December

[Live release](https://overpulse.dinakarans862.workers.dev) `6c51df11-65e4-4381-bcd2-7503c161663b`. Type checking, 83 unit tests, the production build and Worker dry-run passed. The isolated suite covered sign-in, a 20-way prediction race, settlement, chat moderation and rate limiting, two-tab delivery, offline reload, simulated microphone and notification events, and the full match loop. The local 50-client run received all 650 updates with an upper bound below 36 ms.

| Live check | Evidence |
|---|---|
| Mobile shortcuts | Both controls were on screen at 390 px and moved focus to the intended section. The live layout fit 320–1360 px. |
| Ask the match | At delivery 14553, the answer for A. Rao was 30 off 21 while I. Singh led with 57. At 14554 the server returned S. Iyer's 27 off 14, seven wickets lost by India and Australia's previous 187/4. All agreed with independent counts. A fictional name was declined. |
| Commentary | The sweep restored lines for 740, 6813, 6814, 12633 and 12817. A read through delivery 14559 found 13,507 fresh selections, 1,052 reused selections and no missing lines. No sequence or score mismatches were found. The maximum simulator gap was 2.679 s. Recent pairs can still be awaiting inference. |
| Stalled socket | With a deliberately withheld live message and blocked close handshake, the browser recovered delivery 14561 by HTTP 579 ms after interception. A replacement socket resumed at that cursor and continued in order. This test measures browser recovery separately from raw WebSocket delivery. |
| Returning fan | The current and archived batting tables each listed 11 players. All 14 deliveries, four fours, one six and one wicket matched the filters. At ball 14569 all five answers checked against the log, including the previous six-wicket win. A reconnect replayed 14570–14573 in order. Offline reload displayed 14573 and disabled predictions. |

### WebSocket test results

For each ball, the test compares the server’s recorded time with the time each viewer received the update. It estimates a range for the delay because the clocks may differ. If the range crosses one second, the result is inconclusive.

**The 50-client public timing check failed.** All 2,000 receipts arrived in order, with 170 ordered events on the replay socket. Of 50 arrivals during initial synchronization, 27 were definitely late. Of 1,950 after synchronization, 58 were definitely late. Across both groups 58 more were inconclusive and 1,857 were within the target even at the upper bound. Upper bounds were 210 ms at the median, 1,190 ms at the 95th percentile and 6,386 ms at maximum. The longest simulator interval was 2.502 seconds. The HTTP recovery path is excluded from these socket measurements.

A separate run waited for all 50 sockets to synchronize and used no other browser tests. All 1,000 receipts for deliveries 14614–14633 were ordered. With 208 ms of clock uncertainty, 939 were within one second, 48 were definitely late and 13 were inconclusive. The maximum upper bound was 8.711 seconds. The timing problem is still present after connection setup.

## Fast T20 and score recaps on 26 December

The revised sampling rules passed type checking, 81 unit tests, the production build and a local Worker dry-run. The browser walkthrough covered 320–1360 px widths, phase changes, the previous over, a first-innings collapse, a chase won on a no-ball, a new match, dismissal, reload and automatic recap expiry after five new deliveries. Contract, settlement, device and reconnect tests passed in isolated databases.

The scoring check used the actual `simulateBall` function for 50,000 first innings with a deterministic random stream (seed 1234567). The mean was 179.52 runs and the median was 180. There were 7,149 scores of 200 or higher. Runs per six legal deliveries were 9.48 in the powerplay, 8.07 in the middle and 10.26 in the final five overs. These figures describe the simulation. The earlier deployed sample of 26 first innings averaged 211.7 with 17 scores at or above 200.

**Phone confirmation from the project owner.** Chrome displayed a real wicket notification for J. Finch at 66/1 in 7.1 overs. A spoken match question received a correct answer. The phone check confirms those two paths on the tested device. The closed-tab condition was tested separately in the isolated browser.

### Live scoreboard and WebSocket checks

During a public transition India finished at 202/3. The card showed the target of 203 and initial required rate of 10.15. After the first ball the live display showed 201 required from 119. The card disappeared automatically as play continued.

The earlier [OverPulse](https://overpulse.dinakarans862.workers.dev) build was `7362afc4-f04a-4142-901b-15a28adc30b1`. The mobile and desktop scoreboards rendered with external stylesheet requests blocked. In Chrome, an intercepted delivery at sequence 12833 was recovered over HTTP 477 ms after interception. The delayed original was released and the next live update arrived in order. This measures browser recovery separately from socket transport time. A check of sequences 11982–12831 found no gaps or scoring discrepancies. The longest interval was 2.679 seconds across releases.

An experiment spaced large broadcasts across small groups. All 2,000 arrivals were ordered but 24 were definitely late, with a maximum upper bound of 3,797 ms. We removed the artificial delays and restored immediate sends. The final implementation shares serialized join frames until the public state changes and can serve short gaps directly from committed recent deliveries. A local test of 50 sockets and 13 balls received all 650 events, with a maximum upper bound of 31 ms.

**Final public test failed the strict one-second requirement.** All 50 synchronized clients received their first 40 balls in order, with all 2,000 measured receipts matching the log. Replay was ordered through the measured window, with 172 events observed on the additional connection. The longest simulator interval was 2.501 s. A separate check compared a short replay to the older log and confirmed that the cached state advanced from 12845 to 12846.

| Conservative public latency measurement | Result |
|---|---:|
| Median upper bound | 207 ms |
| 95th percentile upper bound | 649 ms |
| Maximum upper bound | 5,092 ms |
| Within one second even at the upper bound | 1,940 |
| Inconclusive given 213 ms clock uncertainty | 41 |
| Late even at the lower bound | 19 |

Each of the 40 deliveries reached at least one synchronized connection within 187 ms. For one ball, the first and last receivers were 4.924 seconds apart. This is evidence of large differences between connections. The measurements do not locate the cause or establish that a paid plan would resolve it. Repeat from another network before claiming compliance. The browser's HTTP recovery is excluded from this test.

## Voice, push and connection recovery on 26 December

[OverPulse](https://overpulse.dinakarans862.workers.dev) served the tested assets in Cloudflare version `52710bbb-a6e6-4d43-a24d-1b3106f6879a`. Type checking, 76 unit tests, the production build, Worker dry-run and the cricket fan walkthrough passed.

| Check | Evidence |
|---|---|
| Public mobile browser | At 360 px the page fit without horizontal overflow. An unavailable microphone showed guidance. A simulated transcript remained editable until submission. The service worker contained the test handler. The push key was configured and an unauthenticated test request returned 401. |
| Lost update on HTTPS | Chrome withheld ball 6829 while the connection stayed open. The app recovered it via HTTP 682 ms after interception, tolerated the late original and continued with 6830. This is a recovery measurement with an induced stall. |
| Isolated Chrome | `npm.cmd run device-test` covers denied microphone permission, no speech, network errors, cancellation, a late transcript and an editable question with a verified answer. Simulated notification permission required a user action. Opt-in, test, opt-out, cross-account denial, rate limiting and expired subscription cleanup passed. |
| Background push | An isolated receiver caught signed, encrypted test and wicket requests. With the match tab closed, Chrome delivered synthetic push events to the installed worker. The test intercepted the notification title, body and tag at the display boundary. This caught an unsupported redirect option in the Worker request. Redirects now produce a failed send without following the target. |
| Device checks | The owner subsequently confirmed phone delivery and voice input. Follow [the device steps](LOCAL_SETUP.md#test-voice-and-wicket-alerts) to repeat the checks. |

The isolated load check delivered 12 consecutive balls to each of 50 clients. All 600 receipts were within 19 ms at the conservative upper bound.

**Public one-second target missed.** On this release, 50 WebSocket clients each received the same 40 consecutive balls in order. All 2,000 receipts matched the log and a separate connection replayed 170 events in order. The longest simulator interval was 2.501 s. Across the 50 measured connections there were 50 state frames including initialization.

With 209 ms of clock uncertainty, 1,952 receipts were within a second at the upper bound, 23 were definitely late and 25 were inconclusive. Of the 23 late receipts, 22 arrived after synchronization. The upper bounds were 909 ms at p95 and 3,485 ms at maximum. The load test correctly returned a failure. The browser fallback cannot shorten raw socket delivery times. This sample and the earlier 100-ball run differ in duration and network conditions.

## Earlier live release on 26 December

[Open the match](https://overpulse.dinakarans862.workers.dev). The production HTML referenced the same JavaScript and CSS files as the tested build. The health endpoint, match snapshot and WebSocket handshake passed.

| Check | Evidence |
|---|---|
| Local release gate | TypeScript, 76 unit tests, production build, Worker dry-run, isolated browser, API contract, role changes, settlement, delayed responses, provider fixtures and outage behavior passed. A disposable database with an old checkpoint restored both scorecards from the delivery log. |
| New fan on HTTPS | Chrome at 320–1360 px. The HttpOnly, Secure, SameSite=Strict cookie survived refresh and cleared on sign-out. A wrong password showed an error. A signed-in fan reconnected from 6225 and received four consecutive balls. The offline scorecard loaded and the account returned on reconnect. No public chat was posted. |
| Prediction history | In match 26 an Australia over 19 pick of 6–10 earned three points for one actual run. The user could see the pick, actual runs and award together. |
| Cricket fan | Match 26 ended at India 212/7 and Australia 200/10. Both archived cards, the 12-run margin, over totals and wicket falls matched the log. Filters for fours, sixes and empty results worked. Wicket filtering also passed with ten dismissals in the controlled match. |
| Grounding | Five complete overs summed to 44 runs at ball 6263. During Australia's chase, the India score question returned 196/6 at ball 6353 and India's top scorer returned R. Nair with 55 at ball 6354. Both agreed with the saved first innings. |
| Archive audit | The first 6,305 public deliveries were contiguous and every running score, legal count, wicket count and run rate matched an independent recount. Longest recorded interval was 2.545 s. There were 6,090 fresh lines, 212 cached lines and three balls without a stored patch at the time of reading. |

### Public latency remains an open issue

The 50-client test received 100 consecutive balls per connection, 5,000 in total, and 230 ordered events on the replay connection. The longest simulator interval was 2.501 s. Each measured client received six full state frames across this run including initialization. A pre-change single-socket sample had eight full state frames for seven balls.

**The one-second requirement failed.** Calibrated upper bounds were 801 ms at p95 and 14,638 ms at maximum. Of 5,000 arrivals, 163 had an upper bound of at least one second and 68 were definitely late even at the lower bound. All were measured after socket synchronization. The clock uncertainty was 416 ms. Raw wall differences had 4,106 negative values so they cannot be used as latency measurements.

A follow-up showed different connections lagging on different balls. For example, ball 6316 had a median upper bound of 198 ms and a maximum of 3,722 ms. This does not isolate a cause. Recheck from an independent network before treating the service as meeting the target.

## Initial public fan walkthrough on 26 December

The first Cloudflare deployment used commit `710174a`. The following observations came from that version on [the deployed site](https://overpulse.dinakarans862.workers.dev) in Chrome.

- A first-time fan viewed the score without signing in, tried a guest prediction, registered a synthetic account, recovered from a wrong password and locked 6–10 for Australia's third over. Seven runs earned 10 points. The leaderboard updated. A network break after delivery 140 replayed 141–144 in order. Offline reload restored the saved scorecard and cleared the in-memory login. Denied notification permission produced guidance. Posting and rejecting messages were tested separately in a disposable local instance.
- The first complete match had 246 deliveries, 240 legal balls and 246 fresh commentary lines in storage. The longest interval between recorded deliveries was 2.502 seconds. An independent recount matched every running score, wicket count, legal count, over and run rate. India made 219/3 and Australia 194/4. Both scorecards, the chase target and the required rate matched. The winner disappeared about three seconds after the finish when the next match began.
- Four of five questions about specific teams or innings returned the wrong side's figures on the initial deployment. The local fix selects the requested scorecard or declines when unavailable. A private replay through delivery 169 verified all five answers, including India's 219/3, Australia's 78/3 and India's leading scorer S. Iyer with 83. Type checks, 71 unit tests and the controlled browser match passed. Verify again after the fix is deployed.
- A separate 50-connection public check received 5,000 of 5,000 updates in order. The calibrated p95 upper bound was 719 ms and the maximum was 4,115 ms, including delays on established connections. The one-second requirement failed. The simulator interval and fan delivery latency measure different things.

## Final fan review on 26 December

All results below refer to loopback. The real provider checks sent only synthetic match and chat inputs to the configured services. Nothing was published.

| Check | Observation |
|---|---|
| New fan in Chrome | Tested 320–1360 px, signup and sign-in recovery, a locked prediction, blocked chat, two-tab delivery, rankings, offline scorecard reload and reconnect. The last run recovered three consecutive balls after delivery 201 while keeping the fan signed in. Speech recognition was simulated. |
| Cricket fan in Chrome | Forced a wide, no-ball, another wide, free hit, single, four, bye, leg-bye and dot. Checked each label and the 10/0 total at 1.0. Played to 10/10, restarted the Worker during the chase, checked both scorecards, then won on a no-ball and advanced to the next match. |
| Delayed network | Holding the first-innings REST response until the chase started originally showed 20 deliveries instead of one. The regression now shows one. A past match's delayed leaderboard also stays out of the new match. |
| Independent scorer | Checked 1,565 persisted deliveries, 12 completed innings, 74 dismissals, 40 wides, 17 no-balls, 16 free hits taken, 19 byes and 17 leg-byes. Verified every running score, legal count and run rate, plus the active batting and bowling totals. The audit caught 133 off 80 displaying 9.97. Integer rounding now gives 9.98 in live scores and replay. |
| 50 sockets | 50 successive balls each, 2,500/2,500 receipts, 157 replay events. Calibrated upper bounds were 42.28 ms at p95 and 62.22 ms maximum. Raw wall-clock differences included 13 negative samples down to −1 ms. Longest delivery interval in this isolated run was 2.595 s. See timing method below. |
| Live providers | All five capped Gemini requests succeeded for commentary, highlights, a paraphrased question and two moderation decisions. Granite supplied 12/12 fresh lines for balls 1554–1565. Worst observed browser score delay was 97 ms, worst commentary delay 4.172 s and longest interval between those balls 2.516 s. The separate simulated outage test kept scoring with factual text. |
| Engineering checks | Type check, 64 unit tests, Vite build, Worker dry-run, admin revocation, API contract, chat limit, 20-way prediction race, late rejection and leaderboard settlement passed. |

The long-lived development preview includes restarts and shutdowns. Seven intervals exceeded three seconds in its first 1,575 deliveries, including an overnight gap. This archive cannot demonstrate continuous uptime. Repeat the timed checks against the public URL after deployment.

### Repeat the two additional checks

Run these from the project directory in PowerShell. The fan journey uses the built app, a disposable SQLite database and controlled draws inside a test-only Worker. The audit reads all deliveries from a running loopback preview. Run it separately from the load test.

```powershell
npm.cmd run build
.\node_modules\.bin\wrangler.cmd deploy --dry-run --outdir .local/bundle
node tests/fan.mjs
$env:BASE_URL='http://127.0.0.1:8788'
node tests/cricket-audit.mjs
Remove-Item Env:BASE_URL
```

## OverPulse release rehearsal

The brief uses the name Krikbuzz Live. The renamed app keeps the `demo` identifier, HTTP contract and WebSocket event types. The tab title, header, install manifest and notification title now use OverPulse. Internal browser storage and token identifiers were retained for compatibility.

| Check | Observed locally |
|---|---|
| Fan walkthrough | Chrome widths from 320 to 1360 px. Tested signup, short password, sign out, wrong-password recovery, login, long display name, account ID, scorecard, full commentary, prediction lock, chat rejection, safe two-tab chat, standings and offline reload. |
| Interrupted connection | The signed-in fan lost the socket for 8.2 seconds. The browser reconnected from delivery 473 and received four missed deliveries in order. A separate offline reload restored a read-only scorecard. Reloading clears the in-memory login. |
| Touch-mode questions | At delivery 996, typing “which teams are playing” returned India vs Australia and the batting team. The app also identified the bowler, the remaining overs and the format, and declined to name a future winner. A separate chase test named Australia as the batting team. Earlier highlights were labeled with the previous match and team. |
| Race and scoring | Twenty requests for one fan and over produced one success and nineteen conflicts. In the later settlement test the 6–10 bucket earned three points for an 18-run over. Late picks were rejected. |
| Role and failure checks | A fan could not simulate a ball. Grant and revocation checks passed. During a simulated 3.8-second model outage, the longest gap across six balls was 2,516 ms. |
| Release checks | TypeScript, 61 unit tests, production build and Wrangler dry run passed. Dummy credentials verified production key generation, isolation from local admin access and preservation on a repeated preparation. Wrangler packaged seven assets, two Durable Object classes and an AI binding. |

**Failures found during the walkthrough.** An earlier model prompt mistook a scoring-leader paraphrase for the batting pair. The Gemini classifier now separates the intents and uses an enum. On retest it identified A. Rao with 85 runs at delivery 798, matching the sum of stored runs. A later highlights timeout interrupted the capped live suite. The app withheld unreviewed chat. Repeating the suite with the same cap returned five HTTP 200 responses from Gemini, four fresh commentary selections, three distinct highlights, a verified answer and chat statuses of 201 and 422.

The browser suite and the contract test originally exhausted the same loopback question allowance. The contract now verifies rejection of the sixth rapid question and waits for the window to expire. Both passed in sequence. See [deployment and public checks](DEPLOYMENT.md).

**Mobile prediction check.** A separate guest selected 6–10, opened signup from the lock button and entered the second over of the chase. The live leaderboard marked the fan's own row and showed three points. Summing the six legal deliveries and extras independently gave four runs. The same three points appeared in the match view after navigating back.

### Timing checks on 26 December

A development reload during an early trial cut off the test sockets after delivery 58. Stored history continued. Subsequent trials used the fixed built Worker. Another 50-client run received all 5,000 deliveries with 230 events on the replay socket, but 796 raw wall-clock measurements were negative, down to −10 ms. That run failed its timing assertion. All 100 balls in that window (968–1067) had a stored fresh Granite selection.

The current load test uses a monotonic client clock. It brackets the match server timestamp with the local send and receive times for three uncached snapshots before and after the run. The tightest round trip on each side provides an offset interval, allowing 1 ms for timestamp precision. The combined envelope covers the observed clock drift. Assuming the offset stays inside this envelope, the earliest plausible creation time gives the **upper bound** for each delay. The run rejects excessive uncertainty, any receipt before that earliest time, any upper bound of 1,000 ms or more, or any gap above 3,000 ms. Raw wall-clock diagnostics remain in the log. A short isolated trial recorded all 500 receipts and a 42.03 ms maximum upper bound.

**Final AI-enabled run passed.** Fifty fans received 100 successive deliveries each, for 5,000 receipts matching REST history. The additional replay connection returned 230 ordered events. The calibrated p95 upper bound was 39.79 ms and the maximum upper bound was 59.42 ms with 11.83 ms of clock uncertainty. The longest creation interval was 2,539 ms. Raw wall differences were 3–54 ms with no negative readings. The stored 100-ball sample had fresh Granite selections throughout. This is loopback evidence. Repeat the checks against the actual public URL.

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

To reproduce, follow [local AI preview setup](LOCAL_SETUP.md#local-ai-preview). In a second terminal run the commands below. Both live samples use real Cloudflare quota and a Gemini summary can run at an innings boundary. Close other viewers first. The outage test uses the current dry-run bundle and no provider quota.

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

### Earlier realtime and scoring evidence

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
- Web Push is disabled in the ordinary local preview. See the phone confirmation above for the public build. Screen-reader and installation checks remain.
- Only a single match object owns the WebSocket hub. The optional two-instance Redis experiment was not run. The local Docker engine was unavailable.
- Recheck account quotas, actual writes, storage, CPU, large replays, long unattended intervals, public latency, data-handling requirements and service availability before a live submission.
