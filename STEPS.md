# Krikbuzz Live delivery gates

Proceed to the next stage only after the current local checks pass. Track external verification separately. A local check does not prove public performance.

**Current status** — Five local stages implemented. The local app has passed short real Granite and Gemini checks. Publication, real-device tests and the personal submission remain outside the local run. See [measured results](docs/TESTING.md).

1. **Foundation**. Fresh repository, Worker, SQLite-backed object, React assets, health, snapshot and raw WebSocket connection. Check types, build and smoke-test one local origin.
2. **Cricket and replay**. Pure scoring, automatic alarms, storage and ordered fan-out. Verify rules, no-viewer progress, restart, boundaries and reconnect, then exercise 50 live clients locally.
3. **Fan actions**. Identity, server roles, locked predictions, scoring, leaderboard, moderated chat, Granite commentary, Gemini Q&A and summaries. Test contract, races and AI failures with controlled inputs.
4. **Fan experience**. Responsive match centre, accessibility, reconnect states, offline scorecard, voice and push. Exercise browser flows and inspect narrow and wide screens.
5. **Release**. Re-run regression and load checks, document results and remaining limits. Check authenticated access before publishing. Use only unbilled Cloudflare Free and Gemini free access. Verify the real URL separately and leave the personal contest submission to the candidate.
