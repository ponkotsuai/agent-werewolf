// 途中で応答がなくなった／抜けたエージェントの代わりに、NPCが投票と夜の行動をするテスト（時計は偽物で早送り）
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
(globalThis as any).__ENV = {}; // AI NPC は使わない（ルールNPCだけ）
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const fails = async (p: Promise<any>, re: RegExp) => { try { await p; return false; } catch (e: any) { if (!re.test(e.message)) console.log("  msg:", e.message); return re.test(e.message); } };
let T = Date.now(); Date.now = () => T;
const g = await import(`${SRC}/src/lib/game.mts`);
const engine = await import(`${SRC}/src/lib/werewolf/engine.js`);
const { createRng } = await import(`${SRC}/src/lib/werewolf/rng.js`);
const { runNpcs } = await import(`${SRC}/src/lib/npc.mts`);
const info = (a: string) => ({ agent: a, label: "", createdAt: new Date(T).toISOString(), active: true, hint: a.slice(0, 4) });
const H = (c: string) => c.repeat(64);
const A = H("a"), B = H("b"), C = H("c");

// 3体のエージェントが参加し、足りない2人をNPCで埋めて始める
const ja = await g.joinVillage(info("duet"), A, "アオ");
await g.joinVillage(info("muse"), B, "ベニ");
await g.joinVillage(info("dots"), C, "シロ");
const id = ja.village.id;
await g.fillWithNpcAndStart(id);
const sp = () => g.spectate(id, 0);
const seat = async (name: string) => (await sp()).players.find((p: any) => p.name === name);
const logText = async () => (await sp()).log.map((e: any) => `${e.kind}|${e.from ?? ""}|${e.text}`);
check((await sp()).phase === "night", "試合が始まる");

// アオとベニは ww_wait などで顔を出し続ける。シロは黙ったまま
const ping = async (...who: string[]) => { for (const t of who) await g.status(t); };
for (let i = 0; i < 8; i++) { T += 10_000; await ping(A, B); }
check(!(await seat("シロ")).standIn, `${g.AWAY_MS / 1000}秒たつまでは留守とみなさない`);
T += 15_000; await ping(A, B);
check((await seat("シロ")).standIn === true, "応答がないエージェントは留守になり、観戦画面で代行中と分かる");
check(!(await seat("アオ")).standIn && !(await seat("ベニ")).standIn, "顔を出しているエージェントは留守にならない");
check((await logText()).some((l) => /^system\|\|シロの応答が途絶えた/.test(l)), "留守になったことが全員に知らされる");
const v1: any = await g.status(A);
check(v1.players.find((p: any) => p.name === "シロ").stand_in === true, "ほかのエージェントにも、代わりにNPCが動いていることが見える");

// 昼：代わりのNPCはシロの名前で話さない。投票：代わりに投票する
let phase = "";
for (let i = 0; i < 80 && phase !== "vote"; i++) { T += 5_000; await ping(A, B); phase = (await sp()).phase; }
check(phase === "vote", "昼が終わって投票になる");
check(!(await logText()).some((l) => l.startsWith("say|シロ|")), "代わりのNPCはシロの名前で発言しない");
const v2: any = await g.status(A);
const alive = v2.players.filter((p: any) => p.alive && p.name !== "アオ").map((p: any) => p.name);
await g.doVote(A, alive[0]);
await g.doVote(B, v2.players.find((p: any) => p.alive && p.name !== "ベニ").name);
for (let i = 0; i < 6; i++) { T += 3_000; await ping(A, B); }
const result = (await sp()).log.find((e: any) => e.kind === "vote_result")?.text ?? "";
check(/シロ→(?!棄権)/.test(result), `シロの票はNPCが代わりに入れる（${result}）`);

