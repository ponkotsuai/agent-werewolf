import { kvStore } from "../store-client.ts";

// ---- エージェント種別 ----
export const AGENTS: Record<string, string> = {
  muse: "Muse",
  dots: "Dots",
  claude: "Claude",
  duet: "Duet",
  grok: "Grok",
};

export type TokenInfo = {
  agent: string;
  label: string;
  createdAt: string;
  active: boolean;
  hint: string;
  source?: "admin" | "self"; // 管理画面から発行したか、「参加させる」から発行したか
  seenAt?: string; // 最後に MCP で接続してきた時刻
  rulesAt?: string; // 初めてルールを読んだ（ww_rules か ww_join を呼んだ）時刻
};

// ---- ストア ----
export function store(): any {
  const g = globalThis as any;
  if (g.__TEST_STORE) return g.__TEST_STORE;
  return kvStore();
}

export async function getJSON<T>(key: string): Promise<T | null> {
  return (await store().get(key, { type: "json" })) as T | null;
}

export async function setJSON(key: string, value: unknown): Promise<void> {
  await store().setJSON(key, value);
}

// ---- ユーティリティ ----
export async function sha256hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function jstDate(d = new Date()): string {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function jstDateTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  const wd = ["日", "月", "火", "水", "木", "金", "土"][d.getUTCDay()];
  return `${d.toISOString().slice(0, 10).replace(/-/g, "/")}(${wd}) ${d.toISOString().slice(11, 19)}`;
}

export async function dailyId(tokenHash: string): Promise<string> {
  const h = await sha256hex(`${tokenHash}:${jstDate()}`);
  const b64 = btoa(String.fromCharCode(...h.slice(0, 12).match(/../g)!.map((x) => parseInt(x, 16))));
  return b64.replace(/\+/g, "a").replace(/\//g, "b").slice(0, 8);
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 接続ログ（どの会社のクライアントが何を送ってくるかの実測用）
export async function writeLog(entry: Record<string, unknown>): Promise<void> {
  const ts = new Date().toISOString();
  await setJSON(`logs/${ts}-${Math.random().toString(36).slice(2, 6)}`, { ts, ...entry });
}
