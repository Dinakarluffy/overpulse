# Krikbuzz Live

A simulated India vs Australia T20 match centre. The match runs on a local Cloudflare Workers emulator and persists in SQLite. Every delivery has a sequence number, including wides and no-balls. Fans can follow the match, compete on next-over predictions, chat and ask questions about the current innings.

**Local preview only.** No production URL, public repository, payment method or live Gemini verification. Read the [evaluator notes](ARCHITECTURE.md#evaluator-notes), [test results](docs/TESTING.md) and [AI usage](docs/AI_USAGE.md) before assessing the demo.

## Run locally

Use Node.js 24 and npm. From this directory in PowerShell run the following commands. Skip the install if dependencies are already present.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [the local match](http://127.0.0.1:8787/). The first match request schedules the first delivery. Leave Wrangler running. The demo continues without a connected fan while the emulator runs. The browser uses relative URLs for both HTTP and WebSocket traffic.

- The startup script creates a gitignored `.dev.vars` with random local signing keys and `LOCAL_ONLY=true` only if the file is absent. Keep that setting for private testing.
- Local data lives under `.wrangler/state`. A normal stop and restart preserves accounts and history. A full page refresh ends the in-memory login.
- The React build is served from `dist`. Rebuild with `npm.cmd run build` after UI changes. Changes to Worker modules can restart the emulator and cause a brief gap.
- No account is needed to watch. Use fictional credentials for test accounts. Do not enter sensitive information in chat or questions.
- The browser may use an external speech service if you explicitly enable voice input. Use the text field to stay entirely local.

## Try the demo

1. Open two tabs. Register as a fan in the first and leave the second as a spectator. Send a message and check the second tab.
2. Choose the next over's total runs, including extras. Lock a prediction. Once six legal balls have completed that over, check the leaderboard. Exact, adjacent and opposite buckets award 10, 3 and 0 points respectively.
3. Ask “Who is the top scorer?” and “What is the current run rate?” Check the scorecard. Try an unsupported question about weather. Answers include the delivery number used.
4. Disconnect a tab for a few deliveries and reconnect. Try an offline refresh after the service worker has installed. The saved score shows a stale timestamp and actions that require the server are unavailable.
5. Inspect [health](http://127.0.0.1:8787/api/health), [the current snapshot](http://127.0.0.1:8787/api/matches/demo) or [ordered delivery history](http://127.0.0.1:8787/api/matches/demo/balls?since=0). The WebSocket path is `/ws?matchId=demo&since=<last received sequence>`.

## Code map

| Question | Start here |
|---|---|
| How does scoring work? | [Cricket reducer](server/cricket.ts) and [shared data shapes](shared/cricket.ts) |
| How does a fan catch up? | [Room and replay](server/room.ts), [storage](server/store.ts) and [client connection](client/live.ts) |
| How are roles and picks protected? | [Identity](server/auth.ts) and [fan actions](server/fans.ts) |
| Can Gemini invent a score? | [Intent mapping, allowed commentary and answer functions](server/ai.ts) |
| Where is the interface? | [Entry point](client/main.tsx), [scorecard](client/Match.tsx), [fan controls](client/Actions.tsx) and [custom stadium illustration](client/Art.tsx) |
| How is the offline view served? | [Service worker](public/sw.js) and IndexedDB in the client connection module |

## Future deployment

The deployment target is **Cloudflare Workers Free** on a single `workers.dev` origin, using static assets and two SQLite-backed Durable Object classes. There is no Vercel or paid database dependency. No credentials are needed for the default preview.

Before any approved publication, verify the account is on a free plan, configure a unique production signing key using Worker secrets, provision the admin ID privately, check free Gemini model eligibility and quota, and configure real VAPID keys and a valid contact for push. Never upload the local credentials file. Verify the submitted URL independently, especially clock accuracy, no-viewer cadence, rate limits and billed counters. The public contest submission and personal walkthrough remain the entrant's responsibility.
