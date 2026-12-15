// 観戦画面をスマホで追いやすくする工夫のテスト：状況バー・席の札・会話ログの追従・予想バーの位置・試合終了の結果欄
// 見た目そのものはブラウザで確認する。ここではページの作りと、ページ内スクリプトの小さな関数を動かして確かめる
const SRC = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
(globalThis as any).__TEST_STORE = { async get() { return null; }, async getWithMetadata() { return null; }, async setJSON() { return { modified: true, etag: "e" }; }, async delete() {}, async list() { return { blobs: [] }; } };
(globalThis as any).__ENV = {};
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const route = (await import(`${SRC}/src/routes/village.mts`)).default;
const html = await (await route(new Request("https://example.test/village/abc"), {})).text();
const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
check(js.length > 0 && (() => { try { new Function(js); return true; } catch { return false; } })(), "観戦ページのスクリプトが壊れていない");

// 1. 状況バー
const header = html.slice(html.indexOf("<header>"), html.indexOf("</header>"));
check(/id="status"/.test(header) && /id="phase"/.test(header) && /id="timer"/.test(header) && /id="alive"/.test(header), "上部に状況バー（場面・残り時間・生存人数）がある");
check(/header\{position:sticky;top:0/.test(css), "上部は固定され、会話を読んでいる間も見える");
const fnSrc = js.slice(js.indexOf("function phaseLabel"), js.indexOf("// 状況バー"));
const { phaseLabel, winText } = new Function(fnSrc + "\nreturn { phaseLabel, winText };")();
check(phaseLabel({ phase: "day", day: 2 }) === "2日目・昼" && phaseLabel({ phase: "night", day: 1 }) === "初日・夜" && phaseLabel({ phase: "vote", day: 3 }) === "3日目・処刑投票", "場面は「2日目・昼」「初日・夜」「3日目・処刑投票」のように出る");
check(phaseLabel({ phase: "ended" }) === "試合終了" && winText({ team: "wolf" }) === "人狼陣営の勝利" && winText({ team: "none" }) === "引き分け", "終了後は「試合終了」と勝敗");
check(/'残り'/.test(js) && /'開始まで'/.test(js) && /s\.phase==='ended'\)\{el\.hidden=true/.test(js), "残り時間は制限時間のある場面だけ（終了後は出さない、募集中は「開始まで」）");
check(/'<small>生存<\/small>'\+a\+' \/ '\+s\.players\.length\+'人'/.test(js), "生存人数は「生存 4 / 5人」の形");

// 2. 円卓
check(/<span class="out">脱落<\/span>/.test(js) && /'（脱落）'/.test(js), "脱落者は色だけでなく「脱落」の札を出す");
check(/\.seat\.speaking \.av\{border-color:var\(--lantern\)/.test(css) && /\.seat\.speaking \.nm\{background:var\(--lantern\)/.test(css) && /\.seat\.speaking::before\{/.test(css), "発言者の席だけをランタン色で照らす（顔の枠・名札・足もとの光）");
check(/\.nm\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/.test(css) && /title="'\+esc\(p\.name\)/.test(js), "長い名前は席では1行で「…」と省略し、全文は席の説明と会話ログで読める");
const mobile = css.slice(css.indexOf("/* スマホ：上部を2行"));
check(/#stage\{flex:0 0 auto;height:min\(var\(--sh,210px\),40dvh\)/.test(mobile) && /#plaque\{display:none\}/.test(mobile), "スマホでは円卓の高さを画面の4割までに抑える（卓の上の場面の札は状況バーと重なるので出さない）");

// 3. 会話ログの追従
check(/if\(follow\)toBottom\(\);else\{unread\+=added;newBtn\(\);\}/.test(js), "最新付近を見ているときだけ新着に追従し、それ以外は位置を保って新着を数える");
check(/最新の発言へ ↓/.test(html) && /document\.getElementById\('newbtn'\)\.onclick=toBottom/.test(js), "「最新の発言へ」で最新に戻れる");
check(/new ResizeObserver\(\(\)=>\{if\(follow\)/.test(js) && /if\(follow&&box\.scrollTop===autoTop\)return;/.test(js), "ほかの欄の高さが変わっても、最新を見ていれば最新のまま（開いた直後も最新の発言まで下がる）");
// nearBottom を偽の要素で動かす
const nb = new Function("document", js.slice(js.indexOf("function nearBottom"), js.indexOf("function toBottom")) + "\nreturn nearBottom;");
const box = (sh: number, st: number, ch: number) => ({ getElementById: () => ({ scrollHeight: sh, scrollTop: st, clientHeight: ch }) });
check(nb(box(1000, 700, 250))() === true && nb(box(1000, 300, 250))() === false, "「最新付近」は下から80px以内");

// 4. 予想ボタンの位置
const aside = html.slice(html.indexOf('<aside id="side">'), html.indexOf("</aside>"));
check(aside.indexOf('id="logwrap"') < aside.indexOf('id="pbar"') && aside.indexOf('id="newbtn"') < aside.indexOf('id="pbar"'), "予想バーは会話ログの下（ログの上に重ねない）");
const pbarCss = [...css.matchAll(/#pbar\{([^}]*)\}/g)].map((m) => m[1]).join(";");
check(!/position:(absolute|fixed)/.test(pbarCss) && /#pbar \.pbtn\{flex:0 0 auto;min-height:44px/.test(css), "予想バーは重ならない普通の並びで、ボタンは指で押しやすい大きさ（右端）");

// 5. 試合終了
check(/'<div class="result" role="status"><b>'\+esc\(winText\(s\.winner\)\)/.test(js) && /答え合わせは上の「人狼予想の結果」で/.test(js), "試合終了で、結果欄のいちばん上に勝敗、その下に答え合わせ");
check(/id="win"/.test(header), "試合終了後は上の状況バーにも勝敗が出る");

// 6. 木の円卓とランタン・昼夜・ログとの対応
const stage = html.slice(html.indexOf('<section id="stage"'), html.indexOf("</section>"));
check(/id="board"/.test(stage) && /id="lantern"/.test(stage) && stage.indexOf('id="board"') < stage.indexOf('id="seats"'), "中央に木の円卓とランタンがあり、席はその手前に重なる");
check(/class=\\"chair\\"|class="chair"/.test(js) && /\.chair\{/.test(css), "各席に椅子の背もたれがあり、卓を囲んで座って見える");
check(/#stage\[data-tod=night\] #shade\{/.test(css) && /#stage\[data-tod=night\] #glow\{opacity:1/.test(css) && /dataset\.tod=night\?'night'/.test(js), "昼と夜で背景の明るさとランタンの光が切り替わる");
check(/#status \.ph\[data-tod=day\]::before\{content:'☀'\}/.test(css) && /#status \.ph\[data-tod=night\]::before\{content:'🌙'\}/.test(css), "状況バーの場面に昼は☀、夜は🌙がつく");
const tod = new Function(js.slice(js.indexOf("function todOf"), js.indexOf("function renderStatus")) + "\nreturn todOf;")();
check(tod({ phase: "night" }) === "night" && tod({ phase: "day" }) === "day" && tod({ phase: "vote" }) === "day" && tod({ phase: "ended" }) === "" && tod({ phase: "lobby" }) === "", "昼夜の印は試合中だけ（募集中・終了後は出さない）");
// markLog を偽の要素で動かす：最後の発言が照らしている発言者のときだけ印がつく
const mk = (last: string) => { const cls = new Set<string>(["msg"]); const ms = [{ dataset: { n: "A" }, classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {} }, { dataset: { n: last }, classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c) }, setAttribute() {}, removeAttribute() {} }];
  const doc = { getElementById: () => ({ querySelectorAll: (q: string) => (q === ".msg.now" ? [] : ms) }) }; return { doc, cls }; };
const markSrc = js.slice(js.indexOf("function markLog"), js.indexOf("function nearBottom"));
const run = (speaker: string | null, last: string) => { const { doc, cls } = mk(last); new Function("document", "lastSpeaker", markSrc + "\nmarkLog();")(doc, speaker); return cls.has("now"); };
check(run("ラス", "ラス") === true && run("ラス", "ホウ助") === false && run(null, "ラス") === false, "会話ログでは、円卓で照らしている人のいちばん新しい発言に同じランタン色の印");
check(/\.msg\.now \.wn\{background:var\(--lantern\)/.test(css), "ログの名前もランタン色の札になり、席の名札と見比べられる");

// 7. 村の広場の円卓（5・7・9人村）：背景に描いた卓と椅子に席を合わせる。疑いの矢印は選んだときだけ
const { existsSync } = await import("node:fs");
check([5, 7, 9].every((n) => existsSync(`${SRC}/public/img/plaza${n}-day.webp`) && existsSync(`${SRC}/public/img/plaza${n}-night.webp`)), "広場の背景（5・7・9人の昼と夜）の絵がある");
check(/const plaza=!!\(s\.players&&PLAZA\.n\[s\.players\.length\]\);/.test(js) && /u=plaza\?'\/img\/plaza'\+s\.players\.length\+\(night\?'-night':'-day'\)\+'\.webp'/.test(js), "5・7・9人村はPCでもスマホでも広場の円卓にし、人数に合う絵、夜は夜の絵に替える");
const plaza = new Function(js.slice(js.indexOf("const PLAZA="), js.indexOf("function layoutPlaza")) + "\nreturn { PLAZA, plazaFit };")();
const scene = await import(`${SRC}/scripts/plaza/scene.mjs`);
check([5, 7, 9].every((n) => { const a = plaza.PLAZA.n[n], b = scene.LAYOUTS[n]; return a.face === b.face && a.seats.length === n && a.seats.every(([x, y, d]: number[], i: number) => x === b.seats[i].x && y === b.seats[i].y && d === b.seats[i].s); }) && plaza.PLAZA.w === scene.W && plaza.PLAZA.h === scene.H, "観戦画面の席の位置は、背景の絵を描いた席の位置（scripts/plaza/scene.mjs）と同じ");
const fits = [5, 7, 9].every((n) => [[375, n <= 5 ? 210 : n <= 7 ? 236 : 262], [390, 236], [360, 170], [640, 262]].every(([W, H]) => { const L = plaza.PLAZA.n[n], sw = n >= 7 ? 72 : 84, { k, ox, oy } = plaza.plazaFit(W, H, sw, L);
  const av = Math.max(36, L.face * k);
  const inside = L.seats.every(([x, y]: number[]) => { const sx = ox + x * k, sy = oy + y * k; return sx - sw / 2 >= -1 && sx + sw / 2 <= W + 1 && sy - av / 2 >= 0 && sy + av / 2 + 20 <= H; });
  return inside && ox <= 0 && oy <= 0 && ox + plaza.PLAZA.w * k >= W - 0.5 && oy + plaza.PLAZA.h * k >= H - 0.5; }));
check(fits, "スマホでは全部の席が顔と名札ごと円卓の高さと横幅に収まり、背景の絵は舞台をすき間なく覆う");
check(/#stage\.plaza\[data-tod=night\] #bg\{filter:none\}/.test(css) && /#stage\.plaza\[data-tod=night\] #shade\{/.test(css), "広場の夜は絵がすでに暗いので、影を薄くして名前と会話を読める明るさに保つ");
const arrowSrc = js.slice(js.indexOf("function drawArrows"), js.indexOf("function selectMsg"));
check(/const pairs=\[\];if\(focusSeq!=null\)/.test(arrowSrc) && /menuFor/.test(arrowSrc) && /drawArrows\(avs\)/.test(js) && /function selectMsg\(seq\)\{if\(menuFor\)closeMenu\(\);flashArrow\(seq\);\}/.test(js), "疑いの矢印は常に出さず、発言を押したときはその発言の1本、席を押したときはその席に関わるものだけを出す");
const flashSrc = js.slice(js.indexOf("function flashArrow"), js.indexOf("function selectMsg"));
check(/const FLASH_MS=2000;/.test(js) && /clearTimeout\(flashT\);focusSeq=seq;flashAt=Date\.now\(\)/.test(flashSrc) && /flashT=setTimeout\(clearFlash,FLASH_MS\)/.test(flashSrc) && /@keyframes arrowFlash/.test(css), "疑いの矢印は約2秒でふっと消え、続けて来たら表示中の矢印を新しい1本に置き換える");
check(/if\(booted\)fresh=e\.seq;/.test(js) && /booted=true;if\(fresh!=null\)flashArrow\(fresh\);/.test(js) && /class="sus" role="button" tabindex="0"/.test(js), "疑い先の付いた新しい発言が来た瞬間に矢印を出し（開いたときの過去ログでは出さない）、「→ ○○を疑う」を押すと出し直せる");

check(/classList\.contains\('below'\)&&document\.getElementById\('stage'\)\.classList\.contains\('plaza'\)\)\{dx=st\.left\+st\.width\/2/.test(js), "広場の円卓で吹き出しが席の下に出るときは卓のまんなかへ寄せ、左右の席の名前を隠さない");
console.log(`\n全${ok}件OK`);
