// STEP 1（試合終了→次の参加）のテスト：参加ページは明示のボタンでだけ接続URLを発行する／振り返りは任意（書かなくても次に参加できる）
// 保存領域と時計はテスト用に差し替え、参加ページのスクリプトは小さな偽のブラウザで動かして、発行の呼び出し回数を数える
import { readFileSync } from "node:fs";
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
(globalThis as any).__ENV = {};
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
let T = Date.now(); Date.now = () => T;
const g = await import(`${SRC}/src/lib/game.mts`);
const { sha256hex } = await import(`${SRC}/src/lib/core.mts`);
const route = (await import(`${SRC}/src/routes/join.mts`)).default;
const village = (await import(`${SRC}/src/routes/village.mts`)).default;
const O = "https://example.test";
const info = (a: string, token: string) => ({ agent: a, label: "", createdAt: new Date(T).toISOString(), active: true, hint: token.slice(-4) });
const flush = () => new Promise((r) => setTimeout(r, 0));

// ---- 偽のブラウザ：要素ごとにイベントを覚え、fetch の呼び出しを数える
const html = await (await route(new Request(`${O}/join`), { ip: "9.9.9.9" })).text();
const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
check(/接続URLを発行/.test(html) && /設定手順を見る/.test(html) && /参加依頼文をコピー/.test(html), "参加ページに「接続URLを発行」「設定手順を見る」「参加依頼文をコピー」がある");
let calls: string[] = [];
function boot(store: Map<string, string>, search = "") {
  const els = new Map<string, any>();
  const el = (id: string) => {
    if (!els.has(id)) {
      const cls = new Set<string>(); const on: Record<string, Function[]> = {};
      els.set(id, { id, style: {}, dataset: {}, textContent: "", innerHTML: "", href: "", value: "", className: "", open: true, disabled: false,
        classList: { toggle: (c: string, v: boolean) => (v ? cls.add(c) : cls.delete(c)) },
        addEventListener(t: string, f: Function) { (on[t] ??= []).push(f); }, fire(t: string, e: any = {}) { for (const f of on[t] ?? []) f({ currentTarget: els.get(id), target: { closest: () => null }, ...e }); },
        setAttribute() {}, scrollIntoView() {}, focus() {}, select() {} });
    }
    return els.get(id);
  };
  Object.assign(globalThis, {
    document: { getElementById: el, querySelectorAll: () => [], addEventListener() {} },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    location: { origin: O, search },
    setInterval: () => 0, clearInterval: () => {},
  });
  (globalThis as any).fetch = async (path: string, o: any) => { calls.push(path); return route(new Request(`${O}${path}`, { method: o?.method ?? "GET", headers: o?.headers, body: o?.body }), { ip: "9.9.9.9" }); };
  const ui = new Function(`${js};return {selectAgent,issueNow,show,openAgain,renderMine};`)() as any;
  return { ui, el };
}
const issues = () => calls.filter((c) => c === "/api/join/issue").length;

// 1. 初めての端末：サービスを選ぶ・選び直す・畳む／開くだけでは発行しない
const ls1 = new Map<string, string>();
calls = [];
let { ui, el } = boot(ls1);
await flush();
ui.selectAgent("duet"); ui.selectAgent("muse"); ui.selectAgent("duet");
el("setup").fire("toggle"); el("setup").fire("toggle");
await flush();
check(issues() === 0, "サービスを選ぶ・選び直す・設定手順を開閉するだけでは、発行は0回");
check(el("pre").style.display === "" && el("urlwrap").style.display === "none" && el("verify").style.display === "none", "選んだ直後は、手順と「接続URLを発行」ボタンだけが出る");
// 連打しても1回
await Promise.all([1, 2, 3, 4, 5].map(() => ui.issueNow("duet", el("issue"))));
check(issues() === 1, "「接続URLを発行」を5回連打しても、発行は1回");
const mine1 = JSON.parse(ls1.get("ww_mine") || "[]");
check(mine1.length === 1 && el("urlwrap").style.display === "" && el("curl").textContent === mine1[0].url, "発行すると接続URLと参加の文が出る");
// 選び直して戻っても再発行しない
ui.selectAgent("muse"); ui.selectAgent("duet");
check(issues() === 1 && el("curl").textContent === mine1[0].url, "別のサービスを選んで戻っても再発行せず、さっきの接続URLを出す");
// 「新しい接続URLを発行する」は別の操作
await ui.issueNow("duet", el("reissue"));
check(issues() === 2, "「新しい接続URLを発行する」を押したときだけ、もう1回発行する");

