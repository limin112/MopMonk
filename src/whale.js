// THE WHALE's rescue, live in the game (ported from films/mopmonk_fight5/lib/whale.js). startRescue(t, holeX, dir):
// the whale breaches out of the ground at holeX, head-butts whoever stands RESCUE_REACH beyond it (towards dir) at
// t0 + RESCUE_HIT, then swims up and away; everything is gone by t0 + RESCUE_LEN. Re-triggerable.
// How: the film's drawing code and timings are kept as they were. Time maps to film time tf = 4.1 + (t − t0), and
// space to the film's breach at HX (a canvas transform: translate to the hole, mirror for dir −1). Everything below
// paints in "local" (film) coordinates; the local ground gy() is the game ground mapped back, so splashes land on it.
//   ≈0.1 s rumble; ≈0.1 the nose breaks the ground (hole, crown splash, fountain, clods and drops); 0.9 the head
//   swings down onto the red one (spray); then it levels out (happy eyes, a spout) and swims up and away
import { hash, clamp } from '../kit/core.js';
import { gy as gameGy, B } from './film.js';
import { MEDIA } from './media.js';
import { whaleSprites, put, WPIV, WHOLE, WHALE_OUTLINE } from './scene-kit.js';
import { path } from './tex.js';

// ---- the live mapping: local (film) x → game x = holeX + dir·(x − HX); y → y + DY
const HX = 1655, TF0 = 4.1;
const RES = { on: false, t0: -1e9, hole: HX, dir: 1, dy: 0 };
const mapX = x => RES.hole + RES.dir * (x - HX);
const gy = x => gameGy(mapX(x)) - RES.dy;                    // the local ground (film coords)
const mapT = q => { q.translate(RES.hole, RES.dy); q.scale(RES.dir, 1); q.translate(-HX, 0); };

// ---- the whale's track: centre x, height of the centre above the ground, tilt r (film keys to 5.35, then away)
const WS = 1.5;
const WHK = [
  [3.9, 1640, -480, -1.45], [4.2, 1640, 20, -1.45], [4.45, 1632, 380, -1.3], [4.7, 1620, 430, -0.55], [4.97, 1605, 330, 0.45],
  [5.1, 1610, 290, 0.5], [5.35, 1560, 170, 0.08], [5.62, 1640, 300, -0.4], [6.0, 2020, 900, -0.62], [6.35, 2420, 1550, -0.7],
];
function pchip(K) {                                          // monotone cubic through [x, y] keys (clamped ends)
  const n = K.length, xs = K.map(k => k[0]), ys = K.map(k => k[1]), h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const u = (x - xs[i]) / h[i], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h[i] * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h[i] * m[i + 1];
  };
}
const WX = pchip(WHK.map(k => [k[0], k[1]])), WHh = pchip(WHK.map(k => [k[0], k[2]])), WR = pchip(WHK.map(k => [k[0], k[3]]));
function WHALE(t) {
  const x = WX(t), r = WR(t), y = gy(x) - WHh(t);
  return { x, y, r, s: WS, on: t >= WHK[0][0] && t <= WHK[WHK.length - 1][0], flap: 0.35 * Math.sin(t * 7.5) + (t > 5.5 ? 0.25 * Math.sin(t * 15) : 0) };
}
const T = { rescue: { breach: 4.2, ballOnWhale: 1e9, whaleHit: 5.0, board: 1e9, dismount: 5.62, gone: 6.35 } };
const END = 6.5;                                             // film time when everything is gone

const MEDS = ['crayon', 'pencil', 'woodcut', 'charcoal', 'water', 'chalk'];
const R0 = T.rescue;
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const bump = (a, b, x) => (x <= a || x >= b ? 0 : Math.sin(Math.PI * (x - a) / (b - a)));
const lerp = (a, b, u) => a + (b - a) * u;
const G = 2600;

// water / ink per medium
const WAT = {
  crayon: { fill: '#6cb8f4', deep: '#2f57c8', hi: '#ffffff', ink: '#2f4fb0', streak: '#ffffff', streak2: '#3a2d5c' },
  pencil: { fill: '#a8c6ea', deep: '#4a64a8', hi: '#ffffff', ink: '#38383e', streak: '#38383e', streak2: '#6a6a72' },
  woodcut: { fill: '#5f93c2', deep: '#2e4f8c', hi: '#f4e3bd', ink: '#1b130e', streak: '#1b130e', streak2: '#f4e3bd' },
  charcoal: { fill: '#e6e4de', deep: '#8a8780', hi: '#ffffff', ink: '#1f1f21', streak: '#f4f2ee', streak2: '#1f1f21' },
  water: { fill: '#7cc0f0', deep: '#3953d6', hi: '#ffffff', ink: '#5a3b28', streak: '#5a3b28', streak2: '#ffffff' },
  chalk: { fill: '#9fd0f0', deep: '#5a9ad0', hi: '#ffffff', ink: '#eeede4', streak: '#eeede4', streak2: '#9fd0f0' },
};
const EYE = { crayon: '#2a2050', pencil: '#2a2a30', woodcut: '#1b130e', charcoal: '#cfcbc3', water: '#2b2440', chalk: '#eeede4' };

// ---- the breach geometry: where the hole is, when the nose breaks the surface
const HY = gy(HX) + 22, HRX = 235, HRY = 44;
const noseY = t => { const w = WHALE(t); return w.y + Math.sin(w.r) * 212 * WS; };
const TB0 = (() => { let a = 3.9, b = 4.25; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; (noseY(m) > HY ? (a = m) : (b = m)); } return b; })();
const CLIP_END = 4.8;

