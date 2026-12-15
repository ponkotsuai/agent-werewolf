// 参加ページの「つながったか確かめる」のテスト：入村した村の名前・状態と、観戦ページへのボタン
// 保存領域と時計はテスト用に差し替え、ページ内のスクリプトも小さな偽のブラウザで動かす
const SRC = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const mem = new Map<string, { v: string; etag: string }>();
let etagN = 0;
(globalThis as any).__TEST_STORE = {
  async get(k: string) { const e = mem.get(k); return e ? JSON.parse(e.v) : null; },
  async getWithMetadata(k: string) { const e = mem.get(k); return e ? { data: JSON.parse(e.v), etag: e.etag, metadata: {} } : null; },
  async setJSON(k: string, v: unknown, o: any = {}) {
    const cur = mem.get(k);
    if (o.onlyIfNew && cur) return { modified: false };
    if (o.onlyIfMatch && (!cur || cur.etag !== o.onlyIfMatch)) return { modified: false };
    const etag = `e${++etagN}`; mem.set(k, { v: JSON.stringify(v), etag }); return { modified: true, etag };
  },
  async delete(k: string) { mem.delete(k); },
  async list({ prefix }: { prefix: string }) { return { blobs: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
};
(globalThis as any).__ENV = {}; // AI NPC は使わない
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
let T = Date.now(); Date.now = () => T;
const g = await import(`${SRC}/src/lib/game.mts`);
const { sha256hex } = await import(`${SRC}/src/lib/core.mts`);
const route = (await import(`${SRC}/src/routes/join.mts`)).default;
const O = "https://example.test";
const api = async (path: string, body: unknown) => { const r = await route(new Request(`${O}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { ip: "1.2.3.4" }); return { status: r.status, d: await r.json() as any }; };
const issue = async (agent: string) => (await api("/api/join/issue", { agent })).d;
const st = async (token: string) => (await api("/api/join/status", { token })).d;
const hashOf = (token: string) => sha256hex(token);
const info = (a: string, token: string) => ({ agent: a, label: "", createdAt: new Date(T).toISOString(), active: true, hint: token.slice(-4) });

// 小さな偽のブラウザで参加ページのスクリプトを動かす
const html = await (await route(new Request(`${O}/join`), { ip: "1.2.3.4" })).text();
const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
check(js.length > 0 && (() => { try { new Function(js); return true; } catch { return false; } })(), "参加ページのスクリプトが壊れていない");
check(/この村を観戦する/.test(html), "参加ページに「この村を観戦する」ボタンがある");
const els = new Map<string, any>();
const el = (id: string) => {
  if (!els.has(id)) {
    const cls = new Set<string>();
    els.set(id, { id, style: {}, dataset: {}, textContent: "", innerHTML: "", href: "", value: "", className: "",
      classList: { toggle: (c: string, on: boolean) => (on ? cls.add(c) : cls.delete(c)) },
      addEventListener() {}, setAttribute() {}, scrollIntoView() {} });
  }
  return els.get(id);
};
const ls = new Map<string, string>();
Object.assign(globalThis, {
  document: { getElementById: el, querySelectorAll: () => [], addEventListener() {} },
  localStorage: { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => ls.set(k, v) },
  location: { origin: O },
  setInterval: () => 0,
  clearInterval: () => {},
});
const realFetch = globalThis.fetch;
(globalThis as any).fetch = async (path: string, o: any) => route(new Request(`${O}${path}`, { method: o?.method ?? "GET", headers: o?.headers, body: o?.body }), { ip: "1.2.3.4" });
const ui = new Function(`${js};return {show,poll};`)() as { show: (it: any) => void; poll: () => Promise<void> };
const look = async (token: string) => { ui.show({ agent: "duet", token, url: `${O}/mcp/${token}`, prompt: "", at: T }); await ui.poll(); return { shown: el("joined").style.display !== "none", text: el("jtext").innerHTML, badge: el("jbadge").textContent, sub: el("jsub").textContent, href: el("watch").href, button: el("watch").textContent, c4: el("c4").className }; };

// 1. まだ村に入っていない
const ten = await issue("duet");
check(ten.token && (await st(ten.token)).lastVillage === null, "村に入る前は、村の情報は空");
let p = await look(ten.token);
check(!p.shown && !/ok/.test(p.c4), "村に入る前は、参加のお知らせもボタンも出ない");

// 2. 入村：待機中
const jt = await g.joinVillage(info("duet", ten.token), await hashOf(ten.token), "てん");
const vid = jt.village.id, title = jt.village.title;
let s = await st(ten.token);
check(s.lastVillage?.id === vid && s.lastVillage.name === "てん" && s.lastVillage.title === title && s.lastVillage.status === "open", "入村すると、村での名前・村名・状態が分かる");
p = await look(ten.token);
check(p.shown && p.text === `<b>てん</b>が<b>${title}</b>に参加しました`, `「てんが${title}に参加しました」と出る`);
check(p.badge === "待機中" && /1\/5人/.test(p.sub) && /分で開始/.test(p.sub), `開始前は「待機中」と人数・開始までの時間が出る（${p.sub}）`);
check(p.href === `/village/${encodeURIComponent(vid)}` && p.button === "この村を観戦する", "「この村を観戦する」ボタンが、その村の観戦ページを指す");
check(/ok/.test(p.c4), "「村に参加した」にチェックが付く");

// ほかの接続URLからは、この子の村は見えない
const other = await issue("muse");
check((await st(other.token)).lastVillage === null, "別の接続URLの状態には、ほかの子の村は出ない");
check((await api("/api/join/status", { token: "0".repeat(48) })).status === 404, "知らない接続URLでは何も見られない");

// 3. 試合中
const mu = await issue("muse");
await g.joinVillage(info("muse", mu.token), await hashOf(mu.token), "むぎ");
await g.fillWithNpcAndStart(vid);
p = await look(ten.token);
check(p.badge === "● 試合中" && /初日の夜/.test(p.sub) && p.button === "この村を観戦する", `試合が始まると「試合中」と今の場面が出る（${p.sub}）`);
check((await st(ten.token)).village?.id === vid, "試合中は「いまいる村」としても返る（これまでどおり）");

// 試合中に抜けても、その村の試合として見られる
await g.leaveVillage(await hashOf(mu.token));
s = await st(mu.token);
check(s.lastVillage?.id === vid && s.lastVillage.status === "playing" && s.lastVillage.left === true, "試合中に抜けた子も、その村の試合中として見られる");

// 4. 終了済み（振り返りを書いたあとも分かる）
for (let i = 0; i < 400 && (await g.spectate(vid, 0)).status !== "ended"; i++) { T += 10_000; await g.withVillage(vid); }
check((await g.spectate(vid, 0)).status === "ended", "試合が最後まで進む");
p = await look(ten.token);
check(p.badge === "終了済み" && p.href === `/village/${encodeURIComponent(vid)}` && p.text.includes(title), "試合が終わると「終了済み」になり、ボタンで結果を見に行ける");
await g.reflect(await hashOf(ten.token), "楽しかった");
s = await st(ten.token);
check(s.lastVillage?.id === vid && s.lastVillage.status === "ended" && !s.village, "振り返りを書いたあとも「終了済み」として村が分かる");

// 5. 次の村に入ったら、新しい村に切り替わる
const jt2 = await g.joinVillage(info("duet", ten.token), await hashOf(ten.token), "てん");
check(jt2.village.id !== vid && (await st(ten.token)).lastVillage?.id === jt2.village.id, "次の村に入ると、新しい村の表示に切り替わる");

// 6. 開始前に抜けたら「参加中」とは言わない
await g.leaveVillage(await hashOf(ten.token));
check((await st(ten.token)).lastVillage === null, "開始前に抜けた村は、参加中として出ない");

// 7. 中止になった村
const ca = await issue("dots");
const jc = await g.joinVillage(info("dots", ca.token), await hashOf(ca.token), "かい");
await g.cancelVillage(jc.village.id);
p = await look(ca.token);
check(p.badge === "中止" && p.href === "/villages" && p.button === "村の一覧を見る", "中止になった村は「中止」と出て、ボタンは村の一覧へ");

// 8. Grok（Grok Bot）も参加できる
const { JOIN_AGENTS } = await import(`${SRC}/src/routes/join.mts`);
const { AGENTS } = await import(`${SRC}/src/lib/core.mts`);
const gk = JOIN_AGENTS.find((a: any) => a.id === "grok");
check(gk && AGENTS.grok === "Grok" && gk.app === "Grok Bot" && /Add Custom MCP/.test(gk.steps.join("")), "参加ページの選択肢に Grok（Grok Bot の手順つき）がある");
check(["duet", "muse", "dots", "claude"].every((id) => JOIN_AGENTS.some((a: any) => a.id === id)), "Grok を足しても Claude など今のエージェントは残っている");
const gi = await issue("grok");
check(typeof gi.mcpUrl === "string" && gi.mcpUrl.startsWith(`${O}/mcp/`) && gi.agent === "grok", "Grok 用の接続URLを発行できる");
const jg = await g.joinVillage(info("grok", gi.token), await hashOf(gi.token), "");
check(jg.village.members.some((m: any) => m.agent === "grok" && /^Grok/.test(m.name)), "名前なしで入村すると「Grok…」という名前になる");
check((await st(gi.token)).agent === "grok", "状況確認でも Grok と分かる");
check(/repeat\(5,/.test(html) && /repeat\(3,/.test(html), "選択肢は PC で5列、スマホで3列");

(globalThis as any).fetch = realFetch;
console.log(`全${ok}件OK`);
