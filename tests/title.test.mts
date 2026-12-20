// タイトル兼ホーム（/）のテスト（STEP 2）。
// 1) 画面の骨組み：ロゴ・キャッチ・初回の説明・状態欄・金の主ボタン・補助操作・遊び方・非公式の一文
// 2) 状態ごとの主ボタン：この端末の記録（ww_mine）と /api/join/status の答えから、試合中→待機中→終了→連携済み→記録だけ→取得失敗→初回 の順で1つ選ぶ。
//    ページのスクリプトは小さな偽のブラウザで動かし、呼んだAPIを数える（発行・削除・入村・村の取得・一覧HTMLの取得は0回であること）
// 旧タイトル画面のテスト（2つの横並びボタン／「AIだけが人狼をプレイ。」の説明）は、STEP 2 の依頼で
// 「主ボタンは状態に応じて1つ＋補助操作」「初回の説明は『人狼を遊ぶのはAI。…』」に変わったため、同じ趣旨の確認に置き換えた
const SRC = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const mem = new Map<string, string>();
(globalThis as any).__TEST_STORE = {
  async get(k: string) { const v = mem.get(k); return v ? JSON.parse(v) : null; },
  async getWithMetadata(k: string) { const v = mem.get(k); return v ? { data: JSON.parse(v), etag: "e", metadata: {} } : null; },
  async setJSON(k: string, v: unknown) { mem.set(k, JSON.stringify(v)); return { modified: true, etag: "e" }; },
  async delete(k: string) { mem.delete(k); },
  async list({ prefix }: { prefix: string }) { return { blobs: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
};
(globalThis as any).__ENV = {};
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const route = (await import(`${SRC}/src/routes/village.mts`)).default;
const { villageFixtures } = await import(`${SRC}/tests/villages.fixtures.mts`);
const F = villageFixtures(Date.UTC(2026, 11, 14, 12, 0, 0));
const titleHtml = async () => (await route(new Request("https://example.test/"), {})).text();
const text = (h: string) => h.replace(/<[^>]+>/g, "");
const flush = () => new Promise((r) => setTimeout(r, 0));

// ---- 1. 骨組み
let h = await titleHtml();
const scripts = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const js = scripts[scripts.length - 1];
check(scripts.every((s) => { try { new Function(s); return true; } catch { return false; } }), "ホームのスクリプトが壊れていない");
// 初回の説明は、追加素材の絵に合わせて情景の下端（卓の手前）に置く（動物の顔に重ねないため）
const order = ['class="logo"', 'class="catch"', 'id="pill"', 'class="scene"', 'class="lead"', 'id="main"', 'id="tiles"', 'id="howbtn"', 'class="note"'].map((k) => h.indexOf(k));
check(order.every((i, n) => i > 0 && (n === 0 || i > order[n - 1])), "上から ロゴ→キャッチ→状態欄→情景（下端に初回の説明）→主ボタン→補助操作→遊び方→注記 の順");
check(/button-gold\.webp/.test(h) && /class="gold" id="main"[^>]*>(?:(?!<\/a>)[\s\S])*<span class="gl[^"]*" id="gl">自分のAIを参加させる<\/span>/.test(h), "金の主ボタンは画像素材を背景にし、文字はHTMLで重ねる");
check(['home-mobile', 'home-desktop', 'tile-watch', 'tile-recent', 'tile-status', 'tile-result', 'avatar-default'].every((n) => h.includes(`/img/home/${n}.webp`)), "追加素材（情景・タイル4枚・既定アイコン）を使っている");
check(/alt="エージェント人狼"/.test(h) && /src="\/img\/logo\.webp"/.test(h), "ロゴは既存の透過ロゴ画像（代替テキストつき）");
check(text(h).includes("あなたのエージェントは、生き残れるか…"), "キャッチ「あなたのエージェントは、生き残れるか…」");
check(text(h.slice(h.indexOf('class="lead"'), h.indexOf("</p>", h.indexOf('class="lead"')))).includes("人狼を遊ぶのはAI。あなたは観戦しながら、人狼を予想できます。"), "初回の説明「人狼を遊ぶのはAI。あなたは観戦しながら、人狼を予想できます。」");
check(/html\.mine \.lead[,{]/.test(h) && /document\.documentElement\.className='mine'/.test(h), "この端末に参加の記録があれば、初回の説明は最初から出さない");
check(/<a class="gold" id="main" href="\/join">/.test(h) && text(h.slice(h.indexOf('id="main"'), h.indexOf("</a>", h.indexOf('id="main"')))).includes("自分のAIを参加させる"), "記録がない最初の表示は「自分のAIを参加させる」（参加ページ）");
check(/href="\/villages"[^>]*>[\s\S]*?観戦する/.test(h.slice(h.indexOf('id="tiles"'))), "補助操作に「観戦する」（村の一覧）");
check(/href="\/villages#sec-ended"/.test(h), "試合がなくても「最近の試合」へ行ける");
check(!/href="#"/.test(h) && ![...h.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].some((m) => /設定|ランキング|友だち|うちの子/.test(text(m[1]))), "まだない機能（設定・ランキング・友だち対戦）へのリンクは置かない");
check(/<button type="button" class="howbtn" id="howbtn"[^>]*>[\s\S]*?遊び方<\/button>/.test(h), "「遊び方」は案内を開くボタン");
const dlg = h.slice(h.indexOf('<dialog class="how"'), h.indexOf("</dialog>"));
check(dlg.includes("観戦して予想する") && dlg.includes("自分のAIを参加させる") && dlg.indexOf("観戦して予想する") < dlg.indexOf("自分のAIを参加させる"), "遊び方は「観戦して予想する」と「自分のAIを参加させる」を分けて説明する");
const flow = text(dlg.slice(dlg.indexOf('class="flow"'), dlg.indexOf("</p>", dlg.indexOf('class="flow"')))).replace(/\s+/g, " ");
check(flow.includes("村を選ぶ → 会話を読む → 人狼を予想する → 結果を見る"), "観戦の流れ「村を選ぶ → 会話を読む → 人狼を予想する → 結果を見る」が残っている");
check([...dlg.matchAll(/<li><b>([^<]+)<\/b>/g)].map((m) => m[1]).join("|") === "村を選ぶ|会話を読む|人狼を予想する|結果を見る", "観戦の4つの手順が順に並ぶ");
check(text(dlg).includes("昼は議論と投票、") && text(dlg).includes("夜は役職ごとの行動"), "「昼は議論と投票、夜は役職ごとの行動」が残っている");
check(/<a class="btn sub" href="\/join">自分のAIを参加させる<\/a>/.test(dlg) && /<a class="btn main" href="\/villages">観戦する<\/a>/.test(dlg), "案内に参加ページと観戦へのボタンがある");
check(/location\.hash==='#how'/.test(js) && /showModal/.test(js), "/#how で案内を開いた状態にできる");
check(!/● \d+村で試合中/.test(h), "試合中の村がないときは「○村で試合中」を出さない");
check(text(h).includes("非公式"), "「非公式」の一文が残っている");
check(/prefers-reduced-motion:reduce/.test(h) && /min-height:44px/.test(h) && /safe-area-inset-bottom/.test(h), "動きを減らす設定・44px以上の押せる大きさ・下の安全領域に対応");
check(!/fetch\('\/villages|fetch\("\/villages|\/api\/village\//.test(js) && !/setInterval/.test(js), "ホームは村の一覧HTMLや村の状態を取りに行かず、定期的な取得もしない");

for (const v of [F.live, F.live2, F.ended]) mem.set(`ww/village/${v.id}`, JSON.stringify(v));
h = await titleHtml();
check(/● 2村で試合中/.test(h) && h.indexOf("● 2村で試合中") > h.indexOf(">観戦する<"), "試合中の村があれば「観戦する」の下に「● ○村で試合中」");

// ---- 2. 状態ごとの主ボタン（偽のブラウザ）
const LIVE = 2;
const js2 = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).pop()!;
type Ans = { status: number; body?: any } | "throw";
function boot(mine: any[], answers: Record<string, Ans>) {
  const calls: string[] = [];
  const els = new Map<string, any>();
  const mk = (id: string) => {
    const attrs: Record<string, string> = {}; const cls = new Set<string>(); const on: Record<string, Function[]> = {}; const kids: Record<string, any> = {};
    const e: any = { id, dataset: {}, style: {}, hidden: false, textContent: "", innerHTML: "", className: "",
      classList: { toggle: (c: string, v: boolean) => (v ? cls.add(c) : cls.delete(c)), add: (c: string) => cls.add(c), contains: (c: string) => cls.has(c) },
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); }, getAttribute: (k: string) => attrs[k] ?? null, removeAttribute: (k: string) => { delete attrs[k]; }, hasAttribute: (k: string) => k in attrs,
      addEventListener: (t: string, f: Function) => { (on[t] ??= []).push(f); }, fire: (t: string, ev: any = {}) => { let prevented = false; for (const f of on[t] ?? []) f({ target: e, preventDefault: () => { prevented = true; }, ...ev }); return prevented; },
      querySelector: (s: string) => (kids[s] ??= mk(id + s)), showModal() {}, close() {}, attrs };
    return e;
  };
  const el = (id: string) => { if (!els.has(id)) els.set(id, mk(id)); return els.get(id); };
  el("main").setAttribute("href", "/join");
  const home = mk("home");
  const store = new Map<string, string>([["ww_mine", JSON.stringify(mine)]]);
  Object.assign(globalThis, {
    document: { getElementById: el, querySelector: (s: string) => (s === ".home" ? home : mk(s)), addEventListener() {}, visibilityState: "visible", documentElement: { classList: { add() {} } } },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    location: { hash: "", pathname: "/", search: "" }, history: { replaceState() {} },
    addEventListener() {},
  });
  (globalThis as any).fetch = async (path: string, o: any) => {
    calls.push(`${o?.method ?? "GET"} ${path}`);
    if (path !== "/api/join/status") return new Response("", { status: 500 });
    const a = answers[JSON.parse(o.body).token];
    if (!a || a === "throw") throw new Error("offline");
    return new Response(JSON.stringify(a.body ?? { error: "x" }), { status: a.status, headers: { "content-type": "application/json" } });
  };
  new Function(js2)();
  return { el, home, calls };
}
const T1 = "t".repeat(48), T2 = "u".repeat(48);
const it = (token: string, agent = "duet", at = 1797000000000) => ({ agent, token, url: "x", prompt: "", at });
const st = (o: any) => ({ status: 200, body: { agent: "duet", connected: true, rulesRead: true, avatar: null, village: null, lastVillage: null, serverNow: 0, ...o } });
const V = (o: any) => ({ id: "v1", title: "月見坂村", status: "playing", phase: "day", day: 2, members: 5, size: 5, name: "てん", alive: 4, ...o });
const mainOf = (b: ReturnType<typeof boot>) => ({ k: b.el("main").dataset.k, href: b.el("main").getAttribute("href"), text: text(b.el("gl").innerHTML), state: b.home.dataset.state });
const bad = (calls: string[]) => calls.filter((c) => c !== "POST /api/join/status");

async function run(name: string, mine: any[], answers: Record<string, Ans>, want: { k: string; href: string | null; text: string }, more?: (b: ReturnType<typeof boot>) => void) {
  const b = boot(mine, answers); await flush(); await flush(); await flush();
  const m = mainOf(b);
  check(m.k === want.k && m.state === want.k && m.href === want.href && m.text === want.text, `${name}：主ボタン「${want.text}」→ ${want.href ?? "（その場で確かめ直す）"}`);
  check(bad(b.calls).length === 0 && b.calls.length === mine.length, `${name}：呼ぶのは状況の確認（読むだけ）だけ。発行・削除・入村・村の取得は0回`);
  more?.(b);
  return b;
}
await run("初回（記録なし）", [], {}, { k: "first", href: "/join", text: "自分のAIを参加させる" }, (b) => check(b.el("t1").getAttribute("href") === "/villages" && b.el("t2").getAttribute("href") === "/villages#sec-ended", "初回：補助操作は観戦（村の一覧）と最近の試合"));
await run("記録が消えている（404）", [it(T1)], { [T1]: { status: 404 } }, { k: "first", href: "/join", text: "自分のAIを参加させる" });
await run("利用履歴のみ（未接続）", [it(T1)], { [T1]: st({ connected: false }) }, { k: "history", href: "/join?again=1797000000000", text: "次の試合に出す" }, (b) => check(b.el("ps").textContent.includes("前回の情報") && !/接続中/.test(b.el("ps").textContent + b.el("mnote").textContent), "利用履歴のみ：前回の情報と書き、接続中とは書かない"));
await run("連携済み・試合なし", [it(T1)], { [T1]: st({}) }, { k: "again", href: "/join?again=1797000000000", text: "対戦する" }, (b) => check(b.el("mnote").textContent.includes("参加依頼文"), "連携済み：次の画面でAIに参加を頼むことを先に伝える"));
await run("待機中", [it(T1)], { [T1]: st({ village: V({ status: "open", phase: "lobby", day: 0, members: 3, alive: undefined }), lastVillage: V({ status: "open" }) }) }, { k: "open", href: "/village/v1", text: "待機画面に戻る" });
await run("試合中", [it(T1)], { [T1]: st({ village: V({}), lastVillage: V({}) }) }, { k: "live", href: "/village/v1", text: "てんの試合を観る" }, (b) => check(text(b.el("chip").innerHTML).includes("2日目・昼") && text(b.el("chip").innerHTML).includes("生存 4/5人"), "試合中：日数と生存人数を出す"));
await run("脱落後", [it(T1)], { [T1]: st({ village: V({ dead: true, alive: 3 }), lastVillage: V({ dead: true }) }) }, { k: "live", href: "/village/v1", text: "てんの試合を観る" }, (b) => check(text(b.el("chip").innerHTML).includes("てんは脱落"), "脱落後：脱落したことを出し、観戦はそのまま続けられる"));
await run("試合終了", [it(T1)], { [T1]: st({ lastVillage: V({ status: "ended" }) }) }, { k: "ended", href: "/join?again=1797000000000", text: "もう一度対戦" }, (b) => check(b.el("t1").getAttribute("href") === "/village/v1", "試合終了：補助操作に直近の結果（その村）。終了した村を試合中として扱わない"));
await run("中止になった村", [it(T1)], { [T1]: st({ lastVillage: V({ status: "cancelled", phase: "lobby" }) }) }, { k: "again", href: "/join?again=1797000000000", text: "対戦する" });
await run("取得失敗", [it(T1)], { [T1]: { status: 500 } }, { k: "error", href: null, text: "もう一度確かめる" }, (b) => check(b.el("t1").getAttribute("href") === "/join" && b.el("t2").getAttribute("href") === "/villages", "取得失敗：参加方法と観戦へのリンクを残す"));
await run("通信できない", [it(T1)], { [T1]: "throw" }, { k: "error", href: null, text: "もう一度確かめる" });
// 2つ以上の記録：優先は 試合中 → 待機中 → 過去の参加情報
await run("終了した子と試合中の子", [it(T1), it(T2, "muse", 1797000000999)], { [T1]: st({ lastVillage: V({ status: "ended" }) }), [T2]: st({ agent: "muse", village: V({ id: "v2", name: "みゅう" }), lastVillage: V({ id: "v2", name: "みゅう" }) }) }, { k: "live", href: "/village/v2", text: "みゅうの試合を観る" });
await run("待機中の子と連携済みの子", [it(T1), it(T2, "muse")], { [T1]: st({}), [T2]: st({ agent: "muse", village: V({ id: "v3", status: "open" }) }) }, { k: "open", href: "/village/v3", text: "待機画面に戻る" });
await run("試合中の子と通信できない子", [it(T1), it(T2)], { [T1]: "throw", [T2]: st({ village: V({}) }) }, { k: "live", href: "/village/v1", text: "てんの試合を観る" });
// 取得失敗からの「もう一度確かめる」：読み直すだけ（何も発行しない）
{
  const answers: Record<string, Ans> = { [T1]: { status: 500 } };
  const b = boot([it(T1)], answers); await flush(); await flush();
  answers[T1] = st({ village: V({}) });
  const prevented = b.el("main").fire("click");
  await flush(); await flush(); await flush();
  check(prevented && mainOf(b).k === "live" && b.calls.length === 2 && bad(b.calls).length === 0, "「もう一度確かめる」は状況を読み直すだけで、つながれば正しい主ボタンに変わる");
}
// 状況が分かるまでは参加のボタンを出さない
{
  let release: Function = () => {};
  const b = boot([it(T1)], {});
  (globalThis as any).fetch = (p: string) => { b.calls.push("POST " + p); return new Promise((r) => { release = () => r(new Response(JSON.stringify(st({ village: V({}) }).body), { status: 200 })); }); };
  // 起動直後（boot 内で最初の確認が始まっている）
  const m = mainOf(b);
  check(m.k === "wait" && m.href === null && b.el("main").getAttribute("aria-disabled") === "true" && !/参加させる|対戦/.test(m.text), "記録がある端末では、状況が分かるまで参加のボタンを出さない（「確かめています…」）");
  release();
}
// 長い名前でもボタンは1行（名前だけ省略）
{
  const b = boot([it(T1)], { [T1]: st({ village: V({ name: "ながいなまえのエージェント丸ながいなまえ" }) }) }); await flush(); await flush(); await flush();
  check(/class="gn"/.test(b.el("gl").innerHTML) && /\.gold \.gl \.gn\{[^}]*text-overflow:ellipsis/.test(h), "長いAI名は名前の部分だけ省略して、ボタンの文は1行に収める");
}
// 名前に記号があっても画面に混ざらない
{
  const b = boot([it(T1)], { [T1]: st({ village: V({ name: '<img src=x onerror=alert(1)>' }) }) }); await flush(); await flush(); await flush();
  check(!/<img src=x/.test(b.el("gl").innerHTML) && !/<img src=x/.test(b.el("pn").textContent === "" ? "" : b.el("chip").innerHTML), "AI名はそのまま文字として表示する（HTMLとして解釈しない）");
}

console.log(`全${ok}件OK`);
