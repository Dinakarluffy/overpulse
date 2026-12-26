# OverPulse

Built for the India AI Open Full Stack Developer (Build) brief “Krikbuzz Live”. The public API uses the required match ID `demo`.

[Open the live match](https://overpulse.dinakarans862.workers.dev) · India vs Australia · Simulated T20

The accelerated match targets one delivery every 2.5 seconds. Six legal deliveries take about 15 seconds. Wides and no-balls extend the over. The score strip tracks the phase and last completed over. A dismissible target or result stays visible through the next five deliveries while the live score continues.

OverPulse runs on Cloudflare Workers with SQLite-backed Durable Objects. Every delivery has a sequence number, including wides and no-balls. Follow the current over, check recent scoring and wicket falls, filter commentary, or expand the previous result to revisit both scorecards. Sign in to make a prediction and compare it with the actual runs in **My predictions**.

On phones, **Predict the over** and **Ask the match** jump directly to their controls. Try “How many runs has A. Rao scored?”, “How many wickets has India lost?” and “What did Australia score in the previous match?” Each answer includes its delivery number. Read the [evaluator notes](ARCHITECTURE.md#evaluator-notes), [test results](docs/TESTING.md) and [AI usage](docs/AI_USAGE.md) for measured performance and limitations.

## Run locally

Use Node.js 24 and npm. From this directory in PowerShell run the following commands. Skip the install if dependencies are already present.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [the local match](http://127.0.0.1:8787/). The first match request schedules the first delivery. Leave Wrangler running. The demo continues without a connected fan while the emulator runs. The browser uses relative URLs for both HTTP and WebSocket traffic.

- The startup script creates a gitignored `.dev.vars` with random local signing keys and `LOCAL_ONLY=true` only if the file is absent. Keep that setting for private testing.
- Local data lives under `.wrangler/state`. A normal stop and restart preserves accounts and history. Browser sign-in lasts up to eight hours across refreshes. Signing out removes the session cookie. Keep the signing key stable between deployments.
- The React build is served from `dist`. Rebuild with `npm.cmd run build` after UI changes. Changes to Worker modules can restart the emulator and cause a brief gap.
- No account is needed to watch. Use fictional credentials for test accounts. Do not enter sensitive information in chat or questions.
- The browser may use an external speech service if you explicitly enable voice input. Use the text field to stay entirely local.

## Local AI preview

| Command | Address | Model access |
|---|---|---|
| `npm.cmd run dev` | [Port 8787](http://127.0.0.1:8787/) | No Cloudflare AI. With `LOCAL_ONLY=true` the server uses no external services. Configuring Gemini and setting `LOCAL_ONLY=false` enables Gemini, including commentary. |
| `npm.cmd run dev:ai` | [Port 8788](http://127.0.0.1:8788/) | Granite commentary, Gemini for unfamiliar questions, moderation and highlights. Requires Wrangler OAuth and `LOCAL_ONLY=false`. |

To run the second mode, configure Gemini below, check your Cloudflare free allowance and run `npx wrangler login` once if signed out. Start `npm.cmd run dev:ai`. The build step uses Wrangler's dry run. No public deployment or registered subdomain is needed. Restart the command after code edits. This preview persists separate accounts, match history and usage counters under `.local/ai-preview`. The two local databases share provider allowances, so close unused previews.

The loopback app uses a private Miniflare service to call [IBM Granite on Cloudflare](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/). The Node process uses the local Wrangler CLI to obtain the OAuth token in memory and only sends it to Cloudflare. Keep tokens out of source files and the browser. If Wrangler has multiple accounts, select one using `CLOUDFLARE_ACCOUNT_ID`. See [live and failure tests](docs/TESTING.md#cloudflare-workers-ai-and-gemini).

## Optional Gemini testing

Use an unbilled project and check its free limits in AI Studio. Enter the key only in the ignored `.dev.vars`. Keep the generated signing keys. Set `LOCAL_ONLY=false`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_DAILY_LIMIT` and `GEMINI_RPM`, then restart the server. The tested model was `gemini-3.1-flash-lite`. Disabling local-only mode permits external requests, including moderation, questions, commentary, summaries and opt-in Web Push. Only use synthetic or non-sensitive inputs.

The local development command pauses automatic Gemini work while there are no connected viewers. Simulator scoring continues. Close browser tabs when finished to preserve quota. Setting `LOCAL_ONLY=true` and restarting disables external server calls. The app-side caps do not control the provider's billing settings.

- `npm.cmd run gemini-test` builds a disposable local Worker and runs Chrome with fake responses. No live provider requests.
- `npm.cmd run gemini-test -- --live` explicitly uses the configured key for up to five Google requests per invocation. This isolated suite does not share the preview database's counters. Leave quota available and close other viewers before using it.

## Try the demo

1. Open two tabs. Register as a fan in the first and leave the second as a spectator. Send a message and check the second tab.
2. Choose the next over's total runs, including extras. Lock a prediction. Once six legal balls have completed that over, check the leaderboard. Exact, adjacent and opposite buckets award 10, 3 and 0 points respectively.
3. Ask “Who is the top scorer?” and “What is the current run rate?” Check the scorecard. Try an unsupported question about weather. Answers include the delivery number used.
4. Disconnect a tab for a few deliveries and reconnect. Try an offline refresh after the service worker has installed. The saved score shows a stale timestamp and actions that require the server are unavailable.
5. Inspect [health](http://127.0.0.1:8787/api/health), [the current snapshot](http://127.0.0.1:8787/api/matches/demo) or [ordered delivery history](http://127.0.0.1:8787/api/matches/demo/balls?since=0). The WebSocket path is `/ws?matchId=demo&since=<last received sequence>`.

## Test voice and wicket alerts

- In [OverPulse](https://overpulse.dinakarans862.workers.dev), open **Ask the match**, tap the microphone and say “Who is on strike?” Check the transcript, edit it if needed and press the arrow. A second tap while listening cancels input.
- Sign in, tap the bell, choose **Enable wicket alerts** and allow notifications. Choose **Send test alert** and check the notification tray. Close the match tab, leave the browser running and wait for a wicket. Tap the notification to return to the match. The simulated match loops, so use **Turn off alerts** when finished.
- Run `npm.cmd run device-test` to repeat the isolated checks in Chrome with synthetic speech and a private push receiver. This leaves personal permissions alone. The normal local preview keeps outbound Web Push disabled.

## Code map

| Question | Start here |
|---|---|
| How does scoring work? | [Shared scoring rules](shared/scoring.ts), [simulator and points](server/cricket.ts) and [shared data shapes](shared/cricket.ts) |
| How does a fan catch up? | [Room and replay](server/room.ts), [storage](server/store.ts) and [client connection](client/live.ts) |
| How are roles and picks protected? | [Identity](server/auth.ts) and [fan actions](server/fans.ts) |
| Can Gemini invent a score? | [Intent mapping, allowed commentary and answer functions](server/ai.ts) |
| Where is the interface? | [Entry point](client/main.tsx), [scorecard](client/Match.tsx), [fan controls](client/Actions.tsx) and [custom stadium illustration](client/Art.tsx) |
| How is the offline view served? | [Service worker](public/sw.js) and IndexedDB in the client connection module |

## Deployment

Follow the [GitHub and Cloudflare release guide](docs/DEPLOYMENT.md) for first-time setup, production secrets, admin access and post-deployment tests.

The deployment target is **Cloudflare Workers Free** on a single `workers.dev` origin, using static assets and two SQLite-backed Durable Object classes. There is no Vercel or paid database dependency. No credentials are needed for the default preview.

Before publication, check the free account and model limits. Prepare the separate production signing key using the release guide. Push alerts require a valid contact and new VAPID keys. Never upload the local credentials file. After the first deployment, provision the admin ID privately and verify the URL, no-viewer cadence, replay and usage counters. The public contest submission and personal walkthrough remain the entrant's responsibility.
