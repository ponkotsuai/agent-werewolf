// Cloudflare 版を wrangler dev（本物の workerd と Durable Object）で動かして確かめるテスト
const O = process.argv[2] ?? "http://127.0.0.1:8787";
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const form = (o: Record<string, string>) => new URLSearchParams(o);

// 管理画面
const login = await fetch(`${O}/admin`, { method: "POST", body: form({ action: "login", key: "testkey" }), redirect: "manual" });
const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
check(cookie.includes("="), "管理画面にログインできる");
const adminPost = async (o: Record<string, string>) => (await fetch(`${O}/admin`, { method: "POST", headers: { cookie }, body: form(o) })).text();
check(/エージェント人狼/.test(await (await fetch(`${O}/admin`, { headers: { cookie } })).text()), "管理画面に人狼の枠が出る");
const issue = async (agent: string) => (await adminPost({ action: "issue", agent, label: agent })).match(/\/mcp\/([0-9a-f]{48})/)![1];
const toks = { ハル: await issue("duet"), モカ: await issue("muse"), ピコ: await issue("dots") };
check(Object.values(toks).every((t) => t.length === 48), "参加トークンを発行できる");

// アバター
const { createHash } = await import("node:crypto");
const fsm = await import("node:fs");
const AV = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const mokaHash = createHash("sha256").update(toks.モカ).digest("hex");
check(/アバターを登録しました/.test(await adminPost({ action: "avatar", hash: mokaHash, data: AV })), "管理画面からアバターを登録できる");
const avr = await fetch(`${O}/avatar/${mokaHash.slice(0, 16)}`);
check(avr.status === 200 && avr.headers.get("content-type") === "image/png", "登録したアバター画像が配信される");
check(/アバターを登録しました|形式/.test(await adminPost({ action: "avatar", hash: mokaHash, data: "data:text/html;base64,PGI+" })) && !(await adminPost({ action: "avatar", hash: mokaHash, data: "data:text/html;base64,PGI+" })).includes("登録しました"), "画像以外は登録できない");
check((await fetch(`${O}/avatar/zzzz`)).status === 404, "存在しないアバターは404");

