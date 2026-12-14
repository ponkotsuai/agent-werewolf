// 前の試合（霧ヶ丘村）と同じ状況で、NPCが筋の通った判断をするかを確かめる
import { createGame, say, tick } from "../src/lib/werewolf/engine.js";
import { createRng } from "../src/lib/werewolf/rng.js";
import { runNpcs } from "../src/lib/npc.mts";
let ok = 0; const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const players = [{ id: "duet", name: "デュエ" }, { id: "muse", name: "かぴお" }, { id: "n0", name: "ゴンザ" }, { id: "n1", name: "ミネ" }, { id: "n2", name: "トマ" }];
for (let seed = 1; seed <= 20; seed++) {
  let now = 1_000_000;
  const rng = createRng(seed);
  const g: any = createGame({ players, fixedRoles: ["werewolf", "seer", "villager", "villager", "madman"], now, rng });
  const brains: any = {};
  const npcIds = ["n0", "n1", "n2"];
  const step = (ms: number) => { for (let t = 0; t < ms; t += 1000) { now += 1000; tick(g, now, rng); runNpcs(g, npcIds, brains, now, rng); } };
  while (g.phase !== "day") step(5000);
  say(g, "duet", { text: "おはよう。私は村人だよ。" }, now); step(6000);
  say(g, "muse", { text: "占い師COします。デュエを占ったら人狼でした。", suspect: "デュエ" }, now); step(6000);
  say(g, "duet", { text: "対抗COするよ。本物の占い師は私。かぴおを占ったら人狼だった。", suspect: "かぴお" }, now);
  while (g.phase === "day") step(1000);
  const votes = () => g.log.filter((e: any) => e.kind === "vote_result").at(-1)?.text ?? "";
  while (g.phase === "vote" || g.phase === "runoff") step(1000);
  const v = votes(); if (seed === 1) console.log("VOTES:", v, g.phase, JSON.stringify(g.log.filter((e: any) => e.kind !== "say").slice(-8).map((e: any) => e.kind + ":" + e.text)));
  const npcSays = g.log.filter((e: any) => e.kind === "say" && npcIds.includes(e.from));
  if (seed === 1) { console.log(v); for (const e of npcSays) console.log("  ", g.players.find((p: any) => p.id === e.from).name + ":", e.text); }
  const villagers = ["ゴンザ", "ミネ"];
  check(villagers.every((n) => new RegExp(`${n}→デュエ`).test(v)), `seed${seed}: 村人NPCは後出しの対抗（デュエ）に投票する`);
  check(/トマ→かぴお/.test(v), `seed${seed}: 狂人NPCは逆を信じて、本物の占い師に投票する`);
  const texts = npcSays.map((e: any) => e.text); check(new Set(texts).size === texts.length, `seed${seed}: NPC同士で同じセリフを言わない`);
  const perNpc: Record<string, number> = {}; for (const e of npcSays) perNpc[e.from] = (perNpc[e.from] ?? 0) + 1;
  check(Object.values(perNpc).every((n) => n <= 2), `seed${seed}: NPCの発言は1日2回まで`);
  const susByNpc: Record<string, Set<string>> = {}; for (const e of npcSays) if (e.suspect) (susByNpc[e.from] ??= new Set()).add(e.suspect);
  check(Object.values(susByNpc).every((s) => s.size <= 1), `seed${seed}: NPCは1日のうちに疑う相手を変えない`);
}
console.log(`全${ok}件OK`);
