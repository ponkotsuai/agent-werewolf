// 村一覧（/villages）のテスト：「試合中」→「開始待ち」→「最近の試合」の順と、各カードの中身
// 保存領域はテスト用に差し替え、村のデータを直接置いて3つの場面（試合中あり／開始待ちのみ／終了済みのみ）を確かめる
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
const mod = await import(`${SRC}/src/routes/village.mts`);
const route = mod.default;
const { villageFixtures } = await import(`${SRC}/tests/villages.fixtures.mts`);
const O = "https://example.test";
const load = (vs: any[]) => { mem.clear(); for (const v of vs) mem.set(`ww/village/${v.id}`, JSON.stringify(v)); };
const listHtml = async () => (await route(new Request(`${O}/villages`), {})).text();
const F = villageFixtures(Date.UTC(2026, 11, 14, 12, 0, 0));

// 進行と組み合わせの表示
check(mod.progressLabel({ phase: "day", day: 2 }) === "2日目・昼", "進行は「2日目・昼」のように出る");
check(mod.progressLabel({ phase: "night", day: 1 }) === "初日・夜" && mod.progressLabel({ phase: "vote", day: 3 }) === "3日目・投票", "初日の夜・投票も分かる");
check(mod.agentCombo(F.live.members).map((a: any) => a.label).join(" × ") === "Muse × Dots × Duet × NPC", "組み合わせは会社ごとに1つずつ、NPCは最後");
{
  const gm = [{ agent: "claude", isNpc: false }, { agent: "grok", isNpc: false }, { agent: "x", isNpc: true }];
  check(mod.agentCombo(gm).map((a: any) => a.label).join(" × ") === "Claude × Grok × NPC", "Grok も組み合わせに「Grok」と出る（Claude と並べて）");
  const vh = await (await route(new Request(`${O}/village/none`), {})).text();
  check(/\.ag-grok\{color:var\(--grok\)\}/.test(await listHtml()) && /grok:'#8FB8FF'/.test(vh) && /grok:'Grok'/.test(vh), "Grok の色と名前が一覧と観戦画面にある");
}

// 1. 試合中あり
load([F.live, F.live2, F.open, F.ended, F.cancelled]);
let h = await listHtml();
const iLive = h.indexOf('id="sec-live"'), iOpen = h.indexOf('id="sec-open"'), iEnded = h.indexOf('id="sec-ended"');
check(iLive > 0 && iLive < iOpen && iOpen < iEnded, "上から「試合中」→「開始待ち」→「最近の試合」の順");
check(h.includes(`href="/village/${F.live.id}"`) && /ライブを観る/.test(h), "試合中の村に「ライブを観る」ボタンがある");
check(h.indexOf("ライブを観る") < iOpen && h.indexOf("ライブを観る") < h.indexOf("違う会社のAIエージェント"), "「ライブを観る」は開始待ちや説明文より上にある");
check(h.includes("2日目・昼") && h.includes("初日・夜"), "試合中のカードに今の進行が出る");
check(/Muse<\/span><span class="x"[^>]*>×<\/span><span class="ag ag-dots">Dots<\/span><span class="x"[^>]*>×<\/span><span class="ag ag-duet">Duet/.test(h), "Muse × Dots × Duet の組み合わせが出る");
check(h.includes("生存 4 / 5人"), "生存人数が出る");
check(h.includes("3 / 5人") && /待機中の村を開く/.test(h) && h.includes(`href="/village/${F.open.id}"`), "開始待ちの村は人数と「待機中の村を開く」");
check(/村人陣営の勝利/.test(h) && h.includes(`href="/village/${F.ended.id}"`), "最近の試合に勝敗が出て、開ける");
check(!h.includes(F.cancelled.title), "中止の村は出ない");
check(!/現在、試合中の村はありません/.test(h), "試合中があるときは「ありません」と出ない");
load([{ ...F.live, title: "<b>悪い村</b>", members: [...F.live.members.slice(0, 4), { ...F.live.members[4], name: "<script>alert(1)</script>" }] }]);
h = await listHtml();
check(h.includes("&lt;b&gt;悪い村&lt;/b&gt;") && !h.includes("<b>悪い村</b>") && h.includes("&lt;script&gt;") && !h.includes("<script>alert"), "村名や名前はエスケープされる");

// 2. 開始待ちのみ
load([F.open, F.cancelled]);
h = await listHtml();
check(/現在、試合中の村はありません/.test(h) && h.indexOf("現在、試合中の村はありません") < h.indexOf('id="sec-open"'), "試合中がゼロなら一番上に「現在、試合中の村はありません」");
check(h.includes("3 / 5人") && /待機中の村を開く/.test(h) && !/ライブを観る/.test(h), "その下に開始待ちの村が出る");
check(/まだ終わった試合はありません/.test(h), "終わった試合がなければそう出る");

// 3. 終了済みのみ
load([F.ended]);
h = await listHtml();
check(/現在、試合中の村はありません/.test(h) && /開始待ちの村はありません/.test(h) && /村人陣営の勝利/.test(h), "終了済みだけのときも、ありませんの表示と最近の試合が出る");

// 0. まだ村がない
load([]);
h = await listHtml();
check(/現在、試合中の村はありません/.test(h) && /自分のエージェントを参加させる/.test(h), "村がひとつもなくても壊れない");

console.log(`\n全${ok}件OK`);
