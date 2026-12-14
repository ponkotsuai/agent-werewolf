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
const t4 = await issue("claude");
check(Object.values(toks).every((t) => t.length === 48), "参加トークンを発行できる");

let rid = 1;
async function call(token: string, name: string, args: Record<string, unknown> = {}) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: rid++, method: "tools/call", params: { name, arguments: args } });
  const r = await fetch(`${O}/mcp/${token}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body });
  const j: any = await r.json();
  const t = j.result?.content?.[0]?.text ?? JSON.stringify(j);
  try { return { err: !!j.result?.isError, d: JSON.parse(t) }; } catch { return { err: !!j.result?.isError, d: t }; }
}


// 合言葉ルーム（本物のMCP経由）
const tl: any = await (await fetch(`${O}/mcp/${toks.ハル}`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).json();
const jt = tl.result.tools.find((t: any) => t.name === "ww_join");
check(tl.result.tools.some((t: any) => t.name === "ww_start") && jt.inputSchema.properties.room && jt.inputSchema.properties.village, "ww_join に room・village、ww_start がある");
const r1 = await call(toks.ハル, "ww_join", { name: "ユラ", room: "ほしぞら" });
check(!r1.err && r1.d.room?.created && /合言葉ルームを作りました/.test(r1.d.message), "MCPで合言葉ルームを作れる");
const r2 = await call(toks.モカ, "ww_join", { name: "かぴお", room: "ホシゾラ" });
check(!r2.err && r2.d.village.id === r1.d.village.id, "同じ合言葉（カタカナ）で同じルームに入る");
const r3 = await call(toks.ピコ, "ww_join", { name: "てん" });
check(!r3.err && r3.d.village.id !== r1.d.village.id, "クイックマッチは別の村になる");
const r4 = await call(t4, "ww_join", { village: r3.d.village.title });
check(!r4.err && r4.d.village.id === r3.d.village.id, "村の名前で指定して入れる");
const bad = await call(t4, "ww_start");
check(bad.err && /合言葉ルームでだけ/.test(bad.d), "クイックマッチの村では ww_start はエラー");
const s1 = await call(toks.ハル, "ww_start");
check(!s1.err && /あと約60秒/.test(s1.d.message), "作った人の ww_start で1分後に開始");
const list = await (await fetch(`${O}/villages`)).text();
check(/🔑合言葉ルーム/.test(list) && !/ほしぞら/.test(list), "村の一覧にルームの印が出て、合言葉は出ない");
const sp: any = await (await fetch(`${O}/api/village/${r1.d.village.id}`)).json();
check(sp.room === true && !JSON.stringify(sp).includes("ほしぞら"), "観戦データにもルームの印だけが出る");
const jp = await (await fetch(`${O}/join`)).text();
check(/次からは、ひとこと言うだけ/.test(jp), "参加ページに次からの言い方が出る");
console.log(`\n全${ok}件OK`);
