# OverPulse

[Watch India vs Australia](https://overpulse.dinakarans862.workers.dev) · [Evaluator notes](ARCHITECTURE.md#evaluator-notes) · [Test results](docs/TESTING.md)

OverPulse is a live scoreboard for a **simulated T20 cricket match**. You can watch without signing in. The demo bowls a ball about every 2.5 seconds, so a typical over takes about 15 seconds. When the match ends, another one starts automatically.

## Try it

1. Open **Scorecard** to see who scored the runs. Open **Commentary** to find fours, sixes and wickets.
2. Tap **Ask the match** and type or say “Who is the top scorer?” Check the answer against the scorecard.
3. Sign in to chat or play **Predict the over**. Guess the runs in the next over (0–5, 6–10 or 11+). You earn 10 points for the right range and 3 for the range next to it. Check **Leaderboard** after the over.
4. Once signed in, tap the bell to turn on wicket alerts. Use **Send test alert** to check your phone.

If you lose your connection, you can still see the last saved score. When you reconnect, the app catches up on missed balls.

## Live updates on a ₹0 budget

I used free services for this demo. In a public test, 50 viewers each received all 40 balls in order. Of those 2,000 updates, **85 were confirmed late** and 58 were too close to call. The goal was to reach every viewer in under one second. The [WebSocket test results](ARCHITECTURE.md#websocket-timing) explain what happened and what I would test next.

## Run it on your computer

With Node.js 24 installed, open PowerShell in the project folder and run these commands.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [the local match](http://127.0.0.1:8787/). The default preview works without API keys and uses built-in responses. Run `npm.cmd test` in a second terminal to check the code.

[Setup and code guide](docs/LOCAL_SETUP.md) · [How AI is used](docs/AI_USAGE.md) · [Deployment](docs/DEPLOYMENT.md)

Built for the India AI Open Full Stack Developer (Build) challenge, “Krikbuzz Live”. The match ID is `demo`.
