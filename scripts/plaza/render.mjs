// 背景を書き出す：node scripts/plaza/render.mjs <出力フォルダ> [--chromium <パス>]
// 村の絵（public/img/village-day.webp・village-night.webp）の上に scene.mjs の SVG を重ね、5人・7人・9人の昼と夜（plaza5-day.webp など）を、ブラウザで撮って WebP にする。
// 必要なもの：playwright-core と Chromium（このリポジトリの依存には入れていない）。WebP への変換は Python の Pillow。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { W, H, sceneSvg } from "./scene.mjs";
const out = process.argv[2], ci = process.argv.indexOf("--chromium");
const { chromium } = await import(process.env.PW_CORE || "playwright-core");
const exe = ci > 0 ? process.argv[ci + 1] : undefined;
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
for (const [name, bg, night, n] of [5, 7, 9].flatMap((n) => [[`plaza${n}-day`, "village-day", false, n], [`plaza${n}-night`, "village-night", true, n]])) {
  const img = fs.readFileSync(path.join(repo, "public/img", bg + ".webp")).toString("base64");
  const html = `<html><body style="margin:0"><div style="position:relative;width:${W}px;height:${H}px"><img src="data:image/webp;base64,${img}" style="position:absolute;inset:0;width:100%;height:100%"><div style="position:absolute;inset:0">${sceneSvg({ night, n })}</div></div></body></html>`;
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(html); await page.waitForTimeout(300);
  const png = path.join(out, name + ".png");
  await page.screenshot({ path: png });
  execFileSync("python3", ["-c", `from PIL import Image;Image.open(${JSON.stringify(png)}).convert("RGB").save(${JSON.stringify(path.join(out, name + ".webp"))},quality=84,method=6)`]);
  console.log("wrote", name);
}
await browser.close();
