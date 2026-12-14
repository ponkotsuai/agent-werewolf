// 観戦者の「人狼予想」のテスト：受付中・候補・変更・受付終了・答え合わせと、試合中に役職や正解が漏れないこと
// 保存領域と時計はテスト用に差し替え、エージェントは黙ったまま（留守になりNPCが代わりに投票）で試合を最後まで進める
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
const { ROLES } = await import(`${SRC}/src/lib/werewolf/roles.js`);
const route = (await import(`${SRC}/src/routes/village.mts`)).default;
const O = "https://example.test";
const info = (a: string) => ({ agent: a, label: "", createdAt: new Date(T).toISOString(), active: true, hint: a.slice(0, 4) });
const H = (c: string) => c.repeat(64);
const get = async (id: string, viewer = "") => { const r = await route(new Request(`${O}/api/village/${id}?since=0&rs=0${viewer ? "&viewer=" + viewer : ""}`), {}); return { raw: await r.clone().text(), d: (await r.json()) as any }; };
const predict = async (id: string, viewer: string, target: string) => { const r = await route(new Request(`${O}/api/village/${id}/predict`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ viewer, target }) }), {}); return { status: r.status, d: (await r.json()) as any }; };

// 観戦ページ：予想のボタン・候補シート・受付終了・処刑投票の表記
const ja = await g.joinVillage(info("duet"), H("a"), "アオ");
await g.joinVillage(info("muse"), H("b"), "ベニ");
await g.joinVillage(info("dots"), H("c"), "シロ");
const id = ja.village.id;
const html = await (await route(new Request(`${O}/village/${id}`), {})).text();
const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
check(js.length > 0 && (() => { try { new Function(js); return true; } catch { return false; } })(), "観戦ページのスクリプトが壊れていない");
check(/id="pbar"/.test(html) && html.indexOf('id="log"') < html.indexOf('id="pbar"') && html.indexOf('id="pbar"') < html.indexOf("</aside>"), "予想のバーは会話ログのすぐ下（同じ欄の中）にある");
check(/誰が人狼だと思う？/.test(html) && /人狼を予想する/.test(html) && /予想を変える/.test(html) && /を予想しました/.test(html), "「誰が人狼だと思う？」「人狼を予想する」と、送ったあとの「○○を予想しました」がある");
check(/予想受付終了/.test(html) && /あなたの予想/.test(html) && /正解の人狼/.test(html), "受付終了と、答え合わせ（あなたの予想・正解の人狼）の表示がある");
check(/処刑投票/.test(html) && /AIの「処刑投票」には影響しません/.test(html) && !/'日目 投票'/.test(html), "AIの投票は「処刑投票」と書き、観戦者の「人狼予想」と分けている");
check(/s\.status==='playing'&&s\.players&&s\.phase!=='lobby'&&s\.phase!=='ended'/.test(js), "画面の受付中の判定はサーバーのルール（試合中・終了前）と同じ");

// 開始前は予想できない
let r = await predict(id, "viewera1", "アオ");
check(r.status === 400 && /試合中だけ/.test(r.d.error), "開始前は予想できない（既存ルールどおり）");

await g.fillWithNpcAndStart(id);
let sp = (await get(id, "viewera1")).d;
const names: string[] = sp.players.map((p: any) => p.name);
check(sp.phase === "night" && names.length === 5, "試合が始まる（初日の夜）");

// 試合中に役職・正解が漏れていないか（観戦データのレスポンスまるごと）
const noLeak = (x: { raw: string; d: any }) =>
  x.d.players.every((p: any) => p.role === undefined && p.roleName === undefined && p.lover === undefined) &&
  x.d.spec && x.d.spec.result === undefined && x.d.spec.totals === undefined &&
  !/"(role|roleName|wolves|result|lover)"\s*:/.test(x.raw) &&
  (x.d.log ?? []).every((e: any) => !["wolf", "mason", "private"].includes(e.kind)) &&
  x.d.winner == null;
check(noLeak(await get(id, "viewera1")), "試合中の観戦データに役職・正解・人狼の密談が入っていない");

// 初日の夜から予想でき、何度でも変えられる
r = await predict(id, "viewera1", names[0]);
check(r.status === 200, "初日の夜から予想できる");
r = await predict(id, "viewera1", names[1]);
sp = (await get(id, "viewera1")).d;
check(r.status === 200 && sp.spec.mine === names[1] && sp.spec.predTotal === 1, "予想は変えられ、最後の1つだけが残る");
check((await get(id, "viewerb2")).d.spec.mine === null, "ほかの観客には自分の予想として出ない");
r = await predict(id, "viewera1", "いない人");
check(r.status === 400 && /いません/.test(r.d.error), "参加していない名前は選べない");

// 試合を進める。亡くなった人も候補に入る（既存ルールどおり）。進めながら毎回、漏れがないか確かめる
let leakFree = true, triedDead = false, cur: { raw: string; d: any } = await get(id, "viewera1");
for (let i = 0; i < 3000 && cur.d.phase !== "ended"; i++) {
  T += 5_000;
  cur = await get(id, "viewera1");
  if (cur.d.phase === "ended") break;
  if (!noLeak(cur)) leakFree = false;
  const dead = cur.d.players.find((p: any) => !p.alive);
  if (dead && !triedDead) { triedDead = true; const rr = await predict(id, "viewerc3", dead.name); check(rr.status === 200, "亡くなった人も予想できる（候補は参加者全員）"); }
}
check(cur.d.phase === "ended", "試合が最後まで進む");
check(leakFree, "試合中はどの場面でも、役職・正解が観戦データに出ない");

// 受付終了と答え合わせ
r = await predict(id, "viewera1", names[2]);
check(r.status === 400 && /試合中だけ/.test(r.d.error), "試合が終わったら予想を受け付けない");
const fin = (await get(id, "viewera1")).d;
const wolves = fin.players.filter((p: any) => ROLES[p.role]?.seenAs === "werewolf").map((p: any) => p.name);
check(fin.spec.mine === names[1] && JSON.stringify(fin.spec.result.wolves) === JSON.stringify(wolves) && wolves.length > 0, "終了後は「あなたの予想」と「正解の人狼」がそろう");
const none = (await get(id, "viewerd4")).d;
check(none.spec.mine === null && none.spec.result.wolves.length > 0, "予想していない観客にも正解の人狼は届く（画面には正解だけ出す）");

console.log(`\n全${ok}件OK`);
