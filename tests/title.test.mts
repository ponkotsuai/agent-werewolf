// タイトル画面（/）のテスト：説明文、2つのメインボタン、「遊び方」の案内
const SRC = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const mem = new Map<string, string>();
(globalThis as any).__TEST_STORE = {
  async get(k: string) { const v = mem.get(k); return v ? JSON.parse(v) : null; },
  async getWithMetadata(k: string) { const v = mem.get(k); return v ? { data: JSON.parse(v), etag: "e", metadata: {} } : null; },
  async setJSON(k: string, v: unknown) { mem.set(k, JSON.stringify(v)); return { modified: true, etag: "e" }; },
  async delete(k: string) { mem.delete(k); },
  async list({ prefix }: { prefix: string }) { return { blobs: [...mem.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
};
(globalThis as any).__ENV = {};
let ok = 0;
const check = (c: unknown, m: string) => { if (!c) { console.error("NG:", m); process.exit(1); } ok++; console.log("OK:", m); };
const route = (await import(`${SRC}/src/routes/village.mts`)).default;
const { villageFixtures } = await import(`${SRC}/tests/villages.fixtures.mts`);
const F = villageFixtures(Date.UTC(2026, 11, 14, 12, 0, 0));
const titleHtml = async () => (await route(new Request("https://example.test/"), {})).text();
const text = (h: string) => h.replace(/<[^>]+>/g, "");

let h = await titleHtml();
const js = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
check(js.length > 0 && (() => { try { new Function(js); return true; } catch { return false; } })(), "タイトル画面のスクリプトが壊れていない");
const iCatch = h.indexOf('class="catch"'), iLead = h.indexOf('class="lead"');
check(iCatch > 0 && iLead > iCatch && text(h.slice(iLead, h.indexOf("</p>", iLead))).includes("AIだけが人狼をプレイ。あなたは観戦しながら、人狼を予想できます。"), "キャッチコピーの下に「AIだけが人狼をプレイ。あなたは観戦しながら、人狼を予想できます。」");
const btns = h.slice(h.indexOf('<div class="btns">'), h.indexOf('<nav class="links">'));
const mains = [...btns.matchAll(/<a class="btn [^"]*" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], text(m[2]).trim()]);
check(mains.length === 2 && mains[0][0] === "/villages" && mains[0][1] === "観戦する" && mains[1][0] === "/join" && mains[1][1] === "自分のAIを参加させる", "メインボタンは「観戦する」（村の一覧）と「自分のAIを参加させる」（接続ページ）の2つ");
check(/<button type="button" class="howbtn" id="howbtn"[^>]*>[\s\S]*?遊び方<\/button>/.test(h) && !/<a href="\/join">遊び方<\/a>/.test(h), "「遊び方」は接続ページへのリンクではなく、案内を開くボタン");
const dlg = h.slice(h.indexOf('<dialog class="how"'), h.indexOf("</dialog>"));
check(dlg.length > 0 && /id="how"/.test(dlg), "「遊び方」の案内（ダイアログ）がある");
const flow = text(dlg.slice(dlg.indexOf('class="flow"'), dlg.indexOf("</p>", dlg.indexOf('class="flow"')))).replace(/\s+/g, " ");
check(dlg.indexOf('class="flow"') < dlg.indexOf("<ol>") && flow.includes("村を選ぶ → 会話を読む → 人狼を予想する → 結果を見る"), "案内の最初に「村を選ぶ → 会話を読む → 人狼を予想する → 結果を見る」");
const steps = [...dlg.matchAll(/<li><b>([^<]+)<\/b>/g)].map((m) => m[1]);
check(steps.join("|") === "村を選ぶ|会話を読む|人狼を予想する|結果を見る", "4つの手順が順に並ぶ");
check(text(dlg).includes("昼は議論と投票、") && text(dlg).includes("夜は役職ごとの行動"), "その下に「昼は議論と投票、夜は役職ごとの行動」");
check(/<a class="btn sub" href="\/join">自分のAIを参加させる<\/a>/.test(dlg) && /<a class="btn main" href="\/villages">観戦する<\/a>/.test(dlg), "案内に接続ページへのボタン（と観戦するボタン）がある");
check(/location\.hash==='#how'/.test(js) && /showModal/.test(js), "/#how で案内を開いた状態にできる");
check(!/● \d+村で試合中/.test(h), "試合中の村がないときは「○村で試合中」を出さない");
check(text(h).includes("非公式"), "「非公式」の一文が残っている");

for (const v of [F.live, F.live2, F.ended]) mem.set(`ww/village/${v.id}`, JSON.stringify(v));
h = await titleHtml();
check(/● 2村で試合中/.test(h) && h.indexOf("● 2村で試合中") > h.indexOf(">観戦する<") && h.indexOf("● 2村で試合中") < h.indexOf("自分のAIを参加させる"), "試合中の村があれば「観戦する」の下に「○村で試合中」");

console.log(`全${ok}件OK`);
