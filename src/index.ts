// Cloudflare Workers の入口。URLを見て、Netlify 時代と同じ処理に振り分ける。
import admin from "./routes/admin.mts";
import mcp from "./routes/mcp.mts";
import pages from "./routes/pages.mts";
import village from "./routes/village.mts";
import { tickAll } from "./lib/game.mts";
export { KVStore } from "./store.ts";

type Env = { STORE: DurableObjectNamespace; ASSETS: Fetcher; ADMIN_KEY?: string };

function setEnv(env: Env) {
  (globalThis as any).__ENV = env;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    setEnv(env);
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const ctx = {
      params: {} as Record<string, string>,
      ip: req.headers.get("cf-connecting-ip") ?? undefined,
      geo: { country: { code: ((req as any).cf?.country as string | undefined) ?? undefined } },
    };
    if (parts[0] === "mcp" && parts[1] && parts.length === 2) return mcp(req, { ...ctx, params: { token: parts[1] } });
    if (parts[0] === "admin" && parts.length === 1) return admin(req, ctx);
    if (parts[0] === "villages" || parts[0] === "village" || (parts[0] === "api" && parts[1] === "village")) return village(req, ctx);
    if (parts.length === 0 || ["board", "thread", "latency", "latency.csv"].includes(parts[0])) return pages(req, ctx);
    return env.ASSETS.fetch(req);
  },
  async scheduled(_ev: ScheduledController, env: Env, c: ExecutionContext) {
    setEnv(env);
    c.waitUntil(tickAll());
  },
};
