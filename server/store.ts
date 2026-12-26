import {
  initial,
  type Match,
  type Ball,
  eligible,
  recordBall,
  type FinishedMatch,
  runRate,
  type Snapshot,
} from "../shared/cricket";
import { advance } from "../shared/scoring";
const block = (seq: number) => Math.floor((seq - 1) / 64);
export class History {
  match: Match;
  firstInnings?: Match;
  previousMatch?: FinishedMatch;
  recent: Ball[];
  constructor(readonly sql: SqlStorage) {
    sql.exec(
      "CREATE TABLE IF NOT EXISTS notes(block INTEGER PRIMARY KEY,lines TEXT)",
    );
    sql.exec(
      "CREATE TABLE IF NOT EXISTS blocks(id INTEGER PRIMARY KEY, data TEXT NOT NULL, checkpoint TEXT NOT NULL)",
    );
    sql.exec(
      "CREATE TABLE IF NOT EXISTS first_innings(id INTEGER PRIMARY KEY, card TEXT NOT NULL)",
    );
    sql.exec(
      "CREATE TABLE IF NOT EXISTS previous_match(id INTEGER PRIMARY KEY, cards TEXT NOT NULL)",
    );
    const row = sql
      .exec("SELECT checkpoint FROM blocks ORDER BY id DESC LIMIT 1")
      .toArray()[0];
    this.match = row ? JSON.parse(String(row.checkpoint)) : initial();
    const score = this.match.score;
    score.runRate = runRate(score.runs, score.legalBalls);
    if (this.match.innings === 2 || this.match.ended) {
      const saved = sql
        .exec("SELECT card FROM first_innings WHERE id=1")
        .toArray()[0];
      if (saved) this.firstInnings = JSON.parse(String(saved.card));
    }
    for (const card of [this.match, this.firstInnings]) {
      if (!card || card.overLog) continue;
      card.overLog = [];
      card.falls = [];
      card.partnershipBalls = 0;
      for (const b of this.range(card.startSeq - 1, card.lastSeq))
        recordBall(card, b);
    }
    const previous = sql
      .exec("SELECT cards FROM previous_match WHERE id=1")
      .toArray()[0];
    if (previous) this.previousMatch = JSON.parse(String(previous.cards));
    else if (this.match.cycle > 1) this.restorePrevious();
    this.recent = [
      ...this.range(
        Math.max(this.match.startSeq - 1, this.match.lastSeq - 18),
        this.match.lastSeq,
      ),
    ];
  }
  // One-time upgrade for matches completed before archive support.
  private restorePrevious() {
    const cycle = this.match.cycle - 1;
    const end =
      this.match.innings === 2
        ? this.firstInnings?.startSeq
        : this.match.startSeq;
    if (!end) return;
    const balls: Ball[] = [];
    for (let id = block(end - 1); id >= 0; id--) {
      const rows = this.getBlock(id);
      if (!rows.length) break;
      balls.unshift(...rows.filter((b) => b.cycle === cycle));
      if (rows[0].cycle < cycle) break;
    }
    if (!balls.length) return;
    let m = initial(cycle, 1, balls[0].seq - 1);
    let first: Match | undefined;
    for (const b of balls) {
      m = advance(m, b, Date.parse(b.occurredAt)).match;
      if (m.ended && m.innings === 1) first = m;
    }
    if (first && m.ended && m.innings === 2) {
      this.previousMatch = { first, second: m };
      this.saveResult(this.previousMatch);
    }
  }
  private saveResult(cards: FinishedMatch) {
    this.sql.exec(
      "INSERT OR REPLACE INTO previous_match VALUES(1,?)",
      JSON.stringify(cards),
    );
  }
  getBlock(id: number): Ball[] {
    const row = this.sql
      .exec("SELECT data FROM blocks WHERE id=?", id)
      .toArray()[0];
    return row ? JSON.parse(String(row.data)) : [];
  }
  // Inspect a bounded range of blocks. Only decode blocks with missing lines.
  missingLines(low: number, high: number, through: number): Ball[] {
    const rows = this.sql.exec<{ id: number }>(
      `SELECT b.id FROM blocks b LEFT JOIN notes n ON n.block=b.id
       WHERE b.id BETWEEN ? AND ?
       AND json_array_length(b.data)>coalesce(json_array_length(n.lines),0)
       ORDER BY b.id DESC`,
      low,
      high,
    );
    const missing: Ball[] = [];
    for (const { id } of rows.toArray()) {
      for (const ball of this.range(
        id * 64,
        Math.min(through, (id + 1) * 64),
      )) {
        if (!ball.commentary) missing.push(ball);
        if (missing.length === 2) return missing;
      }
    }
    return missing;
  }
  *range(since: number, end: number): Generator<Ball> {
    for (let i = block(since + 1); i <= block(end); i++) {
      const note = this.sql
        .exec("SELECT lines FROM notes WHERE block=?", i)
        .toArray()[0];
      const lines: import("../shared/api").Line[] = note
        ? JSON.parse(String(note.lines))
        : [];
      for (const b of this.getBlock(i)) {
        // Older blocks used floating-point string rounding at half a hundredth.
        b.score.runRate = runRate(b.score.runs, b.score.legalBalls);
        const line = lines.find((l) => l.ballSeq === b.seq);
        if (line) {
          b.commentary = line.commentary;
          b.source = line.source;
          b.provider = line.provider;
        }
        if (b.seq > since && b.seq <= end) yield b;
      }
    }
  }
  append(m: Match, b: Ball) {
    const id = block(b.seq),
      arr = this.getBlock(id);
    if (b.seq !== this.match.lastSeq + 1 || arr.length !== (b.seq - 1) % 64)
      throw Error("Unexpected sequence");
    arr.push(b);
    if (m.ended && m.innings === 2 && this.firstInnings?.cycle === m.cycle)
      this.saveResult({ first: this.firstInnings, second: m });
    if (m.innings === 1 && m.ended) {
      this.sql.exec(
        "INSERT OR REPLACE INTO first_innings VALUES(1,?)",
        JSON.stringify(m),
      );
    }
    this.sql.exec(
      "INSERT INTO blocks VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,checkpoint=excluded.checkpoint",
      id,
      JSON.stringify(arr),
      JSON.stringify(m),
    );
  }
  committed(m: Match, b: Ball) {
    if (m.ended && m.innings === 2 && this.firstInnings?.cycle === m.cycle)
      this.previousMatch = { first: this.firstInnings, second: m };
    if (m.cycle !== this.match.cycle) this.firstInnings = undefined;
    if (m.innings === 1 && m.ended) this.firstInnings = m;
    this.match = m;
    this.recent = [...(b.seq === m.startSeq ? [] : this.recent), b].slice(-18);
  }
  snapshot(): Snapshot {
    return {
      ...this.match,
      previousMatch:
        this.previousMatch?.second.cycle === this.match.cycle - 1
          ? this.previousMatch
          : undefined,
      firstInnings:
        this.match.innings === 2 &&
        this.firstInnings?.cycle === this.match.cycle
          ? this.firstInnings
          : undefined,
      recent: this.recent,
      predictionTarget: eligible(this.match),
    };
  }
}
export function jsonHistory(items: IterableIterator<Ball>) {
  const encoder = new TextEncoder();
  let first = true;
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(encoder.encode('{"balls":['));
      },
      pull(c) {
        let chunk = "";
        for (let i = 0; i < 64; i++) {
          const next = items.next();
          if (next.done) {
            c.enqueue(encoder.encode(chunk + "]}"));
            c.close();
            return;
          }
          chunk += (first ? "" : ",") + JSON.stringify(next.value);
          first = false;
        }
        c.enqueue(encoder.encode(chunk));
      },
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
}
