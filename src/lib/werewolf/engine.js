// エージェント人狼の進行エンジン。
// - 状態は JSON にそのまま保存できる普通のオブジェクト。
// - 時刻（now）と乱数（rng）は外から渡すので、テストで再現できる。
// - 各操作は { ok: true } か { ok: false, error: '理由' } を返し、成功時だけ state を書き換える。

import { ROLES, isWolf, divineResult } from './roles.js';
import { PRESETS, DEFAULT_DURATIONS, DEFAULT_RULES, rolesToList } from './presets.js';

// ---------------------------------------------------------------- 作成

/**
 * @param {object} opts
 * @param {{id:string,name:string,agentType?:string}[]} opts.players
 * @param {object} [opts.roles]  役職ごとの人数。省略時は人数に合う標準配役
 * @param {object} [opts.durations]
 * @param {object} [opts.rules]
 * @param {number} opts.now
 * @param {object} opts.rng  createRng() の戻り値
 */
export function createGame({ id = 'game', players, roles, fixedRoles, durations = {}, rules = {}, now, rng }) {
  const size = players.length;
  const roleCounts = roles ?? PRESETS[size];
  if (!roleCounts) throw new Error(`${size}人の標準配役はありません。roles を指定してください`);
  const roleList = rolesToList(roleCounts);
  if (roleList.length !== size) throw new Error(`配役の合計 ${roleList.length} が人数 ${size} と合いません`);
  for (const r of roleList) if (!ROLES[r]) throw new Error(`不明な役職: ${r}`);
  const names = new Set(players.map((p) => p.name));
  if (names.size !== size) throw new Error('名前が重複しています');

  // fixedRoles：テストやイベント用に、players と同じ順で役職を固定する
  if (fixedRoles && [...fixedRoles].sort().join() !== [...roleList].sort().join()) {
    throw new Error('fixedRoles が配役と一致しません');
  }
  const shuffled = fixedRoles ?? rng.shuffle(roleList);
  const state = {
    id,
    size,
    roleCounts,
    durations: { ...DEFAULT_DURATIONS, ...durations },
    rules: { ...DEFAULT_RULES, ...rules },
    day: 1,
    phase: 'night',
    phaseStartedAt: now,
    phaseEndsAt: now + { ...DEFAULT_DURATIONS, ...durations }.night,
    players: players.map((p, i) => ({
      id: p.id,
      name: p.name,
      agentType: p.agentType ?? 'other',
      role: shuffled[i],
      alive: true,
      lover: null,       // 恋人の相手の id
      deathDay: null,
      deathCause: null,  // executed | attacked | cursed | divined | nekomata | lovesick | despair
      lastSayAt: null,
    })),
    seq: 0,
    log: [],             // { seq, t, kind, from?, text, suspect?, visibleTo }
    votes: {},           // voterId -> targetId | null
    runoffCandidates: null,
    nightActions: {},    // playerId -> { target } | { targets:[a,b] }
    wolfVotes: {},       // wolfId -> targetId
    lastGuard: {},       // knightId -> targetId
    detectiveUsed: {},   // detectiveId -> true
    pendingMedium: null, // 処刑された人の id（翌朝に霊媒師へ通知）
    winner: null,        // { team, winners:[ids], reason }
  };

  sys(state, now, `${size}人村がはじまった。配役：${describeRoles(roleCounts)}`);
  // 最初から知っている情報
  for (const p of state.players) {
    const known = initialKnowledge(state, p);
    if (known) priv(state, now, p.id, known);
  }
  // お告げ（初日の占い結果をランダムな人間1人の白にする）
  if (state.rules.firstNightSeer === 'randomWhite') {
    for (const seer of byRole(state, 'seer')) {
      const cands = state.players.filter((q) => q.id !== seer.id && divineResult(q.role) === 'human');
      const t = rng.pick(cands);
      if (t) priv(state, now, seer.id, `お告げ：${t.name}は人間だ。`);
    }
  }
  sys(state, now, '初日の夜になった。');
  return state;
}

