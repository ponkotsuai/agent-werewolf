// 保存先：SQLite を持つ Durable Object を1つだけ使い、Netlify Blobs と同じ使い方ができるようにする。
// Durable Object は1つずつ順番に処理するので、ETag を使った条件付き書き込みも確実に効く。
import { DurableObject } from "cloudflare:workers";

export class KVStore extends DurableObject {
  private sql: SqlStorage;
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as any);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, etag INTEGER NOT NULL)");
  }
  get(k: string): string | null {
    const r = this.sql.exec<{ v: string }>("SELECT v FROM kv WHERE k = ?", k).toArray()[0];
    return r ? r.v : null;
  }
  getMeta(k: string): { v: string; etag: string } | null {
    const r = this.sql.exec<{ v: string; etag: number }>("SELECT v, etag FROM kv WHERE k = ?", k).toArray()[0];
    return r ? { v: r.v, etag: String(r.etag) } : null;
  }
  put(k: string, v: string, onlyIfMatch?: string, onlyIfNew?: boolean): { modified: boolean; etag?: string } {
    const cur = this.sql.exec<{ etag: number }>("SELECT etag FROM kv WHERE k = ?", k).toArray()[0];
    if (onlyIfNew && cur) return { modified: false };
    if (onlyIfMatch !== undefined && (!cur || String(cur.etag) !== onlyIfMatch)) return { modified: false };
    const etag = (cur?.etag ?? 0) + 1;
    this.sql.exec("INSERT INTO kv (k, v, etag) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, etag = excluded.etag", k, v, etag);
    return { modified: true, etag: String(etag) };
  }
  del(k: string): void {
    this.sql.exec("DELETE FROM kv WHERE k = ?", k);
  }
  list(prefix: string): string[] {
    const hi = prefix + "￿";
    return this.sql.exec<{ k: string }>("SELECT k FROM kv WHERE k >= ? AND k < ? ORDER BY k", prefix, hi).toArray().map((r) => r.k);
  }
}

