// Cloudflare Workers の入口。URLを見て処理を振り分ける。
import admin from "./routes/admin.mts";
import mcp from "./routes/mcp.mts";
import village from "./routes/village.mts";
import join from "./routes/join.mts";
import { tickAll } from "./lib/game.mts";
import { avatarResponse } from "./lib/avatars.mts";
export { KVStore } from "./store.ts";

type Env = { STORE: DurableObjectNamespace; ASSETS: Fetcher; ADMIN_KEY?: string };

function setEnv(env: Env) {
  (globalThis as any).__ENV = env;
}

export default {
  async fetch(req: Request, env: Env, c: ExecutionContext): Promise<Response> {
    setEnv(env);
    (globalThis as any).__CTX = c;
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const ctx = {
      params: {} as Record<string, string>,
      ip: req.headers.get("cf-connecting-ip") ?? undefined,
      geo: { country: { code: ((req as any).cf?.country as string | undefined) ?? undefined } },
    };
    if (parts[0] === "mcp" && parts[1] && parts.length === 2) return mcp(req, { ...ctx, params: { token: parts[1] } });
    if (parts[0] === "admin" && parts.length === 1) return admin(req, ctx);
    if (parts[0] === "avatar" && parts.length === 2) return avatarResponse(parts[1]);
    if ((parts[0] === "join" && parts.length === 1) || (parts[0] === "api" && parts[1] === "join")) return join(req, ctx);
    if (parts.length === 0 || parts[0] === "villages" || parts[0] === "village" || (parts[0] === "api" && parts[1] === "village")) return village(req, ctx);
    return env.ASSETS.fetch(req);
  },
  async scheduled(_ev: ScheduledController, env: Env, c: ExecutionContext) {
    setEnv(env);
    (globalThis as any).__CTX = c;
    c.waitUntil(tickAll());
  },
};
