import { existsSync, writeFileSync } from "node:fs";
import { randomBytes, createECDH } from "node:crypto";
if (!existsSync(".dev.vars")) {
  const vapid = createECDH("prime256v1");
  vapid.generateKeys();
  const vars = {
    JWT_SECRET: randomBytes(48).toString("base64url"),
    VAPID_PUBLIC_KEY: vapid.getPublicKey().toString("base64url"),
    VAPID_PRIVATE_KEY: vapid.getPrivateKey().toString("base64url"),
    VAPID_SUBJECT: "mailto:dev@example.invalid",
    LOCAL_ONLY: "true",
  };
  writeFileSync(
    ".dev.vars",
    Object.entries(vars)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.log(
    "Created gitignored local credentials. Outbound AI and push disabled.",
  );
}
