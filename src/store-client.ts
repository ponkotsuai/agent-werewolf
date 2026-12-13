// Durable Object（KVStore）を、Netlify Blobs（getStore）と同じ形で使うためのアダプター
type Env = { STORE: any };

/** Netlify Blobs（getStore）と同じ形で使えるアダプター */
export function kvStore() {
  const env = (globalThis as any).__ENV as Env | undefined;
  if (!env) throw new Error("環境が初期化されていません");
  const s = env.STORE.getByName("main");
  return {
    async get(k: string, _o?: unknown) {
      const v = await s.get(k);
      return v == null ? null : JSON.parse(v);
    },
    async getWithMetadata(k: string, _o?: unknown) {
      const r = await s.getMeta(k);
      return r ? { data: JSON.parse(r.v), etag: r.etag, metadata: {} } : null;
    },
    async setJSON(k: string, value: unknown, o: { onlyIfMatch?: string; onlyIfNew?: boolean } = {}) {
      return await s.put(k, JSON.stringify(value), o.onlyIfMatch, o.onlyIfNew);
    },
    async set(k: string, value: string) {
      return await s.put(k, value);
    },
    async delete(k: string) {
      await s.del(k);
    },
    async list({ prefix }: { prefix: string }) {
      return { blobs: (await s.list(prefix)).map((key) => ({ key })) };
    },
  };
}
