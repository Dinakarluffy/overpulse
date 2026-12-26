# OverPulse

[Watch India vs Australia](https://overpulse.dinakarans862.workers.dev) · [Test logins](#test-logins) · [Feature status](#feature-status) · [AI usage log](docs/AI_USAGE.md) · [Test results](docs/TESTING.md)

OverPulse is a live scoreboard for a **simulated T20 cricket match**. You can watch without signing in. The demo bowls a ball about every 2.5 seconds, so a typical over takes about 15 seconds. When the match ends, another one starts automatically.

## Try it

1. Open **Scorecard** to see who scored the runs. Open **Commentary** to find fours, sixes and wickets.
2. Tap **Ask the match** and type or say “Who is the top scorer?” Check the answer against the scorecard.
3. Sign in to chat or play **Predict the over**. Guess the runs in the next over (0–5, 6–10 or 11+). You earn 10 points for the right range and 3 for the range next to it. Check **Leaderboard** after the over.
4. Once signed in, tap the bell to turn on wicket alerts. Use **Send test alert** to check your phone.

If you lose your connection, you can still see the last saved score. When you reconnect, the app catches up on missed balls.

## Test logins

**Guest** — Open the [live match](https://overpulse.dinakarans862.workers.dev) to watch, read commentary or ask a question. No account is needed.

**Fan** — Create your own test account so your predictions and points stay separate.

1. Select **Sign in** → **New here? Create account**.
2. Enter a display name, a unique test email such as `fan48291@example.test` (change the digits) and a new password of at least 8 characters. Select **Create account**.
3. Under **Predict the over**, choose a range and select **Lock prediction**. Open **My predictions** to check your pick.
4. Select your display name → **Sign out**. Sign back in with the same email and password.

**Admin** — There is no shared admin login. After local setup, run `npm.cmd run admin-test` to check fan and admin permissions in a temporary local match.

## Feature status

| Feature | What to expect |
|---|---|
| Live score, scorecards and replay | Working. Missed balls load in order after reconnecting. Some updates arrive late. |
| Predictions, leaderboard and fan chat | Working for signed-in fans. Chat pauses if AI moderation is unavailable. |
| Commentary, match questions and highlights | Available with free AI limits. Commentary can reuse approved wording. Answers use recorded match data. |
| Offline scorecard, voice and wicket alerts | The last saved score works offline. Voice and alerts depend on browser support and permission. |

**Live updates on a ₹0 budget.** In a public test, 50 viewers each received all 40 balls in order. Of those 2,000 updates, **85 were confirmed late** and 58 were too close to call. The goal was to reach every viewer in under one second. See the [WebSocket measurements](ARCHITECTURE.md#websocket-timing) and [full evaluator notes](ARCHITECTURE.md#evaluator-notes).

## Run it on your computer

With Node.js 24 installed, open PowerShell in the project folder and run these commands.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [the local match](http://127.0.0.1:8787/). The default preview works without API keys and uses built-in responses. Run `npm.cmd test` in a second terminal to check the code.

The first run creates a private `.dev.vars` file with local signing keys. [`.env.example`](.env.example) lists the available settings. For optional Gemini testing, follow the [setup guide](docs/LOCAL_SETUP.md#optional-gemini-testing) and keep the generated keys in `.dev.vars`.

[Setup and code guide](docs/LOCAL_SETUP.md) · [AI usage log](docs/AI_USAGE.md) · [Deployment](docs/DEPLOYMENT.md)

Built for the India AI Open Full Stack Developer (Build) challenge, “Krikbuzz Live”. The match ID is `demo`.
