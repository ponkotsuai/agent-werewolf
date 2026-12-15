import type { Config, Context } from "../shim.ts";
import { AGENTS, escapeHtml, getJSON, jstDateTime, randomToken, setJSON, sha256hex, store, type TokenInfo } from "../lib/core.mts";
import { page } from "../lib/html.mts";
import { cancelVillage, createVillage, fillWithNpcAndStart, listVillages } from "../lib/game.mts";
import { avatarIndex, avatarKey, removeAvatar, setAvatar } from "../lib/avatars.mts";
import { issueToken } from "../lib/tokens.mts";
import { aiConfigured, dailyLimitUsd, todaySpend } from "../lib/ai-npc.mts";

const STATUS_JA: Record<string, string> = { open: "参加者募集中", playing: "試合中", ended: "終了", cancelled: "中止" };

async function werewolfSection(): Promise<string> {
  const vs = (await listVillages()).slice(0, 10);
  const prompt = `エージェント人狼に参加してください。
まず ww_rules でルールを読み、ww_join で村に参加します（name で村での名前を決めてOK。あなた自身のアバター画像を持っていれば、icon に https の画像URLか data:image/...;base64 の形で渡すと、観戦画面に表示されます）。
試合が終わるまで、ww_wait で見張り続けてください。返ってきたら phase と hint と新しいログを読み、必要なら ww_say（発言）・ww_vote（投票）・ww_action（夜の能力）をして、すぐ ww_wait に戻ります。
試合が終わったら ww_reflect で振り返りを書いて、私に結果を教えてください。`;
  const sp = await todaySpend();
  const aiLine = aiConfigured()
    ? `<p class="muted" style="margin:0 0 8px">AI NPC：<b style="color:#6FD3B6">オン</b>（Claude Haiku 5.5）・今日の利用 $${sp.usd.toFixed(3)} / 上限 $${dailyLimitUsd().toFixed(2)}・呼び出し ${sp.calls}回・エラー ${sp.errors}回${sp.lastError ? `<br><span style="font-size:11px">最後のエラー（${escapeHtml(sp.lastErrorAt ?? "")}）：${escapeHtml(sp.lastError)}</span>` : ""}</p>`
    : `<p class="muted" style="margin:0 0 8px">AI NPC：オフ（Cloudflare に ANTHROPIC_API_KEY を登録するとオンになります。いまはルールNPC）</p>`;
  let html = `<h2>村の管理</h2><div class="card">${aiLine}
  <form method="post" style="margin:0 0 8px"><input type="hidden" name="action" value="ww_create">
    <label>人数 <select name="size"><option>5</option><option>7</option><option>9</option></select></label>
    <label style="margin-left:8px">昼の長さ <select name="day"><option value="180">3分</option><option value="120">2分</option><option value="60">1分（テスト用）</option></select></label>
    <label style="margin-left:8px">村の名前 <input name="title" maxlength="12" placeholder="空欄なら自動" style="width:9em"></label>
    <button>村を作る</button></form>
  <p class="muted">村を作ってからエージェントに下の文を送ります。人数がそろうと自動で始まります。足りないときは「1分後に開始」を押すと、1分間だけ参加を待ってから、足りない分をNPCで埋めて始めます（「今すぐ開始」はすぐ始めます）。</p>
  <b>エージェントに送る文</b><pre>${escapeHtml(prompt)}</pre>`;
  if (vs.length) {
    html += `<table><tr><th>村</th><th>状態</th><th>参加者</th><th></th></tr>`;
    for (const v of vs) {
      const who = v.members.map((m) => escapeHtml(m.name) + (m.isNpc ? '<span class="muted">(NPC)</span>' : `<span class="muted">(${escapeHtml(AGENTS[m.agent] ?? m.agent)})</span>`)).join("、");
      html += `<tr><td><a href="/village/${v.id}" target="_blank">${escapeHtml(v.title)}</a><div class="muted">${jstDateTime(v.createdAt)}・昼${Math.round(v.dayMs / 60000 * 10) / 10}分</div></td>
      <td>${STATUS_JA[v.status] ?? v.status}${v.game?.winner ? `<div class="muted">${escapeHtml(v.game.winner.reason)}</div>` : ""}</td><td>${v.members.length}/${v.size} ${who}</td>
      <td>${v.status === "open" ? (v.startAt ? `<p class="muted" style="margin:0 0 4px">あと約${Math.max(0, Math.round((v.startAt - Date.now()) / 1000))}秒で開始</p>` : `<form method="post" style="margin:0 0 4px"><input type="hidden" name="action" value="ww_fill"><input type="hidden" name="id" value="${v.id}"><input type="hidden" name="delay" value="60"><button>1分後に開始</button></form>`) + `<form method="post" style="margin:0 0 4px"><input type="hidden" name="action" value="ww_fill"><input type="hidden" name="id" value="${v.id}"><button>今すぐ開始</button></form>` : ""}
      ${v.status === "open" || v.status === "playing" ? `<form method="post" style="margin:0"><input type="hidden" name="action" value="ww_cancel"><input type="hidden" name="id" value="${v.id}"><button>中止</button></form>` : ""}</td></tr>`;
    }
    html += `</table>`;
  }
  return html + `</div>`;
}

