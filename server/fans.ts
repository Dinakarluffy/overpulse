import { eligible, type Match, type Ball, buckets } from "../shared/cricket";
import { type User, type Message, type Rank } from "../shared/api";
import { error } from "./auth";
import { points } from "./cricket";
import { z } from "zod";
const pick = z.object({
  innings: z.number().int(),
  cycle: z.number().int().optional(),
  over: z.number().int(),
  bucket: z.enum(buckets),
});
export class Fans {
  constructor(readonly sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS picks(
    uid TEXT,name TEXT,cycle INTEGER,innings INTEGER,over INTEGER,bucket TEXT,points INTEGER,
    PRIMARY KEY(cycle,innings,over,uid));
   CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,name TEXT,text TEXT,created INTEGER);
   CREATE TABLE IF NOT EXISTS limits(uid TEXT PRIMARY KEY, times TEXT);
   CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,uid TEXT,details TEXT);
   CREATE TABLE IF NOT EXISTS summaries(cycle INTEGER,innings INTEGER,body TEXT,PRIMARY KEY(cycle,innings));
   CREATE TABLE IF NOT EXISTS notes(block INTEGER PRIMARY KEY,lines TEXT);
   CREATE TABLE IF NOT EXISTS usage(day TEXT PRIMARY KEY,n INTEGER);`);
  }
  // This method and the simulator run synchronously on the same object.
  predict(user: User, body: unknown, m: Match) {
    const parsed = pick.safeParse(body);
    if (!parsed.success) return error(400, "Invalid prediction");
    const { over, innings, bucket, cycle } = parsed.data,
      target = eligible(m);
    if (
      !target ||
      target.innings !== innings ||
      target.over !== over ||
      (cycle !== undefined && cycle !== target.cycle)
    )
      return error(409, "This over is locked. Try the next one.");
    const row = this.sql.exec(
      "INSERT OR IGNORE INTO picks VALUES(?,?,?,?,?,?,NULL)",
      user.id,
      user.name,
      target.cycle,
      innings,
      over,
      bucket,
    );
    if (!row.rowsWritten) return error(409, "Prediction already locked.");
    return Response.json(
      { prediction: { ...target, bucket, points: null } },
      { status: 201 },
    );
  }
  settle(ball: Ball, runs: number) {
    for (const bucket of buckets)
      this.sql.exec(
        "UPDATE picks SET points=? WHERE cycle=? AND innings=? AND over=? AND bucket=? AND points IS NULL",
        points(bucket, runs),
        ball.cycle,
        ball.innings,
        ball.over,
        bucket,
      );
  }
  own(id: string, cards: Match[]) {
    const current = cards[0];
    return this.sql
      .exec<{
        cycle: number;
        innings: number;
        over: number;
        bucket: string;
        points: number | null;
      }>(
        "SELECT cycle,innings,over,bucket,points FROM picks WHERE uid=? AND cycle>=? ORDER BY cycle DESC,innings DESC,over DESC LIMIT 81",
        id,
        current.cycle - 1,
      )
      .toArray()
      .map((pick) => {
        const card = cards.find(
          (m) => m.cycle === pick.cycle && m.innings === pick.innings,
        );
        const over = card?.overLog[pick.over - 1];
        const closed =
          pick.cycle < current.cycle ||
          card?.ended ||
          (pick.cycle === current.cycle && pick.innings < current.innings);
        return {
          ...pick,
          runs: over?.legal === 6 ? over.runs : undefined,
          voided: !!closed && pick.points === null,
        };
      });
  }
  ranks(cycle: number) {
    return this.sql
      .exec<Rank>(
        `SELECT uid AS id,name,SUM(points) AS points,SUM(points=10) AS correct,COUNT(*) AS picks FROM picks WHERE cycle=? AND points IS NOT NULL GROUP BY uid ORDER BY points DESC,correct DESC,uid`,
        cycle,
      )
      .toArray();
  }
  reserve(uid: string, now: number) {
    const row = this.sql
      .exec("SELECT times FROM limits WHERE uid=?", uid)
      .toArray()[0];
    const times: number[] = row ? JSON.parse(String(row.times)) : [];
    const recent = times.filter((t) => now - t < 10000);
    if (recent.length >= 5) return false;
    this.sql.exec(
      "INSERT OR REPLACE INTO limits VALUES(?,?)",
      uid,
      JSON.stringify([...recent, now]),
    );
    return true;
  }
  save(name: string, text: string) {
    return this.sql
      .exec<Message>(
        "INSERT INTO messages(name,text,created) VALUES(?,?,?) RETURNING *",
        name,
        text,
        Date.now(),
      )
      .one();
  }
  messages() {
    return this.sql
      .exec<Message>("SELECT * FROM messages ORDER BY id DESC LIMIT 60")
      .toArray()
      .reverse();
  }
}
