// Prepare this checkout once. No network access and no credentials on stdout.
import { randomBytes, createECDH } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";

const path = ".local/production.secrets.json";
if (existsSync(path)) {
  console.log(
    "Keeping existing production secrets. Review the ignored file before deploying.",
  );
  process.exit(0);
}
const { GEMINI_API_KEY } = parseEnv(readFileSync(".dev.vars", "utf8"));
if (!GEMINI_API_KEY?.trim())
  throw Error("Set GEMINI_API_KEY in the ignored .dev.vars first.");

// Only the configured Gemini key is shared with development. Keep the app's
// 10% reserve and allow room below the project's 15 requests/minute ceiling.
const secrets = {
  JWT_SECRET: randomBytes(48).toString("base64url"),
  GEMINI_API_KEY,
  GEMINI_MODEL: "gemini-3.1-flash-lite",
  GEMINI_DAILY_LIMIT: "500",
  GEMINI_RPM: "12",
  LOCAL_ONLY: "false",
};
const subject = process.env.PRODUCTION_VAPID_SUBJECT?.trim();
if (subject) {
  if (
    !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/.test(subject) ||
    subject.endsWith(".invalid")
  )
    throw Error(
      "Use a real contact in mailto: form or omit PRODUCTION_VAPID_SUBJECT.",
    );
  const vapid = createECDH("prime256v1");
  vapid.generateKeys();
  secrets.VAPID_SUBJECT = subject;
  secrets.VAPID_PUBLIC_KEY = vapid.getPublicKey().toString("base64url");
  secrets.VAPID_PRIVATE_KEY = vapid.getPrivateKey().toString("base64url");
}
mkdirSync(".local", { recursive: true });
writeFileSync(path, JSON.stringify(secrets, null, 2) + "\n", {
  flag: "wx",
  mode: 0o600,
});
console.log(
  "Production settings prepared in " + path + ". Keep this file private.",
);
