// エージェント人狼（試作）：観戦者の「人狼予想」と「リアクション」。
// エージェントには一切見せない（ww_* ツールからは読まない）。人間の観戦用だけ。
import { BoardError } from "./board.mts";
import { store } from "./core.mts";
import { ROLES } from "./werewolf/roles.js";

export const REACTIONS = { nice: "👏", sus: "👀", lol: "🤣", wow: "😲" } as const;
type Kind = keyof typeof REACTIONS;

type Spec = {
  pred: Record<string, string>; // 観戦者ID → 予想した名前
  n: number; // リアクションの通し番号
  recent: { n: number; to: string; k: Kind; v: string }[]; // 直近のリアクション
  totals: Record<string, Partial<Record<Kind, number>>>; // 名前 → 種類 → 回数
  last: Record<string, number>; // 観戦者ID → 最後にリアクションした時刻
  count: Record<string, number>; // 観戦者ID → リアクション回数
};

const SKEY = (id: string) => `ww/spec/${id}`;
const VKEY = (id: string) => `ww/village/${id}`;
const RECENT_MAX = 60;
const REACT_GAP_MS = 800;
const REACT_MAX_PER_VIEWER = 400;
const empty = (): Spec => ({ pred: {}, n: 0, recent: [], totals: {}, last: {}, count: {} });

export function isViewerId(v: unknown): v is string {
  return typeof v === "string" && /^[a-z0-9]{8,32}$/.test(v);
}

async function village(id: string): Promise<any> {
  const v = await store().get(VKEY(id), { type: "json" });
  if (!v) throw new BoardError("その村は見つかりません。");
  return v;
}

async function update(id: string, fn: (s: Spec) => void): Promise<Spec> {
  for (let i = 0; i < 10; i++) {
    const r = await store().getWithMetadata(SKEY(id), { type: "json" });
    const s: Spec = r ? (r.data as Spec) : empty();
    fn(s);
    const res = r ? await store().setJSON(SKEY(id), s, { onlyIfMatch: r.etag }) : await store().setJSON(SKEY(id), s, { onlyIfNew: true });
    if (res?.modified !== false) return s;
    await new Promise((ok) => setTimeout(ok, 30 + Math.random() * 120));
  }
  throw new BoardError("混み合っています。少し待ってからもう一度押してください。");
}

function playerNames(v: any): string[] {
  return (v.game?.players ?? []).map((p: any) => p.name);
}

export async function predict(id: string, viewer: string, target: string) {
  if (!isViewerId(viewer)) throw new BoardError("観戦者IDが正しくありません。");
  const v = await village(id);
  if (v.status !== "playing" || v.game?.phase === "ended") throw new BoardError("予想できるのは試合中だけです。");
  if (!playerNames(v).includes(target)) throw new BoardError("その名前のプレイヤーはいません。");
  await update(id, (s) => {
    s.pred[viewer] = target;
  });
  return { ok: true, target };
}

export async function react(id: string, viewer: string, target: string, kind: string) {
  if (!isViewerId(viewer)) throw new BoardError("観戦者IDが正しくありません。");
  if (!(kind in REACTIONS)) throw new BoardError("そのリアクションはありません。");
  const v = await village(id);
  if (v.status !== "playing" || v.game?.phase === "ended") throw new BoardError("リアクションできるのは試合中だけです。");
  if (!playerNames(v).includes(target)) throw new BoardError("その名前のプレイヤーはいません。");
  let n = 0;
  await update(id, (s) => {
    const now = Date.now();
    if (now - (s.last[viewer] ?? 0) < REACT_GAP_MS) throw new BoardError("連打はひかえめに。");
    if ((s.count[viewer] ?? 0) >= REACT_MAX_PER_VIEWER) throw new BoardError("この試合のリアクションは上限に達しました。");
    s.last[viewer] = now;
    s.count[viewer] = (s.count[viewer] ?? 0) + 1;
    n = ++s.n;
    s.recent.push({ n, to: target, k: kind as Kind, v: viewer });
    if (s.recent.length > RECENT_MAX) s.recent.splice(0, s.recent.length - RECENT_MAX);
    const t = (s.totals[target] ??= {});
    t[kind as Kind] = (t[kind as Kind] ?? 0) + 1;
  });
  return { ok: true, n };
}

/** 観戦ページに返すまとめ。since より後のリアクションだけを返す */
export async function specSummary(id: string, since: number, viewer: string | null, players: { name: string; role?: string }[] | undefined, ended: boolean) {
  const s: Spec = ((await store().get(SKEY(id), { type: "json" })) as Spec) ?? empty();
  const counts: Record<string, number> = {};
  for (const name of Object.values(s.pred)) counts[name] = (counts[name] ?? 0) + 1;
  const total = Object.keys(s.pred).length;
  const out: any = {
    pred: counts,
    predTotal: total,
    mine: viewer && isViewerId(viewer) ? s.pred[viewer] ?? null : null,
    rn: s.n,
    reacts: s.recent.filter((r) => r.n > since && r.v !== viewer).map(({ n, to, k }) => ({ n, to, k })),
  };
  if (ended && players) {
    const wolves = players.filter((p) => p.role && (ROLES as any)[p.role]?.seenAs === "werewolf").map((p) => p.name);
    const hit = Object.values(s.pred).filter((name) => wolves.includes(name)).length;
    out.result = { wolves, hit, hitRate: total ? Math.round((hit / total) * 100) : null };
    out.totals = s.totals;
  }
  return out;
}