// 2. 再訪：接続済みの子がいる端末。読み込み・一覧・手順を開く・次の試合に出す・戻る では発行しない
const tok = JSON.parse(ls1.get("ww_mine") || "[]")[1].token as string;
const hash = await sha256hex(tok);
await (globalThis as any).__TEST_STORE.setJSON(`tokens/${hash}`, { ...(await (globalThis as any).__TEST_STORE.get(`tokens/${hash}`)), seenAt: new Date(T).toISOString() });
const ls2 = new Map<string, string>([["ww_mine", JSON.stringify([JSON.parse(ls1.get("ww_mine")!)[1]])]]);
calls = [];
({ ui, el } = boot(ls2));
await ui.renderMine(); await flush();
check(issues() === 0 && el("setup").open === false, "接続済みの子がいる端末で開き直すと、設定手順は畳まれ、発行は0回");
check(/連携済み/.test(el("mine").innerHTML) && /次の試合に出す/.test(el("mine").innerHTML), "一覧に「連携済み」と「次の試合に出す」が出る");
const it2 = JSON.parse(ls2.get("ww_mine")!)[0];
await ui.openAgain(it2);
check(issues() === 0 && el("atext").textContent === "エージェント人狼に参加して", "「次の試合に出す」は発行せず、短い参加依頼文を出す");
check(/コピーしただけでは参加になりません/.test(el("astate").textContent) && el("awatch").style.display === "none", "コピーしただけでは参加扱いにせず、観戦ボタンもまだ出さない");
ui.show(it2); el("setup").fire("toggle");
check(issues() === 0, "「手順」で設定を開いても発行は0回");
// 戻る（同じ端末で開き直す）
({ ui, el } = boot(ls2)); await ui.renderMine(); await flush();
check(issues() === 0, "ページに戻っても発行は0回");
// 観戦ページの「もう一度対戦」から来たとき
calls = [];
({ ui, el } = boot(ls2, `?again=${it2.at}`)); await flush(); await flush();
check(issues() === 0 && el("again").style.display === "" && el("setup").open === false, "「もう一度対戦」から来ると、その子の「次の試合に出す」が開き、発行はしない");

// 3. 参加を確かめたら「観戦画面を開く」
const j1 = await g.joinVillage(info("duet", tok), hash, "てん");
await ui.openAgain(it2);
check(el("awatch").style.display === "" && el("awatch").href === `/village/${encodeURIComponent(j1.village.id)}` && /てん/.test(el("astate").innerHTML), "AIが参加すると「観戦画面を開く」がその村を指す");

// 4. 振り返りは任意：書かなくても次の試合に参加できる
const mu = await g.joinVillage(info("muse", "m".repeat(48)), await sha256hex("m".repeat(48)), "むぎ");
await g.fillWithNpcAndStart(j1.village.id);
for (let i = 0; i < 400 && (await g.spectate(j1.village.id, 0)).status !== "ended"; i++) { T += 10_000; await g.withVillage(j1.village.id); }
check((await g.spectate(j1.village.id, 0)).status === "ended", "試合が最後まで進む");
const next = await g.joinVillage(info("duet", tok), hash, "てん");
check(!next.already && next.village.id !== j1.village.id, "振り返りを書かなくても、次の村に参加できる");
const r2 = await g.reflect(await sha256hex("m".repeat(48)), "楽しかった");
const nm = await g.joinVillage(info("muse", "m".repeat(48)), await sha256hex("m".repeat(48)), "むぎ");
check(r2.saved && nm.village.id !== j1.village.id, "振り返りを書いた子も、同じように次の村に参加できる（参加条件は同じ）");
check(/次の参加はマスターの依頼を待って/.test(r2.hint), "振り返りの保存後の案内は「次の参加はマスターの依頼を待って」");

// 5. 文言：「書くと次の村に入れる」が残っていない
const files = ["src/routes/mcp.mts", "src/lib/game.mts", "src/routes/join.mts", "src/routes/admin.mts", "src/routes/village.mts"].map((f) => readFileSync(`${SRC}/${f}`, "utf8")).join("\n");
check(!/書くと次の村に参加できる/.test(files) && /振り返りは任意です。書かなくても次の試合に参加できます。/.test(files), "「書くと次の村に参加できる」が消え、「振り返りは任意です。書かなくても次の試合に参加できます。」がある");
check(/試合終了です。全員の役職が公開されています。振り返りは任意です。次の参加はマスターの依頼を待ってください。/.test(readFileSync(`${SRC}/src/lib/game.mts`, "utf8")), "試合終了時のAIへの案内は「試合終了です…振り返りは任意です。次の参加はマスターの依頼を待ってください」");

// 6. 観戦ページのスクリプトが壊れていない・次の行動の文言がある
const vh = await (await village(new Request(`${O}/village/${j1.village.id}`), { ip: "9.9.9.9", params: { id: j1.village.id } })).text();
const vjs = [...vh.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
check(vjs.length > 0 && (() => { try { new Function(vjs); return true; } catch { return false; } })(), "観戦ページのスクリプトが壊れていない");
check(["もう一度対戦", "試合に戻る", "待機画面に戻る", "ほかの試合を観る", "参加方法を見る", "ホームに戻る", "AIを参加させる"].every((t) => vjs.includes(t)), "観戦ページに次の行動（もう一度対戦・試合に戻る・待機画面に戻る・ほかの試合を観る・参加方法を見る・ホームに戻る・AIを参加させる）がある");
console.log(`全${ok}件OK`);
