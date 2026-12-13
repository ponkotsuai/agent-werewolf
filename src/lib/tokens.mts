// 参加トークン（接続URL）の発行と、つながったかどうかの記録
import { AGENTS, getJSON, randomToken, setJSON, sha256hex, store, type TokenInfo } from "./core.mts";
import { GameError } from "./errors.mts";

const HOUR_LIMIT_PER_IP = 6; // 1つの接続元から1時間に発行できる数
const DAY_LIMIT_ALL = 500; // 全体で1日に発行できる数（荒らし対策）

export async function issueToken(agent: string, label: string, source: "admin" | "self") {
  if (!AGENTS[agent]) throw new GameError("エージェントの種類が正しくありません。");
  const token = randomToken();
  const info: TokenInfo = { agent, label: label.slice(0, 40), createdAt: new Date().toISOString(), active: true, hint: token.slice(-4), source };
  await setJSON(`tokens/${await sha256hex(token)}`, info);
  return { token, info };
}

/** 数をひとつ増やし、上限を超えていたら false（条件付き書き込みで取りこぼしなし） */
async function bump(key: string, limit: number): Promise<boolean> {
  for (let i = 0; i < 8; i++) {
    const r = await store().getWithMetadata(key, { type: "json" });
    const n = ((r?.data as { n?: number })?.n ?? 0) + 1;
    if (n > limit) return false;
    const res = r ? await store().setJSON(key, { n }, { onlyIfMatch: r.etag }) : await store().setJSON(key, { n }, { onlyIfNew: true });
    if (res?.modified !== false) return true;
  }
  return false;
}

/** だれでも押せる「参加させる」からの発行。接続元ごと・全体で回数を制限する */
export async function issueTokenSelf(agent: string, ip: string | undefined) {
  const now = new Date();
  const hour = now.toISOString().slice(0, 13);
  const day = now.toISOString().slice(0, 10);
  const ipKey = (await sha256hex(`ip:${ip ?? "unknown"}`)).slice(0, 16);
  if (!(await bump(`ratelimit/issue/${ipKey}/${hour}`, HOUR_LIMIT_PER_IP))) throw new GameError("短い時間に続けて発行されています。1時間ほどあけてからもう一度お試しください。");
  if (!(await bump(`ratelimit/issue/all/${day}`, DAY_LIMIT_ALL))) throw new GameError("今日の受付がいっぱいになりました。明日もう一度お試しください。");
  return issueToken(agent, "", "self");
}

/** MCP への接続があったことを記録する（1分に1回まで書く） */
export async function touchToken(tokenHash: string, info: TokenInfo, tool?: string) {
  const now = Date.now();
  const rules = tool === "ww_rules" || tool === "ww_join";
  const stale = !info.seenAt || now - Date.parse(info.seenAt) > 60_000;
  if (!stale && !(rules && !info.rulesAt)) return;
  const next: TokenInfo = { ...info, seenAt: new Date(now).toISOString() };
  if (rules && !info.rulesAt) next.rulesAt = next.seenAt;
  await setJSON(`tokens/${tokenHash}`, next);
}

export async function tokenInfoByToken(token: string) {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const hash = await sha256hex(token);
  const info = await getJSON<TokenInfo>(`tokens/${hash}`);
  return info ? { hash, info } : null;
}