// ---- the whale's state at t: track + squash/stretch, recoils, expression, layer
function whaleState(t) {
  const w = WHALE(Math.min(t, R0.gone));
  let { x, y, r, flap } = w;
  if (t > R0.gone) {                                           // the track stops at 9.3: carry on up and away off screen
    const a = WHALE(R0.gone - 0.05), u = t - R0.gone;
    x += (x - a.x) / 0.05 * u; y += (y - a.y) / 0.05 * u; flap = WHALE(t).flap;
  }
  // stretched shooting up out of the ground, squashed by the head-butt
  const st = 0.14 * (1 - ss(4.3, 4.65, t)) * ss(TB0 - 0.05, TB0 + 0.05, t) - 0.1 * bump(4.98, 5.16, t) + 0.05 * bump(5.16, 5.34, t);
  let sx = 1 + st, sy = 1 - 0.7 * st;
  // the qi ball shoves it left, it shudders
  const hq = bump(R0.ballOnWhale, R0.ballOnWhale + 0.28, t);
  x -= 26 * hq; r += 0.07 * hq * Math.sin((t - R0.ballOnWhale) * 60);
  // the head-butt rebounds a little
  const hb = bump(R0.whaleHit, R0.whaleHit + 0.3, t);
  r -= 0.12 * hb;
  // a goodbye tail flick
  flap += 0.55 * bump(8.35, 9.2, t) * Math.sin((t - 8.35) * 17);
  // eye: 'open' | 'happy' | 'squeeze' | 'blink'; brow 0..1 (angry)
  let eye = 'open', brow = 0, look = 1;
  if (t >= R0.ballOnWhale && t < R0.ballOnWhale + 0.2) eye = 'squeeze';
  else if (t >= R0.whaleHit - 0.02 && t < R0.whaleHit + 0.12) eye = 'squeeze';
  else if (t >= 5.32 && t < 5.95) eye = 'happy';
  else if (t >= R0.dismount && t < R0.gone + 0.1) eye = 'happy';
  else if (t >= 5.95 && t < R0.dismount && ((t + 0.4) % 1.7) < 0.1) eye = 'blink';
  if (t > 4.6 && t < 5.25) brow = ss(4.6, 4.7, t) * (1 - ss(5.12, 5.25, t));
  if (t < 4.62) look = 2;                                     // looking up / at the red one
  if (t > 4.62 && t < 5.1) look = 3;
  const layer = t < 5.22 ? 'front' : 'back';
  return { x, y, r, s: WS, flap, sx, sy, eye, brow, look, layer, on: t >= 3.9 && t <= R0.gone + 0.6 };
}
// local (whale units, facing right) → world
function L2W(S, lx, ly) {
  const c = Math.cos(S.r), sn = Math.sin(S.r), px = lx * S.s * S.sx, py = ly * S.s * S.sy;
  return [S.x + px * c - py * sn, S.y + px * sn + py * c];
}

// ---- drawing the whale (sprite in the sheet's medium) with a live face
function drawW(g, med, S, t) {
  const { body, fluke } = whaleSprites(med === 'chalk' ? 'water' : med, S.s), s = S.s, ec = EYE[med];
  g.save(); g.translate(S.x, S.y); g.rotate(S.r); g.scale(S.sx, S.sy);
  put(g, fluke, WPIV[0] * s, WPIV[1] * s, { r: S.flap });
  if (med !== 'woodcut') {                                     // a paper underlay so the scenery doesn't show through the hatching
    g.save(); g.scale(s * 0.97, s * 0.97); g.fillStyle = UNDER[med] ?? MEDIA[med].paper; g.fill(UNDER_PATH); g.restore();
  }
  g.drawImage(body.c, -body.ox, -body.oy);
  if (med === 'chalk') { g.save(); g.scale(s, s); g.strokeStyle = '#eeede4'; g.lineWidth = 4 / s; g.globalAlpha *= 0.85; g.stroke(UNDER_PATH); g.restore(); }
  // scorch where the qi ball hit the belly, fading
  const sc = t > R0.ballOnWhale && t < R0.ballOnWhale + 1.1 ? 1 - ss(R0.ballOnWhale + 0.5, R0.ballOnWhale + 1.1, t) : 0;
  if (sc > 0) {
    g.save(); g.globalAlpha = 0.55 * sc; g.fillStyle = med === 'charcoal' ? '#000000' : '#3a2620';
    for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse((30 + 16 * (hash(k) - 0.5)) * s, (58 + 12 * (hash(k + 3) - 0.5)) * s, (11 + 6 * hash(k + 7)) * s, (6 + 4 * hash(k + 9)) * s, 0.3, 0, 7); g.fill(); }
    g.globalAlpha = 0.8 * sc; g.strokeStyle = '#ff7a3a'; g.lineWidth = 2.4 * s; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.4; g.beginPath(); g.moveTo(30 * s, 58 * s); g.lineTo((30 + Math.cos(a) * 22) * s, (58 + Math.sin(a) * 12) * s); g.stroke(); }
    g.restore();
  }
  // the eye
  const ex = (120 + S.look * 3) * s, ey = -34 * s, lw = 3.6 * s;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = ec; g.lineWidth = lw;
  if (S.eye === 'happy') {
    g.beginPath(); g.moveTo(ex - 12 * s, ey + 4 * s); g.quadraticCurveTo(ex, ey - 16 * s, ex + 12 * s, ey + 4 * s); g.stroke();
  } else if (S.eye === 'squeeze') {
    g.beginPath(); g.moveTo(ex - 11 * s, ey - 10 * s); g.lineTo(ex + 8 * s, ey); g.lineTo(ex - 11 * s, ey + 10 * s); g.stroke();
    for (let k = 0; k < 3; k++) { const a = -2.2 + k * 0.45; g.beginPath(); g.moveTo(ex + Math.cos(a) * 22 * s, ey + Math.sin(a) * 22 * s); g.lineTo(ex + Math.cos(a) * 34 * s, ey + Math.sin(a) * 34 * s); g.stroke(); }
  } else if (S.eye === 'blink') {
    g.beginPath(); g.arc(ex, ey - 2 * s, 10 * s, 0.3, Math.PI - 0.3); g.stroke();
  } else {
    const er = 12 * s;
    g.fillStyle = ec; g.beginPath(); g.arc(ex, ey, er, 0, 7); g.fill();
    g.fillStyle = med === 'woodcut' ? MEDIA.woodcut.halo : med === 'charcoal' ? '#1d1d20' : '#ffffff';
    g.beginPath(); g.arc(ex + 4 * s, ey - 4 * s, 4.2 * s, 0, 7); g.fill();
    if (S.brow > 0.05) {                                       // determined: a brow slanting down to the nose, lid cut
      g.save(); g.globalAlpha *= S.brow;
      g.fillStyle = WHALE_BODY[med]; g.beginPath(); g.moveTo(ex - 16 * s, ey - 16 * s); g.lineTo(ex + 16 * s, ey - 6 * s); g.lineTo(ex + 16 * s, ey - 20 * s); g.lineTo(ex - 16 * s, ey - 22 * s); g.closePath(); g.fill();
      g.lineWidth = 6 * s; g.beginPath(); g.moveTo(ex - 18 * s, ey - 24 * s); g.lineTo(ex + 17 * s, ey - 9 * s); g.stroke();
      g.restore();
    }
  }
  g.restore();
}
const UNDER_PATH = path(WHALE_OUTLINE, true, true);
const UNDER = { crayon: '#c9d6f6', pencil: '#e6e8ee', charcoal: '#3a3a3e', chalk: '#4a66d8' };
const WHALE_BODY = { crayon: '#3f6ee8', pencil: '#5a78c0', woodcut: '#2e4f8c', charcoal: '#2a2a2e', water: '#4d6bfe', chalk: '#4d6bfe' };

