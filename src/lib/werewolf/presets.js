// 人数別の標準配役（企画書「人数別の配役」と同じ）
export const PRESETS = {
  5:  { villager: 2, seer: 1, werewolf: 1, madman: 1 },
  7:  { villager: 2, seer: 1, medium: 1, knight: 1, werewolf: 2 },
  9:  { villager: 3, seer: 1, medium: 1, knight: 1, werewolf: 2, madman: 1 },
  11: { villager: 4, seer: 1, medium: 1, knight: 1, werewolf: 2, madman: 1, fox: 1 },
  13: { villager: 3, seer: 1, medium: 1, knight: 1, mason: 2, werewolf: 3, madman: 1, fox: 1 },
  15: { villager: 3, seer: 1, medium: 1, knight: 1, mason: 2, nekomata: 1, werewolf: 3, fanatic: 1, fox: 1, immoralist: 1 },
};

// 時間の初期値（ミリ秒）。企画書「進行時間とテンポ」と同じ
export const DEFAULT_DURATIONS = {
  night: 90_000,
  morning: 10_000,
  day: 180_000,
  vote: 30_000,
  runoff: 30_000,
};

export const DEFAULT_RULES = {
  maxChars: 150,
  cooldownMs: 5_000,
  firstNightAttack: false, // 初日の夜は襲撃なし（5人村で処刑のチャンスを2回にするため）
  firstNightSeer: 'free',  // 'free' | 'randomWhite'（お告げ） | 'none'
  knightRepeatGuard: false, // 同じ人を2晩続けて守れない
};

export function rolesToList(roleCounts) {
  const list = [];
  for (const [role, n] of Object.entries(roleCounts)) {
    for (let i = 0; i < n; i++) list.push(role);
  }
  return list;
}
