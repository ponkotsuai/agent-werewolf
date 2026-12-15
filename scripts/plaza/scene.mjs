// 観戦画面の背景「村の広場の円卓」を描く元データ（SVG）。席の位置 SEATS は観戦画面のスクリプト（PLAZA）と同じ値を使う。
// 書き出しは render.mjs（ブラウザで村の絵の上に重ねて撮る）。座標は村の絵（1354×1161）の上のピクセル。
// 村の絵に合わせて、光は右奥から（右の面が明るく、影は左手前に落ちる）。木目・ふちの擦れ・筆のにじみはSVGのフィルターで描く。
export const W = 1354, H = 1161;
export const T = { cx: 677, cy: 735, rx: 300, ry: 96, t: 34, leg: 150 };
// 人数ごとの席：顔の中心（x, y）・奥行きの倍率 s・椅子の向き kind（back 奥／left・right 横／front 手前）。席の順は奥の中央から時計回り。
// 5人は最初に決めた配置。7人・9人は卓のまわりの楕円（中心 677,712・横 357・縦 122）に、周の長さで等間隔に置いた。
// 観戦画面のスクリプト（village.mts の PLAZA）と同じ値。変えたら両方直す（tests/spectate-ui.test.mts が照合する）
const RING = { cx: 677, cy: 712 };
const seat = (x, y) => { const dy = y - RING.cy, kind = dy < -50 ? "back" : dy > 50 ? "front" : x < RING.cx ? "left" : "right"; return { x, y, s: kind === "back" ? 0.94 : kind === "front" ? 1.06 : 1, kind }; };
export const LAYOUTS = {
  5: { face: 82, seats: [[677, 590], [892, 602], [1034, 712], [320, 712], [462, 602]].map(([x, y]) => seat(x, y)) },
  7: { face: 80, seats: [[677, 590], [902, 617], [1006, 759], [792, 828], [563, 828], [348, 760], [451, 618]].map(([x, y]) => seat(x, y)) },
  9: { face: 74, seats: [[677, 590], [853, 606], [1015, 673], [940, 795], [766, 830], [589, 830], [415, 795], [339, 673], [500, 606]].map(([x, y]) => seat(x, y)) },
};
export const SEATS = LAYOUTS[5].seats, FACE = LAYOUTS[5].face;
const SH = { dx: -0.42, dy: 0.2 }; // 影の向き：高さ1あたり左へ0.42・手前へ0.2

// 木の部材：塗り＋木目（暗）＋木目（明）。grain は横目 H／縦目 V
const wood = (d, fill, grain = "V", extra = "") =>
  `<path d="${d}" fill="${fill}" ${extra}/><path d="${d}" fill="#000" filter="url(#grain${grain})" opacity="${grain === "H" ? 0.34 : 0.5}"/><path d="${d}" fill="#000" filter="url(#hi${grain})" opacity="${grain === "H" ? 0.18 : 0.3}"/>`;
// 角柱（脚・柱）：左の面は陰、右の面は日なた。x1,y1 上 → x2,y2 下、太さ w
function post(x1, y1, x2, y2, w, lit = 1) {
  const a = w * 0.42, b = w * 0.58;
  const dark = `M${x1 - a} ${y1} L${x1 + a * 0.15} ${y1} L${x2 + a * 0.15} ${y2} L${x2 - a * 0.9} ${y2} Z`;
  const light = `M${x1 + a * 0.15} ${y1} L${x1 + b} ${y1} L${x2 + b * 0.92} ${y2} L${x2 + a * 0.15} ${y2} Z`;
  return wood(dark, "url(#postDark)") + wood(light, lit ? "url(#postLit)" : "url(#postDark)") +
    `<path d="M${x1 + b - 1} ${y1} L${x2 + b * 0.92 - 1} ${y2}" stroke="#F1CC92" stroke-width="1.6" opacity="${lit ? 0.55 : 0.2}"/>`;
}
// 地面に落ちる影：足もとの濃い影と、左手前へ伸びる薄い影
function footShadow(x, y, hgt, r = 9) {
  const ex = x + SH.dx * hgt, ey = y + SH.dy * hgt;
  return `<ellipse cx="${x - 2}" cy="${y + 2}" rx="${r * 1.5}" ry="${r * 0.55}" fill="#1E1208" opacity=".7" filter="url(#blur3)"/>
  <path d="M${x - r} ${y} L${x + r} ${y} L${ex + r * 0.6} ${ey + r * 0.4} L${ex - r * 0.9} ${ey + r * 0.3} Z" fill="#2A1A0C" opacity=".32" filter="url(#blur4)"/>`;
}