// ---- little drawing helpers (world coords, on the scratch q)
function teardrop(q, x, y, vx, vy, r, fill, ink, hi) {
  const sp = Math.hypot(vx, vy), ux = sp > 1 ? vx / sp : 0, uy = sp > 1 ? vy / sp : 1, L = r * (1.2 + Math.min(2.6, sp / 500));
  const a = Math.atan2(uy, ux);
  q.save(); q.translate(x, y); q.rotate(a);
  q.beginPath(); q.moveTo(-L - r * 0.4, 0); q.quadraticCurveTo(-r * 0.4, -r * 1.05, r * 0.2, -r * 0.95);
  q.arc(0, 0, r, -Math.PI / 2 + 0.2, Math.PI / 2 - 0.2); q.quadraticCurveTo(-r * 0.4, r * 1.05, -L - r * 0.4, 0); q.closePath();
  q.fillStyle = fill; q.fill(); if (ink) { q.strokeStyle = ink; q.lineWidth = Math.max(1.6, r * 0.22); q.stroke(); }
  if (hi && r > 5) { q.fillStyle = hi; q.beginPath(); q.arc(r * 0.25, -r * 0.35, r * 0.28, 0, 7); q.fill(); }
  q.restore();
}
const ell = (cx, cy, rx, ry, n = 24, a0 = 0, a1 = Math.PI * 2, wob = 0, seed = 0) => Array.from({ length: n + 1 }, (_, k) => {
  const a = a0 + (a1 - a0) * k / n, w = 1 + wob * (hash(seed + k * 1.7) - 0.5);
  return [cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w];
});
// ballistic: launched at t0 from (x0, y0) with (vx, vy), lands at ground + depth
function fly(p, t) {
  const u = t - p.t0; if (u < 0) return null;
  const Ly = gy(p.x0) + p.depth, dy = Ly - p.y0, ul = (-p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 2 * G * dy))) / G;
  if (u < ul) return { x: p.x0 + p.vx * u, y: p.y0 + p.vy * u + 0.5 * G * u * u, vx: p.vx, vy: p.vy + G * u, down: false, tau: 0, a: p.w * u };
  return { x: p.x0 + p.vx * ul, y: Ly, vx: 0, vy: 0, down: true, tau: u - ul, a: p.w * ul };
}

// ---- the breach particles (fixed at load: functions of t only)
const DROPS = Array.from({ length: 66 }, (_, k) => {
  const side = k % 2 ? 1 : -1, h1 = hash(k * 3.1 + 1), h2 = hash(k * 5.7 + 2), h3 = hash(k * 7.3 + 3);
  const t0 = TB0 + 0.32 * h1 * h1, x0 = HX + side * (60 + 170 * h2);
  return { t0, x0, y0: HY - 10 - 60 * h3, vx: side * (120 + 640 * h2) * (0.6 + 0.6 * h3), vy: -(900 + 1100 * hash(k * 2.3 + 9)) * (1 - 0.35 * h1), depth: -10 + 220 * hash(k * 11.1), r: 6 + 10 * hash(k * 13.7), w: 0 };
});
const FLOWERC = ['#e0453a', '#ffd43e', '#ef7fb2', '#ffffff', '#8a6ae0', '#f08a2c'];
const DEBRIS = Array.from({ length: 34 }, (_, k) => {
  const side = k % 2 ? 1 : -1, h1 = hash(k * 2.9 + 21), h2 = hash(k * 4.3 + 22), h3 = hash(k * 6.1 + 23);
  const kind = k < 18 ? 'clod' : k < 27 ? 'grass' : 'flower';
  return { kind, t0: TB0 + 0.06 * h1, x0: HX + side * (40 + 190 * h2), y0: HY - 8, vx: side * (200 + 700 * h2 * h3 + 120 * h1), vy: -(800 + 900 * hash(k * 3.3 + 24)),
    depth: -6 + 200 * hash(k * 9.7 + 25), w: 14 * (hash(k * 8.1) - 0.5), s: 0.8 + 0.7 * h3, c: FLOWERC[k % FLOWERC.length] };
});
// the impact spray off the head at 5.0, and the drops shaken off the rider's landing
const SPRAY = Array.from({ length: 30 }, (_, k) => {
  const h1 = hash(k * 3.7 + 41), h2 = hash(k * 5.9 + 42), a = -1.6 + 2.1 * h1, sp = 500 + 900 * h2;
  return { t0: R0.whaleHit + 0.02 * hash(k + 43), a, sp, r: 5 + 9 * hash(k * 7.7 + 44), depth: 20 + 180 * hash(k * 2.2 + 45) };
});

// ---- spouts: [start, duration, size]
const SPOUTS = [[5.32, 0.9, 1.0], [6.45, 0.75, 1.25], [7.35, 0.75, 1.25], [8.26, 0.85, 1.15]];

