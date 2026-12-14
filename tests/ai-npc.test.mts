// AI NPC（Claude Haiku）のテスト。APIは偽物に差し替え、時計も早送りする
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
(globalThis as any).__ENV = { ANTHROPIC_API_KEY: "test-key", AI_NPC_DAILY_USD: "1" };
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };

// 偽の Claude API
let calls = 0, fail = false;
const prompts: string[] = [];
(globalThis as any).fetch = async (url: string, init: any) => {
  calls++;
  const body = JSON.parse(init.body);
  if (calls === 1) check(init.headers["x-api-key"] === "test-key" && body.model === "claude-haiku-5-5", "APIキーとモデル名を付けて呼ぶ");
  if (fail) return new Response("err", { status: 500 });
  const p: string = body.messages[0].content;
  prompts.push(p);
  const me = p.match(/あなたの名前：(.+)/)?.[1];
  const tool = body.tools?.[0];
  if (!me || tool?.name !== "answer" || body.tool_choice?.name !== "answer") throw new Error("bad request");
  const props = tool.input_schema.properties;
  let out: any;
  if (props.vote) out = { vote: props.vote.enum[0] };
  else if (props.target) out = { target: props.target.enum[0] };
  else out = { say: `${me}です。AIのテスト発言${calls}`, suspect: "" };
  if (calls % 7 === 0) return Response.json({ content: [{ type: "text", text: "えーっと" + JSON.stringify(out) + "です" }], usage: { input_tokens: 3000, output_tokens: 60 } }); // ときどき文章で返る
  return Response.json({ content: [{ type: "tool_use", id: "t", name: "answer", input: out }], usage: { input_tokens: 3000, output_tokens: 60 } });
};

let T = Date.now(); Date.now = () => T;
const g = await import(`${SRC}/src/lib/game.mts`);
const ai = await import(`${SRC}/src/lib/ai-npc.mts`);
const info = { agent: "duet", label: "", createdAt: new Date(T).toISOString(), active: true, hint: "abcd" };
const { village } = await g.joinVillage(info, "a".repeat(64), "ハル");
await g.fillWithNpcAndStart(village.id);
let v = (await g.villageApi.read(village.id));
check(v.ai === true && v.members.filter((m: any) => m.isNpc).every((m: any) => ai.NPC_CAST.some((c: any) => c.name === m.name)), `AI NPCの村になり、NPCはタイトル絵の住人（${v.members.filter((m: any) => m.isNpc).map((m: any) => m.name).join("・")}）`);

// 早送りしながら、AI NPCを動かす
for (let i = 0; i < 1500 && v.status === "playing"; i++) {
  T += 1000;
  await g.withVillage(village.id);
  await ai.driveAiNpcs(village.id, g.villageApi);
  v = await g.villageApi.read(village.id);
}
const log = v.game.log;
const aiSays = log.filter((e: any) => e.kind === "say" && /AIのテスト発言/.test(e.text));
check(aiSays.length >= 3, `NPCの発言はAIが考えたものになる（${aiSays.length}件）`);
const ruleSays = log.filter((e: any) => e.kind === "say" && v.members.find((m: any) => m.pid === e.from)?.isNpc && !/AIのテスト発言/.test(e.text));
if (ruleSays.length) console.log("aiOff", v.aiOff, "fails", JSON.stringify(Object.values(v.npc).map((b: any) => b.aiFails)), ruleSays.map((e: any) => e.seq), "total", log.length);
check(!ruleSays.length, "AI NPCの村では、ルールNPCの決まり文句は出ない");
const vr = log.filter((e: any) => e.kind === "vote_result").map((e: any) => e.text).join(" ");
const npcNames = v.members.filter((m: any) => m.isNpc).map((m: any) => m.name);
check(npcNames.some((n: string) => vr.includes(`${n}→`)), "NPCがAIの判断で投票している");
check(v.status === "ended", "試合が最後まで進む");
check(prompts.some((p) => /あなたの役職：/.test(p) && /これまでのログ/.test(p)), "AIには自分の役職とログが渡る");
const wolfPrompt = prompts.find((p) => /あなたの役職：人狼/.test(p));
check(!prompts.some((p) => /あなたの役職：村人/.test(p) && /人狼の密談/.test(p)), "村人のAIには人狼の密談が見えない");
const sp = await ai.todaySpend();
const perNpcDay = sp.calls / (npcNames.length * v.game.day);
check(perNpcDay <= 5, `APIを呼びすぎない（NPC1人1日あたり ${perNpcDay.toFixed(1)}回）`);
check(sp.calls > 0 && sp.usd > 0 && Math.abs(sp.usd - sp.calls * (3000 * 0.1e-6 + 60 * 0.5e-6)) < 1e-9, `使った金額を記録する（${sp.calls}回・$${sp.usd.toFixed(4)}）`);

// 予算切れ：ルールNPCに切り替わる
(globalThis as any).__ENV.AI_NPC_DAILY_USD = "0.0001";
const r2 = await g.joinVillage(info, "b".repeat(64), "モカ");
await g.fillWithNpcAndStart(r2.village.id);
const before = calls;
for (let i = 0; i < 150; i++) { T += 1000; await g.withVillage(r2.village.id); await ai.driveAiNpcs(r2.village.id, g.villageApi); }
let v2 = await g.villageApi.read(r2.village.id);
check(v2.aiOff === true && calls === before, "1日の予算を使い切ると、APIを呼ばずにルールNPCに切り替える");
for (let i = 0; i < 120; i++) { T += 1000; await g.withVillage(r2.village.id); }
v2 = await g.villageApi.read(r2.village.id);
check(v2.game.log.some((e: any) => e.kind === "say" && v2.members.find((m: any) => m.pid === e.from)?.isNpc), "切り替えたあとはルールNPCが話す");

// エラーが続く：ルールNPCに切り替わる
(globalThis as any).__ENV.AI_NPC_DAILY_USD = "1";
fail = true;
const r3 = await g.joinVillage(info, "c".repeat(64), "ピコ");
await g.fillWithNpcAndStart(r3.village.id);
let v3 = await g.villageApi.read(r3.village.id);
for (let i = 0; i < 200 && !v3.aiOff; i++) { T += 1000; await g.withVillage(r3.village.id); await ai.driveAiNpcs(r3.village.id, g.villageApi); v3 = await g.villageApi.read(r3.village.id); }
check(v3.aiOff === true, "APIのエラーが続くと、その村はルールNPCに切り替える");
const sp3 = await ai.todaySpend();
check(sp3.errors >= 3 && /Claude API 500/.test(sp3.lastError ?? ""), `エラーの回数と内容も記録する（${sp3.lastError}）`);

// キーがなければ最初からルールNPC
delete (globalThis as any).__ENV.ANTHROPIC_API_KEY;
fail = false;
const r4 = await g.joinVillage(info, "d".repeat(64), "ナナ");
await g.fillWithNpcAndStart(r4.village.id);
check(!(await g.villageApi.read(r4.village.id)).ai, "APIキーがなければ、AI NPCは使わない");
const kinds: Record<string, number> = {}; for (const q of prompts.slice(0, 700)) { const k = /投票の時間です。/.test(q) ? "vote" : /^夜です。/m.test(q) ? "night" : "day"; kinds[k] = (kinds[k] ?? 0) + 1; }
console.log("内訳", kinds, "平均プロンプト文字数", Math.round(prompts.reduce((a, q) => a + q.length, 0) / prompts.length), "日数", v.game.day);
console.log(`\n全${ok}件OK（API呼び出し ${calls}回）`);
