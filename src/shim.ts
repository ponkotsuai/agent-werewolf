// Netlify Functions の型の代わり（Cloudflare 版では index.ts が同じ形の context を渡す）
export type Config = Record<string, unknown>;
export type Context = {
  params?: Record<string, string>;
  ip?: string;
  geo?: { country?: { code?: string } };
};