const GROUND = {
  crayon: { grass: '#86cf5e', grassInk: '#3f8a3a', tuft: '#2f7a34', dirt: '#8b5a2b', dirt2: '#a06a3a', dirtInk: '#5a3a1c', crack: '#3a2410', dust: '#e9d6b0', shadow: '#3a5a2a', green: '#5fae44', blade: '#3f9a3a' },
  pencil: { grass: '#d4d4cc', grassInk: '#55555a', tuft: '#6a6a70', dirt: '#9a958c', dirt2: '#b2ada4', dirtInk: '#4a4a4e', crack: '#38383e', dust: '#e4e2da', shadow: '#000000', green: '#8a9a82', blade: '#6a7a62' },
  woodcut: { grass: '#c89a5a', grassInk: '#1b130e', tuft: '#1b130e', dirt: '#7a4a22', dirt2: '#9a6232', dirtInk: '#1b130e', crack: '#1b130e', dust: '#f4e3bd', shadow: '#000000', green: '#6a7a2a', blade: '#3a4a1a' },
  charcoal: { grass: '#8a8780', grassInk: '#1f1f21', tuft: '#2a2a2c', dirt: '#5a5854', dirt2: '#6e6b66', dirtInk: '#1f1f21', crack: '#1f1f21', dust: '#d8d5ce', shadow: '#000000', green: '#4a5a46', blade: '#3a4a36' },
  water: { grass: '#a8d08a', grassInk: '#5a3b28', tuft: '#5a8a3a', dirt: '#b08a5a', dirt2: '#c49a68', dirtInk: '#5a3b28', crack: '#5a3b28', dust: '#f0e2c8', shadow: '#3a4a6a', green: '#7aba5a', blade: '#5a9a3a' },
  chalk: { grass: '#5a7a5a', grassInk: '#eeede4', tuft: '#cfe0c0', dirt: '#6a5a4a', dirt2: '#7a6a58', dirtInk: '#eeede4', crack: '#eeede4', dust: '#cfcabd', shadow: '#000000', green: '#8ab878', blade: '#a8d090' },
};
function sheetRange(i) { return [i === 0 ? -1e9 : B[i - 1] - 40, i >= B.length ? 1e9 : B[i] + 40]; }
const overlaps = (i, x0, x1) => { const [a, b] = sheetRange(i), p = mapX(x0), q = mapX(x1); return Math.max(p, q) > a && Math.min(p, q) < b; };

// ===============================================================================================================
// the breach, on the ground: rumble before, then the hole → puddle, ripples, dust
function groundBack(q, M, med, t) {
  const C = WAT[med], u = t - TB0, P = GROUND[med];
  // rumble: a mound swelling and cracking just before the nose breaks through
  if (u < 0 && u > -0.5) {
    const k = ss(-0.5, 0, u), hh = 95 * k * k + 10 * k, jit = 5 * k * Math.sin(t * 90), rx = 190 * (0.5 + 0.5 * k);
    const mound = [[HX - rx - 40, HY + 12], ...ell(HX + jit, HY + 8, rx, hh + 4, 20, Math.PI, Math.PI * 2, 0.1, 3), [HX + rx + 40, HY + 12]];
    M.fill(q, mound, P.grass, 701); M.outline(q, mound, false, 702, { color: P.grassInk, w: 3.4 });
    for (let c = 0; c < 9; c++) {                                // tufts on the swelling grass
      const a = Math.PI + (c + 0.5) / 9 * Math.PI, x = HX + jit + Math.cos(a) * rx * 0.85, y = HY + 8 + Math.sin(a) * (hh + 4) * 0.85;
      M.stroke(q, [[x, y + 6], [x + 6 * Math.cos(a), y - 14]], P.tuft, 3, 703 + c);
    }
    for (let c = 0; c < 8; c++) {                                // cracks running out over it and the path
      const a = Math.PI * (1.05 + 0.9 * c / 7), L = (40 + 90 * hash(c + 5)) * ss(0.2, 1, k), pts = [[HX + jit, HY + 8 - hh * 0.6]];
      for (let j = 1; j <= 4; j++) { const d = L * j / 4 + hh * 0.4 * j / 4; pts.push([HX + jit + Math.cos(a) * (d + rx * 0.3 * j / 4) * 1.4 + 10 * (hash(c * 9 + j) - 0.5), HY + 8 - hh * 0.6 + (Math.sin(a) * 0.7 + 1) * d * 0.5 * (j / 4) + 8 * (hash(c * 7 + j) - 0.5)]); }
      if (L > 4) M.stroke(q, pts, P.crack, 4, 710 + c);
    }
    if (u > -0.16) {                                             // water spurting from the cracks
      const v = ss(-0.16, 0, u);
      for (let c = 0; c < 5; c++) { const x = HX + jit + (c - 2) * rx * 0.35, y = HY + 8 - hh * (1 - Math.abs(c - 2) * 0.25) * 0.9, h = (40 + 60 * hash(c + 40)) * v;
        M.stroke(q, [[x, y], [x + (c - 2) * 6, y - h]], WAT[med].fill, 9, 715 + c); teardrop(q, x + (c - 2) * 8, y - h - 8, (c - 2) * 30, -300, 7, WAT[med].fill, WAT[med].deep, WAT[med].hi); }
    }
    for (let c = 0; c < 8; c++) {                                // pebbles and clods hopping
      const x = HX + (hash(c + 30) - 0.5) * 520, hop = Math.abs(Math.sin(t * 30 + c * 2)) * 22 * k;
      q.fillStyle = c % 2 ? '#b8b0a8' : P.dirt; q.beginPath(); q.ellipse(x, gy(x) + 14 + 24 * hash(c) - hop, 9, 7, 0, 0, 7); q.fill();
      q.strokeStyle = '#5a5048'; q.lineWidth = 2; q.stroke();
    }
    return;
  }
  if (u < 0) return;
  // the hole: dirt rim, dark water inside; once the whale is out it settles into a puddle
  const open = ss(0, 0.08, u), rx = HRX * (0.55 + 0.45 * open), ry = HRY * (0.55 + 0.45 * open);
  const rim = ell(HX, HY, rx + 34, ry + 16, 28, 0, Math.PI * 2, 0.16, 11);
  M.fill(q, rim, P.dirt, 720); M.outline(q, rim, true, 721, { color: P.dirtInk, w: 3.6 });
  const pud = ss(4.55, 5.1, t), hole = ell(HX, HY + 2, rx, ry, 28, 0, Math.PI * 2, 0.06, 13);
  M.fill(q, hole, pud > 0.5 ? C.fill : C.deep, 722); M.outline(q, hole, true, 723, { color: C.ink, w: 3.6 });
  if (pud < 0.99) { q.save(); q.globalAlpha = 1 - pud; q.fillStyle = '#1c2a5a'; q.beginPath(); q.ellipse(HX, HY + 6, rx * 0.8, ry * 0.65, 0, 0, 7); q.fill(); q.restore(); }
  // sloshing highlights in the puddle
  for (let k = 0; k < 4; k++) {
    const yy = HY - ry * 0.4 + k * ry * 0.3, ph = Math.sin(t * 5 + k * 1.7) * 30, w = rx * (0.5 - 0.08 * Math.abs(k - 1.5));
    M.stroke(q, [[HX - w + ph, yy], [HX + ph, yy + 3], [HX + w + ph, yy]], C.hi, 3.4, 730 + k, 0.5 + 0.5 * pud);
  }
  // clods heaped round the rim
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2 + 0.2, x = HX + Math.cos(a) * (rx + 30), y = HY + Math.sin(a) * (ry + 14), s = 12 + 9 * hash(k + 60);
    M.fill(q, ell(x, y, s * 1.4, s * 0.8, 10, 0, Math.PI * 2, 0.3, k), k % 4 ? P.dirt2 : P.green, 740 + k);
  }
  // scribbled ripple rings running out over the meadow
  for (let k = 0; k < 4; k++) {
    const v = (u - 0.1 * k) / 1.1; if (v <= 0 || v >= 1) continue;
    const r = lerp(rx + 30, rx + 520, Math.sqrt(v));
    M.stroke(q, ell(HX, HY + 4, r, r * 0.2, 40, 0, Math.PI * 2, 0.05, 80 + k), C.deep, 4.5 * (1 - v) + 1.5, 760 + k, 0.85 * (1 - v));
    M.stroke(q, ell(HX, HY + 8, r * 0.96, r * 0.19, 40, 0.2, Math.PI * 2 + 0.2, 0.06, 90 + k), C.fill, 3, 770 + k, 0.7 * (1 - v));
  }
  // the dust rolling out low on both sides
  for (let k = 0; k < 12; k++) {
    const side = k % 2 ? 1 : -1, v = u - 0.03 * k; if (v < 0) continue;
    const a = (1 - ss(0.35, 1.5, v)) * 0.85; if (a < 0.02) continue;
    const x = HX + side * (150 + 380 * (1 - Math.exp(-v * 2.2)) * (0.6 + 0.5 * hash(k + 70))), y = HY - 10 - 50 * ss(0, 1, v) - 30 * hash(k + 71), r = 40 + 70 * ss(0, 1.2, v);
    M.fill(q, ell(x, y, r, r * 0.6, 18, 0, Math.PI * 2, 0.15, k), P.dust, 780 + k, { alpha: a, gap: 5.5 });
  }
  // the whale's shadow while it hangs low over the meadow
  if (t > 4.9 && t < 6.3) {
    const S = whaleState(t), h = gy(S.x) - S.y, a = 0.32 * clamp(1 - (h - 140) / 420) * ss(4.9, 5.2, t) * (1 - ss(6.0, 6.3, t));
    if (a > 0.01) { q.save(); q.globalAlpha = a; q.fillStyle = P.shadow; q.beginPath(); q.ellipse(S.x - 20, gy(S.x) + 30, 330 * (1 - 0.2 * clamp(h / 600)), 34, 0, 0, 7); q.fill(); q.restore(); }
  }
}