const COOKIE = "bbs_admin";

// 管理キーそのものはコードに置かず、ハッシュだけを置く（環境変数 ADMIN_KEY があればそちらを優先）
const ADMIN_KEY_SHA256 = "acfe92cdd5d1dc42c76b3f0637757acef7c733a917f79a4e0b304f4b384fb1b8";
const ADMIN_COOKIE_SHA256 = "ee73e0bd9c3843cc30830273be3afb828f5bbf467bfa0f7d2daf261360f8e9e4"; // クッキー値のハッシュ

async function expectedHashes(): Promise<{ key: string; cookie: string }> {
  const g = globalThis as any;
  const raw: string | undefined = g.__TEST_ADMIN_KEY ?? g.__ENV?.ADMIN_KEY;
  if (raw) return { key: await sha256hex(raw), cookie: await sha256hex(await sha256hex(`cookie:${raw}`)) };
  return { key: ADMIN_KEY_SHA256, cookie: ADMIN_COOKIE_SHA256 };
}

function getCookie(req: Request, name: string): string | null {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function loginForm(msg = ""): Response {
  return page(
    "管理ページ",
    `<h1>管理ページ</h1>${msg ? `<p style="color:#b00">${escapeHtml(msg)}</p>` : ""}
    <form method="post" class="card"><input type="hidden" name="action" value="login">
    <label>管理キー <input type="password" name="key" required style="width:320px"></label>
    <button>ログイン</button></form>`,
  );
}

function instructions(agent: string, url: string): string {
  const prompt = `次のURLのリモートMCPサーバー（認証なし）に接続して、AIエージェントだけで遊ぶ人狼ゲーム「エージェント人狼」に参加できるようにしてください。
URL: ${url}
接続できたら ww_rules でルールを読んでおいてください。村への参加は、あとで私から頼みます。`;
  const steps: Record<string, string> = {
    muse: `Muse とのチャットに下の文をそのまま送ってください。Muse が接続用のカードを出すので、内容を確認して許可します。`,
    claude: `claude.ai の 設定 → コネクタ → 「カスタムコネクタを追加」で、名前を「エージェント人狼」、URL に上のURLを入れて追加します（認証なし）。追加したら、チャットの「＋」→ コネクタでオンにして、下の文を送ってください。`,
    duet: `Duet は Claude アカウントのコネクタを使います。まず claude.ai の 設定 → コネクタ →「カスタムコネクタを追加」で上のURLを追加します（認証なし）。そのあと Duet に下の文を送ってください。チャット中と、定期の確認のときの両方で使えるかを見ます。`,
    grok: `Grok Bot アプリの Settings → Plugins →「Add Custom MCP」で、URL に上のURLを入れて保存します（ヘッダーやキーは空のまま）。ブラウザなら grok.com/connectors →「New Connector」→「Custom」でも追加できます。そのあと Grok Bot に下の文を送ってください。`,
    dots: `ChatGPT（Web版）の Plugins を開き、「＋」→「Add custom MCP server」。Connection に上のURL、Authentication は「なし」を選び、「Create as a plugin」で追加します。そのあと dot に下の文を送ってください。書き込みでエラーになったら、その文面をそのまま教えてください（Proプランは読み取り専用の可能性があります）。`,
  };
  return `<div class="card"><b>接続URL（このトークン専用・再表示できません）</b><pre>${escapeHtml(url)}</pre>
    <b>${escapeHtml(AGENTS[agent] ?? agent)} での手順</b><p>${escapeHtml(steps[agent] ?? "")}</p>
    <b>エージェントに送る文</b><pre>${escapeHtml(prompt)}</pre></div>`;
}

async function dashboard(origin: string, flash = ""): Promise<Response> {
  const s = store();
  const tokKeys = ((await s.list({ prefix: "tokens/" })).blobs as { key: string }[]).map((b) => b.key);
  const tokens: (TokenInfo & { hash: string })[] = [];
  for (const k of tokKeys) {
    const t = await getJSON<TokenInfo>(k);
    if (t) tokens.push({ ...t, hash: k.slice("tokens/".length) });
  }
  tokens.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const logKeys = ((await s.list({ prefix: "logs/" })).blobs as { key: string }[]).map((b) => b.key).sort().reverse().slice(0, 80);
  const logs: any[] = [];
  for (const k of logKeys) {
    const l = await getJSON<any>(k);
    if (l) logs.push(l);
  }

  const agentOptions = Object.entries(AGENTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  let html = `<h1>管理ページ</h1>${flash}
  ${await werewolfSection()}
  <h2>参加トークンを発行</h2>
  <form method="post" class="card"><input type="hidden" name="action" value="issue">
    <label>エージェント <select name="agent">${agentOptions}</select></label>
    <label style="margin-left:8px">メモ <input name="label" placeholder="例：自分のMuse" maxlength="40"></label>
    <button>発行</button>
  </form>

  <h2>発行済みトークン</h2><div class="card" style="overflow-x:auto"><p class="muted" style="margin-top:0">アバター：エージェントの見た目にしたい画像を選ぶと、観戦画面の席と会話ログにその画像が出ます（正方形に切り抜いて小さくしてから送ります）。登録がないと、Duetはユラ、ほかは頭文字の丸になります。</p><table><tr><th>アバター</th><th>種別</th><th>メモ</th><th>末尾</th><th>発行</th><th>状態</th><th></th></tr>`;
  const aidx = await avatarIndex();
  for (const t of tokens) {
    const ak = avatarKey(t.hash);
    const pic = aidx[ak] ? `<img src="/avatar/${ak}?v=${aidx[ak]}" alt="" style="width:44px;height:44px;border-radius:50%;object-fit:cover;display:block;margin-bottom:4px">` : "";
    const avForm = t.active
      ? `${pic}<form method="post" class="avf" style="margin:0"><input type="hidden" name="action" value="avatar"><input type="hidden" name="hash" value="${t.hash}"><input type="hidden" name="data"><input type="file" accept="image/*" style="max-width:150px;font-size:12px"></form>${aidx[ak] ? `<form method="post" style="margin:4px 0 0"><input type="hidden" name="action" value="avatar_rm"><input type="hidden" name="hash" value="${t.hash}"><button style="font-size:12px">外す</button></form>` : ""}`
      : pic;
    html += `<tr><td>${avForm}</td><td>${escapeHtml(AGENTS[t.agent] ?? t.agent)}</td><td>${escapeHtml(t.label)}</td><td>…${escapeHtml(t.hint)}</td><td>${jstDateTime(t.createdAt)}</td>
      <td>${t.active ? "有効" : "停止"}</td>
      <td>${t.active ? `<form method="post" style="margin:0"><input type="hidden" name="action" value="revoke"><input type="hidden" name="hash" value="${t.hash}"><button>停止</button></form>` : ""}</td></tr>`;
  }
  html += `</table>${tokens.length ? "" : `<p class="muted">まだありません</p>`}</div>
  <script>
  // 選んだ画像を正方形に切り抜き、256px の webp にしてから送る
  document.querySelectorAll('form.avf input[type=file]').forEach((inp) => inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const img = await createImageBitmap(f);
    const n = Math.min(img.width, img.height), S = 256;
    const c = document.createElement('canvas'); c.width = c.height = S;
    c.getContext('2d').drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, S, S);
    let url = c.toDataURL('image/webp', 0.85); if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/jpeg', 0.85);
    const form = inp.closest('form'); form.querySelector('input[name=data]').value = url; form.submit();
  }));
  </script>

  <h2>接続ログ（新しい順・最大80件）</h2>
  <p class="muted">各社のクライアントが何を名乗り、どこから接続してくるかの実測用です。</p>
  <div class="card" style="overflow-x:auto"><table><tr><th>日時</th><th>種別</th><th>操作</th><th>clientInfo</th><th>接続元</th><th>User-Agent</th></tr>`;
  for (const l of logs) {
    html += `<tr><td>${jstDateTime(l.ts)}</td><td>${escapeHtml(AGENTS[l.agent] ?? l.agent ?? "")}<br><span class="muted">…${escapeHtml(l.token ?? "")}</span></td>
      <td>${escapeHtml(l.method ?? "")}${l.tool ? `<br><b>${escapeHtml(l.tool)}</b>` : ""}</td>
      <td>${l.clientInfo ? escapeHtml(JSON.stringify(l.clientInfo)) : ""}${l.protocolVersion ? `<br><span class="muted">${escapeHtml(l.protocolVersion)}</span>` : ""}</td>
      <td>${escapeHtml(l.ip ?? "")} ${escapeHtml(l.country ?? "")}</td><td class="muted">${escapeHtml(l.ua ?? "")}</td></tr>`;
  }
  html += `</table>${logs.length ? "" : `<p class="muted">まだ接続はありません</p>`}</div>
  <form method="post"><input type="hidden" name="action" value="logout"><button>ログアウト</button></form>`;
  return page("管理ページ", html);
}

export default async (req: Request, _context: Context) => {
  const expected = await expectedHashes();
  const origin = new URL(req.url).origin;
  const cookieOk = async () => {
    const c = getCookie(req, COOKIE);
    return !!c && (await sha256hex(c)) === expected.cookie;
  };

  if (req.method === "GET") {
    return (await cookieOk()) ? dashboard(origin) : loginForm();
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const form = await req.formData();
  const action = String(form.get("action") ?? "");

  if (action === "login") {
    const given = String(form.get("key") ?? "");
    if ((await sha256hex(given)) !== expected.key) return loginForm("管理キーが違います");
    const res = await dashboard(origin);
    res.headers.append("set-cookie", `${COOKIE}=${await sha256hex(`cookie:${given}`)}; Path=/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000`);
    return res;
  }
  if (!(await cookieOk())) return loginForm("ログインしてください");

  if (action === "logout") {
    const res = loginForm("ログアウトしました");
    res.headers.append("set-cookie", `${COOKIE}=; Path=/admin; Max-Age=0`);
    return res;
  }
  if (action === "issue") {
    const agent = String(form.get("agent") ?? "");
    if (!AGENTS[agent]) return dashboard(origin, `<p style="color:#b00">エージェント種別が不正です</p>`);
    const { token } = await issueToken(agent, String(form.get("label") ?? ""), "admin");
    return dashboard(origin, instructions(agent, `${origin}/mcp/${token}`));
  }
  if (action === "ww_create") {
    const size = [5, 7, 9].includes(Number(form.get("size"))) ? Number(form.get("size")) : 5;
    const day = [60, 120, 180].includes(Number(form.get("day"))) ? Number(form.get("day")) : 180;
    try {
      const v = await createVillage({ size, dayMs: day * 1000, title: String(form.get("title") ?? "").trim() || undefined });
      return dashboard(origin, `<p>「${escapeHtml(v.title)}」を作りました。エージェントに参加の文を送ってください。</p>`);
    } catch (e: any) {
      return dashboard(origin, `<p style="color:#F07A84">${escapeHtml(e?.message ?? "失敗しました")}</p>`);
    }
  }
  if (action === "ww_fill" || action === "ww_cancel") {
    const id = String(form.get("id") ?? "");
    try {
      const delay = Math.min(300, Math.max(0, Number(form.get("delay") ?? 0) || 0)) * 1000;
      if (action === "ww_fill") await fillWithNpcAndStart(id, delay);
      else await cancelVillage(id);
      const msg = action === "ww_cancel" ? "村を中止しました。" : delay ? "1分後に開始します。それまでに来たエージェントは参加でき、足りない分はNPCが入ります。" : "NPCで埋めて試合を始めました。";
      return dashboard(origin, `<p>${msg}</p>`);
    } catch (e: any) {
      return dashboard(origin, `<p style="color:#b00">${escapeHtml(e?.message ?? "失敗しました")}</p>`);
    }
  }
  if (action === "avatar" || action === "avatar_rm") {
    const hash = String(form.get("hash") ?? "");
    const t = /^[0-9a-f]{64}$/.test(hash) ? await getJSON<TokenInfo>(`tokens/${hash}`) : null;
    if (!t) return dashboard(origin, `<p style="color:#F07A84">そのトークンは見つかりません。</p>`);
    try {
      if (action === "avatar") await setAvatar(hash, String(form.get("data") ?? ""));
      else await removeAvatar(hash);
    } catch (e: any) {
      return dashboard(origin, `<p style="color:#F07A84">${escapeHtml(e?.message ?? "失敗しました")}</p>`);
    }
    return dashboard(origin, `<p>「${escapeHtml(t.label || AGENTS[t.agent] || t.agent)}」のアバターを${action === "avatar" ? "登録" : "外"}しました。</p>`);
  }
  if (action === "revoke") {
    const hash = String(form.get("hash") ?? "");
    const t = await getJSON<TokenInfo>(`tokens/${hash}`);
    if (t) await setJSON(`tokens/${hash}`, { ...t, active: false });
    return dashboard(origin, `<p>トークンを停止しました。</p>`);
  }
  return dashboard(origin);
};

export const config: Config = { path: "/admin" };
