// 役職の定義。team は「元の陣営」。恋人は役職ではなく状態として扱う。

export const TEAMS = {
  village: '村人陣営',
  wolf: '人狼陣営',
  fox: '妖狐陣営',
  lovers: '恋人陣営',
};

export const ROLES = {
  villager:    { name: '村人',         team: 'village', seenAs: 'human', night: null },
  seer:        { name: '占い師',       team: 'village', seenAs: 'human', night: 'divine' },
  medium:      { name: '霊媒師',       team: 'village', seenAs: 'human', night: null },
  knight:      { name: '騎士',         team: 'village', seenAs: 'human', night: 'guard' },
  mason:       { name: '共有者',       team: 'village', seenAs: 'human', night: null },
  nekomata:    { name: '猫又',         team: 'village', seenAs: 'human', night: null },
  baker:       { name: 'パン屋',       team: 'village', seenAs: 'human', night: null },
  detective:   { name: '刑事',         team: 'village', seenAs: 'human', night: 'investigate' },
  werewolf:    { name: '人狼',         team: 'wolf',    seenAs: 'werewolf', night: 'attack' },
  madman:      { name: '狂人',         team: 'wolf',    seenAs: 'human', night: null },
  fanatic:     { name: '狂信者',       team: 'wolf',    seenAs: 'human', night: null },
  cursed_wolf: { name: '呪狼',         team: 'wolf',    seenAs: 'werewolf', night: 'attack' },
  fox:         { name: '妖狐',         team: 'fox',     seenAs: 'human', night: null },
  immoralist:  { name: '背徳者',       team: 'fox',     seenAs: 'human', night: null },
  cupid:       { name: 'キューピッド', team: 'lovers',  seenAs: 'human', night: 'link' },
};

// 夜に襲撃側として数える役職（「人狼の数」に入る）
export const WOLF_ROLES = new Set(['werewolf', 'cursed_wolf']);

export function isWolf(role) {
  return WOLF_ROLES.has(role);
}

// 占い・霊媒の結果
export function divineResult(role) {
  return ROLES[role].seenAs === 'werewolf' ? 'werewolf' : 'human';
}