// the crown splash round the hole: water tongues on the rim; the far half (back) behind the whale, the near half in front
function crown(q, M, med, t, near) {
  const C = WAT[med], u = t - TB0;
  if (u < 0 || u > 1.0) return;
  const n = 14;
  for (let k = 0; k < n; k++) {
    const th = (k + 0.5) / n * Math.PI * 2, sn = Math.sin(th), cs = Math.cos(th);
    if ((sn > 0) !== near) continue;
    const delay = 0.02 * hash(k + 100), v = u - delay; if (v <= 0) continue;
    const right = cs > 0.2 ? 0.55 : 1;                       // keep the red one (right) in view
    const H = (near ? 150 : 260) * (0.65 + 0.6 * hash(k * 3 + 101)) * (1 + 0.6 * Math.abs(cs)) * right;
    const h = H * Math.pow(ss(0, 0.14, v), 0.7) * (1 - ss(0.45, 0.95, v));
    if (h < 6) continue;
    const bx = HX + cs * (HRX + 6), by = HY + sn * HRY, lean = cs * (0.55 + 0.3 * hash(k + 102)) * (1 + 0.8 * ss(0.3, 0.9, v)) * (cs > 0 ? 0.45 : 1), w = 46 + 30 * hash(k + 103);
    const tx = bx + lean * h * 0.8, ty = by - h, mx = bx + lean * h * 0.3, my = by - h * 0.55;
    const pts = [[bx - w / 2, by], [mx - w * 0.36, my], [tx - 8, ty + 10], [tx + lean * 18, ty - 6], [tx + 10, ty + 12], [mx + w * 0.36, my], [bx + w / 2, by]];
    M.fill(q, pts, C.fill, 800 + k, { alpha: 0.95 }); M.outline(q, pts, true, 820 + k, { color: C.deep, w: 3.6 });
    M.stroke(q, [[bx - w * 0.1, by - 6], [mx - w * 0.1, my], [tx - 2, ty + 16]], C.hi, 4, 840 + k, 0.9);
    teardrop(q, tx + lean * 26, ty - 22 - 30 * ss(0.3, 0.9, v), 0, -1, 9 + 4 * hash(k), C.fill, C.deep, C.hi);
  }
}
// the fountain: two sheets of water shooting up with the whale, wider than it, a foaming top that collapses
function fountain(q, M, med, t) {
  const C = WAT[med], u = t - TB0;
  if (u < 0 || u > 0.85) return;
  const S = whaleState(t), top = Math.min(HY - 40, L2W(S, 212, 0)[1] + 60);
  const H0 = HY - top, H = H0 * (1 - ss(0.4, 0.85, u)), a = 1 - ss(0.55, 0.85, u);
  if (H < 20) return;
  for (const side of [-1, 1]) {
    const x0 = HX - 15 + side * 105, x1 = HX - 15 + side * (side > 0 ? 160 : 200 + 70 * ss(0, 0.6, u)), ytop = HY - H * (side > 0 ? 0.85 : 1);
    const pts = [[x0 - side * 40, HY], [x0 - side * 10, ytop + H * 0.3], [x0 + side * 10, ytop + 30], [x1 + side * 20, ytop + 60], [x1 + side * 50, HY]];
    M.fill(q, pts, C.fill, 860 + side, { alpha: 0.92 * a });
    M.outline(q, pts, true, 862 + side, { color: C.deep, w: 3.4, alpha: a });
    for (let k = 0; k < 3; k++) M.stroke(q, [[x0 + side * (20 + 30 * k), HY - 10], [x0 + side * (24 + 32 * k), ytop + 60 + 40 * k]], C.hi, 4, 864 + k + side, 0.8 * a);
    for (let k = 0; k < 5; k++) {                                // foamy puffs on top
      const px = lerp(x0, x1 + side * 40, k / 4), py = ytop + 30 + 14 * Math.sin(k * 2.1 + t * 20), pr = 34 - 3 * k;
      M.fill(q, ell(px, py, pr, pr * 0.8, 14, 0, Math.PI * 2, 0.2, k + side * 9), k % 2 ? C.hi : C.fill, 870 + k + side * 7, { alpha: a });
      M.outline(q, ell(px, py, pr, pr * 0.8, 14, 0, Math.PI * 2, 0.2, k + side * 9), true, 880 + k, { color: C.deep, w: 2.4, alpha: 0.7 * a });
    }
  }
}
// motion streaks alongside the rising whale
function riseLines(q, M, med, t) {
  const u = t - TB0; if (u < 0 || u > 0.55) return;
  const C = WAT[med], a = 1 - ss(0.35, 0.55, u), tt = Math.floor(t * 15) / 15;
  for (let k = 0; k < 6; k++) {
    const side = k % 2 ? 1 : -1, x = HX - 20 + side * (175 + 26 * (k >> 1)) + 8 * (hash(k + Math.floor(tt * 15)) - 0.5), y0 = HY - 200 - 200 * hash(k + 200 + Math.floor(tt * 15) * 3), L = 90 + 110 * hash(k + 210);
    M.stroke(q, [[x, y0], [x + side * 4, y0 - L]], C.hi, 7, 900 + k, 0.9 * a);
    M.stroke(q, [[x + side * 7, y0 - 10], [x + side * 10, y0 - L * 0.7]], C.deep, 3, 910 + k, 0.7 * a);
  }
}
// flying debris and drops
function debris(q, M, med, t) {
  const C = WAT[med], P = GROUND[med];
  for (const [k, p] of DEBRIS.entries()) {
    const f = fly(p, t); if (!f) continue;
    const fade = f.down ? 1 - ss(1.2, 2.2, f.tau) : 1; if (fade <= 0.01) continue;
    q.save(); q.translate(f.x, f.y); q.rotate(f.down ? Math.round(f.a / Math.PI) * Math.PI * 0 + 0.3 * (hash(k) - 0.5) : f.a); q.scale(p.s, p.s); q.globalAlpha = fade;
    if (p.kind === 'clod') {
      const c = ell(0, 0, 16, 11, 9, 0, Math.PI * 2, 0.35, k);
      M.fill(q, c, k % 3 ? P.dirt : P.dirt2, 1000 + k); M.outline(q, c, true, 1040 + k, { color: P.dirtInk, w: 2.6 });
      M.fill(q, ell(-2, -10, 14, 6, 8, Math.PI, Math.PI * 2, 0.2, k), P.green, 1080 + k, { alpha: 0.95 });
    } else if (p.kind === 'grass') {
      M.fill(q, ell(0, 2, 14, 8, 8, 0, Math.PI * 2, 0.3, k), P.dirt, 1100 + k);
      for (let j = -2; j <= 2; j++) M.stroke(q, [[j * 4, 0], [j * 9, -24 - 8 * hash(k + j)]], P.blade, 4, 1120 + k * 5 + j);
    } else {
      M.stroke(q, [[0, 16], [0, -18]], P.tuft, 4, 1150 + k);
      M.fill(q, ell(0, -26, 12, 11, 12), p.c, 1160 + k); M.outline(q, ell(0, -26, 12, 11, 12), true, 1170 + k, { w: 2.4 });
      q.fillStyle = '#f7a531'; q.beginPath(); q.arc(0, -26, 4, 0, 7); q.fill();
    }
    q.restore();
  }
  for (const [k, p] of DROPS.entries()) {
    const f = fly(p, t); if (!f) continue;
    if (!f.down) { teardrop(q, f.x, f.y, f.vx, f.vy, p.r, C.fill, C.deep, C.hi); continue; }
    if (f.tau < 0.22) {                                          // a little splash ring where it lands
      const v = f.tau / 0.22;
      q.save(); q.globalAlpha = 1 - v; q.strokeStyle = C.deep; q.lineWidth = 2.6;
      q.beginPath(); q.ellipse(f.x, f.y, p.r * (1 + 2.4 * v), p.r * 0.4 * (1 + 2.4 * v), 0, 0, 7); q.stroke();
      for (const sd of [-1, 1]) teardrop(q, f.x + sd * p.r * 1.6 * v, f.y - p.r * 2 * Math.sin(Math.PI * v), sd * 60, -60, p.r * 0.35, C.fill, C.deep, null);
      q.restore();
    }
  }
}

