// 試作用のNPC。LLMは使わず、簡単なルールで発言・投票・夜の行動をする（費用ゼロ）。
// 方針：エージェント同士の議論が主役。NPCは口数を控えめにし、その日の考え（誰を疑うか）を途中でころころ変えない。
import { nightAction, say, vote } from "./werewolf/engine.js";
import { isWolf } from "./werewolf/roles.js";

type Rng = { next(): number; int(n: number): number; pick<T>(a: T[]): T; shuffle<T>(a: T[]): T[] };
export type NpcBrain = {
  nextSayAt?: number;
  actedKey?: string;
  actAt?: number;
  coDay?: number;
  known?: Record<string, string>;
  day?: number; // 下の項目がどの日のものか
  sus?: string; // その日に疑っている相手（player id）
  why?: string; // 疑う理由の種類
  trust?: string; // 信じている占い師（player id）
  said?: number; // その日に話した回数
  used?: string[]; // 使ったセリフ（同じ言い回しの繰り返しを避ける）
};

const MAX_LINES_PER_DAY = 2;

// 理由ごとのセリフ。{x}＝疑う相手、{c}＝信じる占い師
const LINES: Record<string, string[]> = {
  seer: [
    "{c}の占いを信じるよ。今日は{x}に入れるつもり",
    "占い師が2人出たけど、先に名乗った{c}の方が筋が通ってると思う。{x}が怪しい",
    "{x}は黒を出されてから占い師を名乗ったよね。後出しに見えるな",
    "{x}、黒を出されたことへの反論をもう少し聞かせて",
  ],
  seerAlt: [
    "{c}の方が本物っぽいと思う。{x}は結果を急ぎすぎてる",
    "{x}の占い、決め打ちが早すぎない？ {c}を信じたい",
    "今日は{x}に入れるよ。{c}の話の方が筋が通ってる",
  ],
  solo: [
    "{c}の結果を信じたい。今日は{x}でいいと思う",
    "{c}以外に占い師は出ないの？ 出ないなら{x}に入れる",
  ],
  crowd: [
    "{x}が気になってる。疑われてることへの考えを聞きたい",
    "今のところ{x}に入れるつもり。反論があれば聞くよ",
    "{x}の発言、ちょっと引っかかるな",
  ],
  quiet: [
    "まだ情報が少ないね。占い師は名乗り出てくれる？",
    "{x}は今日あまり話してない気がする。考えを聞かせて",
  ],
  again: [
    "考えは変わらないよ。{x}に入れる",
    "やっぱり{x}が怪しいと思う",
    "{x}、まだ納得できる説明がないよ",
    "{x}で決めていいと思う",
  ],
  wolf: [
    "{x}の主張は勢いだけに見える。急いで吊りたい理由は何？",
    "{x}が一番怪しいと思う。決め打ちが早すぎるよ",
  ],
};

const alivePlayers = (state: any) => state.players.filter((p: any) => p.alive);
const dayStartSeq = (state: any) => state.log.findLast((e: any) => e.kind === "system" && /日目の昼/.test(e.text))?.seq ?? 0;

function todaysSuspects(state: any): Record<string, number> {
  const since = dayStartSeq(state);
  const c: Record<string, number> = {};
  for (const e of state.log) if (e.seq > since && e.kind === "say" && e.suspect) c[e.suspect] = (c[e.suspect] ?? 0) + 1;
  return c;
}

