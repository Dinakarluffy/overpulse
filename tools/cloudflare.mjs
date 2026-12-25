// Only the local test process holds the Wrangler login. No tokens in arguments,
// Worker bindings, files, browser responses or test logs.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const wrangler = fileURLToPath(
  new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url),
);
function cli(...args) {
  try {
    return JSON.parse(
      execFileSync(process.execPath, [wrangler, ...args, "--json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        windowsHide: true,
        timeout: 30000,
        env: { ...process.env, WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      }),
    );
  } catch {
    throw Error("Wrangler authentication failed. Run npx wrangler login.");
  }
}

export function connectGranite() {
  const { accounts } = cli("whoami");
  const account =
    accounts?.length === 1
      ? accounts[0]
      : accounts?.find((a) => a.id === process.env.CLOUDFLARE_ACCOUNT_ID);
  if (!account || !/^[a-f0-9]{32}$/i.test(account.id))
    throw Error("Select one Wrangler account with CLOUDFLARE_ACCOUNT_ID.");
  const endpoint =
    "https://api.cloudflare.com/client/v4/accounts/" +
    account.id +
    "/ai/run/@cf/ibm-granite/granite-4.0-h-micro";
  let auth = cli("auth", "token");
  return async (input) => {
    if (!auth.token || auth.type !== "oauth")
      throw Error("Use a Wrangler OAuth login.");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + auth.token,
      },
      body: JSON.stringify(input),
      redirect: "error",
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 401) auth = cli("auth", "token");
    const json = await response.json().catch(() => null);
    if (!response.ok || !json?.success) {
      const code = Number(json?.errors?.[0]?.code) || 0;
      throw Error("Granite HTTP " + response.status + " (code " + code + ")");
    }
    return json.result;
  };
}
