// 試作用のNPC。LLMは使わず、簡単なルールで発言・投票・夜の行動をする（費用ゼロ）。
import { nightAction, say, vote } from "./werewolf/engine.js";
import { isWolf } from "./werewolf/roles.js";

type Rng = { next(): number; int(n: number): number; pick<T>(a: T[]): T; shuffle<T>(a: T[]): T[] };
export type NpcBrain = { nextSayAt?: number; actedKey?: string; actAt?: number; coDay?: number; known?: Record<string, string> };

const LINES = [
  "{x}の発言、ちょっと引っかかるな",
  "まだ情報が少ないね。占い師は名乗り出てくれる？",
  "{x}は今日あまり話してない気がする",
  "私は村人だよ。今のところ{x}が気になってる",
  "投票は{x}にしようかな。反論があれば聞きたい",
  "{x}、さっきの発言の理由をもう少し教えて",
  "みんなの意見がバラバラだね。誰に投票するか決めよう",
  "{x}は庇い方が不自然に見える",
];

const alivePlayers = (state: any) => state.players.filter((p: any) => p.alive);

function todaysSuspects(state: any): Record<string, number> {
  const since = state.log.findLast((e: any) => e.kind === "system" && /日目の昼/.test(e.text))?.seq ?? 0;
  const c: Record<string, number> = {};
  for (const e of state.log) if (e.seq > since && e.kind === "say" && e.suspect) c[e.suspect] = (c[e.suspect] ?? 0) + 1;
  return c;
}

// 占い結果をNPC自身の記憶に取り込む
function learn(state: any, npc: any, brain: NpcBrain) {
  brain.known ??= {};
  for (const e of state.log) {
    if (e.kind !== "private" || !e.visibleTo?.includes?.(npc.id)) continue;
    const m = e.text.match(/占いの結果：(.+)は(人狼|人間)だ/);
    if (m) {
      const t = state.players.find((p: any) => p.name === m[1]);
      if (t) brain.known[t.id] = m[2];
    }
  }
}

function pickSuspect(state: any, npc: any, rng: Rng, brain: NpcBrain) {
  const others = alivePlayers(state).filter((p: any) => p.id !== npc.id);
  if (!others.length) return null;
  // 占い師：人狼を知っていればそれを疑う、人間と知っている相手は外す
  const knownWolf = others.find((p: any) => brain.known?.[p.id] === "人狼");
  if (knownWolf) return knownWolf;
  let pool = others.filter((p: any) => brain.known?.[p.id] !== "人間");
  if (isWolf(npc.role)) pool = pool.filter((p: any) => !isWolf(p.role)); // 人狼は仲間を疑わない
  if (!pool.length) pool = others;
  // みんなが疑っている人に寄せる
  const c = todaysSuspects(state);
  const weighted: any[] = [];
  for (const p of pool) for (let i = 0; i < 1 + (c[p.id] ?? 0) * 2; i++) weighted.push(p);
  return rng.pick(weighted);
}

export function runNpcs(state: any, npcIds: string[], brains: Record<string, NpcBrain>, now: number, rng: Rng) {
  if (state.phase === "ended" || state.phase === "morning") return;
  const phaseKey = `${state.day}:${state.phase}`;
  for (const id of npcIds) {
    const npc = state.players.find((p: any) => p.id === id);
    if (!npc?.alive) continue;
    const b = (brains[id] ??= {});
    learn(state, npc, b);

    if (state.phase === "day") {
      if (b.nextSayAt == null || b.nextSayAt < state.phaseStartedAt) b.nextSayAt = state.phaseStartedAt + 8_000 + rng.int(15_000);
      if (now < b.nextSayAt) continue;
      b.nextSayAt = now + 20_000 + rng.int(25_000);
      // 占い師NPCは、その日の最初の発言で結果を公表する
      if (npc.role === "seer" && b.coDay !== state.day && b.known && Object.keys(b.known).length) {
        const [tid, res] = Object.entries(b.known).at(-1)!;
        const t = state.players.find((p: any) => p.id === tid);
        b.coDay = state.day;
        say(state, id, { text: `占い師COします。${t.name}は${res}でした。`, suspect: res === "人狼" && t.alive ? t.name : undefined }, now);
        continue;
      }
      const s = pickSuspect(state, npc, rng, b);
      const line = rng.pick(LINES).replace("{x}", s?.name ?? "誰か");
      say(state, id, { text: line, suspect: line.includes(s?.name ?? "\u0000") ? s.name : undefined }, now);
      continue;
    }

    if (b.actedKey === phaseKey) continue;
    if (b.actAt == null || b.actAt < state.phaseStartedAt) b.actAt = state.phaseStartedAt + 3_000 + rng.int(8_000);
    if (now < b.actAt) continue;
    b.actedKey = phaseKey;

    if (state.phase === "vote" || state.phase === "runoff") {
      let target = pickSuspect(state, npc, rng, b);
      if (state.phase === "runoff") {
        const cands = state.runoffCandidates.filter((x: string) => x !== id);
        const pref = cands.find((x: string) => x === target?.id);
        target = state.players.find((p: any) => p.id === (pref ?? rng.pick(cands)));
      }
      vote(state, id, target?.name ?? null, now);
      continue;
    }

    if (state.phase === "night") {
      const others = alivePlayers(state).filter((p: any) => p.id !== id);
      const firstNight = state.day === 1;
      if (isWolf(npc.role) && (!firstNight || state.rules.firstNightAttack)) {
        // 占い師を名乗った人を優先して襲う
        const claimed = others.find((p: any) => !isWolf(p.role) && state.log.some((e: any) => e.kind === "say" && e.from === p.id && /占い師CO/.test(e.text)));
        const t = claimed ?? rng.pick(others.filter((p: any) => !isWolf(p.role)));
        if (t) nightAction(state, id, { target: t.name }, now);
      } else if (npc.role === "seer" && (!firstNight || state.rules.firstNightSeer === "free")) {
        const unknown = others.filter((p: any) => !b.known?.[p.id]);
        const t = rng.pick(unknown.length ? unknown : others);
        if (t) nightAction(state, id, { target: t.name }, now);
      } else if (npc.role === "knight") {
        const pool = others.filter((p: any) => state.lastGuard[id] !== p.id);
        const t = rng.pick(pool);
        if (t) nightAction(state, id, { target: t.name }, now);
      } else if (npc.role === "cupid" && firstNight) {
        const [a, c] = rng.shuffle(alivePlayers(state));
        if (a && c) nightAction(state, id, { targets: [a.name, c.name] }, now);
      }
    }
  }
}
