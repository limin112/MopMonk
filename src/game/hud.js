// Screen-space overlay: life and qi bars, timer, round marks, the map strip, floating words and banners.
// Drawn like the films' paper: ink frames with a little wobble, hand-lettered type.
import { W, H, B } from '../film.js';
import { hash } from '../../kit/core.js';
import { NAMES, FORMS } from './fight.js';
import { WALL } from './render.js';
import { TOUCH, KEYMAPS } from './input.js';

export const FONT = "'Hannotate SC', 'HanziPen SC', 'Kaiti SC', 'STKaiti', 'PingFang SC', 'Microsoft YaHei', serif";
export const TITLE_FONT = "Chalkduster, 'Hannotate SC', 'Comic Sans MS', cursive";
const INK = '#2a2230', PAPER = '#fbf6ea';
export const SIDE_COL = { M: { main: '#f28a2a', dark: '#b8561a', qi: '#3f8ae6', gold: '#f5c22a' }, R: { main: '#d8302a', dark: '#8e1a16', qi: '#e0402a', gold: '#ff5a3a' } };
const SHEET_COL = ['#9fd1f0', '#dcdcd6', '#e6c084', '#8f8c86', '#e9c9d6', '#1d2925'];

// a wobbly ink rectangle
function inkRect(g, x, y, w, h, seed, lw = 3, color = INK) {
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const j = k => (hash(seed + k * 3.1 + pass * 17) - 0.5) * 3;
    g.beginPath();
    g.moveTo(x + j(1), y + j(2)); g.lineTo(x + w + j(3), y + j(4)); g.lineTo(x + w + j(5), y + h + j(6)); g.lineTo(x + j(7), y + h + j(8)); g.closePath();
    g.globalAlpha = pass ? 0.45 : 1; g.stroke();
  }
  g.restore();
}
function text(g, s, x, y, { size = 40, color = INK, align = 'center', font = FONT, stroke = PAPER, sw = 7, alpha = 1, base = 'middle' } = {}) {
  g.save(); g.globalAlpha = alpha; g.font = `${size}px ${font}`; g.textAlign = align; g.textBaseline = base;
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = sw; g.strokeStyle = stroke; g.strokeText(s, x, y); }
  g.fillStyle = color; g.fillText(s, x, y); g.restore();
}
export { text, inkRect };

function bar(g, f, left, tag, now) {
  const C = SIDE_COL[f.side], bw = 760, bh = 40, x = left ? 70 : W - 70 - bw, y = 58, sd = left ? 1 : 2;
  const fill = (frac, col, alpha = 1) => {
    const w = bw * Math.max(0, Math.min(1, frac));
    g.save(); g.globalAlpha = alpha; g.fillStyle = col;
    if (left) g.fillRect(x + bw - w, y, w, bh); else g.fillRect(x, y, w, bh);
    g.restore();
  };
  g.save(); g.fillStyle = 'rgba(251,246,234,0.85)'; g.fillRect(x - 6, y - 6, bw + 12, bh + 12); g.restore();
  fill(f.shownHp / 1000, '#fff1a8');
  const low = f.hp < 250;
  fill(f.hp / 1000, low && Math.floor(now * 4) % 2 ? '#ff5040' : C.main);
  // hatch over the fill (crayon feel)
  g.save(); g.beginPath(); g.rect(x, y, bw, bh); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
  for (let k = -bh; k < bw; k += 11) { g.beginPath(); g.moveTo(x + k, y + bh); g.lineTo(x + k + bh, y); g.stroke(); }
  g.restore();
  if (now - f.flash < 0.12) fill(f.hp / 1000, '#ffffff', 0.7);
  inkRect(g, x, y, bw, bh, sd * 11, 3.4);
  // name, form, tag
  const nx = left ? x : x + bw, al = left ? 'left' : 'right';
  text(g, NAMES[f.side], nx + (left ? 4 : -4), y - 26, { size: 42, align: al, color: C.dark });
  text(g, `${FORMS[f.side][f.sheet]}`, nx + (left ? 1 : -1) * 150, y - 24, { size: 28, align: al, color: INK, alpha: 0.75 });
  text(g, tag, left ? x - 34 : x + bw + 34, y + bh / 2, { size: 26, color: C.dark });
  // qi meter
  const qw = 520, qx = left ? x + bw - qw : x, qy = y + bh + 14, qh = 20, full = f.qi >= 100;
  g.save(); g.fillStyle = 'rgba(251,246,234,0.85)'; g.fillRect(qx - 4, qy - 4, qw + 8, qh + 8); g.restore();
  const qc = f.level > 0 ? C.gold : C.qi, qwid = qw * f.qi / 100;
  g.save(); g.fillStyle = full ? (Math.floor(now * 6) % 2 ? '#fff6a0' : qc) : qc;
  if (left) g.fillRect(qx + qw - qwid, qy, qwid, qh); else g.fillRect(qx, qy, qwid, qh);
  g.restore();
  for (let k = 1; k < 5; k++) { g.save(); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(qx + qw * k / 5, qy); g.lineTo(qx + qw * k / 5, qy + qh); g.stroke(); g.restore(); }
  inkRect(g, qx, qy, qw, qh, sd * 23, 2.6);
  const lx = left ? qx - 14 : qx + qw + 14, la = left ? 'right' : 'left';
  text(g, f.level >= 2 ? '变身 Lv2' : f.level >= 1 ? '变身 Lv1' : full ? '可变身!' : '气', lx, qy + qh / 2, { size: 26, align: la, color: f.level ? '#c8901a' : INK });
  // round wins
  for (let k = 0; k < 2; k++) {
    const cx = W / 2 + (left ? -1 : 1) * (120 + k * 34), cy = 120;
    g.save(); g.beginPath(); g.arc(cx, cy, 11, 0, Math.PI * 2); g.fillStyle = k < f.wins ? C.main : PAPER; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); g.restore();
  }
}