// ===============================================================================================================
// the qi ball on the belly: a splash of red sparks and smoke curling off it
function qiOnBelly(q, M, med, t) {
  const u = t - R0.ballOnWhale; if (u < 0 || u > 0.7) return;
  const S = whaleState(t), [x, y] = L2W(S, 30, 70);
  if (u < 0.35) {                                                // sparks
    const e = ss(0, 0.35, u);
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k / 9 - 0.5) * 2.6 + 0.6, d0 = 30 + 140 * e, d1 = d0 + 50 * (1 - e);
      M.stroke(q, [[x + Math.cos(a) * d0, y + Math.sin(a) * d0], [x + Math.cos(a) * d1, y + Math.sin(a) * d1]], k % 2 ? '#ff5a3a' : '#ffb08a', 6, 1210 + k, 1 - e);
    }
  }
  // a sweat drop by its eye
  if (u < 0.6) { const [ex, ey] = L2W(S, 100, -96); teardrop(q, ex, ey + 40 * u, 0, 1, 11, WAT[med].fill, WAT[med].deep, WAT[med].hi); }
}
// the head swinging down: motion arcs following the head, then spray at the contact
function headSwing(q, M, med, t) {
  const C = WAT[med];
  if (t > 4.6 && t < R0.whaleHit + 0.12) {
    const a = ss(4.6, 4.7, t) * (1 - ss(R0.whaleHit + 0.02, R0.whaleHit + 0.12, t)), tm = Math.min(t, R0.whaleHit);
    for (const [lx, ly, w] of [[214, -2, 9], [168, -92, 7], [182, 52, 6], [100, -116, 5]]) {
      const pts = []; for (let k = 0; k <= 7; k++) pts.push(L2W(whaleState(tm - 0.05 - k * 0.035), lx, ly));
      M.stroke(q, pts.slice(0, 5), C.hi, w * 2.4, 1300 + lx, 0.85 * a);
      M.stroke(q, pts.slice(0, 5), C.streak2, w * 0.5, 1305 + lx, 0.9 * a);
      M.stroke(q, pts.slice(4), C.streak2, w * 0.35, 1310 + lx, 0.5 * a);
    }
  }
  const u = t - R0.whaleHit;
  if (u >= 0 && u < 1.4) {
    const S0 = whaleState(R0.whaleHit), [nx, ny] = L2W(S0, 212, -2);
    if (u < 0.3) {                                               // a splat of water off the snout
      const e = ss(0, 0.3, u), n = 12, pts = [];
      for (let k = 0; k < 2 * n; k++) { const a = k / (2 * n) * Math.PI * 2, rr = (k % 2 ? 50 : 110 + 40 * hash(k + 300)) * (0.5 + 0.9 * e); pts.push([nx + Math.cos(a) * rr, ny + Math.sin(a) * rr * 0.8]); }
      M.fill(q, pts, C.fill, 1320, { alpha: 1 - e }); M.outline(q, pts, true, 1321, { color: C.deep, w: 3.4, alpha: 1 - e });
    }
    for (const [k, p] of SPRAY.entries()) {
      const v = t - p.t0; if (v < 0) continue;
      const x = nx + Math.cos(p.a) * p.sp * v, y = ny + Math.sin(p.a) * p.sp * v + 0.5 * G * v * v, Ly = gy(x) + p.depth;
      if (y > Ly) continue;
      teardrop(q, x, y, Math.cos(p.a) * p.sp, Math.sin(p.a) * p.sp + G * v, p.r, C.fill, C.deep, C.hi);
    }
  }
}
// spouts from the blowhole: a stem and a palm of drooping arcs with drops at the ends
function spouts(q, M, med, t) {
  const C = WAT[med];
  for (const [k, [t0, d, size]] of SPOUTS.entries()) {
    const u = (t - t0) / d; if (u < 0 || u > 1) continue;
    const S = whaleState(t), [bx, by] = L2W(S, WHOLE[0], WHOLE[1] + 4), sp = (WHALE(t + 0.02).x - WHALE(t - 0.02).x) / 0.04;
    const rise = ss(0, 0.25, u), fall = ss(0.6, 1, u), H = 340 * size * rise * (1 - 0.6 * fall), lean = -clamp(sp / 6000, -0.3, 0.3);
    const tx = bx + lean * H, ty = by - H, a = 1 - ss(0.75, 1, u), w = 22 * size;
    const stem = [[bx - w * 0.5, by + 4], [bx - w * 0.7 + lean * H * 0.5, by - H * 0.5], [tx - w * 0.9, ty + 6], [tx + w * 0.9, ty + 6], [bx + w * 0.7 + lean * H * 0.5, by - H * 0.5], [bx + w * 0.5, by + 4]];
    if (fall < 0.95) { M.fill(q, stem, C.fill, 1400 + k, { alpha: a * (1 - fall) }); M.outline(q, stem, true, 1401 + k, { color: C.deep, w: 3, alpha: a * (1 - fall) }); }
    const n = 6;
    for (let j = 0; j < n; j++) {
      const side = j < n / 2 ? -1 : 1, jj = j % (n / 2), reach = (60 + 45 * jj) * size * ss(0.1, 0.45, u), drop = (40 + 50 * jj) * size * ss(0.15, 0.7, u) + 120 * size * fall;
      const ex = tx + side * reach + lean * 40, ey = ty + drop, cx = tx + side * reach * 0.6, cy = ty - (40 + 20 * jj) * size * (1 - fall);
      const arc = []; for (let s = 0; s <= 8; s++) { const v = s / 8; arc.push([(1 - v) ** 2 * tx + 2 * v * (1 - v) * cx + v * v * ex, (1 - v) ** 2 * ty + 2 * v * (1 - v) * cy + v * v * ey]); }
      M.stroke(q, arc, C.deep, 10 * size, 1420 + j, a * 0.9);
      M.stroke(q, arc, C.fill, 6 * size, 1430 + j, a);
      teardrop(q, ex, ey, side * 40, 200, (8 + 2 * jj) * size, C.fill, C.deep, C.hi);
    }
    if (k === 0 || k === 3) {                                    // a sparkle or two (happy)
      for (let j = 0; j < 3; j++) {
        const v = clamp((u - 0.2 - 0.12 * j) / 0.4); if (v <= 0 || v >= 1) continue;
        const sx = tx + (j - 1) * 120 * size, sy = ty - 60 - 40 * (j % 2), r = 16 * Math.sin(Math.PI * v);
        M.stroke(q, [[sx - r, sy], [sx + r, sy]], med === 'charcoal' ? '#ffffff' : '#ffd43e', 4, 1440 + j);
        M.stroke(q, [[sx, sy - r], [sx, sy + r]], med === 'charcoal' ? '#ffffff' : '#ffd43e', 4, 1450 + j);
      }
    }
  }
}
// the ride: wind streaks trailing the whale (and its rider), a wake of little puffs
function windStreaks(q, M, med, t) {
  if (t < 5.75 || t > 8.95) return;
  const C = WAT[med], S = whaleState(t), vx = (WHALE(t + 0.02).x - WHALE(t - 0.02).x) / 0.04, vy = (WHALE(t + 0.02).y - WHALE(t - 0.02).y) / 0.04;
  const sp = Math.hypot(vx, vy); if (sp < 200) return;
  const ux = vx / sp, uy = vy / sp, nx = -uy, ny = ux, tt = Math.floor(t * 15) / 15, a = clamp((sp - 200) / 600) * (1 - ss(8.55, 8.95, t));
  for (let k = 0; k < 11; k++) {
    const ph = (tt * 2.4 + hash(k * 3.3)) % 1, off = (-150 + 300 * hash(k * 5.1 + 7)) * (1 + 0.2 * Math.sin(k)), back = 260 + 520 * ph, L = (160 + 240 * hash(k * 7.7)) * (1 - 0.5 * ph);
    const x0 = S.x - ux * back + nx * off, y0 = S.y - uy * back + ny * off - (k % 4 === 0 ? 150 : 0);
    const al = a * Math.sin(Math.PI * ph) * 0.9;
    M.stroke(q, [[x0, y0], [x0 - ux * L * 0.5 + nx * 4, y0 - uy * L * 0.5 + ny * 4], [x0 - ux * L, y0 - uy * L]], k % 3 ? C.streak : C.streak2, k % 3 ? 5 : 3.5, 1500 + k, al);
  }
  // curls of air peeling off the tail
  for (let k = 0; k < 3; k++) {
    const ph = (tt * 1.6 + k / 3) % 1, [fx, fy] = L2W(S, -280, -70), cx = fx - ux * 300 * ph, cy = fy - uy * 300 * ph + 30 * k - 30, r = 26 + 30 * ph, al = a * (1 - ph) * 0.8;
    const pts = []; for (let j = 0; j <= 14; j++) { const an = -Math.PI / 2 + j / 14 * Math.PI * 1.6, rr = r * (1 - j / 22); pts.push([cx + Math.cos(an) * rr, cy + Math.sin(an) * rr]); }
    M.stroke(q, pts, C.streak, 4, 1520 + k, al);
  }
}

