// 観戦画面の背景「村の広場の円卓」を描く元データ（SVG）。席の位置 SEATS は観戦画面のスクリプトと同じ値を使う。
// 書き出しは render.mjs（ブラウザで村の絵の上に重ねて撮る）。座標は村の絵（1354×1161）の上のピクセル。
export const W = 1354, H = 1161;
export const T = { cx: 677, cy: 735, rx: 300, ry: 96, t: 30, leg: 150 };
// 顔の中心と顔の大きさ（席の順：奥の中央 → 奥の右 → 右 → 左 → 奥の左。時計回り）
export const SEATS = [
  { x: 677, y: 590, s: 0.94, kind: "back" },
  { x: 892, y: 602, s: 0.94, kind: "back" },
  { x: 1034, y: 712, s: 1, kind: "right" },
  { x: 320, y: 712, s: 1, kind: "left" },
  { x: 462, y: 602, s: 0.94, kind: "back" },
];
export const FACE = 82;

function backChair({ x, y, s }) {
  const w = 116 * s, h = 150 * s, top = y - 62 * s;
  const l = x - w / 2, r = x + w / 2;
  return `<g filter="url(#soft)"><path d="M${l + 6} ${top + h} L${l + 6} ${top + 26 * s} Q${l + 6} ${top} ${x} ${top - 4 * s} Q${r - 6} ${top} ${r - 6} ${top + 26 * s} L${r - 6} ${top + h}" fill="none" stroke="#3E2312" stroke-width="${16 * s}" stroke-linecap="round"/>
  <path d="M${l + 6} ${top + h} L${l + 6} ${top + 26 * s} Q${l + 6} ${top} ${x} ${top - 4 * s} Q${r - 6} ${top} ${r - 6} ${top + 26 * s} L${r - 6} ${top + h}" fill="none" stroke="url(#woodV)" stroke-width="${11 * s}" stroke-linecap="round"/>
  <rect x="${l + 12}" y="${top + 34 * s}" width="${w - 24}" height="${12 * s}" rx="4" fill="#6B3E1E" stroke="#3E2312" stroke-width="2"/>
  ${[-0.22, 0, 0.22].map((f) => `<rect x="${x + f * w - 5 * s}" y="${top + 44 * s}" width="${10 * s}" height="${h - 44 * s}" fill="#7A4826" stroke="#3E2312" stroke-width="2"/>`).join("")}</g>`;
}
function sideChair({ x, y, kind }) {
  const dir = kind === "left" ? 1 : -1; // 卓の方向
  const bx = x - dir * 30, top = y - 72, seatY = y + 86, ground = 918;
  const seatFar = x + dir * 58;
  return `<g filter="url(#soft)">
  <ellipse cx="${x + dir * 6 + 14}" cy="${ground + 2}" rx="80" ry="17" fill="#24160A" opacity=".55" filter="url(#blur8)"/>
  ${[[bx - 4, seatY + 6, ground], [seatFar - dir * 6, seatY + 2, ground - 10], [bx + dir * 26, seatY + 12, ground + 6], [seatFar + dir * 4, seatY + 10, ground - 2]].map(([lx, y1, y2]) => `<ellipse cx="${lx + 3}" cy="${y2 + 3}" rx="10" ry="4" fill="#1A0F06" opacity=".6" filter="url(#blur4)"/><path d="M${lx} ${y1} L${lx} ${y2}" stroke="#3E2312" stroke-width="12" stroke-linecap="round"/><path d="M${lx} ${y1} L${lx} ${y2}" stroke="url(#woodV)" stroke-width="7" stroke-linecap="round"/>`).join("")}
  <path d="M${bx - dir * 22} ${seatY} L${seatFar + dir * 14} ${seatY - 8} L${seatFar + dir * 20} ${seatY + 10} L${bx - dir * 18} ${seatY + 22} Z" fill="url(#woodTop)" stroke="#3E2312" stroke-width="3" stroke-linejoin="round"/>
  <path d="M${bx - dir * 18} ${seatY + 22} L${seatFar + dir * 20} ${seatY + 10} L${seatFar + dir * 20} ${seatY + 20} L${bx - dir * 18} ${seatY + 32} Z" fill="#4E2C14" stroke="#3E2312" stroke-width="2"/>
  <path d="M${bx - 26} ${seatY + 4} L${bx - 26} ${top + 24} Q${bx - 26} ${top} ${bx} ${top - 4} Q${bx + 26} ${top} ${bx + 26} ${top + 24} L${bx + 26} ${seatY + 4}" fill="none" stroke="#3E2312" stroke-width="16" stroke-linecap="round"/>
  <path d="M${bx - 26} ${seatY + 4} L${bx - 26} ${top + 24} Q${bx - 26} ${top} ${bx} ${top - 4} Q${bx + 26} ${top} ${bx + 26} ${top + 24} L${bx + 26} ${seatY + 4}" fill="none" stroke="url(#woodV)" stroke-width="11" stroke-linecap="round"/>
  <rect x="${bx - 20}" y="${top + 30}" width="40" height="11" rx="4" fill="#6B3E1E" stroke="#3E2312" stroke-width="2"/>
  ${[-9, 9].map((d) => `<rect x="${bx + d - 4}" y="${top + 40}" width="8" height="${seatY - top - 40}" fill="#7A4826" stroke="#3E2312" stroke-width="2"/>`).join("")}</g>`;
}
function table(night) {
  const { cx, cy, rx, ry, t, leg } = T;
  const lp = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => [cx + sx * 0.7 * rx * Math.SQRT1_2, cy + sy * 0.7 * ry * Math.SQRT1_2 + t]);
  const legs = lp.map(([x, y], i) => { const len = leg + (i < 2 ? 22 : -24), fx = x + (x < cx ? -6 : 6); return `<ellipse cx="${fx + 4}" cy="${y + len + 4}" rx="16" ry="6" fill="#120A03" opacity=".7" filter="url(#blur4)"/><path d="M${x} ${y - 20} L${x + (x < cx ? -6 : 6)} ${y + len}" stroke="#2E1A0C" stroke-width="22" stroke-linecap="round"/><path d="M${x} ${y - 20} L${x + (x < cx ? -6 : 6)} ${y + len}" stroke="url(#woodV)" stroke-width="15" stroke-linecap="round"/>`; });
  const planks = [];
  for (let yy = cy - ry + 14; yy < cy + ry; yy += 19) planks.push(`<path d="M${cx - rx} ${yy} L${cx + rx} ${yy}" stroke="#4A2A14" stroke-width="1.6" opacity=".45"/>`);
  return `
  <ellipse cx="${cx + 34}" cy="${cy + t + leg + 2}" rx="${rx * 1.08}" ry="${ry * 0.78}" fill="#24160A" opacity=".62" filter="url(#blur14)"/>
  <ellipse cx="${cx + 20}" cy="${cy + t + leg}" rx="${rx * 0.78}" ry="${ry * 0.46}" fill="#160C04" opacity=".45" filter="url(#blur8)"/>
  ${legs.slice(2).join("")}${legs.slice(0, 2).join("")}
  <path d="M${cx - rx} ${cy} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy} L${cx + rx} ${cy + t} A${rx} ${ry} 0 0 1 ${cx - rx} ${cy + t} Z" fill="url(#band)" stroke="#2E1A0C" stroke-width="3"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#woodTop)" stroke="#3A210F" stroke-width="4"/>
  <g clip-path="url(#topclip)">${planks.join("")}<ellipse cx="${cx - 40}" cy="${cy - 18}" rx="${rx * 0.55}" ry="${ry * 0.45}" fill="#FFE2A8" opacity="${night ? 0.32 : 0.22}" filter="url(#blur14)"/></g>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx - 8}" ry="${ry - 5}" fill="none" stroke="#C99260" stroke-width="2" opacity=".55"/>`;
}
function lantern(night) {
  const x = T.cx, base = T.cy - 4, h = 64, w = 34;
  return `<ellipse cx="${x}" cy="${base - 30}" rx="${night ? 130 : 70}" ry="${night ? 90 : 46}" fill="#FFC870" opacity="${night ? 0.55 : 0.28}" filter="url(#blur14)"/>
  <ellipse cx="${x}" cy="${base + 2}" rx="26" ry="7" fill="#2A160A" opacity=".45" filter="url(#blur4)"/>
  <path d="M${x - 9} ${base - h + 6} a9 9 0 0 1 18 0" fill="none" stroke="#2A1E1A" stroke-width="3"/>
  <path d="M${x - w / 2 - 4} ${base - h + 14} h${w + 8} l-6 -9 h${-(w - 4)} z" fill="#3A2A24"/>
  <rect x="${x - w / 2}" y="${base - h + 14}" width="${w}" height="${h - 24}" rx="4" fill="url(#lamp)" stroke="#3A2A24" stroke-width="3"/>
  <ellipse cx="${x}" cy="${base - 30}" rx="6" ry="10" fill="#FFF8DC"/>
  <path d="M${x - 6} ${base - h + 14} v${h - 24} M${x + 6} ${base - h + 14} v${h - 24}" stroke="#3A2A24" stroke-width="2" opacity=".8"/>
  <path d="M${x - w / 2 - 4} ${base - 10} h${w + 8} l-4 9 h${-(w)} z" fill="#3A2A24"/>`;
}
export function sceneSvg({ night = false } = {}) {
  const back = SEATS.filter((s) => s.kind === "back"), side = SEATS.filter((s) => s.kind !== "back");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<filter id="blur4" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
<filter id="blur8" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="blur14" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#1A0F06" flood-opacity=".45"/></filter>
<linearGradient id="woodTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B98250"/><stop offset=".55" stop-color="#9A6538"/><stop offset="1" stop-color="#7C4C27"/></linearGradient>
<linearGradient id="band" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4A2A14"/><stop offset=".45" stop-color="#7A4826"/><stop offset="1" stop-color="#3E2312"/></linearGradient>
<linearGradient id="woodV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6E401F"/><stop offset=".5" stop-color="#A06A3C"/><stop offset="1" stop-color="#5E3519"/></linearGradient>
<radialGradient id="lamp" cx="50%" cy="58%" r="60%"><stop offset="0" stop-color="#FFF4C8"/><stop offset=".45" stop-color="#FFC768"/><stop offset="1" stop-color="#D9701E"/></radialGradient>
<clipPath id="topclip"><ellipse cx="${T.cx}" cy="${T.cy}" rx="${T.rx - 3}" ry="${T.ry - 2}"/></clipPath>
</defs>
${back.map(backChair).join("")}
${table(night)}
${lantern(night)}
${side.map(sideChair).join("")}
</svg>`;
}