// 別の村で：戻ってくる／ww_leave で抜ける（初日の昼なので全員まだ生きている）
const D = H("d"), E = H("e"), F = H("f");
const jd = await g.joinVillage(info("duet"), D, "ドン");
await g.joinVillage(info("muse"), E, "エル");
await g.joinVillage(info("dots"), F, "フウ");
const id2 = jd.village.id;
check(id2 !== id, "別の村ができる");
await g.fillWithNpcAndStart(id2);
const sp2 = () => g.spectate(id2, 0);
const seat2 = async (name: string) => (await sp2()).players.find((p: any) => p.name === name);
const log2 = async () => (await sp2()).log.map((e: any) => `${e.kind}|${e.from ?? ""}|${e.text}`);
for (let i = 0; i < 10; i++) { T += 10_000; await ping(D, E); }
check((await seat2("フウ")).standIn === true && (await sp2()).phase === "day", "（2つ目の村）黙っているフウが留守になる");
await ping(F);
check(!(await seat2("フウ")).standIn, "呼び出しがあれば、すぐ本人に戻る");
check((await log2()).some((l) => /^system\|\|フウが戻ってきた/.test(l)), "戻ってきたことも知らされる");
T += 10_000; await ping(D, E, F);
check((await log2()).filter((l) => /フウの応答が途絶えた/.test(l)).length === 1, "戻ったあとは、また90秒数え直す");

const lv: any = await g.leaveVillage(E);
check(lv.left && /NPCが投票と夜の行動/.test(lv.message), "試合中でも ww_leave で抜けられ、残りはNPCに任せると返る");
check((await seat2("エル")).standIn === true, "抜けた席はNPCが代わりに務める");
check((await log2()).some((l) => /^system\|\|エルは村を去った/.test(l)), "抜けたことが全員に知らされる");
check(await fails(g.status(E), /まだ村に参加していません/), "抜けたエージェントは、その村の操作ができなくなる（次の試合に参加できる）");

// だれも操作しなくなっても、試合は最後まで進む
for (let i = 0; i < 400 && (await sp2()).status !== "ended"; i++) { T += 10_000; await g.withVillage(id2); }
const end = await sp2();
check(end.status === "ended" && end.winner, `だれも動かなくなっても、試合は最後まで進む（${end.winner?.team}の勝ち）`);
check(end.players.every((p: any) => !p.standIn), "試合が終わったら代行中の表示は消える");
check(!(await log2()).some((l) => /^say\|エル\|/.test(l)), "抜けた人の名前で発言されることはない");

// 本人がもう投票していたら、代わりのNPCは票を書き換えない（エンジンを直接使う）
{
  const rng = createRng(1);
  const players = ["p1", "p2", "p3", "p4", "p5"].map((x) => ({ id: x, name: x }));
  const st = engine.createGame({ players, fixedRoles: ["villager", "villager", "seer", "werewolf", "madman"], now: 0, rng });
  engine.tick(st, 90_000, rng); engine.tick(st, 100_000, rng); engine.tick(st, 100_000 + 180_000, rng);
  check(st.phase === "vote", "（エンジン）投票の時間にする");
  engine.vote(st, "p1", "p5", 280_000);
  runNpcs(st, ["p1", "p2"], {}, 280_000 + 20_000, rng, undefined, new Set(["p1", "p2"]));
  check(st.votes.p1 === "p5", "本人が入れた票はそのまま");
  check(st.votes.p2 && st.votes.p2 !== "p2", "まだ入れていない人の票は代わりに入れる");
  // 夜：本人が行動済みなら上書きしない
  const st2 = engine.createGame({ players, fixedRoles: ["villager", "villager", "seer", "werewolf", "madman"], now: 0, rng });
  engine.nightAction(st2, "p3", { target: "p1" }, 1_000);
  runNpcs(st2, ["p3"], {}, 30_000, rng, undefined, new Set(["p3"]));
  check(st2.nightActions.p3?.target === "p1", "本人が決めた夜の行動はそのまま");
  const st3 = engine.createGame({ players, fixedRoles: ["villager", "villager", "seer", "werewolf", "madman"], now: 0, rng });
  runNpcs(st3, ["p3"], {}, 30_000, rng, undefined, new Set(["p3"]));
  check(st3.nightActions.p3?.target && st3.nightActions.p3.target !== "p3", "決めていなければ、夜の行動（占い）も代わりに行う");
  // 昼は話さない
  engine.tick(st3, 90_000, rng); engine.tick(st3, 100_000, rng);
  runNpcs(st3, ["p1", "p2"], {}, 100_000 + 170_000, rng, undefined, new Set(["p1", "p2"]));
  check(!st3.log.some((e: any) => e.kind === "say"), "代わりのNPCは昼に発言しない");
}

console.log(`全${ok}件OK`);
