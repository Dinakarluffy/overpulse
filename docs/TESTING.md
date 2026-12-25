# Verification record

25 December 2026 · Windows · Node 24.13 · Wrangler 4.177.0 · local emulator only. Test credentials and SQLite data are generated locally and excluded from Git. No public host, paid plan or real Gemini key was used.

## Stage results

| Stage | Checks | Observed result |
|---|---|---|
| 1. Foundation | TypeScript, Vite, HTTP and WebSocket smoke | React assets, exact health response, stored demo match, snapshot and 101 handshake passed. |
| 2. Cricket | Legal ball accounting, wides, free hits, strike, scoring, ties, restarts and prediction boundaries | 16 cricket and bucket checks passed. A Wrangler reload advanced from sequence 14 to 16. |
| 3. Fan features | Signup and login, invalid and missing credentials, ability to grant and revoke admin, abuse, chat throttle, prediction race, Q&A | Passed. Twenty concurrent identical predictions gave one 201 and nineteen 409 responses. A revoked administrator received 403 with the old token. |
| 4. Browser | Installed Chrome via Playwright at 1360, 768, 390 and 360 px widths | Passed. Includes Q&A, mocked speech transcription, Escape dismissal, scorecard, signup, prediction lock, a message in two tabs, rankings, offline reload and reconnect. |
| 5. Local regression | Type check, production asset build, 29 unit tests, Worker dry run and isolated Miniflare admin, contract, browser, settlement and final load run | Passed locally. Vite reported nonfatal Lucide module directive warnings. No upload was performed. |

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

Start the app with the [README instructions](../README.md). In a second PowerShell terminal at the project root run the commands below. Use only a disposable local database for test users and chat messages.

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

- The Gemini transport is tested with controlled responses. No actual quota, provider latency, live moderation, live highlights or fresh commentary coverage was measured.
- Web Push is disabled in preview. Speech was tested using a browser stub. A real device test, screen-reader review and installation check remain.
- Only a single match object owns the WebSocket hub. The optional two-instance Redis experiment was not run. The local Docker engine was unavailable.
- Recheck account quotas, actual writes, storage, CPU, large replays, long unattended intervals, public latency, data-handling requirements and service availability before a live submission.