// ===============================================================================================================
export function whaleFx(g, i, tg, C, withMedium, layer) {
  if (!RES.on) return;
  const t = TF0 + (tg - RES.t0), med = MEDS[i];
  if (!med || t < TB0 - 0.5 || t > END) return;
  const M = MEDIA[med], S = whaleState(t), seed = Math.floor(t * 15) % 4 + 61;
  const wOn = S.on && t >= TB0 - 0.02 && overlaps(i, S.x - 520, S.x + 520);
  const breachSheet = overlaps(i, HX - 900, HX + 900);
  const fade = 1 - ss(END - 0.45, END, t);                    // the puddle and the last drops fade out at the end
  const fx = (paint, sd) => { g.save(); g.globalAlpha *= fade; withMedium(g, med, seed + sd, q => { q.save(); q.translate(-C[0], -C[1]); mapT(q); paint(q); q.restore(); }); g.restore(); };

  const whale = () => {                                         // the sprite, straight onto g (already aged in its medium)
    if (!wOn) return;
    g.save(); g.translate(-C[0], -C[1]); mapT(g);
    if (t < CLIP_END) {                                          // nothing below the ground (it comes up out of the hole)
      const p = new Path2D();
      p.moveTo(HX - 4000, HY - 6000); p.lineTo(HX + 4000, HY - 6000); p.lineTo(HX + 4000, HY); p.lineTo(HX + HRX, HY);
      p.ellipse(HX, HY, HRX, HRY, 0, 0, Math.PI); p.lineTo(HX - 4000, HY); p.closePath();
      g.clip(p);
    }
    drawW(g, med, S, t);
    g.restore();
  };

  if (layer === 'back') {
    if (breachSheet) fx(q => groundBack(q, M, med, t), 0);
    if (S.layer === 'back') {
      whale();
      if (overlaps(i, S.x - 700, S.x + 700)) fx(q => { spouts(q, M, med, t); headSwing(q, M, med, t); }, 2);
    }
    return;
  }
  // front
  const breachNow = breachSheet && t > TB0 - 0.05 && t < TB0 + 1.9;
  if (S.layer === 'front') {
    if (breachNow) fx(q => { crown(q, M, med, t, false); fountain(q, M, med, t); riseLines(q, M, med, t); }, 3);
    whale();
    if (overlaps(i, S.x - 900, S.x + 900)) fx(q => { if (breachNow) crown(q, M, med, t, true); headSwing(q, M, med, t); spouts(q, M, med, t); if (breachNow) debris(q, M, med, t); }, 4);
  } else if (breachNow) fx(q => debris(q, M, med, t), 4);
}

