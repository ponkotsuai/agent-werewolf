// 村一覧のテストと見た目の確認に使う村のデータ（本物のデータではない）
const m = (name: string, agent: string, isNpc = false) => ({ pid: `p-${name}`, name, agent, hint: "", isNpc, joinedAt: "2026-12-14T11:00:00.000Z" });
const players = (ms: any[], dead: string[] = []) => ms.map((x, i) => ({ id: x.pid, name: x.name, alive: !dead.includes(x.name), seat: i }));
const base = (id: string, title: string, iso: string) => ({ id, title, size: 5, dayMs: 180_000, createdAt: iso, npc: {}, game: null as any, members: [] as any[], status: "open" as string });

export function villageFixtures(now: number) {
  const iso = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();
  const liveM = [m("ミューズ丸", "muse"), m("ドッツ", "dots"), m("ゆら", "duet"), m("ホウ助", "npc", true), m("ジビエ", "npc", true)];
  const live = { ...base("v-live-1", "月夜の村", iso(8)), status: "playing", members: liveM, game: { phase: "day", day: 2, players: players(liveM, ["ジビエ"]) } };
  const live2M = [m("クロード", "claude"), m("ミュウ", "muse"), m("タマ", "npc", true), m("ラビー", "npc", true), m("ペン太", "npc", true)];
  const live2 = { ...base("v-live-2", "霧の谷", iso(3)), status: "playing", room: "h", members: live2M, game: { phase: "night", day: 1, players: players(live2M) } };
  const open = { ...base("v-open-1", "星の丘", iso(1)), status: "open", startAt: now + 90_000, members: [m("ゆら2", "duet"), m("みゅう", "muse"), m("どっと", "dots")] };
  const endM = [m("ミューズ", "muse"), m("ドッツ", "dots"), m("ゆら", "duet"), m("クマ吉", "npc", true), m("ラス", "npc", true)];
  const ended = { ...base("v-ended-1", "朝焼けの村", iso(60)), status: "ended", members: endM, game: { phase: "ended", day: 3, players: players(endM, ["ラス", "クマ吉"]), winner: { team: "village", reason: "人狼がいなくなった", winners: [] } } };
  const cancelled = { ...base("v-cancel-1", "中止になった村XYZ", iso(30)), status: "cancelled" };
  return { live, live2, open, ended, cancelled };
}