// the key a human player transforms with (none for the CPU)
const powerKey = f => { const e = f.pad?.map && Object.entries(f.pad.map).find(([, b]) => b === 'power'); return e ? e[0].replace(/^Key/, '').replace('Quote', "'") : null; };
export function drawHud(g, match, tags, now) {
  const { M, R } = match.F;
  bar(g, M, true, tags.M, now);
  bar(g, R, false, tags.R, now);
  // v2 prompts: 变身 is ready / held by the throat
  for (const [f, left] of [[M, true], [R, false]]) {
    const key = powerKey(f), touch = TOUCH.on && f.pad?.map === KEYMAPS.solo;   // on a phone: name the on-screen button
    if (!key || match.phase !== 'fight') continue;
    const x = left ? 70 + 380 : W - 70 - 380, blink = 0.82 + 0.18 * Math.sin(now * 10);
    if (f.state === 'held') {
      text(g, touch ? '被锁喉! 连点 轻击 挣脱' : '被锁喉! 连打攻击键挣脱', W / 2, 250, { size: 56, color: '#c8301a', alpha: blink, sw: 9 });
      if (f.qi >= (f.level < 2 ? 100 : 50)) text(g, touch ? '点 变身 键挣脱!' : `按 ${key} 变身挣脱!`, W / 2, 320, { size: 64, color: '#c8901a', alpha: blink, sw: 9 });
    } else if (f.qi >= 100 && f.level < 2) text(g, touch ? '点 变身 键!' : `按 ${key} 变身!`, x, 180, { size: 54 * (1 + 0.06 * Math.sin(now * 10)), color: '#b8200a', sw: 10 });
  }
  // timer
  const tm = Math.ceil(match.timer);
  g.save(); g.fillStyle = 'rgba(251,246,234,0.9)'; g.beginPath(); g.arc(W / 2, 74, 50, 0, Math.PI * 2); g.fill(); g.restore();
  g.save(); g.lineWidth = 3.4; g.strokeStyle = INK; g.beginPath(); g.arc(W / 2, 74, 50, 0, Math.PI * 2); g.stroke(); g.restore();
  text(g, String(tm), W / 2, 78, { size: 54, font: TITLE_FONT, color: tm <= 10 ? '#d8302a' : INK, stroke: null });
  // map strip: the six sheets, the two of them
  const mx = 610, mw = 700, my = H - 46, mh = 14, X = x => mx + (x - WALL.x0) / (WALL.x1 - WALL.x0) * mw;
  const edges = [WALL.x0, ...B, WALL.x1];
  for (let i = 0; i < 6; i++) { g.save(); g.globalAlpha = 0.85; g.fillStyle = SHEET_COL[i]; g.fillRect(X(edges[i]), my, X(edges[i + 1]) - X(edges[i]), mh); g.restore(); }
  inkRect(g, mx, my, mw, mh, 77, 2.4);
  text(g, '幼', mx - 22, my + 8, { size: 24, alpha: 0.8 }); text(g, '老', mx + mw + 22, my + 8, { size: 24, alpha: 0.8 });
  for (const f of [M, R]) {
    const x = X(f.x);
    g.save(); g.fillStyle = SIDE_COL[f.side].main; g.strokeStyle = INK; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x, my - 3); g.lineTo(x - 9, my - 19); g.lineTo(x + 9, my - 19); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}

// floating words in the world (C = camera, z = zoom): combo counts, 弹反, form names…
export function drawTexts(g, match, toScreen) {
  for (const s of match.texts) {
    const u = (match.real - s.r0) / (s.d ?? 0.9), [x, y] = toScreen(s.x, s.y);
    const col = s.side ? SIDE_COL[s.side].dark : '#2a2230';
    const size = s.big ? 76 : s.small ? 30 : s.combo ? 40 : 52, rise = s.small ? 30 : 50;
    const pop = Math.min(1, u * 8), a = 1 - Math.max(0, (u - 0.7) / 0.3);
    text(g, s.text, x, y - rise * u, { size: size * (0.7 + 0.3 * pop), color: s.form ? '#5a4a3a' : col, alpha: a, sw: 8 });
  }
}

// big centre banners
export function banner(g, s, sub, u, { color = INK, size = 150 } = {}) {
  const pop = Math.min(1, u * 5), a = Math.min(1, u * 6);
  g.save(); g.globalAlpha = 0.55 * a; g.fillStyle = PAPER; g.fillRect(0, H * 0.36, W, H * 0.24); g.restore();
  inkRect(g, -10, H * 0.36, W + 20, H * 0.24, 5, 3);
  text(g, s, W / 2, H * 0.46, { size: size * (1.3 - 0.3 * pop), color, alpha: a, sw: 10 });
  if (sub) text(g, sub, W / 2, H * 0.555, { size: 40, alpha: a });
}