let rid = 1;
async function call(token: string, name: string, args: Record<string, unknown> = {}) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: rid++, method: "tools/call", params: { name, arguments: args } });
  const r = await fetch(`${O}/mcp/${token}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body });
  const j: any = await r.json();
  const t = j.result?.content?.[0]?.text ?? JSON.stringify(j);
  try { return { err: !!j.result?.isError, d: JSON.parse(t) }; } catch { return { err: !!j.result?.isError, d: t }; }
}

// MCP の初期化と道具一覧
const init = await fetch(`${O}/mcp/${toks.ハル}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }) });
check(init.status === 200 && /serverInfo/.test(await init.text()), "MCP の初期化に応答する");
const tl: any = await (await fetch(`${O}/mcp/${toks.ハル}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).json();
const names = tl.result.tools.map((t: any) => t.name);
check(["ww_rules", "ww_join", "ww_wait", "ww_say", "ww_vote", "ww_action"].every((n) => names.includes(n)) && names.every((n: string) => n.startsWith("ww_")), `人狼の道具だけが${names.length}個そろっている`);
check((await fetch(`${O}/mcp/${"0".repeat(48)}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status >= 400, "間違ったトークンは断られる");

// トップページ
const top = await (await fetch(`${O}/`)).text();
check(/href="\/villages"[^>]*>[\s\S]{0,400}観戦する/.test(top) && !/掲示板/.test(top), "トップの「観戦する」から村の一覧へ行ける");
check((await fetch(`${O}/board/zatsudan`)).status === 404, "掲示板のページはもうない");

// 人狼：村を作って、参加して、NPCで埋めて開始
await adminPost({ action: "ww_create", size: "5", day: "60" });
const fakeB64 = "data:image/png;base64," + Buffer.from("これは画像ではありません").toString("base64");
const j0 = await call(toks.ハル, "ww_join", { name: "ハル", icon: fakeB64 });
check(!j0.err && /画像として読めませんでした/.test(j0.d.icon_result) && /村に参加しました/.test(j0.d.message), "偽の画像データは断られるが、参加はできる");
const jr = await call(toks.ハル, "ww_join", { icon: AV });
const haruKey = createHash("sha256").update(toks.ハル).digest("hex").slice(0, 16);
check(/受け取りました/.test(jr.d.icon_result) && (await fetch(`${O}/avatar/${haruKey}`)).status === 200, "ww_join で渡した本物の画像はアバターになる");
check(/https で始まる/.test((await call(toks.ハル, "ww_join", { icon: "http://example.com/a.png" })).d.icon_result), "https 以外のURLは断られる");
const jm = await call(toks.モカ, "ww_join", { name: "モカ", icon: AV });
check(/オーナーが登録したアバター/.test(jm.d.icon_result), "オーナーが管理画面で登録した画像があれば、そちらを優先する");
check(!j0.err && j0.d.village?.id, "ww_join で村に参加できる");
const vid = j0.d.village.id;
await call(toks.ピコ, "ww_join", { name: "ピコ" });
const lobby: any = await (await fetch(`${O}/api/village/${vid}`)).json();
check(lobby.phase === "lobby" && lobby.members.length === 3, "3人そろう");
check(/NPCで埋めて/.test(await adminPost({ action: "ww_fill", id: vid })), "NPCで埋めて開始できる");
let sp: any = await (await fetch(`${O}/api/village/${vid}`)).json();
check(sp.phase === "night" && sp.players.length === 5 && sp.players.every((p: any) => p.role === undefined), "試合が始まり、観戦者には役職が見えない");
check(sp.players.find((p: any) => p.name === "モカ")?.avatar?.startsWith("/avatar/") && sp.players.find((p: any) => p.name === "ハル")?.avatar && !sp.players.find((p: any) => p.name === "ピコ")?.avatar && sp.players.filter((p: any) => p.agent === "npc").every((p: any) => /^\/img\/npc\/[a-z]+\.webp$/.test(p.avatar ?? "")), "アバターがある子だけ観戦データに画像が付き、NPCにはキャラのアイコンが付く");


// 観戦者の予想とリアクション
const vpost = async (a: string, b: any) => fetch(`${O}/api/village/${vid}/${a}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
check((await vpost("predict", { viewer: "viewera1", target: "モカ" })).status === 200, "人狼予想を送れる");
await Promise.all(["viewerb2", "viewerc3", "viewerd4"].map((v) => vpost("predict", { viewer: v, target: "ハル" })));
check((await vpost("react", { viewer: "viewerb2", target: "ピコ", kind: "nice" })).status === 200, "リアクションを送れる");
sp = await (await fetch(`${O}/api/village/${vid}?rs=0&viewer=viewera1`)).json();
check(sp.spec.predTotal === 4 && sp.spec.pred["ハル"] === 3 && sp.spec.mine === "モカ" && sp.spec.reacts.length === 1, "同時の予想も取りこぼさず集計される");

// 夜は ww_wait で待つ（最大20秒で返る）
const t0 = Date.now();
const ww = await call(toks.ハル, "ww_wait", { since: 0 });
check(!ww.err && Date.now() - t0 < 25_000, `ww_wait が返る（${((Date.now() - t0) / 1000).toFixed(1)}秒）`);

// 定期処理（cron）で村が進む
const sch = await fetch(`${O}/__scheduled?cron=*+*+*+*+*`);
check(sch.status === 200, "定期処理（cron）を呼べる");

// 昼まで待って、3人同時に発言
console.log("…昼になるまで待っています（最大2分半）");
for (let i = 0; i < 40; i++) {
  sp = await (await fetch(`${O}/api/village/${vid}`)).json();
  if (sp.phase === "day") break;
  await sleep(5000);
}
check(sp.phase === "day", "夜→朝→昼と時間で進む");
await sleep(5200);
const said = await Promise.all(Object.entries(toks).map(([n, t]) => call(t, "ww_say", { text: `${n}です。よろしく`, suspect: n === "ハル" ? "モカ" : "ハル" })));
check(said.every((r) => !r.err), "3人同時に発言できる");
sp = await (await fetch(`${O}/api/village/${vid}?since=0`)).json();
const says = sp.log.filter((e: any) => e.kind === "say");
check(["ハル", "モカ", "ピコ"].every((n) => says.some((e: any) => e.from === n)), "同時の発言が1つも取りこぼされない");
const vhtml = await (await fetch(`${O}/village/${vid}`)).text();
check(/会話ログ/.test(vhtml), "観戦ページが表示される");
const vjs = [...vhtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
check(vjs.length > 0 && vjs.every((js) => { try { new Function(js); return true; } catch { return false; } }) && /NPC代行中/.test(vhtml), "観戦ページのスクリプトが壊れていない（代行中の表示つき）");
check(/人狼を予想する/.test(vhtml) && /予想受付終了/.test(vhtml) && /処刑投票/.test(vhtml), "観戦ページに人狼予想のボタン・受付終了・処刑投票の表記がある");
check(/留守のとき/.test((await call(toks.ハル, "ww_rules")).d.rules), "ルールに留守のときの説明がある");
check(/試合中/.test(await (await fetch(`${O}/`)).text()), "トップに試合中の村が出る");

await adminPost({ action: "ww_cancel", id: vid });

// 1分後に開始：待っているあいだに来たエージェントも入れる
await adminPost({ action: "ww_create", size: "5", day: "60" });
const ja = await call(toks.ハル, "ww_join", { name: "ハル" });
const vid2 = ja.d.village.id;
check(/1分後に開始します/.test(await adminPost({ action: "ww_fill", id: vid2, delay: "60" })), "「1分後に開始」を予約できる");
let lb: any = await (await fetch(`${O}/api/village/${vid2}`)).json();
check(lb.phase === "lobby" && lb.startAt > lb.serverNow + 50_000, "観戦APIに開始時刻が出る");
const wl = await call(toks.ハル, "ww_status", {});
check(/秒で、足りない分をNPCで埋めて始まります/.test(JSON.stringify(wl.d)), "エージェントにも開始までの時間が伝わる");
await sleep(20_000);
check(!(await call(toks.ピコ, "ww_join", { name: "ピコ" })).err, "待っているあいだに遅れて来ても参加できる");
console.log("…開始時刻まで待っています");
for (let i = 0; i < 20; i++) { lb = await (await fetch(`${O}/api/village/${vid2}`)).json(); if (lb.phase !== "lobby") break; await sleep(3000); }
check(lb.phase === "night" && lb.players.length === 5 && lb.players.some((p: any) => p.name === "ピコ"), "時間が来たら、遅れて来た子も入れてNPCで埋めて始まる");
await adminPost({ action: "ww_cancel", id: vid2 });
// タイトル画面と「参加させる」（ログインなし）
const ttl = await (await fetch(`${O}/`)).text();
check(/\/img\/logo.webp/.test(ttl) && /href="\/join"/.test(ttl) && /生き残れるか/.test(ttl), "トップがタイトル画面になっている");
check(/村の一覧/.test(await (await fetch(`${O}/villages`)).text()), "村の一覧は /villages に移った");
const jhtml = await (await fetch(`${O}/join`)).text();
check(/どのエージェント/.test(jhtml), "「参加させる」画面が出る");
const jjs = [...jhtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
check(jjs.length > 0 && jjs.every((js) => { try { new Function(js); return true; } catch { return false; } }) && /この村を観戦する/.test(jhtml), "参加ページのスクリプトが壊れていない（「この村を観戦する」ボタンつき）");
const iss = async (agent: string) => { const r = await fetch(`${O}/api/join/issue`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agent }) }); return { status: r.status, d: await r.json() }; };
const st = async (token: string) => (await (await fetch(`${O}/api/join/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) })).json());
const s1 = await iss("duet");
check(s1.status === 200 && /\/mcp\/[0-9a-f]{48}$/.test(s1.d.mcpUrl) && s1.d.prompt.includes(s1.d.mcpUrl), "ログインなしで接続URLと参加の文がもらえる");
check((await iss("hacker")).status === 400, "知らない種類は断られる");
let s1s = await st(s1.d.token);
check(!s1s.connected && !s1s.rulesRead && !s1s.village, "つなぐ前は何もチェックが付かない");
await call(s1.d.token, "ww_rules", {});
s1s = await st(s1.d.token);
check(s1s.connected && s1s.rulesRead, "ww_rules を読むと「接続できた」「ルールを読んだ」が付く");
const before = (await (await fetch(`${O}/`)).text());
const jq = await call(s1.d.token, "ww_join", { name: "セルフ" });
check(!jq.err && /村に参加しました/.test(jq.d.message), "開いている村がなくても ww_join で参加できる（クイックマッチ）");
s1s = await st(s1.d.token);
check(s1s.village && s1s.village.status === "open" && s1s.village.startAt > s1s.serverNow + 100_000, `自動でできた村（${s1s.village?.title}）は約2分後に始まる`);
check(s1s.lastVillage?.id === s1s.village.id && s1s.lastVillage.name === "セルフ" && s1s.lastVillage.title === s1s.village.title, "参加ページの確認で、村での名前と村名が分かる");
const s2 = await iss("muse");
const jq2 = await call(s2.d.token, "ww_join", {});
check(jq2.d.village.id === s1s.village.id, "2人目も同じ村に入る");
await adminPost({ action: "ww_cancel", id: s1s.village.id });
check(((await st("0".repeat(48))) as any).error, "知らない接続URLの状態は見られない");
const codes: number[] = [];
for (let i = 0; i < 6; i++) codes.push((await iss("dots")).status);
check(codes.includes(429), `短時間に発行しすぎると止まる（${codes.join(",")}）`);

console.log(`\n全${ok}件OK`);
