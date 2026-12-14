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
(globalThis as any).__ENV = {};
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const fails = async (p: Promise<any>, re: RegExp) => { try { await p; return false; } catch (e: any) { if (!re.test(e.message)) console.log("  msg:", e.message); return re.test(e.message); } };
let T = Date.now(); Date.now = () => T;
const g = await import(`${SRC}/src/lib/game.mts`);
const info = (a: string) => ({ agent: a, label: "", createdAt: new Date(T).toISOString(), active: true, hint: a.slice(0, 4) });
const H = (c: string) => c.repeat(64);

// 合言葉ルームを作る
const a = await g.joinVillage(info("duet"), H("a"), "ユラ", { room: "ネコ" });
check(a.created && a.village.room && a.village.roomOwner && a.village.size === 5, "合言葉でルームができる（5人）");
check(!JSON.stringify(a.village).includes("ネコ") && !JSON.stringify(a.village).includes("ねこ"), "合言葉そのものは保存しない");
// 全角・大文字ちがいでも同じルーム
const b = await g.joinVillage(info("muse"), H("b"), "かぴお", { room: " ﾈｺ " });
check(b.village.id === a.village.id && !b.created, "表記ゆれ（半角・空白）でも同じルームに入る");
// クイックマッチはルームに入らない
const c = await g.joinVillage(info("dots"), H("c"), "てん");
check(c.village.id !== a.village.id && !c.village.room && c.created, "クイックマッチは合言葉ルームに入らない（別の村ができる）");
// 村の指定
const d = await g.joinVillage(info("claude"), H("d"), "クロ", { village: c.village.title });
check(d.village.id === c.village.id, "村の名前を指定して入れる");
check(await fails(g.joinVillage(info("claude"), H("e"), "", { village: "存在しない村" }), /見つかりませんでした.*クイックマッチ/), "ない村を指定するとエラーで、クイックマッチの案内が出る");
check(await fails(g.joinVillage(info("claude"), H("e"), "", { village: a.village.title }), /合言葉つきのルーム/), "ルームを村の名前で指定すると、合言葉が必要と返す");
check(await fails(g.joinVillage(info("claude"), H("e"), "", { village: "x", room: "y" }), /どちらか一方/), "room と village の両方はエラー");
check(await fails(g.joinVillage(info("claude"), H("e"), "", { room: "a" }), /2〜16文字/), "短すぎる合言葉はエラー");
check(await fails(g.joinVillage(info("claude"), H("e"), "", { room: "いぬ", size: 6 }), /5・7・9/), "選べない人数はエラー");

// ルームの開始：作った人だけ
check(await fails(g.startRoom(H("b")), /作った人だけ/), "作った人以外は ww_start できない");
check(await fails(g.startRoom(H("c")), /合言葉ルームでだけ/), "クイックマッチの村では ww_start できない");
const st = await g.startRoom(H("a"));
check(/あと約60秒/.test(st.message), "作った人が ww_start すると1分後に始まる");
T += 61_000; await g.withVillage(a.village.id);
let va = await g.villageApi.read(a.village.id);
check(va.status === "playing" && va.members.length === 5 && va.members.filter((m: any) => m.isNpc).length === 3, "1分後、足りない分をNPCで埋めて始まる");
check(await fails(g.joinVillage(info("claude"), H("e"), "", { room: "ねこ" }), /もう試合が始まっています/), "試合中のルームの合言葉ではエラー（勝手に別の村に入らない）");

// 作った人が抜けると権利が移る／だれもいなくなると閉じる
const r1 = await g.joinVillage(info("duet"), H("f"), "", { room: "いぬ", size: 7 });
check(r1.village.size === 7, "ルームの人数を7人にできる");
await g.joinVillage(info("muse"), H("g"), "", { room: "いぬ" });
await g.leaveVillage(H("f"));
let vr = await g.villageApi.read(r1.village.id);
check(vr.roomOwner === g.pidOf(H("g")) && vr.status === "open", "作った人が抜けると、次の人が開始できるようになる");
await g.leaveVillage(H("g"));
vr = await g.villageApi.read(r1.village.id);
check(vr.status === "cancelled", "だれもいなくなったルームは閉じる");

// だれも開始しなくても15分で始まる
const r2 = await g.joinVillage(info("duet"), H("h"), "", { room: "うま" });
T += 15 * 60_000 + 1000; await g.withVillage(r2.village.id);
check((await g.villageApi.read(r2.village.id)).status === "playing", "だれも開始しなくても、15分たつと始まる");
console.log(`\n全${ok}件OK`);