function backChair({ x, y, s }) {
  const w = 112 * s, top = y - 64 * s, l = x - w / 2, r = x + w / 2, seatY = top + 150 * s, ground = 852 + (y - 590) * 0.9;
  const pw = 13 * s;
  // 脚（卓の下からのぞく）。後ろの2本は少し細く暗い
  const legs = [[l + 8, ground - 6, 0], [r - 8, ground - 6, 0], [l + 18, ground + 8, 1], [r - 18, ground + 8, 1]].map(([lx, g, f]) =>
    footShadow(lx, g, 70, 8) + post(lx, seatY, lx, g, f ? pw : pw * 0.85, f));
  const crest = `M${l + 2} ${top + 30 * s} Q${l + 4} ${top - 2} ${x} ${top - 8 * s} Q${r - 4} ${top - 2} ${r - 2} ${top + 30 * s} L${r - 2} ${top + 44 * s} Q${x} ${top + 22 * s} ${l + 2} ${top + 44 * s} Z`;
  const slats = [-0.2, 0, 0.2].map((f) => post(x + f * w, top + 34 * s, x + f * w, seatY, 9 * s));
  return `<g>${legs.join("")}
  ${post(l + 8, top + 18 * s, l + 8, seatY, pw)}${post(r - 8, top + 18 * s, r - 8, seatY, pw)}${slats.join("")}
  ${wood(crest, "url(#crest)", "H")}<path d="${crest}" fill="none" stroke="#2E1B0D" stroke-width="1.4" opacity=".55"/>
  <path d="M${x + w * 0.1} ${top - 5 * s} Q${r - 6} ${top} ${r - 4} ${top + 26 * s}" fill="none" stroke="#F6D6A0" stroke-width="2" opacity=".6"/></g>`;
}
function sideChair({ x, y, kind }) {
  const dir = kind === "left" ? 1 : -1; // 卓のある向き
  const bx = x - dir * 30, top = y - 74, seatY = y + 84, ground = y + 206, far = x + dir * 58;
  const back = [[bx - 4, ground], [bx + dir * 24, ground + 8]], front = [[far - dir * 4, ground - 10], [far + dir * 8, ground - 2]];
  const legs = [...back, ...front].map(([lx, g], i) => footShadow(lx, g, 92, 9) + post(lx, seatY + 12, lx, g, i % 2 ? 13 : 11, i % 2));
  const seat = `M${bx - dir * 24} ${seatY + 2} L${far + dir * 14} ${seatY - 8} L${far + dir * 22} ${seatY + 10} L${bx - dir * 18} ${seatY + 22} Z`;
  const edge = `M${bx - dir * 18} ${seatY + 22} L${far + dir * 22} ${seatY + 10} L${far + dir * 22} ${seatY + 22} L${bx - dir * 18} ${seatY + 35} Z`;
  const crest = `M${bx - 28} ${top + 26} Q${bx - 27} ${top - 2} ${bx} ${top - 6} Q${bx + 27} ${top - 2} ${bx + 28} ${top + 26} L${bx + 28} ${top + 40} Q${bx} ${top + 22} ${bx - 28} ${top + 40} Z`;
  return `<g><ellipse cx="${x + dir * 4 - 34}" cy="${ground + 14}" rx="96" ry="18" fill="#2A1A0C" opacity=".38" filter="url(#blur8)"/>
  ${legs.slice(0, 2).join("")}${post(bx - 22, top + 18, bx - 22, seatY + 8, 14)}${post(bx + 22, top + 18, bx + 22, seatY + 8, 14)}
  ${[-8, 8].map((d) => post(bx + d, top + 36, bx + d, seatY + 2, 8)).join("")}
  ${wood(crest, "url(#crest)", "H")}<path d="${crest}" fill="none" stroke="#2E1B0D" stroke-width="1.4" opacity=".55"/>
  ${wood(seat, "url(#seatTop)", "H")}${wood(edge, "url(#apron)", "H")}
  <path d="M${bx - dir * 18} ${seatY + 21} L${far + dir * 22} ${seatY + 9}" stroke="#F3D19B" stroke-width="2" opacity=".55"/>
  ${legs.slice(2).join("")}</g>`;
}
// 手前の席の椅子：背もたれを後ろから見る（卓に寄せてあるので、背もたれの上は卓の手前のふちにかかる）。顔は背もたれの前に重なる。後ろの脚は背もたれの柱から地面まで、前の脚は奥に短く見える
function frontChair({ x, y, s }) {
  const w = 118 * s, top = y - 60 * s, l = x - w / 2, r = x + w / 2, seatY = top + 152 * s, ground = seatY + 94 * s, pw = 14 * s;
  const far = [[l + 22, ground - 16, 0], [r - 22, ground - 16, 1]].map(([lx, g, lit]) => footShadow(lx, g, 70, 8) + post(lx, seatY - 4, lx, g, pw * 0.8, lit));
  const near = [[l + 8, ground, 0], [r - 8, ground, 1]].map(([lx, g, lit]) => footShadow(lx, g, 110, 10) + post(lx, top + 18 * s, lx, g, pw, lit));
  const crest = `M${l + 2} ${top + 30 * s} Q${l + 4} ${top - 2} ${x} ${top - 8 * s} Q${r - 4} ${top - 2} ${r - 2} ${top + 30 * s} L${r - 2} ${top + 44 * s} Q${x} ${top + 22 * s} ${l + 2} ${top + 44 * s} Z`;
  const rail = `M${l + 6} ${seatY - 8} L${r - 6} ${seatY - 8} L${r - 6} ${seatY + 6} L${l + 6} ${seatY + 6} Z`;
  return `<g><ellipse cx="${x - 40}" cy="${ground + 12}" rx="${w * 0.75}" ry="16" fill="#2A1A0C" opacity=".36" filter="url(#blur8)"/>
  ${far.join("")}${wood(rail, "url(#apron)", "H")}${near.join("")}
  ${[-0.2, 0, 0.2].map((f) => post(x + f * w, top + 34 * s, x + f * w, seatY - 6, 9 * s, f > 0)).join("")}
  ${wood(crest, "url(#crest)", "H")}<path d="${crest}" fill="none" stroke="#2E1B0D" stroke-width="1.4" opacity=".55"/>
  <path d="M${x + w * 0.1} ${top - 5 * s} Q${r - 6} ${top} ${r - 4} ${top + 26 * s}" fill="none" stroke="#F6D6A0" stroke-width="2" opacity=".6"/></g>`;
}
function table(night) {
  const { cx, cy, rx, ry, t, leg } = T, g = cy + t + leg;
  const lp = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => [cx + sx * 0.68 * rx * Math.SQRT1_2, cy + sy * 0.6 * ry * Math.SQRT1_2 + t]);
  const legs = lp.map(([x, y], i) => { const len = leg + (i < 2 ? 22 : -26), fx = x + (x < cx ? -7 : 7); return footShadow(fx, y + len, 150, 14) + post(x, y - 18, fx, y + len, i < 2 ? 30 : 26, x > cx || i >= 2); });
  // 天板の板目：横に走る板の継ぎ目と、ところどころの節・擦り傷
  const seams = [], marks = [];
  for (let yy = cy - ry + 17, k = 0; yy < cy + ry; yy += 21, k++) seams.push(`<path d="M${cx - rx} ${yy} Q${cx} ${yy + (k % 2 ? 1.5 : -1.5)} ${cx + rx} ${yy}" stroke="#3B220F" stroke-width="2" opacity=".5"/><path d="M${cx - rx} ${yy + 2} L${cx + rx} ${yy + 2}" stroke="#E4B67C" stroke-width="1" opacity=".22"/>`);
  [[-150, -30, 9, 4], [118, 22, 7, 3], [40, -52, 6, 2.5], [-60, 48, 8, 3]].forEach(([dx, dy, a, b]) => marks.push(`<ellipse cx="${cx + dx}" cy="${cy + dy}" rx="${a}" ry="${b}" fill="#4A2A12" opacity=".55"/><ellipse cx="${cx + dx}" cy="${cy + dy}" rx="${a * 1.9}" ry="${b * 1.6}" fill="none" stroke="#4A2A12" stroke-width="1" opacity=".3"/>`));
  [[-210, 10, 46], [-20, 30, 30], [150, -20, 38], [70, 58, 26], [-120, -60, 22]].forEach(([dx, dy, len]) => marks.push(`<path d="M${cx + dx} ${cy + dy} l${len} ${-len * 0.06}" stroke="#F0CB95" stroke-width="1.2" opacity=".35"/>`));
  return `
  <ellipse cx="${cx}" cy="${g - 14}" rx="${rx * 0.92}" ry="${ry * 0.62}" fill="#1E1208" opacity=".42" filter="url(#blur14)"/>
  <ellipse cx="${cx + SH.dx * 120}" cy="${g + SH.dy * 120}" rx="${rx * 1.04}" ry="${ry * 0.72}" fill="#2A1A0C" opacity=".46" filter="url(#blur14)"/>
  ${legs.slice(2).join("")}
  <path d="M${cx - rx * 0.8} ${cy + t - 6} A${rx * 0.8} ${ry * 0.7} 0 0 0 ${cx + rx * 0.8} ${cy + t - 6} L${cx + rx * 0.8} ${cy + t + 14} A${rx * 0.8} ${ry * 0.7} 0 0 1 ${cx - rx * 0.8} ${cy + t + 14} Z" fill="#2E1A0B"/>
  ${legs.slice(0, 2).join("")}
  ${wood(`M${cx - rx} ${cy} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy} L${cx + rx} ${cy + t} A${rx} ${ry} 0 0 1 ${cx - rx} ${cy + t} Z`, "url(#band)", "H")}
  <path d="M${cx - rx} ${cy + t} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy + t}" fill="none" stroke="#1C1006" stroke-width="2.5" opacity=".7"/>
  <path d="M${cx - rx + 4} ${cy + 3} A${rx - 4} ${ry - 2} 0 0 0 ${cx + rx - 4} ${cy + 3}" fill="none" stroke="#E9BE84" stroke-width="2" opacity=".45"/>
  ${wood(`M${cx - rx} ${cy} A${rx} ${ry} 0 1 1 ${cx + rx} ${cy} A${rx} ${ry} 0 1 1 ${cx - rx} ${cy} Z`, "url(#top)", "H")}
  <g clip-path="url(#topclip)">${seams.join("")}${marks.join("")}
  <ellipse cx="${cx + 90}" cy="${cy - 30}" rx="${rx * 0.62}" ry="${ry * 0.5}" fill="#FFE6B4" opacity="${night ? 0 : 0.2}" filter="url(#blur14)"/>
  <ellipse cx="${cx}" cy="${cy - 6}" rx="${night ? 190 : 80}" ry="${night ? 66 : 30}" fill="#FFC56E" opacity="${night ? 0.5 : 0.2}" filter="url(#blur14)"/></g>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx - 1}" ry="${ry - 0.5}" fill="none" stroke="url(#rim)" stroke-width="5"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx - 9}" ry="${ry - 5}" fill="none" stroke="#3B220F" stroke-width="1.4" opacity=".35"/>`;
}
// ランタンのまわりの光（筆のにじみのフィルターの外に置く。中に入れると光の端が四角く切れる）
const lanternGlow = (night) => `<ellipse cx="${T.cx}" cy="${T.cy - 32}" rx="${night ? 120 : 52}" ry="${night ? 84 : 36}" fill="#FFC870" opacity="${night ? 0.5 : 0.22}" filter="url(#blur14)"/>`;
function lantern(night) {
  const x = T.cx, base = T.cy - 2, h = 66, w = 34, top = base - h;
  return `<ellipse cx="${x - 14}" cy="${base + 3}" rx="30" ry="7" fill="#2A160A" opacity=".5" filter="url(#blur3)"/>
  <path d="M${x - 10} ${top + 7} a10 10 0 0 1 20 0" fill="none" stroke="#2B231F" stroke-width="3.2"/>
  <path d="M${x - w / 2 - 5} ${top + 16} L${x + w / 2 + 5} ${top + 16} L${x + w / 2 - 2} ${top + 6} L${x - w / 2 + 2} ${top + 6} Z" fill="#3A302B"/>
  <path d="M${x + 2} ${top + 7} L${x + w / 2 - 2} ${top + 7} L${x + w / 2 + 4} ${top + 15}" fill="none" stroke="#8C7A6A" stroke-width="1.5" opacity=".7"/>
  <rect x="${x - w / 2}" y="${top + 16}" width="${w}" height="${h - 26}" rx="3" fill="url(#lamp)"/>
  <ellipse cx="${x}" cy="${base - 30}" rx="6" ry="10" fill="#FFF8DC" filter="url(#blur1)"/>
  <path d="M${x - w / 2} ${top + 16} v${h - 26} M${x - 6} ${top + 16} v${h - 26} M${x + 6} ${top + 16} v${h - 26} M${x + w / 2} ${top + 16} v${h - 26}" stroke="#2F2723" stroke-width="2.6"/>
  <path d="M${x + w / 2 - 1} ${top + 18} v${h - 30}" stroke="#A8968A" stroke-width="1.2" opacity=".6"/>
  <path d="M${x - w / 2 - 4} ${base - 10} L${x + w / 2 + 4} ${base - 10} L${x + w / 2} ${base} L${x - w / 2} ${base} Z" fill="#3A302B"/>`;
}
export function sceneSvg({ night = false, n = 5 } = {}) {
  const seats = LAYOUTS[n].seats;
  const back = seats.filter((s) => s.kind === "back"), side = seats.filter((s) => s.kind === "left" || s.kind === "right"), front = seats.filter((s) => s.kind === "front");
  const furniture = `${back.map(backChair).join("")}${table(night)}${side.map(sideChair).join("")}`, fronts = front.map(frontChair).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
${[1, 3, 4, 8, 14].map((b) => `<filter id="blur${b}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${b}"/></filter>`).join("")}
<filter id="grainH" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.0035 0.13" numOctaves="4" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 .17  0 0 0 0 .08  0 0 0 0 .02  2.6 0 0 0 -1.15"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<filter id="hiH" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.005 0.18" numOctaves="3" seed="21"/><feColorMatrix type="matrix" values="0 0 0 0 .95  0 0 0 0 .80  0 0 0 0 .56  2.4 0 0 0 -1.12"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<filter id="grainV" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.16 0.006" numOctaves="3" seed="5"/><feColorMatrix type="matrix" values="0 0 0 0 .17  0 0 0 0 .08  0 0 0 0 .02  2.6 0 0 0 -1.15"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<filter id="hiV" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.2 0.008" numOctaves="3" seed="13"/><feColorMatrix type="matrix" values="0 0 0 0 .95  0 0 0 0 .80  0 0 0 0 .56  2.4 0 0 0 -1.12"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<filter id="paint" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="11" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="4" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.7" result="s"/>
<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="3" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .3  0 0 0 0 .2  0 0 0 0 .1  0 0 0 .32 -.12" result="nc"/><feComposite in="nc" in2="s" operator="in" result="tex"/><feMerge><feMergeNode in="s"/><feMergeNode in="tex"/></feMerge></filter>
<filter id="nightTone" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".40 .02 .02 0 0  .02 .38 .04 0 0  .04 .06 .52 0 .02  0 0 0 1 0"/></filter>
<linearGradient id="top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8C5E38"/><stop offset=".55" stop-color="#9E6C42"/><stop offset="1" stop-color="#B07C4C"/></linearGradient>
<linearGradient id="band" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3E2512"/><stop offset=".5" stop-color="#5E3A1E"/><stop offset=".85" stop-color="#875A33"/><stop offset="1" stop-color="#6A4424"/></linearGradient>
<linearGradient id="rim" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6A4424" stop-opacity=".6"/><stop offset=".6" stop-color="#C79358" stop-opacity=".7"/><stop offset="1" stop-color="#F0C98E" stop-opacity=".9"/></linearGradient>
<linearGradient id="postDark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A2D17"/><stop offset="1" stop-color="#3A2312"/></linearGradient>
<linearGradient id="postLit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A2703F"/><stop offset="1" stop-color="#7E5430"/></linearGradient>
<linearGradient id="crest" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5A381D"/><stop offset=".6" stop-color="#8A5C34"/><stop offset="1" stop-color="#A97A48"/></linearGradient>
<linearGradient id="seatTop" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7C5230"/><stop offset="1" stop-color="#A97A48"/></linearGradient>
<linearGradient id="apron" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3E2512"/><stop offset="1" stop-color="#6A4424"/></linearGradient>
<radialGradient id="lamp" cx="50%" cy="60%" r="62%"><stop offset="0" stop-color="#FFF4C8"/><stop offset=".45" stop-color="#FFC768"/><stop offset="1" stop-color="#C9661C"/></radialGradient>
<radialGradient id="warm" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFB45C" stop-opacity=".6"/><stop offset=".5" stop-color="#FF9A40" stop-opacity=".22"/><stop offset="1" stop-color="#FF9A40" stop-opacity="0"/></radialGradient>
<clipPath id="topclip"><ellipse cx="${T.cx}" cy="${T.cy}" rx="${T.rx - 3}" ry="${T.ry - 2}"/></clipPath>
</defs>
${night
  ? `<g filter="url(#nightTone)"><g filter="url(#paint)">${furniture}</g></g>
<ellipse cx="${T.cx}" cy="${T.cy - 30}" rx="${T.rx * 1.25}" ry="${T.ry * 2.6}" fill="url(#warm)" style="mix-blend-mode:screen"/>
${lanternGlow(night)}<g filter="url(#paint)">${lantern(night)}</g>${fronts ? `<g filter="url(#nightTone)"><g filter="url(#paint)">${fronts}</g></g>` : ""}`
  : `<g filter="url(#paint)">${furniture}</g>${lanternGlow(night)}<g filter="url(#paint)">${lantern(night)}</g>${fronts ? `<g filter="url(#paint)">${fronts}</g>` : ""}`}
</svg>`;
}