// ---- the game's handle on it ----------------------------------------------------------------------------------
export const RESCUE_HIT = T.rescue.whaleHit - TF0;              // 0.9 s: the snout hits the red one
export const RESCUE_LEN = END - TF0;                            // 2.4 s: whale and effects gone
const SN0 = L2W(whaleState(T.rescue.whaleHit), 212, -2);        // (identity mapping at load)
export const RESCUE_REACH = Math.round(SN0[0] - HX);            // hole → snout at the hit, along dir
export const RESCUE_HIT_H = Math.round(gy(SN0[0]) - SN0[1]);    // snout height above the ground at the hit
export function startRescue(t, holeX, dir = 1) {
  RES.on = true; RES.t0 = t; RES.hole = holeX; RES.dir = dir < 0 ? -1 : 1; RES.dy = gameGy(holeX) - gameGy(HX);
}
export function resetRescue() { RES.on = false; RES.t0 = -1e9; }
export const rescueActive = t => RES.on && t >= RES.t0 && t - RES.t0 <= RESCUE_LEN;
// world [x, y] of the snout now (for the impact burst)
export function whaleSnout(tg) {
  const [x, y] = L2W(whaleState(TF0 + (tg - RES.t0)), 212, -2);
  return [mapX(x), y + RES.dy];
}

// a point on the whale (local whale units: snout [212, -2], belly [30, 70]) in game world coords
export const whalePoint = (tg, lx, ly) => { const [x, y] = L2W(whaleState(TF0 + (tg - RES.t0)), lx, ly); return [mapX(x), y + RES.dy]; };
export const WHALE_SNOUT = [212, -2], WHALE_BELLY = [30, 70];