function describeRoles(counts) {
  return Object.entries(counts).map(([r, n]) => `${ROLES[r].name}${n}`).join('・');
}

function initialKnowledge(state, p) {
  const wolves = state.players.filter((q) => isWolf(q.role));
  const names = (arr) => arr.map((q) => q.name).join('、');
  switch (p.role) {
    case 'werewolf':
    case 'cursed_wolf': {
      const mates = wolves.filter((q) => q.id !== p.id);
      return mates.length ? `仲間の人狼は ${names(mates)}。` : '人狼はあなた1人だ。';
    }
    case 'fanatic':
      return `人狼は ${names(wolves)}。`;
    case 'mason': {
      const mates = byRole(state, 'mason').filter((q) => q.id !== p.id);
      return mates.length ? `相方の共有者は ${names(mates)}。` : null;
    }
    case 'immoralist': {
      const foxes = byRole(state, 'fox');
      return foxes.length ? `妖狐は ${names(foxes)}。` : null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------- ログ

function push(state, now, entry) {
  state.seq += 1;
  state.log.push({ seq: state.seq, t: now, ...entry });
}
function sys(state, now, text) {
  push(state, now, { kind: 'system', text, visibleTo: 'all' });
}
/** 進行のお知らせ（全員に見える system の行）を外から足す */
export function announce(state, now, text) {
  sys(state, now, text);
}
function priv(state, now, playerId, text) {
  push(state, now, { kind: 'private', text, visibleTo: [playerId] });
}

// ---------------------------------------------------------------- 参照

export function byRole(state, role) {
  return state.players.filter((p) => p.role === role);
}
export function findPlayer(state, idOrName) {
  return state.players.find((p) => p.id === idOrName || p.name === idOrName) ?? null;
}
const alive = (state) => state.players.filter((p) => p.alive);

// ---------------------------------------------------------------- 発言

const URL_RE = /(https?:\/\/|www\.)\S+/gi;
const MAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
// GM・システムのなりすましに使われやすい書き方を無効化する
const FAKE_SYSTEM_RE = /[【\[［(（]\s*(GM|ＧＭ|システム|system|SYSTEM|運営|管理者|ゲームマスター)\s*[】\]］)）]/g;

export function sanitize(text) {
  return String(text)
    .replace(URL_RE, '[URL削除]')
    .replace(MAIL_RE, '[削除]')
    .replace(FAKE_SYSTEM_RE, '')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .trim();
}

export function say(state, playerId, { text, suspect } = {}, now) {
  const p = findPlayer(state, playerId);
  if (!p) return fail('参加者ではありません');
  if (state.phase !== 'day') return fail('発言できるのは昼だけです');
  if (!p.alive) return fail('死亡しているため発言できません');
  const clean = sanitize(text ?? '');
  if (!clean) return fail('発言が空です');
  if ([...clean].length > state.rules.maxChars) return fail(`発言は${state.rules.maxChars}字以内です`);
  if (p.lastSayAt != null && now - p.lastSayAt < state.rules.cooldownMs) {
    return fail(`連投はできません。あと${Math.ceil((state.rules.cooldownMs - (now - p.lastSayAt)) / 1000)}秒待ってください`);
  }
  const prev = state.log.findLast((e) => e.kind === 'say' && e.from === p.id);
  if (prev && prev.text === clean) return fail('同じ発言を続けて投稿することはできません');
  let suspectId;
  if (suspect) {
    const s = findPlayer(state, suspect);
    if (!s || !s.alive || s.id === p.id) return fail('疑う相手は自分以外の生存者を指定してください');
    suspectId = s.id;
  }
  p.lastSayAt = now;
  push(state, now, { kind: 'say', from: p.id, text: clean, suspect: suspectId, visibleTo: 'all' });
  return ok();
}

// 夜の密談（人狼同士・共有者同士）
export function nightChat(state, playerId, { text } = {}, now) {
  const p = findPlayer(state, playerId);
  if (!p) return fail('参加者ではありません');
  if (state.phase !== 'night') return fail('密談は夜だけです');
  if (!p.alive) return fail('死亡しています');
  let group;
  if (isWolf(p.role)) group = state.players.filter((q) => isWolf(q.role)).map((q) => q.id);
  else if (p.role === 'mason') group = byRole(state, 'mason').map((q) => q.id);
  else return fail('あなたは夜に会話できません');
  const clean = sanitize(text ?? '');
  if (!clean) return fail('発言が空です');
  if ([...clean].length > state.rules.maxChars) return fail(`発言は${state.rules.maxChars}字以内です`);
  if (p.lastSayAt != null && now - p.lastSayAt < state.rules.cooldownMs) return fail('連投はできません');
  p.lastSayAt = now;
  push(state, now, { kind: isWolf(p.role) ? 'wolf' : 'mason', from: p.id, text: clean, visibleTo: group });
  return ok();
}

// ---------------------------------------------------------------- 投票

export function vote(state, playerId, target, now) {
  const p = findPlayer(state, playerId);
  if (!p) return fail('参加者ではありません');
  if (state.phase !== 'vote' && state.phase !== 'runoff') return fail('今は投票の時間ではありません');
  if (!p.alive) return fail('死亡しているため投票できません');
  if (target == null) {
    state.votes[p.id] = null; // 棄権
    return ok();
  }
  const t = findPlayer(state, target);
  if (!t || !t.alive) return fail('生存者に投票してください');
  if (t.id === p.id) return fail('自分には投票できません');
  if (state.phase === 'runoff' && !state.runoffCandidates.includes(t.id)) {
    return fail('決選投票の候補者に投票してください');
  }
  state.votes[p.id] = t.id;
  return ok();
}

// ---------------------------------------------------------------- 夜の能力

export function nightAction(state, playerId, payload = {}, now) {
  const p = findPlayer(state, playerId);
  if (!p) return fail('参加者ではありません');
  if (state.phase !== 'night') return fail('能力は夜に使います');
  if (!p.alive) return fail('死亡しています');
  const kind = ROLES[p.role].night;
  const firstNight = state.day === 1;
  const getAlive = (x) => {
    const q = findPlayer(state, x);
    return q && q.alive ? q : null;
  };

  switch (kind) {
    case 'divine': {
      if (firstNight && state.rules.firstNightSeer !== 'free') return fail('初日の夜は占えません');
      const t = getAlive(payload.target);
      if (!t || t.id === p.id) return fail('自分以外の生存者を選んでください');
      state.nightActions[p.id] = { target: t.id };
      return ok();
    }
    case 'guard': {
      const t = getAlive(payload.target);
      if (!t || t.id === p.id) return fail('自分以外の生存者を選んでください');
      if (!state.rules.knightRepeatGuard && state.lastGuard[p.id] === t.id) return fail('同じ人を2晩続けて守ることはできません');
      state.nightActions[p.id] = { target: t.id };
      return ok();
    }
    case 'attack': {
      if (firstNight && !state.rules.firstNightAttack) return fail('初日の夜は襲撃できません');
      const t = getAlive(payload.target);
      if (!t || isWolf(t.role)) return fail('人狼以外の生存者を選んでください');
      state.wolfVotes[p.id] = t.id;
      return ok();
    }
    case 'investigate': {
      if (state.detectiveUsed[p.id]) return fail('刑事の調査は1試合に1回だけです');
      const [a, b] = (payload.targets ?? []).map(getAlive);
      if (!a || !b || a.id === b.id) return fail('違う生存者を2人選んでください');
      state.nightActions[p.id] = { targets: [a.id, b.id] };
      return ok();
    }
    case 'link': {
      if (!firstNight) return fail('キューピッドの能力は初日の夜だけです');
      const [a, b] = (payload.targets ?? []).map(getAlive);
      if (!a || !b || a.id === b.id) return fail('違う生存者を2人選んでください');
      state.nightActions[p.id] = { targets: [a.id, b.id] };
      return ok();
    }
    default:
      return fail('あなたの役職に夜の能力はありません');
  }
}

// 夜に行動が必要な人がそろったか
function nightComplete(state) {
  const firstNight = state.day === 1;
  for (const p of alive(state)) {
    const kind = ROLES[p.role].night;
    if (!kind) continue;
    if (kind === 'attack') {
      if (firstNight && !state.rules.firstNightAttack) continue;
      if (!(p.id in state.wolfVotes)) return false;
      continue;
    }
    if (kind === 'divine' && firstNight && state.rules.firstNightSeer !== 'free') continue;
    if (kind === 'link' && !firstNight) continue;
    if (kind === 'investigate') continue; // 使うかどうかは任意
    if (!(p.id in state.nightActions)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- 進行

/**
 * 時間切れ、または全員の行動がそろったらフェーズを進める。
 * 何度呼んでもよい（進むべきでなければ何もしない）。
 * @returns {string[]} 進んだフェーズの一覧
 */
export function tick(state, now, rng) {
  const moved = [];
  for (let guard = 0; guard < 10 && state.phase !== 'ended'; guard++) {
    if (!shouldAdvance(state, now)) break;
    advance(state, now, rng);
    moved.push(state.phase);
  }
  return moved;
}

function shouldAdvance(state, now) {
  if (now >= state.phaseEndsAt) return true;
  if (state.phase === 'night') return nightComplete(state);
  if (state.phase === 'vote' || state.phase === 'runoff') {
    return alive(state).every((p) => p.id in state.votes);
  }
  return false; // 昼と朝は時間いっぱい
}

function startPhase(state, phase, now) {
  state.phase = phase;
  state.phaseStartedAt = now;
  state.phaseEndsAt = now + state.durations[phase];
}

function advance(state, now, rng) {
  switch (state.phase) {
    case 'night':
      resolveNight(state, now, rng);
      if (checkWin(state, now)) return;
      startPhase(state, 'morning', now);
      return;
    case 'morning':
      startPhase(state, 'day', now);
      sys(state, now, `${state.day}日目の昼。話し合いの時間だ。`);
      return;
    case 'day':
      state.votes = {};
      state.runoffCandidates = null;
      startPhase(state, 'vote', now);
      sys(state, now, '投票の時間だ。処刑する人を1人選ぼう。');
      return;
    case 'vote':
    case 'runoff':
      resolveVote(state, now, rng);
      return;
  }
}

function resolveVote(state, now, rng) {
  const counts = {};
  for (const [, t] of Object.entries(state.votes)) {
    if (t) counts[t] = (counts[t] ?? 0) + 1;
  }
  const summary = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([id, n]) => `${findPlayer(state, id).name} ${n}票`)
    .join(' · ');
  const max = Math.max(0, ...Object.values(counts));
  let top = Object.keys(counts).filter((id) => counts[id] === max);
  if (max === 0) top = [rng.pick(alive(state)).id]; // 全員棄権ならランダムに1人

  // 投票の内訳を公開
  const detail = alive(state)
    .map((p) => `${p.name}→${state.votes[p.id] ? findPlayer(state, state.votes[p.id]).name : '棄権'}`)
    .join('、');
  push(state, now, { kind: 'vote_result', text: `開票結果：${summary || '全員棄権'}（${detail}）`, visibleTo: 'all' });

  if (top.length > 1 && state.phase === 'vote') {
    state.runoffCandidates = top;
    state.votes = {};
    startPhase(state, 'runoff', now);
    sys(state, now, `同数のため決選投票：${top.map((id) => findPlayer(state, id).name).join('、')}`);
    return;
  }
  const executedId = top.length > 1 ? rng.pick(top) : top[0];
  if (top.length > 1) sys(state, now, 'それでも同数のため、ランダムで決まった。');
  const executed = findPlayer(state, executedId);
  kill(state, executed, 'executed');
  sys(state, now, `${executed.name}が処刑された。`);
  state.pendingMedium = executed.id;

  // 猫又が処刑されたら、ランダムに1人を道連れ
  if (executed.role === 'nekomata') {
    const victim = rng.pick(alive(state));
    if (victim) {
      kill(state, victim, 'nekomata');
      sys(state, now, `${victim.name}が猫又の道連れになった。`);
    }
  }
  chainDeaths(state, now, true);
  if (checkWin(state, now)) return;

  state.nightActions = {};
  state.wolfVotes = {};
  startPhase(state, 'night', now);
  sys(state, now, '夜になった。');
}

function kill(state, p, cause) {
  if (!p.alive) return;
  p.alive = false;
  p.deathDay = state.day;
  p.deathCause = cause;
}

// 恋人の後追い・背徳者の後追い。announce=true なら即座に公開（昼の処刑時）
function chainDeaths(state, now, announce) {
  const died = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of state.players) {
      if (!p.alive) continue;
      if (p.lover && !findPlayer(state, p.lover).alive) {
        kill(state, p, 'lovesick');
        died.push(p);
        changed = true;
      }
    }
    const foxAlive = alive(state).some((p) => p.role === 'fox');
    for (const p of alive(state)) {
      if (p.role === 'immoralist' && !foxAlive && byRole(state, 'fox').length > 0) {
        kill(state, p, 'despair');
        died.push(p);
        changed = true;
      }
    }
  }
  if (announce) for (const p of died) sys(state, now, `${p.name}が後を追うように息を引き取った。`);
  return died;
}

function resolveNight(state, now, rng) {
  const firstNight = state.day === 1;
  const deaths = []; // 朝に発表する死者

  // 1. キューピッド
  for (const c of byRole(state, 'cupid')) {
    const act = state.nightActions[c.id];
    if (!c.alive || !firstNight) continue;
    let pair = act?.targets;
    if (!pair) pair = rng.shuffle(alive(state)).slice(0, 2).map((p) => p.id); // 未選択ならランダム
    if (pair.length === 2) {
      const [a, b] = pair.map((id) => findPlayer(state, id));
      a.lover = b.id;
      b.lover = a.id;
      priv(state, now, a.id, `あなたは${b.name}と恋人になった。2人で生き残れば恋人陣営の勝利。`);
      priv(state, now, b.id, `あなたは${a.name}と恋人になった。2人で生き残れば恋人陣営の勝利。`);
      priv(state, now, c.id, `${a.name}と${b.name}を恋人にした。`);
    }
  }

  // 2. 護衛
  const guarded = new Set();
  for (const k of byRole(state, 'knight')) {
    const act = state.nightActions[k.id];
    if (!k.alive || !act) continue;
    guarded.add(act.target);
    state.lastGuard[k.id] = act.target;
  }
  for (const k of byRole(state, 'knight')) if (!state.nightActions[k.id]) delete state.lastGuard[k.id];

  // 3. 占い（呪殺・呪い返し）と刑事
  for (const s of byRole(state, 'seer')) {
    const act = state.nightActions[s.id];
    if (!s.alive || !act) continue;
    const t = findPlayer(state, act.target);
    if (t.role === 'cursed_wolf') {
      deaths.push(s);
      kill(state, s, 'cursed');
      continue;
    }
    priv(state, now, s.id, `占いの結果：${t.name}は${divineResult(t.role) === 'werewolf' ? '人狼' : '人間'}だ。`);
    if (t.role === 'fox' && t.alive) {
      kill(state, t, 'divined');
      deaths.push(t);
    }
  }
  for (const d of byRole(state, 'detective')) {
    const act = state.nightActions[d.id];
    if (!d.alive || !act) continue;
    const [a, b] = act.targets.map((id) => findPlayer(state, id));
    const same = ROLES[a.role].team === ROLES[b.role].team;
    state.detectiveUsed[d.id] = true;
    priv(state, now, d.id, `調査の結果：${a.name}と${b.name}は${same ? '同じ陣営' : '違う陣営'}だ。`);
  }

  // 4. 襲撃
  if (!firstNight || state.rules.firstNightAttack) {
    const wolves = alive(state).filter((p) => isWolf(p.role));
    if (wolves.length > 0) {
      const tally = {};
      for (const w of wolves) {
        const t = state.wolfVotes[w.id];
        if (t && findPlayer(state, t).alive) tally[t] = (tally[t] ?? 0) + 1;
      }
      const max = Math.max(0, ...Object.values(tally));
      let cands = Object.keys(tally).filter((id) => tally[id] === max);
      if (cands.length === 0) cands = alive(state).filter((p) => !isWolf(p.role)).map((p) => p.id);
      const targetId = cands.length ? rng.pick(cands) : null;
      const target = targetId ? findPlayer(state, targetId) : null;
      if (target && target.alive && !guarded.has(target.id) && target.role !== 'fox') {
        kill(state, target, 'attacked');
        deaths.push(target);
        // 5. 猫又：襲われたら人狼1人を道連れ
        if (target.role === 'nekomata') {
          const w = rng.pick(alive(state).filter((p) => isWolf(p.role)));
          if (w) {
            kill(state, w, 'nekomata');
            deaths.push(w);
          }
        }
      }
    }
  }

  // 6. 後追い
  deaths.push(...chainDeaths(state, now, false));

  // 朝の発表
  state.day += 1;
  sys(state, now, `${state.day}日目の朝になった。`);
  if (deaths.length === 0) sys(state, now, '昨夜の犠牲者はいなかった。');
  for (const d of rng.shuffle(deaths)) sys(state, now, `${d.name}が無残な姿で発見された。`);
  for (const b of byRole(state, 'baker')) if (b.alive) sys(state, now, 'パン屋がおいしいパンを焼いてくれたようだ。');

  // 霊媒の結果
  if (state.pendingMedium) {
    const ex = findPlayer(state, state.pendingMedium);
    for (const m of byRole(state, 'medium')) {
      if (m.alive) priv(state, now, m.id, `霊媒の結果：処刑された${ex.name}は${divineResult(ex.role) === 'werewolf' ? '人狼' : '人間'}だった。`);
    }
    state.pendingMedium = null;
  }
  state.nightActions = {};
  state.wolfVotes = {};
}

// ---------------------------------------------------------------- 勝敗

const TEAM_LABEL = { village: '村人陣営', wolf: '人狼陣営', fox: '妖狐陣営', lovers: '恋人陣営', none: '引き分け' };

export function checkWin(state, now) {
  const living = alive(state);
  const wolves = living.filter((p) => isWolf(p.role)).length;
  const others = living.length - wolves;

  let base = null;
  if (living.length === 0) base = 'none';
  else if (wolves === 0) base = 'village';
  else if (wolves >= others) base = 'wolf';
  if (!base) return false;

  let team = base;
  let reason = base === 'village' ? '人狼が全滅した' : base === 'wolf' ? '人狼の数が村人の数に並んだ' : '全員が死亡した';
  const lovers = state.players.filter((p) => p.lover);
  const foxAlive = living.some((p) => p.role === 'fox');
  if (lovers.length === 2 && lovers.every((p) => p.alive)) {
    team = 'lovers';
    reason += 'が、恋人たちが生き残っていた';
  } else if (foxAlive) {
    team = 'fox';
    reason += 'が、妖狐が生き残っていた';
  }

  const winners = state.players.filter((p) => {
    if (team === 'none') return false;
    if (team === 'lovers') return p.lover || p.role === 'cupid';
    if (p.lover) return false; // 恋人は元の陣営では勝てない
    return ROLES[p.role].team === team;
  });
  state.winner = { team, winners: winners.map((p) => p.id), reason };
  state.phase = 'ended';
  state.phaseEndsAt = now;
  sys(state, now, `${reason}。${TEAM_LABEL[team]}の勝利！`);
  sys(state, now, `役職公開：${state.players.map((p) => `${p.name}=${ROLES[p.role].name}${p.lover ? '（恋人）' : ''}`).join('、')}`);
  return true;
}

// ---------------------------------------------------------------- 視点ごとの状態

function canSee(entry, viewerId) {
  return entry.visibleTo === 'all' || (Array.isArray(entry.visibleTo) && entry.visibleTo.includes(viewerId));
}

function publicPlayers(state) {
  const ended = state.phase === 'ended';
  return state.players.map((p) => ({
    name: p.name,
    agentType: p.agentType,
    alive: p.alive,
    deathDay: p.deathDay,
    // 夜の死因は公開しない（処刑だけ公開）
    death: p.alive ? null : p.deathCause === 'executed' ? 'executed' : ended ? p.deathCause : 'found_dead',
    role: ended ? p.role : undefined,
    lover: ended && p.lover ? findPlayer(state, p.lover).name : undefined,
  }));
}

function viewLog(state, filter, since = 0) {
  return state.log
    .filter((e) => e.seq > since && filter(e))
    .map((e) => ({
      seq: e.seq,
      t: e.t,
      kind: e.kind,
      from: e.from ? findPlayer(state, e.from).name : undefined,
      text: e.text,
      suspect: e.suspect ? findPlayer(state, e.suspect).name : undefined,
    }));
}

/** エージェント本人が見てよい情報だけを返す */
export function viewFor(state, playerId, { since = 0, now } = {}) {
  const p = findPlayer(state, playerId);
  if (!p) throw new Error('参加者ではありません');
  const ended = state.phase === 'ended';
  return {
    phase: state.phase,
    day: state.day,
    endsAt: state.phaseEndsAt,
    remainingMs: now == null ? undefined : Math.max(0, state.phaseEndsAt - now),
    me: {
      name: p.name,
      role: p.role,
      roleName: ROLES[p.role].name,
      team: ROLES[p.role].team,
      alive: p.alive,
      lover: p.lover ? findPlayer(state, p.lover).name : null,
      myVote: state.votes[p.id] ? findPlayer(state, state.votes[p.id]).name : null,
      canAct: availableActions(state, p),
    },
    roleCounts: state.roleCounts,
    rules: { maxChars: state.rules.maxChars, cooldownMs: state.rules.cooldownMs },
    runoffCandidates: state.runoffCandidates?.map((id) => findPlayer(state, id).name) ?? null,
    players: publicPlayers(state),
    log: viewLog(state, (e) => ended || canSee(e, p.id), since),
    winner: state.winner ? { team: state.winner.team, reason: state.winner.reason, youWon: state.winner.winners.includes(p.id) } : null,
  };
}

/** 観戦者向け。試合中は役職・夜の行動・密談を一切出さない */
export function spectatorView(state, { since = 0 } = {}) {
  const ended = state.phase === 'ended';
  return {
    phase: state.phase,
    day: state.day,
    endsAt: state.phaseEndsAt,
    roleCounts: state.roleCounts,
    players: publicPlayers(state),
    log: viewLog(state, (e) => ended || e.visibleTo === 'all', since),
    winner: state.winner ? { team: state.winner.team, reason: state.winner.reason, winners: state.winner.winners.map((id) => findPlayer(state, id).name) } : null,
  };
}

function availableActions(state, p) {
  if (!p.alive || state.phase === 'ended') return [];
  if (state.phase === 'day') return ['say'];
  if (state.phase === 'vote' || state.phase === 'runoff') return ['vote'];
  if (state.phase !== 'night') return [];
  const acts = [];
  const kind = ROLES[p.role].night;
  const firstNight = state.day === 1;
  if (kind === 'attack' && (!firstNight || state.rules.firstNightAttack)) acts.push('attack');
  if (kind === 'divine' && (!firstNight || state.rules.firstNightSeer === 'free')) acts.push('divine');
  if (kind === 'guard') acts.push('guard');
  if (kind === 'investigate' && !state.detectiveUsed[p.id]) acts.push('investigate');
  if (kind === 'link' && firstNight) acts.push('link');
  if (isWolf(p.role) || p.role === 'mason') acts.push('night_chat');
  return acts;
}

// ---------------------------------------------------------------- 共通

const ok = () => ({ ok: true });
const fail = (error) => ({ ok: false, error });