/** 占い師を名乗った人と、その人が黒を出した相手（suspect 欄）を拾う。古い順 */
function seerClaims(state: any): { by: string; seq: number; black?: string }[] {
  const out: { by: string; seq: number; black?: string }[] = [];
  for (const e of state.log) {
    if (e.kind !== "say" || !/占い/.test(e.text) || !/(CO|名乗|本物|対抗)/.test(e.text)) continue;
    if (out.some((c) => c.by === e.from)) {
      const c = out.find((c) => c.by === e.from)!;
      if (!c.black && e.suspect && /人狼|黒/.test(e.text)) c.black = e.suspect;
      continue;
    }
    out.push({ by: e.from, seq: e.seq, black: /人狼|黒/.test(e.text) ? e.suspect : undefined });
  }
  return out;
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

/** その日に誰を疑うかを決める。いったん決めたら、強い理由が出るまで変えない */
function decide(state: any, npc: any, rng: Rng, b: NpcBrain) {
  if (b.day !== state.day) Object.assign(b, { day: state.day, sus: undefined, why: undefined, trust: undefined, said: 0 });
  const alive = alivePlayers(state);
  const others = alive.filter((p: any) => p.id !== npc.id);
  const isAlive = (id?: string) => !!id && alive.some((p: any) => p.id === id);
  if (!others.length) return;
  const set = (sus: string, why: string, trust?: string) => Object.assign(b, { sus, why, trust });

  // 本物の占い師NPCは自分の結果に従う
  const knownWolf = others.find((p: any) => b.known?.[p.id] === "人狼");
  if (knownWolf) return set(knownWolf.id, "self");

  const claims = seerClaims(state).filter((c) => c.by !== npc.id);
  const wolfSelf = isWolf(npc.role);

  if (wolfSelf) {
    // 人狼NPC：自分を黒と言った占い師、なければ疑いが集まっている村人に寄せる
    const accuser = claims.find((c) => c.black === npc.id && isAlive(c.by));
    if (accuser) return set(accuser.by, "wolf");
    if (isAlive(b.sus) && !isWolf(state.players.find((p: any) => p.id === b.sus)?.role)) return;
  } else {
    const liveClaims = claims.filter((c) => isAlive(c.by));
    // 占い師が2人以上：黒を出されたあとに名乗った人（後出し）を疑い、先に名乗った方を信じる。
    // 狂人NPCは人狼の味方なので、わざと逆（後出しの方）を信じて場をかき回す
    if (liveClaims.length >= 2) {
      const late = liveClaims.find((c) => liveClaims.some((o) => o.black === c.by && o.seq < c.seq));
      const first = late ? liveClaims.find((o) => o.black === late.by)! : liveClaims[0];
      const other = late ?? liveClaims.find((c) => c !== first)!;
      const [believe, doubt] = npc.role === "madman" ? [other, first] : [first, other];
      const target = doubt.by;
      if (target !== npc.id && isAlive(target)) return set(target, npc.role === "madman" ? "seerAlt" : "seer", believe.by);
    }
    // 占い師が1人で黒を出している：信じる
    if (liveClaims.length === 1 && liveClaims[0].black && liveClaims[0].black !== npc.id && isAlive(liveClaims[0].black)) {
      return set(liveClaims[0].black!, "solo", liveClaims[0].by);
    }
    if (isAlive(b.sus) && b.why !== "crowd") return;
  }

  // それ以外：みんなが疑っている人に寄せる。いまの相手より2票以上多い人が出たら乗り換える
  let pool = others.filter((p: any) => b.known?.[p.id] !== "人間");
  if (wolfSelf) pool = pool.filter((p: any) => !isWolf(p.role));
  if (!pool.length) pool = others;
  const c = todaysSuspects(state);
  const best = [...pool].sort((x: any, y: any) => (c[y.id] ?? 0) - (c[x.id] ?? 0))[0];
  if (isAlive(b.sus) && pool.some((p: any) => p.id === b.sus) && (c[best.id] ?? 0) < (c[b.sus!] ?? 0) + 2) return;
  if ((c[best.id] ?? 0) > 0) return set(best.id, wolfSelf ? "wolf" : "crowd");
  set(rng.pick(pool).id, "quiet");
}

function lineFor(state: any, b: NpcBrain, rng: Rng): { text: string; suspect?: string } | null {
  const name = (id?: string) => state.players.find((p: any) => p.id === id)?.name ?? "誰か";
  const kind = b.why === "self" ? "crowd" : b.why ?? "quiet";
  b.used ??= [];
  // 自分が使った言い回しと、今日ほかの人がもう言った言い回しは避ける。言うことがなければ黙る
  const since = dayStartSeq(state);
  const todays = new Set(state.log.filter((e: any) => e.seq > since && e.kind === "say").map((e: any) => e.text));
  for (const k of [kind, "again"]) {
    const pool = LINES[k] ?? LINES.quiet;
    const render = (i: number) => pool[i].replaceAll("{x}", name(b.sus)).replaceAll("{c}", name(b.trust));
    const fresh = pool.map((_, i) => i).filter((i) => !b.used!.includes(`${k}${i}`) && !todays.has(render(i)));
    if (!fresh.length) continue;
    const i = rng.pick(fresh);
    b.used.push(`${k}${i}`);
    const text = render(i);
    return { text, suspect: text.includes(name(b.sus)) ? name(b.sus) : undefined };
  }
  return null;
}

/**
 * NPCを動かす。standInIds は「留守のエージェントの代わり」に動く席：
 * 本人の名前で話すことはせず（発言はしない）、投票と夜の行動だけを、本人がまだしていなければ代わりに行う。
 */
export function runNpcs(state: any, npcIds: string[], brains: Record<string, NpcBrain>, now: number, rng: Rng, aiIds?: Set<string>, standInIds?: Set<string>) {
  if (state.phase === "ended" || state.phase === "morning") return;
  const phaseKey = `${state.day}:${state.phase}`;
  for (const id of npcIds) {
    const npc = state.players.find((p: any) => p.id === id);
    if (!npc?.alive) continue;
    const b = (brains[id] ??= {});
    learn(state, npc, b);

    // AI NPC：話し合いはAIに任せ、投票と夜の行動は締め切り間際になってもAIが決めていなければ代打で行う
    const isAi = aiIds?.has(id);
    if (isAi && (state.phase === "day" || now < state.phaseEndsAt - 4_000)) continue;

    const standIn = standInIds?.has(id);
    if (standIn) {
      if (state.phase === "day") continue; // 代わりに話すことはしない
      if ((state.phase === "vote" || state.phase === "runoff") && id in state.votes) continue; // 本人がもう投票した
      if (state.phase === "night" && (id in state.nightActions || id in state.wolfVotes)) continue; // 本人がもう行動した
    }

    if (state.phase === "day") {
      decide(state, npc, rng, b);
      if (b.nextSayAt == null || b.nextSayAt < state.phaseStartedAt) b.nextSayAt = state.phaseStartedAt + 15_000 + rng.int(20_000);
      if (now < b.nextSayAt || (b.said ?? 0) >= MAX_LINES_PER_DAY) continue;
      b.nextSayAt = now + 30_000 + rng.int(25_000);
      b.said = (b.said ?? 0) + 1;
      // 占い師NPCは、その日の最初の発言で結果を公表する
      if (npc.role === "seer" && b.coDay !== state.day && b.known && Object.keys(b.known).length) {
        const [tid, res] = Object.entries(b.known).at(-1)!;
        const t = state.players.find((p: any) => p.id === tid);
        b.coDay = state.day;
        say(state, id, { text: `占い師COします。${t.name}を占ったら${res}でした。`, suspect: res === "人狼" && t.alive ? t.name : undefined }, now);
        continue;
      }
      const line = lineFor(state, b, rng);
      if (line) say(state, id, line, now);
      continue;
    }

    if (b.actedKey === phaseKey) continue;
    if (b.actAt == null || b.actAt < state.phaseStartedAt) b.actAt = state.phaseStartedAt + 3_000 + rng.int(8_000);
    if (now < b.actAt) continue;
    b.actedKey = phaseKey;

    if (state.phase === "vote" || state.phase === "runoff") {
      decide(state, npc, rng, b);
      let target = state.players.find((p: any) => p.id === b.sus && p.alive && p.id !== id);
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
        const claimed = others.find((p: any) => !isWolf(p.role) && seerClaims(state).some((c) => c.by === p.id));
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
