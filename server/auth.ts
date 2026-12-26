import { DurableObject } from "cloudflare:workers";
import { SignJWT, jwtVerify } from "jose";
import { hash, compare } from "bcryptjs";
import { z } from "zod";
import type { Env } from "./index";
import type { User } from "../shared/api";
export function error(status: number, message: string) {
  return Response.json({ error: { message } }, { status });
}
const secret = (env: Env) => new TextEncoder().encode(env.JWT_SECRET);
const cookieName = (req: Request) =>
  new URL(req.url).protocol === "https:"
    ? "__Host-overpulse"
    : "overpulse_local";
function sessionCookie(req: Request, token: string) {
  const name = cookieName(req);
  return (
    name +
    "=" +
    token +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
    (token ? 28800 : 0) +
    (name.startsWith("__Host-") ? "; Secure" : "")
  );
}
const credentials = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((p) => new TextEncoder().encode(p).length <= 72),
});
const signup = credentials
  .extend({ name: z.string().trim().min(1).max(40) })
  .strict();
export async function authenticate(
  req: Request,
  env: Env,
): Promise<User | null> {
  const header = req.headers.get("Authorization");
  const prefix = cookieName(req) + "=";
  const token =
    header !== null
      ? header.startsWith("Bearer ")
        ? header.slice(7)
        : undefined
      : req.headers
          .get("Cookie")
          ?.split(";")
          .map((x) => x.trim())
          .find((x) => x.startsWith(prefix))
          ?.slice(prefix.length);
  if (!token || !env.JWT_SECRET) return null;
  try {
    const { payload } = await jwtVerify(token, secret(env), {
      issuer: "krikbuzz",
      audience: "match",
      algorithms: ["HS256"],
    });
    if (!payload.sub || typeof payload.name !== "string" || !payload.exp)
      return null;
    return {
      id: payload.sub,
      name: payload.name,
      role: payload.sub === env.ADMIN_ID ? "admin" : "fan",
    };
  } catch {
    return null;
  }
}
export class Identity extends DurableObject<Env> {
  private attempts = new Map<string, number[]>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE,name TEXT,password TEXT)",
    );
  }
  async fetch(req: Request) {
    if (!this.env.JWT_SECRET || this.env.JWT_SECRET.length < 32)
      return error(503, "Server signing key unavailable");
    const path = new URL(req.url).pathname;
    if (path === "/api/auth/logout" && req.method === "POST")
      return Response.json(
        { ok: true },
        { headers: { "Set-Cookie": sessionCookie(req, "") } },
      );
    if (path === "/api/auth/me")
      return Response.json({ user: await authenticate(req, this.env) });
    if (
      req.method !== "POST" ||
      !["/api/auth/signup", "/api/auth/login"].includes(path)
    )
      return error(404, "Unknown route");
    const create = path.endsWith("signup");
    const body = await req.json().catch(() => null);
    const checked = (create ? signup : credentials.strict()).safeParse(body);
    if (!checked.success)
      return error(400, "Enter a valid email, name and 8–72 byte password.");
    const { email, password } = checked.data;
    const attempts = (this.attempts.get(email) || []).filter(
      (t) => t > Date.now() - 60000,
    );
    if (attempts.length >= 10) return error(429, "Please retry in a minute.");
    if (this.attempts.size > 5000) this.attempts.clear();
    this.attempts.set(email, [...attempts, Date.now()]);
    const sql = this.ctx.storage.sql;
    if (create) {
      const digest = await hash(password, 10);
      const id = crypto.randomUUID();
      const inserted = sql.exec(
        "INSERT OR IGNORE INTO users VALUES(?,?,?,?)",
        id,
        email,
        signup.parse(body).name,
        digest,
      );
      if (!inserted.rowsWritten) return error(409, "Account already exists.");
    }
    const row = sql
      .exec("SELECT * FROM users WHERE email=?", email)
      .toArray()[0];
    if (!row || (!create && !(await compare(password, String(row.password)))))
      return error(401, "Invalid email or password.");
    const user = {
      id: String(row.id),
      name: String(row.name),
      role: row.id === this.env.ADMIN_ID ? "admin" : "fan",
    };
    const token = await new SignJWT({ name: user.name })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt()
      .setIssuer("krikbuzz")
      .setAudience("match")
      .setExpirationTime("8h")
      .sign(secret(this.env));
    return Response.json(
      { user, token },
      {
        status: create ? 201 : 200,
        headers: { "Set-Cookie": sessionCookie(req, token) },
      },
    );
  }
}
