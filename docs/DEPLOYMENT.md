# Publish OverPulse

The existing [live Worker](https://overpulse.dinakarans862.workers.dev) uses the name `overpulse`. Check the selected account before redeploying. Preserve production keys. Cloudflare may roll out static assets and [Durable Object code](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/) at different times. Confirm the live snapshot contains `overLog` and check the browser build after updating. A brief reconnect can occur when the match process restarts.

The public repository and the running site are separate. GitHub stores the existing commits. A single Cloudflare Worker serves React, the REST API and WebSockets, with SQLite-backed Durable Objects for identities and the match. The Worker also has a Workers AI binding and a one-minute recovery trigger. No separate frontend host, database server or always-on laptop is required.

## 1. Publish the Git history

Sign in to [GitHub and create an empty repository](https://github.com/new) named **overpulse**. Choose Public for the contest. Leave README, license and .gitignore unchecked so the first push can use the existing history. Check that your commit names, email addresses and documentation are suitable for public sharing. The [GitHub instructions](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) describe connecting an existing local repository.

From the project root in PowerShell, set your username and run these commands. This Windows workspace needs a per-command Git ownership exception. It applies only to this checkout. The code is already committed on `main`.

```powershell
$owner = Read-Host "GitHub username"
$trust = "safe.directory=$((Get-Location).Path.Replace('\','/'))"
git -c $trust status -sb
git -c $trust remote -v
git -c $trust remote add origin "https://github.com/$owner/overpulse.git"
git -c $trust push -u origin main
```

If the remote list already shows the correct origin, skip `remote add`. Use the browser sign-in when Git prompts. For later commits use `git -c $trust push`. Keep the original commits. Do not force-push over unrelated GitHub history.

## 2. Prepare Cloudflare

1. Confirm the Cloudflare account uses Workers Free and the Gemini project has billing disabled. Check the [Workers AI allowance](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [Gemini limits](https://aistudio.google.com/rate-limit) before publishing. Cloudflare and Gemini account usage outside this app counts too.
2. In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages), choose the account's [workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) if none exists. A private REST-based preview can run without this. The public URL needs it.
3. Run `npx.cmd wrangler whoami` locally to check the account. If signed out, use `npx.cmd wrangler login`. Stop unused preview tabs to conserve shared quota.
4. Make sure `GEMINI_API_KEY` in the ignored `.dev.vars` is valid. Only this key is reused. For optional wicket push, set `$env:PRODUCTION_VAPID_SUBJECT` to a valid contact such as `mailto:your-address@example.com` using your own contact **before** preparation. Without it, production push stays off.

```powershell
npm.cmd run prepare:deploy
npm.cmd run build
npx.cmd wrangler deploy --dry-run --secrets-file .local/production.secrets.json
```

On a new checkout run `npm.cmd ci` first. Preparation creates a private JSON file with a new production signing key, the Gemini key, Flash Lite settings and optional new push keys. It never copies local admin access or test users. The production budget is 12 Gemini requests/minute and a 500-request daily ceiling with 10% left in reserve. Set stricter limits in the private file if necessary. Each preview uses independent counters. Local data and the preview's OAuth login stay on this computer.

Keep this file out of Git and screenshots. Back it up securely. Preparation preserves an existing file to avoid invalidating sessions and push subscriptions. If changing the Gemini key, update the private production file too. Never upload the full local environment. Cloudflare documents [uploading Worker secrets with a deployment](https://developers.cloudflare.com/workers/configuration/secrets/).

## 3. Publish and verify

The next command runs the type check, tests and asset build, then **publishes** the Worker using the private settings file.

```powershell
npm.cmd run deploy
```

Use the URL printed by Wrangler, normally `https://overpulse.<account-subdomain>.workers.dev`. Git pushes alone do not update this Worker. Repeat the deployment command after code changes.

```powershell
$env:BASE_URL = (Read-Host "Paste the deployed https URL").TrimEnd('/')
Invoke-RestMethod "$env:BASE_URL/api/health"
node tests/smoke.mjs
```

- Confirm health returns `status` equal to `ok`. Open the live URL in a private browser on a phone. Watch several balls without refreshing. Check that commentary is labeled Granite and ask “Which teams are playing?” Test a paraphrased question, a prediction and a safe chat between two browsers.
- Create the operator account on the **deployed** app. Open the profile and expand **Account ID**. Copy that UUID. Run `npx.cmd wrangler secret put ADMIN_ID` and paste only that ID when prompted. This updates the live Worker. Without a configured ID everyone has fan permissions. A new ID replaces the previous admin. Confirm ordinary users cannot simulate.
- Use only synthetic messages and accounts. The local contract and browser suites assume a disposable database and offline moderation. For the public link run the read-only smoke test above and `npm.cmd run load` in the same terminal for 50 sockets plus a replay check. This consumes real quota. Record the calibrated delay bounds, clock uncertainty and longest interval alongside any failures. Review Cloudflare counters for CPU, writes, model usage and errors.
- Check the link again after disconnecting all viewers and after stopping local development. Keep the public URL active until 31 January. Verify the deadline in the candidate portal before submission. The supplied general rules and individual dashboard show different dates.
