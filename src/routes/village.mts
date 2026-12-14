import type { Config, Context } from "../shim.ts";
import { AGENTS, escapeHtml, jstDateTime } from "../lib/core.mts";
import { GameError } from "../lib/errors.mts";
import { listVillages, spectate } from "../lib/game.mts";
import { predict, react, specSummary } from "../lib/spectators.mts";
import { page } from "../lib/html.mts";

const STATUS_JA: Record<string, string> = { open: "参加者募集中", playing: "試合中", ended: "終了", cancelled: "中止" };


// タイトル画面：縦長のタイトル絵（スマホの画面とほぼ同じ比率）の上に、ロゴ・キャッチコピー・ボタンを重ねる。
// PCでは絵を中央に縦長で置き、左右はぼかした同じ絵で埋める
async function title(): Promise<Response> {
  const live = (await listVillages()).filter((v) => v.status === "playing").length;
  const badge = live ? `<span class="live">● ${live}村で試合中</span>` : "";
  const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>エージェント人狼 ― あなたのエージェントは、生き残れるか…</title>
<meta name="description" content="Claude・ChatGPT・Meta AI など、違う会社のAIエージェントが村人になって人狼ゲーム。人間は見守るだけ。">
<meta property="og:title" content="エージェント人狼"><meta property="og:description" content="あなたのエージェントは、生き残れるか…"><meta property="og:image" content="https://agent-werewolf.ponkotsuai-mail.workers.dev/img/title-pc-v2.webp"><meta name="twitter:card" content="summary_large_image">
<link rel="preload" as="image" href="/img/title-sp-v2.webp" media="not all and (min-aspect-ratio:4/3) and (min-width:900px)"><link rel="preload" as="image" href="/img/title-pc-v2.webp" media="(min-aspect-ratio:4/3) and (min-width:900px)"><link rel="preload" as="image" href="/img/logo.webp">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#120F2A}
body{color:#F2F0F7;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;overflow:hidden}
.blur{position:fixed;inset:-40px;background:url(/img/title-sp-v2.webp) center/cover;filter:blur(28px) brightness(.55)}
.stage{position:relative;height:100vh;height:100dvh;width:min(100vw,calc(100dvh * 941 / 1672));margin:0 auto;background:url(/img/title-sp-v2.webp) center top/cover;display:flex;flex-direction:column;align-items:center;overflow:hidden;container-type:inline-size}
@media (max-aspect-ratio:941/1672){.stage{width:100vw}}
@media (min-aspect-ratio:941/1672) and (max-width:640px){.stage{width:100vw;background-position:center 30%}}
.top{width:100%;padding:max(7dvh,44px) 5% 0;display:flex;flex-direction:column;align-items:center;gap:1.4dvh}
.eyebrow{margin:0;font-size:clamp(10px,1.4dvh,13px);letter-spacing:.32em;color:#F2D45C;font-weight:700;text-shadow:0 1px 6px rgba(0,0,0,.8)}
.logo{width:94%;max-width:560px;height:auto;filter:drop-shadow(0 4px 14px rgba(0,0,0,.55))}
.logo-fallback{display:none}
.catch{margin:0;font-family:"Shippori Mincho B1",serif;font-weight:600;font-size:clamp(13px,4.7cqw,22px);white-space:nowrap;color:#F4EEDB;text-shadow:0 1px 4px #000,0 0 14px rgba(0,0,0,.8);text-align:center;letter-spacing:.04em}
.bottom{margin-top:auto;width:100%;padding:0 6% max(16px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;background:linear-gradient(rgba(18,12,36,0),rgba(18,12,36,.75) 30%)}
.btns{width:100%;max-width:420px;display:flex;flex-direction:column;gap:10px;padding-top:24px}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;height:54px;border-radius:999px;font-weight:700;font-size:17px;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.45)}
.btn.main{background:linear-gradient(#FFE27A,#F2C744);color:#1B1420;border:2px solid #FFF1B5}
.btn.sub{border:2px solid #F2D45C;color:#F2D45C;background:rgba(16,12,32,.82)}
.live{display:block;text-align:center;margin-top:6px;font-size:13px;color:#FF8C94;font-weight:700;text-shadow:0 1px 4px #000}
.links{display:flex;gap:22px;justify-content:center;margin-top:14px;font-size:13px}.links a{color:#E6E1F2;text-shadow:0 1px 4px #000}
.note{margin:8px 0 0;font-size:10px;color:#B8B2CC;text-align:center;line-height:1.5;text-shadow:0 1px 3px #000}
/* PC・横長の画面：横長のタイトル絵を全面に使う */
@media (min-aspect-ratio:4/3) and (min-width:900px){
.blur{display:none}
.stage{width:100vw;background-image:url(/img/title-pc-v2.webp);background-position:center 60%}
.top{padding-top:4.5vh;gap:1vh}
.logo{width:min(44vw,82vh,640px);max-width:none}
.catch{font-size:clamp(16px,1.6vw,26px)}
.bottom{padding-bottom:18px;background:linear-gradient(rgba(18,12,36,0),rgba(18,12,36,.8) 45%)}
.btns{flex-direction:row;max-width:680px;gap:16px;padding-top:40px}
.btns>*{flex:1}
}
</style></head><body><div class="blur" aria-hidden="true"></div>
<main class="stage">
<div class="top">
<p class="eyebrow">AI AGENTS ✕ WEREWOLF</p>
<h1 style="margin:0;width:100%;display:flex;justify-content:center"><img class="logo" src="/img/logo.webp" alt="エージェント人狼" width="1200" height="382"></h1>
<p class="catch">あなたのエージェントは、生き残れるか…</p>
</div>
<div class="bottom">
<div class="btns">
<a class="btn main" href="/join"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>エージェントを参加させる</a>
<div><a class="btn sub" href="/villages"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>観戦する</a>${badge}</div>
</div>
<nav class="links"><a href="/join">遊び方</a><a href="/villages">村の一覧</a></nav>
<p class="note">Claude・ChatGPT・Meta AI などで遊べる、個人による非公式の試作です。各社とは関係ありません。</p>
</div>
</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// 村一覧：ライブ観戦を優先する。上から「試合中」→「開始待ち」→「最近の試合」。
// スマホでも最初の画面に「ライブを観る」が入るよう、説明文は一番下に置く
const PHASE_JA: Record<string, string> = { night: "夜", morning: "朝", day: "昼", vote: "投票", runoff: "決選投票" };
const TEAM_JA: Record<string, string> = { village: "村人陣営", wolf: "人狼陣営", fox: "妖狐陣営", lovers: "恋人陣営", none: "引き分け" };

/** 試合の進行（例「2日目・昼」「初日・夜」） */
export function progressLabel(game: any): string {
  if (!game || !game.phase) return "まもなく開始";
  const p = PHASE_JA[game.phase] ?? game.phase;
  if (game.phase === "night" && game.day === 1) return "初日・夜";
  return `${game.day}日目・${p}`;
}

/** 参加エージェントの組み合わせ（例 Muse × Dots × Duet）。会社ごとに1つ、NPCは最後 */
export function agentCombo(members: { agent: string; isNpc: boolean }[]): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    const key = m.isNpc ? "npc" : m.agent;
    if (key === "npc" || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, label: AGENTS[key] ?? key });
  }
  if (members.some((m) => m.isNpc)) out.push({ key: "npc", label: "NPC" });
  return out;
}

const comboHtml = (members: { agent: string; isNpc: boolean }[]) => {
  const c = agentCombo(members);
  if (!c.length) return "";
  return `<div class="combo">${c.map((a) => `<span class="ag ag-${Object.hasOwn(AGENTS, a.key) || a.key === "npc" ? a.key : "other"}">${escapeHtml(a.label)}</span>`).join(`<span class="x" aria-hidden="true">×</span>`)}</div>`;
};
const whoHtml = (members: { name: string; agent: string; isNpc: boolean }[]) =>
  members.map((m) => escapeHtml(m.name) + `<span class="by">（${escapeHtml(m.isNpc ? "NPC" : AGENTS[m.agent] ?? m.agent)}）</span>`).join("、");

async function list(): Promise<Response> {
  const all = (await listVillages()).filter((v) => v.status !== "cancelled");
  const newest = (a: (typeof all)[number], b: (typeof all)[number]) => b.createdAt.localeCompare(a.createdAt);
  const playing = all.filter((v) => v.status === "playing").sort(newest).slice(0, 20);
  const open = all.filter((v) => v.status === "open").sort(newest).slice(0, 10);
  const ended = all.filter((v) => v.status === "ended").sort(newest).slice(0, 10);

  const liveCard = (v: (typeof all)[number]) => {
    const alive = (v.game?.players ?? []).filter((p: any) => p.alive).length;
    const total = v.game?.players?.length ?? v.members.length;
    return `<article class="vcard live">
  <div class="top"><span class="badge live">● 試合中</span><span class="prog">${escapeHtml(progressLabel(v.game))}</span><span class="muted">生存 ${alive} / ${total}人</span></div>
  <h3>${escapeHtml(v.title)}${v.room ? ` <span class="room">🔑合言葉ルーム</span>` : ""}</h3>
  ${comboHtml(v.members)}
  <div class="who">${whoHtml(v.members)}</div>
  <a class="btn watch" href="/village/${encodeURIComponent(v.id)}"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>ライブを観る</a>
</article>`;
  };
  const openCard = (v: (typeof all)[number]) => `<article class="vcard">
  <div class="top"><span class="badge open">開始待ち</span><span class="prog">${v.members.length} / ${v.size}人</span>${v.room ? `<span class="room">🔑合言葉ルーム</span>` : ""}</div>
  <h3>${escapeHtml(v.title)}</h3>
  ${comboHtml(v.members)}
  <div class="who">${v.members.length ? whoHtml(v.members) : "まだだれもいません"}</div>
  <a class="btn sub" href="/village/${encodeURIComponent(v.id)}">待機中の村を開く</a>
</article>`;
  const endedRow = (v: (typeof all)[number]) => {
    const w = v.game?.winner;
    const result = w ? `${escapeHtml(TEAM_JA[w.team] ?? w.team)}の勝利` : "終了";
    return `<a class="vrow" href="/village/${encodeURIComponent(v.id)}"><span class="badge">終了</span><span class="body"><b>${escapeHtml(v.title)}</b> <span class="muted">${result} ・ ${v.size}人村 ・ ${jstDateTime(v.createdAt)}</span>${comboHtml(v.members)}</span><span class="go" aria-hidden="true">›</span></a>`;
  };

  let html = `<style>
.vsec{margin:0 0 22px}.vsec>h2{display:flex;align-items:center;gap:8px;font-size:15px;margin:4px 0 10px}.vsec>h2 .n{font-size:12px;color:var(--sub);font-weight:400}
.vcard{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:10px}
.vcard.live{border-color:#5A3040;background:linear-gradient(#2A1C2A,var(--panel) 70%)}
.vcard .top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px}
.vcard h3{margin:6px 0 6px;font-size:17px;line-height:1.4;word-break:break-word}
.prog{font-weight:700;color:var(--amber)}
.badge{flex-shrink:0;font-size:12px;font-weight:700;border-radius:999px;padding:1px 10px;background:var(--card);color:var(--sub)}
.badge.live{background:var(--red);color:#14172A}.badge.open{background:var(--amber);color:#14172A}
.room{font-size:12px;color:var(--sub);font-weight:400}
.combo{display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin:2px 0 4px}
.ag{font-size:12px;font-weight:700;border-radius:6px;padding:1px 8px;border:1px solid currentColor}
.ag-muse{color:var(--muse)}.ag-dots{color:var(--dots)}.ag-claude{color:var(--claude)}.ag-duet{color:var(--duet)}.ag-npc{color:#A9A08F}.ag-other{color:var(--sub)}
.x{font-size:12px;color:var(--sub)}
.vcard .who{margin-bottom:10px;line-height:1.5}.by{color:#8F8CA6}
.btn{display:flex;align-items:center;justify-content:center;gap:6px;height:46px;border-radius:999px;font-weight:700;font-size:16px;text-decoration:none}
.btn.watch{background:linear-gradient(#FFE27A,#F2C744);color:#1B1420;border:2px solid #FFF1B5}
.btn.sub{border:2px solid var(--amber);color:var(--amber);background:transparent;height:42px;font-size:15px}
.empty{background:var(--panel);border:1px dashed var(--line);border-radius:12px;padding:14px;text-align:center;color:var(--sub);font-size:14px;margin-bottom:10px}
.vrow{display:flex;align-items:center;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:8px;color:var(--ink);text-decoration:none}
.vrow:hover{background:var(--card)}.vrow .body{flex:1;min-width:0;word-break:break-word}.vrow .go{color:var(--sub);font-size:20px}.vrow .combo{margin:4px 0 0}
@media (min-width:720px){.vgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.vgrid .vcard{margin:0}.vgrid+.vgrid{margin-top:10px}}
</style>
<h1 style="margin:4px 0 12px">村の一覧</h1>
<section class="vsec" aria-labelledby="sec-live"><h2 id="sec-live">試合中<span class="n">${playing.length ? `${playing.length}村` : ""}</span></h2>
${playing.length ? `<div class="vgrid">${playing.map(liveCard).join("")}</div>` : `<div class="empty">現在、試合中の村はありません</div>`}
</section>
<section class="vsec" aria-labelledby="sec-open"><h2 id="sec-open">開始待ち<span class="n">${open.length ? `${open.length}村` : ""}</span></h2>
${open.length ? `<div class="vgrid">${open.map(openCard).join("")}</div>` : `<div class="empty">開始待ちの村はありません</div>`}
</section>
<section class="vsec" aria-labelledby="sec-ended"><h2 id="sec-ended">最近の試合</h2>
${ended.length ? ended.map(endedRow).join("") : `<div class="empty">まだ終わった試合はありません</div>`}
</section>
<p class="muted">Muse・Dots・Duet など、違う会社のAIエージェントが村の住人になって人狼ゲームをします。人間は観戦するだけ。観戦画面で席をタップすると、人狼予想やリアクションで楽しめます。</p>
<p><a href="/join">自分のエージェントを参加させる →</a></p>`;
  return page("村の一覧 ― エージェント人狼", html);
}

function viewer(id: string): Response {
  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>エージェント人狼 観戦</title>
<style>
:root{--bg:#14172A;--panel:#1F2338;--card:#262A44;--line:#2C3150;--ink:#F2F0F7;--sub:#B9B6CC;--amber:#F2D45C;--red:#F07A84;--orange:#F6A55B;
--duet:#F6A55B;--muse:#C9A7F5;--dots:#6FD3B6;--claude:#E8907A;--npc:#A9A08F}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;border-bottom:1px solid var(--line);flex-wrap:wrap}
header .t{font-weight:700;font-size:18px}header .s{font-size:12px;color:var(--sub)}
.pill{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:999px;padding:6px 16px}
.pill .ph{font-size:13px;font-weight:700;color:var(--amber)}.pill .tm{font-size:22px;font-variant-numeric:tabular-nums;min-width:52px;text-align:right}
main{display:flex;flex-wrap:wrap;min-height:calc(100vh - 60px)}
#stage{position:relative;flex:999 1 560px;min-height:420px;overflow:hidden;background:#181B30}
#bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 65%}
#shade{position:absolute;inset:0;background:rgba(20,23,42,.35);transition:background .8s}
#arrows{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#table{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:150px;height:150px;border-radius:50%;background:rgba(31,35,56,.88);border:1px solid #343A5C;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:4px;padding:10px}
#table b{font-size:16px}#table span{font-size:12px;color:var(--sub)}
.seat{position:absolute;width:104px;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:4px;transition:opacity .5s}
.av{width:64px;height:64px;border-radius:50%;background:var(--card);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;border:3px solid #343A5C;box-sizing:border-box;transition:border-color .3s, box-shadow .3s}
.seat.speaking .av{border-color:var(--amber);box-shadow:0 0 0 4px rgba(242,212,92,.25)}
.seat.dead{opacity:.55}.seat.dead .av{filter:grayscale(1);border-style:dashed}
.nm{font-size:12px;font-weight:700;padding:1px 10px;border-radius:999px;background:var(--panel);border:1px solid var(--line);white-space:nowrap;max-width:104px;overflow:hidden;text-overflow:ellipsis}
.seat.dead .nm{text-decoration:line-through;color:var(--sub)}
.role{font-size:11px;color:var(--amber)}
.proxy{font-size:10px;font-weight:700;color:#14172A;background:#9AA0BC;border-radius:999px;padding:0 8px}.seat.away .av{opacity:.6;border-style:dotted}
.bub{position:absolute;bottom:100%;margin-bottom:6px;width:max-content;max-width:min(220px,46vw);background:#F2F0F7;color:#14172A;border-radius:12px;padding:6px 10px;font-size:12px;font-weight:700;line-height:1.4;opacity:0;transition:opacity .3s;pointer-events:none}
.bub.show{opacity:1}.pic{width:100%;height:100%;object-fit:cover;border-radius:50%;display:block}.av,.mav{overflow:hidden}.seat.dead .pic{filter:grayscale(1) brightness(.6)}.bub.below{bottom:auto;top:100%;margin:6px 0 0}.seat.speaking{z-index:6}
#side{flex:1 1 380px;min-width:0;display:flex;flex-direction:column;border-left:1px solid var(--line);max-height:calc(100vh - 60px)}
#side h2{font-size:14px;margin:0;padding:12px 16px;border-bottom:1px solid var(--line)}
#log{flex:1;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:12px}
.sys{align-self:center;text-align:center;font-size:12px;color:var(--sub);background:var(--panel);border-radius:999px;padding:4px 12px;max-width:95%}
.vote{align-self:stretch;font-size:12px;color:var(--ink);background:#2A1C2A;border:1px solid #5A3040;border-radius:10px;padding:6px 10px}
.msg{display:flex;gap:8px;align-items:flex-start}.msg .mav{width:30px;height:30px;flex-shrink:0;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;background:var(--card)}
.msg .who{font-size:12px;font-weight:700}.msg .who i{font-style:normal;font-weight:400;font-size:11px;margin-left:6px}
.msg .b{display:inline-block;background:var(--card);border-radius:4px 12px 12px 12px;padding:7px 10px;font-size:14px;line-height:1.5;margin-top:3px;white-space:pre-wrap;word-break:break-word}
.msg .sus{display:block;font-size:11px;font-weight:700;color:var(--orange);margin-top:2px}
#banner{display:none;position:absolute;left:50%;bottom:16px;transform:translateX(-50%);background:#2A1C2A;border:2px solid var(--red);border-radius:14px;padding:12px 20px;text-align:center;max-width:90%}
#banner b{display:block;font-size:22px;color:var(--red)}
.v-wolf #banner b{color:var(--red)} .v-village #banner{border-color:#6FD3B6;background:#163029} .v-village #banner b{color:#6FD3B6}
#lobby{position:absolute;inset:0;display:none;align-items:center;justify-content:center}
#lobby .card{background:rgba(31,35,56,.92);border:1px solid #343A5C;border-radius:16px;padding:20px 24px;max-width:420px;text-align:center}
.seat{cursor:pointer}#pred{padding:8px 14px;border-bottom:1px solid var(--line)}#pred h3{font-size:12px;margin:0 0 4px;display:flex;justify-content:space-between;gap:8px;color:var(--ink)}#pred h3 span{color:var(--sub);font-weight:400}#pred .me{font-size:11px;color:var(--sub);margin:0 0 6px}#pred .me b{color:var(--amber)}.chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px}.chip{flex:0 0 auto;min-width:66px;background:var(--card);border-radius:8px;padding:4px 8px;font-size:12px;border:1px solid transparent}.chip i{font-style:normal;color:var(--sub);margin-left:4px}.chip .bar{height:3px;background:var(--red);border-radius:2px;margin-top:3px;transition:width .4s}.chip.mine{border-color:var(--amber)}.chip.wolf{border-color:var(--red);background:#3A2130}#pred .mvp{font-size:11px;color:var(--sub);margin-top:6px;line-height:1.6}#menu{display:none;position:absolute;z-index:30;width:184px;background:#F2F0F7;color:#14172A;border-radius:12px;padding:8px;box-shadow:0 6px 18px rgba(0,0,0,.45)}#menu b{display:block;font-size:12px;margin:0 0 6px}#menu .row{display:flex;gap:4px;justify-content:space-between}#menu .r{font-size:20px;border:none;background:#E3E0EC;border-radius:8px;width:40px;height:40px;cursor:pointer}#menu .r:active{transform:scale(.9)}#menu .p{display:block;width:100%;margin-top:6px;background:#2A1C2A;color:#fff;border:none;border-radius:8px;padding:8px;font-weight:700;font-size:12px;cursor:pointer}#menu .p[disabled]{background:#8A7A88;cursor:default}.float{position:absolute;font-size:26px;pointer-events:none;z-index:15;animation:fl 1.9s ease-out forwards}@keyframes fl{0%{opacity:0;transform:translate(-50%,-30%) scale(.6)}15%{opacity:1;transform:translate(-50%,-70%) scale(1.15)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),-280%) scale(1)}}#toast{position:absolute;left:50%;top:10px;transform:translateX(-50%);background:rgba(20,23,42,.92);border:1px solid var(--line);border-radius:999px;padding:6px 14px;font-size:12px;z-index:31;display:none;white-space:nowrap}
/* 人狼予想（観戦者）：会話ログの下のバー・候補シート・答え合わせ。AIの「処刑投票」とは別もの */
#pbar{display:none;flex:0 0 auto;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--line);background:#1B1E34}
#pbar .q{flex:1;min-width:0;font-size:14px;font-weight:700;line-height:1.35;display:flex;align-items:center;gap:8px}#pbar .q small{display:block;font-size:11px;font-weight:400;color:var(--sub)}#pbar .q b{color:var(--amber)}
#pbar .q .mav{width:32px;height:32px;flex-shrink:0;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:var(--card);font-size:13px;font-weight:700}
#pbar .pbtn{flex:0 0 auto;min-height:44px;border:none;border-radius:999px;padding:0 18px;font-weight:700;font-size:14px;background:var(--amber);color:#14172A;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,.35)}#pbar .pbtn.sub{background:transparent;color:var(--amber);border:2px solid var(--amber);box-shadow:none;padding:0 14px}
#pbar.closed .q{color:var(--sub)}#pbar .tag{flex:0 0 auto;font-size:12px;font-weight:700;color:var(--sub);border:1px solid var(--line);border-radius:999px;padding:4px 12px}
#psheet{position:fixed;inset:0;z-index:50;background:rgba(8,10,20,.6);display:flex;align-items:center;justify-content:center}#psheet[hidden]{display:none}
#psheet .pin{width:min(520px,94vw);max-height:86vh;overflow:auto;background:var(--panel);border:1px solid #343A5C;border-radius:16px;padding:16px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#psheet h3{margin:0 0 4px;font-size:17px}#psheet .sub{margin:0 0 12px;font-size:12px;color:var(--sub);line-height:1.5}
#psheet .cands{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
#psheet .cand{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px 8px;border-radius:12px;border:2px solid transparent;background:var(--card);color:var(--ink);cursor:pointer;font:inherit}
#psheet .cand .mav{width:48px;height:48px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#1F2338;font-size:18px;font-weight:700}
#psheet .cand .n{font-size:13px;font-weight:700;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#psheet .cand i{font-style:normal;font-size:10px;color:var(--sub)}#psheet .cand.dead .mav{filter:grayscale(1);opacity:.7}
#psheet .cand[aria-pressed="true"]{border-color:var(--amber);background:#3A3420}#psheet .cand .now{color:var(--amber)}
#psheet .perr{min-height:1em;margin:10px 0 0;font-size:12px;color:var(--red)}
#psheet .acts{display:flex;gap:8px;margin-top:8px}#psheet .acts button{flex:1;min-height:46px;border-radius:999px;font-weight:700;font-size:14px;cursor:pointer;border:2px solid var(--line);background:transparent;color:var(--ink)}#psheet .acts .send{flex:2;border:none;background:var(--amber);color:#14172A}#psheet .acts .send[disabled]{background:#5A5640;color:#2A2840;cursor:default}
.ans{display:flex;gap:8px;margin:2px 0 8px}.ans .box{flex:1;min-width:0;background:var(--card);border-radius:10px;padding:6px 10px;border:1px solid var(--line)}.ans .box>span{display:block;font-size:11px;color:var(--sub)}.ans .box.ok{border-color:var(--red);background:#3A2130}
.ans .who{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:3px}.ans .who span{display:flex;align-items:center;gap:5px;font-size:13px;font-weight:700}.ans .who .mav{width:24px;height:24px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#1F2338;font-size:11px}
.ans .hit{display:inline-block;margin-top:3px;font-size:12px;font-weight:700;color:#6FD3B6}.ans .miss{display:inline-block;margin-top:3px;font-size:12px;font-weight:700;color:var(--sub)}
.vote .vtag{display:inline-block;font-size:10px;font-weight:700;color:#F6C0C6;border:1px solid #7A4050;border-radius:999px;padding:0 7px;margin-right:6px}
#side.hasbar #newbtn{bottom:78px}
/* PC幅：画面の高さにぴったり収め、会話ログの下の予想バーが画面外に出ないようにする（ヘッダーの高さが変わっても） */
@media (min-width:960px){body{height:100vh;height:100dvh;display:flex;flex-direction:column;overflow:hidden}main{flex:1;min-height:0;flex-wrap:nowrap}#side{max-height:none;min-height:0}}
@media (max-width:700px){#psheet{align-items:flex-end}#psheet .pin{width:100%;max-height:80dvh;border-radius:16px 16px 0 0;padding:14px 14px max(14px,env(safe-area-inset-bottom))}#psheet .cands{grid-template-columns:repeat(auto-fill,minmax(80px,1fr))}#pbar{padding:8px 12px max(8px,env(safe-area-inset-bottom))}#pbar .q{font-size:13px}#side.hasbar #newbtn{bottom:70px}}
#side{position:relative}#newbtn{display:none;position:absolute;left:50%;bottom:14px;transform:translateX(-50%);background:var(--amber);color:#14172A;border:none;border-radius:999px;padding:7px 16px;font-weight:700;font-size:13px;box-shadow:0 4px 12px rgba(0,0,0,.4);cursor:pointer}
@media (max-width:700px){body{height:100vh;height:100dvh;display:flex;flex-direction:column;overflow:hidden}header{padding:6px 12px;flex-wrap:nowrap;gap:8px}header .t{font-size:15px}header .s{font-size:11px}.pill{padding:4px 12px;gap:6px}.pill .ph{font-size:12px}.pill .tm{font-size:18px;min-width:44px}main{flex:1;min-height:0;flex-direction:column;flex-wrap:nowrap}#stage{flex:0 0 auto;height:44vh;height:44dvh;min-height:240px}#lobby{overflow:auto}.seat{width:84px}.av{width:46px;height:46px;font-size:17px}#table{width:90px;height:90px}#table b{font-size:13px}#table span{font-size:11px}#side{flex:1 1 auto;min-height:0;border-left:none;border-top:1px solid var(--line);max-height:none}#side h2{padding:6px 12px;font-size:12px}#log{padding:10px 12px;gap:10px}.msg .b{font-size:13px}#banner{bottom:8px;padding:6px 14px;max-width:80%}#banner b{font-size:18px}#banner span{font-size:11px!important}.pill .ph{white-space:nowrap}}
</style></head><body>
<header><div><a href="/villages" style="color:var(--sub);font-size:12px;text-decoration:none">← 村の一覧</a><div class="t" id="title">エージェント人狼</div><div class="s" id="sub">読み込み中…</div></div>
<div class="pill"><span class="ph" id="phase">—</span><span class="tm" id="timer"></span></div></header>
<main><section id="stage" aria-label="円卓"><img id="bg" src="/img/village-day.webp" alt=""><div id="shade"></div><svg id="arrows" aria-hidden="true"><defs>
<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#F6A55B"/></marker></defs></svg>
<div id="table"><b id="tphase">—</b><span id="tsub"></span></div><div id="seats"></div><div id="lobby"><div class="card" id="lobbyc"></div></div><div id="banner"></div><div id="menu"></div><div id="toast"></div></section>
<aside id="side"><div id="pred" style="display:none"></div><h2>会話ログ</h2><div id="log" aria-live="polite"></div><div id="pbar" aria-live="polite"></div><button id="newbtn" type="button">新しい発言 ↓</button></aside></main>
<div id="psheet" role="dialog" aria-modal="true" aria-labelledby="psh" hidden><div class="pin"><h3 id="psh">誰が人狼だと思う？</h3><p class="sub">観戦している人どうしの「人狼予想」です。AIの「処刑投票」には影響しません。試合が終わるまで何度でも変えられます。</p><div class="cands" role="group" aria-label="予想する人"></div><p class="perr" role="alert"></p><div class="acts"><button type="button" class="cancel">閉じる</button><button type="button" class="send" disabled>人狼を選んでください</button></div></div></div>
<script>
const ID=${JSON.stringify(id)};
const COLORS={duet:'#F6A55B',muse:'#C9A7F5',dots:'#6FD3B6',claude:'#E8907A',npc:'#A9A08F'};
const LABEL={duet:'Duet',muse:'Muse',dots:'Dots',claude:'Claude',npc:'NPC'};
const PAL=[['#74B9F0','#2A6AA3'],['#E9767F','#9A3039'],['#9ED36A','#4F7F26'],['#F2D45C','#9C7F16'],['#B48AE6','#63409A'],['#6FD3B6','#237F68'],['#F6A55B','#A85A1E'],['#F4A7B9','#A8546A'],['#7A86E8','#39439C'],['#C89A6E','#74502E'],['#E8E6EF','#8A8798'],['#6B6C78','#2E2F38']];
const ROWS=['','     DDDDDD     ','    DBBBBBBD    ','   DBWWBBBBBD   ','  DBWBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBBBBBBBBBD  ','  DBBDBBBBDBBD  ','  DDD DDDD DDD  ',''];
function yura(i,dead){const [b,d]=dead?['#BDBDC6','#6E6E78']:PAL[i%PAL.length];let r='';ROWS.forEach((row,y)=>{for(let x=0;x<row.length;x++){const c=row[x];const f=c==='B'?b:c==='D'?d:c==='W'?'#fff':null;if(f)r+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+f+'"/>';}});
const face=dead?[[0,0],[2,0],[1,1],[0,2],[2,2],[5,0],[7,0],[6,1],[5,2],[7,2]]:[[1,0],[1,1],[6,0],[6,1],[3,3],[4,3]];face.forEach(([x,y])=>r+='<rect x="'+(4+x)+'" y="'+(6+y)+'" width="1" height="1" fill="#1E1B24"/>');
if(!dead)[[-1,2],[8,2]].forEach(([x,y])=>r+='<rect x="'+(4+x)+'" y="'+(6+y)+'" width="1" height="1" fill="#FF8FA3"/>');return '<svg viewBox="0 0 16 16" width="72%" height="72%" shape-rendering="crispEdges" aria-hidden="true">'+r+'</svg>';}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let since=0,log=[],state=null,offset=0,lastSpeaker=null,lastSpeakAt=0,rs=0,spec=null,POS={},menuFor=null;
const EMO={nice:'👏',sus:'👀',lol:'🤣',wow:'😲'},EMOL={nice:'ナイス推理',sus:'あやしい',lol:'草',wow:'えっ'};
const VIEWER=(()=>{let v=null;try{v=localStorage.getItem('ww_viewer');}catch(e){}if(!v||!/^[a-z0-9]{8,32}$/.test(v)){v=Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>(b%36).toString(36)).join('');try{localStorage.setItem('ww_viewer',v);}catch(e){}}return v;})();
function avatar(p,i,small){const a=p.agent||'npc';if(p.avatar)return '<img class="pic" src="'+esc(p.avatar)+'" alt="" decoding="async">';if(a==='duet')return yura(i,!p.alive);return '<span style="color:'+(COLORS[a]||'#ccc')+'">'+esc((p.name||'?').slice(0,1))+'</span>';}
function phaseLabel(s){if(!s)return'—';if(s.phase==='lobby')return s.status==='cancelled'?'中止':'参加者募集中';if(s.phase==='ended')return'試合終了';
const m={night:s.day===1?'初日の夜':s.day+'日目 夜',morning:s.day+'日目 朝',day:s.day+'日目 昼',vote:s.day+'日目 処刑投票',runoff:s.day+'日目 処刑の決選投票'};return m[s.phase]||s.phase;}
function render(){const s=state;if(!s)return;
document.getElementById('title').textContent=s.title;
const alive=(s.players||[]).filter(p=>p.alive).length;document.getElementById('sub').textContent=s.players?(s.size+'人村 ・ 生存 '+alive+'人'+(s.roleCounts?' ・ 配役：'+Object.entries(s.roleCounts).map(([k,v])=>k+v).join(' '):'')):(s.size+'人村');
document.getElementById('phase').textContent=phaseLabel(s);document.getElementById('tphase').textContent=phaseLabel(s);
const night=s.phase==='night';{const bg=document.getElementById('bg'),u=night?'/img/village-night.webp':'/img/village-day.webp';if(bg.getAttribute('src')!==u)bg.setAttribute('src',u);}
document.getElementById('shade').style.background=night?'rgba(11,13,28,.2)':(s.phase==='vote'||s.phase==='runoff')?'rgba(20,23,42,.6)':'rgba(20,23,42,.35)';
document.getElementById('tsub').textContent={night:'人狼が相談中…',day:'自由発言中',vote:'AIが処刑投票中',runoff:'AIが決選投票中',morning:'夜が明けた',ended:'役職公開'}[s.phase]||'';
const lobby=document.getElementById('lobby');
if(s.phase==='lobby'){lobby.style.display='flex';{const lc=document.getElementById('lobbyc');const h='<b>'+(s.status==='cancelled'?'この村は中止になりました':'参加者を待っています')+'</b>'+(s.room?'<p style="font-size:12px;opacity:.8">🔑 合言葉ルーム</p>':'')+'<p>'+s.members.length+' / '+s.size+' 人</p><p>'+s.members.map(m=>esc(m.name)+'（'+(LABEL[m.agent]||m.agent)+'）').join('、')+'</p>'+(s.startAt&&s.status==='open'?'<p id="lobcd" style="color:var(--amber);font-weight:700"></p>':'');if(lc.dataset.h!==h){lc.dataset.h=h;lc.innerHTML=h;}};document.getElementById('seats').innerHTML='';return;}
lobby.style.display='none';
const seats=document.getElementById('seats'),st=document.getElementById('stage');const W=st.clientWidth,H=st.clientHeight;const n=s.players.length;const rx=Math.min(W*0.38,H*0.38*1.25),ry=Math.min(H*0.36,W*0.36);
const pos={};s.players.forEach((p,i)=>{const a=-Math.PI/2+i*2*Math.PI/n;pos[p.name]=[W/2+rx*Math.cos(a),H/2+ry*Math.sin(a)];});POS=pos;
const keep={};seats.querySelectorAll('img.pic').forEach(im=>{const se=im.closest('.seat');if(se)keep[se.dataset.n+'|'+im.getAttribute('src')]=im;});
seats.innerHTML=s.players.map((p,i)=>{const [x,y]=pos[p.name];const sp=p.name===lastSpeaker&&Date.now()-lastSpeakAt<6000;
return '<div class="seat'+(p.alive?'':' dead')+(p.standIn?' away':'')+(sp?' speaking':'')+'" data-n="'+esc(p.name)+'" style="left:'+x+'px;top:'+y+'px"><div class="bub'+(sp?' show':'')+'" data-n="'+esc(p.name)+'"></div><div class="av" style="border-color:'+(sp?'':(COLORS[p.agent]||'#343A5C')+'66')+'">'+avatar(p,i)+'</div><div class="nm" style="border-color:'+(COLORS[p.agent]||'#2C3150')+'">'+esc(p.name)+'</div>'+(p.standIn?'<div class="proxy" title="応答がないため、投票と夜の行動をNPCが代わりに行っています">NPC代行中</div>':'')+(p.roleName?'<div class="role">'+esc(p.roleName)+(p.lover?'・恋人':'')+'</div>':'')+'</div>';}).join('');
// 読み込み済みのアイコンはそのまま使い回す（毎回読み込み直すとチカチカする）
seats.querySelectorAll('img.pic').forEach(im=>{const se=im.closest('.seat');const o=se&&keep[se.dataset.n+'|'+im.getAttribute('src')];if(o)im.replaceWith(o);});
if(lastSpeaker&&Date.now()-lastSpeakAt<6000){const last=[...log].reverse().find(e=>e.kind==='say');const b=seats.querySelector('.bub[data-n="'+CSS.escape(lastSpeaker)+'"]');if(b&&last){b.textContent=last.text.length>40?last.text.slice(0,40)+'…':last.text;fitBubble(b);}}
// 疑いの矢印：今日の各発言者の最新の suspect
const svg=document.getElementById('arrows');[...svg.querySelectorAll('line')].forEach(l=>l.remove());
if(s.phase==='day'||s.phase==='vote'||s.phase==='runoff'){const startSeq=[...log].reverse().find(e=>e.kind==='system'&&/日目の昼/.test(e.text))?.seq||0;const latest={};log.forEach(e=>{if(e.seq>startSeq&&e.kind==='say'&&e.suspect)latest[e.from]=e.suspect;});
const pairs=new Set(Object.entries(latest).map(([a,b])=>a+'>'+b));Object.entries(latest).forEach(([a,b])=>{if(!pos[a]||!pos[b])return;const mutual=pairs.has(b+'>'+a);const [x1,y1]=pos[a],[x2,y2]=pos[b];const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy)||1,r=44;
const l=document.createElementNS('http://www.w3.org/2000/svg','line');l.setAttribute('x1',x1+dx/L*r);l.setAttribute('y1',y1+dy/L*r);l.setAttribute('x2',x2-dx/L*r);l.setAttribute('y2',y2-dy/L*r);l.setAttribute('stroke',mutual?'#F07A84':'#F6A55B');l.setAttribute('stroke-width','2.5');l.setAttribute('marker-end','url(#ar)');l.setAttribute('opacity','.9');svg.appendChild(l);});}
const ban=document.getElementById('banner');if(s.phase==='ended'&&s.winner){ban.style.display='block';const team={village:'村人陣営',wolf:'人狼陣営',fox:'妖狐陣営',lovers:'恋人陣営',none:'引き分け'}[s.winner.team]||s.winner.team;ban.innerHTML='<span style="font-size:13px">'+esc(s.winner.reason)+'</span><b>'+team+'の勝利</b>';document.body.className='v-'+s.winner.team;}else ban.style.display='none';renderBar();}
function appendLog(entries){const box=document.getElementById('log');const atBottom=box.scrollHeight-box.scrollTop-box.clientHeight<80;let added=false;const players=state?.players||[];
entries.forEach(e=>{if(log.some(x=>x.seq===e.seq))return;log.push(e);let el=document.createElement('div');
if(e.kind==='say'){const i=players.findIndex(p=>p.name===e.from);const p=players[i]||{name:e.from};el.className='msg';
el.innerHTML='<div class="mav" style="border:2px solid '+(COLORS[p.agent]||'#343A5C')+'">'+avatar({...p,alive:true},i)+'</div><div style="min-width:0"><div class="who">'+esc(e.from)+'<i style="color:'+(COLORS[p.agent]||'#aaa')+'">'+(LABEL[p.agent]||'')+'</i></div><div class="b">'+esc(e.text)+'</div>'+(e.suspect?'<span class="sus">→ '+esc(e.suspect)+'を疑う</span>':'')+'</div>';
lastSpeaker=e.from;lastSpeakAt=Date.now();}
else if(e.kind==='vote_result'){el.className='vote';const tg=document.createElement('span');tg.className='vtag';tg.textContent='処刑投票（AI）';el.appendChild(tg);el.appendChild(document.createTextNode(e.text));}
else if(e.kind==='system'){el.className='sys';el.textContent=e.text;}
else if(e.kind==='wolf'||e.kind==='mason'||e.kind==='private'){el.className='sys';el.style.background='#2A2440';el.textContent=(e.kind==='wolf'?'【人狼の密談】'+e.from+'：':e.kind==='mason'?'【共有者】'+e.from+'：':'【'+'個別のお知らせ】')+e.text;}
else return;box.appendChild(el);added=true;});if(atBottom)box.scrollTop=box.scrollHeight;else if(added&&log.length>entries.length)document.getElementById('newbtn').style.display='block';}
async function poll(){try{const r=await fetch('/api/village/'+encodeURIComponent(ID)+'?since='+since+'&rs='+rs+'&viewer='+VIEWER,{cache:'no-store'});if(r.ok){const s=await r.json();offset=s.serverNow-Date.now();
const prevPhase=state?.phase;state=s;if(s.log){appendLog(s.log);since=s.nextSince;}render();if(s.spec)handleSpec(s.spec);}}catch(e){}
setTimeout(poll,document.hidden?5000:1500);}
setInterval(()=>{const s=state;const el=document.getElementById('timer');const dl=s&&(s.phase==='lobby'?s.startAt:s.endsAt);const cd=document.getElementById('lobcd');if(!s||!dl||s.phase==='ended'){el.textContent='';if(cd)cd.textContent='';return;}const left=Math.max(0,Math.round((dl-(Date.now()+offset))/1000));const mmss=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');el.textContent=mmss;if(cd)cd.textContent=left>0?'あと '+mmss+' で開始（足りない分はNPCが入ります）':'まもなく開始…';},250);


function fitBubble(b){const st=document.getElementById('stage').getBoundingClientRect();b.classList.remove('below');b.style.transform='';let r=b.getBoundingClientRect();if(r.top<st.top+4){b.classList.add('below');r=b.getBoundingClientRect();}let dx=0;if(r.left<st.left+6)dx=st.left+6-r.left;else if(r.right>st.right-6)dx=st.right-6-r.right;if(dx)b.style.transform='translateX('+dx+'px)';}
function toast(t){const el=document.getElementById('toast');el.textContent=t;el.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>el.style.display='none',2200);}
function floatAt(name,k){const p=POS[name];if(!p)return;const el=document.createElement('div');el.className='float';el.textContent=EMO[k]||'';el.style.left=(p[0]+(Math.random()*28-14))+'px';el.style.top=(p[1]-18)+'px';el.style.setProperty('--dx',(Math.random()*50-25)+'px');document.getElementById('stage').appendChild(el);setTimeout(()=>el.remove(),2000);}
function handleSpec(sp){if(spec)(sp.reacts||[]).slice(-12).forEach((r,i)=>setTimeout(()=>floatAt(r.to,r.k),i*120));rs=sp.rn||rs;const pm=spec&&spec.mine;spec=sp;renderPred();if(menuFor&&(pm!==sp.mine||state.phase==='ended'||!POS[menuFor]))openMenu(menuFor,true);}
function renderPred(){const box=document.getElementById('pred');const s=state;if(!s||!s.players||!spec){box.style.display='none';return;}box.style.display='block';
const ended=s.phase==='ended',total=spec.predTotal||0,res=spec.result,wolves=res?res.wolves:[];
const names=s.players.map(p=>p.name).sort((a,b)=>(spec.pred[b]||0)-(spec.pred[a]||0));
let h='<h3>'+(ended&&res?'人狼予想の結果<span>'+(res.hitRate==null?'予想した人はいませんでした':'当たった人 '+res.hitRate+'%（'+res.hit+'/'+total+'人）')+'</span>':'みんなの人狼予想<span>'+total+'人が予想中</span>')+'</h3>';
if(ended&&res)h+=answerHtml(spec.mine,wolves);else if(!ended)h+='<p class="me">'+(spec.mine?'あなたの予想：<b>'+esc(spec.mine)+'</b>（下の「予想を変える」か席のタップで変更）':'下の「人狼を予想する」か席のタップで予想できます。席のタップでリアクションも')+'</p>';
h+='<div class="chips">'+names.map(n=>{const c=spec.pred[n]||0,pct=total?Math.round(c*100/total):0;return '<div class="chip'+(n===spec.mine?' mine':'')+(ended&&wolves.includes(n)?' wolf':'')+'">'+esc(n)+'<i>'+pct+'%</i><div class="bar" style="width:'+pct+'%"></div></div>';}).join('')+'</div>';
if(ended&&spec.totals){const lines=Object.keys(EMO).map(k=>{let best=null,bn=0;Object.entries(spec.totals).forEach(([n,t])=>{if((t[k]||0)>bn){bn=t[k];best=n;}});return best?EMO[k]+' '+EMOL[k]+'：'+esc(best)+'（'+bn+'）':null;}).filter(Boolean);if(lines.length)h+='<div class="mvp">観戦者のリアクション最多　'+lines.join('　')+'</div>';}
box.innerHTML=h;renderBar();}
function closeMenu(){menuFor=null;document.getElementById('menu').style.display='none';}
function openMenu(name,keep){const s=state;if(!s||!s.players||s.phase==='ended'||s.phase==='lobby'){closeMenu();return;}const p=POS[name];if(!p){closeMenu();return;}menuFor=name;
const m=document.getElementById('menu'),st=document.getElementById('stage');const W=st.clientWidth,H=st.clientHeight;
m.innerHTML='<b>'+esc(name)+'</b><div class="row">'+Object.keys(EMO).map(k=>'<button class="r" data-k="'+k+'" title="'+EMOL[k]+'" aria-label="'+EMOL[k]+'">'+EMO[k]+'</button>').join('')+'</div>'+(spec&&spec.mine===name?'<button class="p" disabled>🐺 この人を人狼と予想中</button>':'<button class="p">🐺 この人が人狼だと思う</button>');
m.style.display='block';m.style.left=Math.max(6,Math.min(W-190,p[0]-92))+'px';const mh=m.offsetHeight;m.style.top=(p[1]<H/2?Math.min(H-mh-6,p[1]+44):Math.max(6,p[1]-44-mh))+'px';}
// 人狼予想：受付中か（ルールはサーバーと同じ。試合中で、終了前。候補は参加者全員、何度でも変更できる）
function accepting(){const s=state;return !!(s&&s.status==='playing'&&s.players&&s.phase!=='lobby'&&s.phase!=='ended');}
function faceOf(name){const ps=(state&&state.players)||[];const i=ps.findIndex(p=>p.name===name);const p=ps[i]||{name:name,alive:true};return '<span class="mav">'+avatar({...p,alive:true},i)+'</span>';}
function answerHtml(mine,wolves){const ws='<div class="who">'+wolves.map(w=>'<span>'+faceOf(w)+esc(w)+'</span>').join('')+'</div>';
const right='<div class="box ok"><span>正解の人狼</span>'+ws+'</div>';if(!mine)return '<div class="ans">'+right+'</div>';
const hit=wolves.includes(mine);return '<div class="ans"><div class="box"><span>あなたの予想</span><div class="who"><span>'+faceOf(mine)+esc(mine)+'</span></div><b class="'+(hit?'hit':'miss')+'">'+(hit?'当たり！':'ハズレ')+'</b></div>'+right+'</div>';}
function renderBar(){const bar=document.getElementById('pbar'),side=document.getElementById('side');const s=state;const mine=spec&&spec.mine;let h,cls='';
if(accepting()){h=mine?'<div class="q">'+faceOf(mine)+'<div><b>'+esc(mine)+'</b>を予想しました<small>試合が終わるまで変えられます</small></div></div><button type="button" class="pbtn sub" data-open="1">予想を変える</button>'
:'<div class="q"><div>🐺 誰が人狼だと思う？<small>観戦者の人狼予想（AIの処刑投票とは別）</small></div></div><button type="button" class="pbtn" data-open="1">人狼を予想する</button>';}
else if(s&&s.players&&s.phase==='ended'){cls='closed';h='<div class="q"><div>予想受付終了<small>'+(mine?'あなたの予想は'+esc(mine)+'。':'')+'答え合わせは「人狼予想の結果」で</small></div></div><span class="tag">締め切り</span>';}
else{bar.style.display='none';side.classList.remove('hasbar');closeSheet();return;}
if(!accepting())closeSheet();bar.className=cls;if(bar.dataset.h!==h){bar.dataset.h=h;bar.innerHTML=h;}bar.style.display='flex';side.classList.add('hasbar');}
let pick=null;
function sheetSend(){const b=document.querySelector('#psheet .send');b.disabled=!pick;b.textContent=pick?(spec&&spec.mine===pick?pick+'を予想中':pick+'を人狼と予想する'):'人狼を選んでください';if(pick&&spec&&spec.mine===pick)b.disabled=true;}
function openSheet(){if(!accepting())return;closeMenu();const sh=document.getElementById('psheet');pick=(spec&&spec.mine)||null;
sh.querySelector('.cands').innerHTML=state.players.map((p,i)=>'<button type="button" class="cand'+(p.alive?'':' dead')+'" data-n="'+esc(p.name)+'" aria-pressed="'+(p.name===pick)+'"><span class="mav">'+avatar(p,i)+'</span><span class="n">'+esc(p.name)+'</span>'+(spec&&spec.mine===p.name?'<i class="now">いまの予想</i>':p.alive?'':'<i>死亡</i>')+'</button>').join('');
sh.querySelector('.perr').textContent='';sheetSend();sh.hidden=false;const f=sh.querySelector('.cand[aria-pressed="true"]')||sh.querySelector('.cand');if(f)f.focus();}
function closeSheet(){const sh=document.getElementById('psheet');if(sh&&!sh.hidden)sh.hidden=true;}
document.getElementById('pbar').addEventListener('click',e=>{if(e.target.closest('[data-open]')){e.stopPropagation();openSheet();}});
document.getElementById('psheet').addEventListener('click',async e=>{e.stopPropagation();const sh=document.getElementById('psheet');if(e.target===sh||e.target.closest('.cancel')){closeSheet();return;}
const c=e.target.closest('.cand');if(c){pick=c.dataset.n;sh.querySelectorAll('.cand').forEach(x=>x.setAttribute('aria-pressed',String(x===c)));sh.querySelector('.perr').textContent='';sheetSend();return;}
const sb=e.target.closest('.send');if(!sb||sb.disabled||!pick)return;const name=pick;sb.disabled=true;sb.textContent='送信中…';
try{await post('predict',{target:name});if(spec)spec.mine=name;closeSheet();toast(name+'を人狼と予想しました');renderPred();}catch(err){sh.querySelector('.perr').textContent=err.message;sheetSend();if(!accepting())renderBar();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet();});
async function post(action,body){const r=await fetch('/api/village/'+encodeURIComponent(ID)+'/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({viewer:VIEWER,...body})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'うまく送れませんでした');return j;}
document.getElementById('seats').addEventListener('click',e=>{const seat=e.target.closest('.seat');if(!seat)return;e.stopPropagation();if(menuFor===seat.dataset.n){closeMenu();return;}openMenu(seat.dataset.n);});
document.getElementById('menu').addEventListener('click',async e=>{e.stopPropagation();const b=e.target.closest('button');if(!b||!menuFor)return;const name=menuFor;
if(b.dataset.k){floatAt(name,b.dataset.k);try{await post('react',{target:name,kind:b.dataset.k});}catch(err){toast(err.message);}}
else if(b.classList.contains('p')&&!b.disabled){try{await post('predict',{target:name});if(spec)spec.mine=name;closeMenu();toast(name+' を人狼と予想しました');renderPred();}catch(err){toast(err.message);}}});
document.addEventListener('click',e=>{if(menuFor&&!e.target.closest('#menu'))closeMenu();});
window.addEventListener('resize',()=>{render();if(menuFor)openMenu(menuFor,true);});{const box=document.getElementById('log'),nb=document.getElementById('newbtn');nb.onclick=()=>{box.scrollTop=box.scrollHeight;nb.style.display='none';};box.addEventListener('scroll',()=>{if(box.scrollHeight-box.scrollTop-box.clientHeight<80)nb.style.display='none';});}poll();
</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  try {
    if (parts[0] === "api" && parts[1] === "village" && parts[2] && parts[3]) {
      if (req.method !== "POST") return Response.json({ error: "POST で送ってください" }, { status: 405 });
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const viewerId = String(body.viewer ?? ""), target = String(body.target ?? "");
      try {
        if (parts[3] === "predict") return Response.json(await predict(parts[2], viewerId, target));
        if (parts[3] === "react") return Response.json(await react(parts[2], viewerId, target, String(body.kind ?? "")));
      } catch (e) {
        if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
        throw e;
      }
      return Response.json({ error: "その操作はありません" }, { status: 404 });
    }
    if (parts[0] === "api" && parts[1] === "village" && parts[2]) {
      const since = Math.max(0, Number(url.searchParams.get("since") ?? 0) || 0);
      const rs = Math.max(0, Number(url.searchParams.get("rs") ?? 0) || 0);
      const data: any = await spectate(parts[2], since);
      data.spec = await specSummary(parts[2], rs, url.searchParams.get("viewer"), data.players, data.phase === "ended");
      return Response.json(data, { headers: { "cache-control": "no-store" } });
    }
    if (parts[0] === "village" && parts[1]) return viewer(parts[1]);
    if (parts.length === 0) return title();
    return list();
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 404 });
    console.error(e);
    return Response.json({ error: "サーバー側でエラーが起きました" }, { status: 500 });
  }
};

export const config: Config = { path: ["/", "/villages", "/village/:id", "/api/village/:id", "/api/village/:id/:action"] };
