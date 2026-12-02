// Live effects for the game (owned by fx): the film's qi and impact visuals (src/qi.js, src/fightfx.js) re-cut to be
// driven by live state instead of the film's timeline. Every function paints in WORLD coordinates (the engine has
// applied the camera) with the medium of the torn-paper sheet it is called for; the engine clips to the sheet and runs
// MEDIA[med].post over the fx layer. Nothing here keeps state between frames: everything is a function of its inputs
// and the game clock t, and every jitter is held on drawing frames (FR per second) so it boils like a hand-drawn
// film instead of sparkling at 60 fps.
import { hash, clamp, rng } from '../kit/core.js';
import { wash } from '../kit/brush.js';
import { MEDIA } from './media.js';
import { rgba, path, dense, jit, cuts, handLine } from './tex.js';

const DARK = { charcoal: true, chalk: true };
// [glow, body, deep] per side per medium (the film's QC)
const QC = {
  crayon: { M: ['#a8e4ff', '#3fa9f5', '#1f5fc0'], R: ['#ffb08a', '#ff5a3a', '#c41e1e'] },
  pencil: { M: ['#bcd6f2', '#6f9fd8', '#2f5a9a'], R: ['#f2b8ac', '#e0705e', '#a8322a'] },
  woodcut: { M: ['#cfe2ee', '#5f93c2', '#1b3a5c'], R: ['#f0a070', '#d84a26', '#1b130e'] },
  charcoal: { M: ['#e8f7ff', '#9fd6ff', '#4f9fdf'], R: ['#ffc0a8', '#ff5a44', '#b81e14'] },
  water: { M: ['#c4ecff', '#5ab8ee', '#2a78c0'], R: ['#ffc4a0', '#f06a44', '#c8322a'] },
  chalk: { M: ['#d8f2ff', '#8fd0ff', '#3f98e0'], R: ['#ffc8bc', '#ff7a66', '#e0453a'] },
};
const CORE = '#fffdf0';
const GOLD = {
  crayon: ['#fff2a0', '#ffc81e', '#c07a00'], pencil: ['#f6e7a8', '#e0b84a', '#8a6a1a'], woodcut: ['#f4e3bd', '#e0a43c', '#1b130e'],
  charcoal: ['#fffbe0', '#ffe680', '#d8a830'], water: ['#fff0b8', '#f6c04a', '#c88a2a'], chalk: ['#fff6c8', '#f7e58a', '#e0b84a'],
};
const DEMON = {
  crayon: ['#ff9a7a', '#c8102a', '#2a0610'], pencil: ['#f0a090', '#a8202a', '#2a1014'], woodcut: ['#e0583a', '#b3311d', '#1b130e'],
  charcoal: ['#ff8070', '#d0182a', '#101012'], water: ['#ffa080', '#c8203a', '#3a0a18'], chalk: ['#ff9a8a', '#d8283a', '#5a1020'],
};
// the impact palette per medium (the film's fightfx STYLE)
const STYLE = {
  crayon: { hot: '#ffd23a', warm: '#ff8a2a', ink: '#3a2d5c', dust: '#d9c9a4', star: '#ffe066' },
  pencil: { hot: '#38383e', warm: '#6a6a72', ink: '#38383e', dust: '#9a978f', star: '#38383e' },
  woodcut: { hot: '#b3311d', warm: '#1b130e', ink: '#1b130e', dust: '#e2c48e', star: '#f4e3bd' },
  charcoal: { hot: '#ffffff', warm: '#efece6', ink: '#1f1f21', dust: '#8a8780', star: '#ffffff' },
  water: { hot: '#ffb347', warm: '#e86a4a', ink: '#5a3b28', dust: '#9cc9e0', star: '#fff2c0' },
  chalk: { hot: '#f7e58a', warm: '#f2a07a', ink: '#eeede4', dust: '#eeede4', star: '#fff7c8' },
};
const STONE = { crayon: '#8a7a6a', pencil: '#6a6a70', woodcut: '#1b130e', charcoal: '#3a3a3c', water: '#8a8a9a', chalk: '#c8c6bc' };

// colours for the engine / HUD: base[med][side], gold[med], demon[med] are [glow, body, deep]; hud = one flat colour each
export const QI_COLORS = {
  base: QC, gold: GOLD, demon: DEMON, core: CORE,
  hud: { M: '#3fa9f5', R: '#ff5a3a', M1: '#ffc81e', R1: '#c8102a' },
};
const medOk = med => (MEDIA[med] ? med : 'crayon');
// the qi colours [glow, body, deep] of a side at a power level (transformed from level 0.5 on)
export function qiColor(med, side, level = 0) {
  med = medOk(med);
  return level > 0.5 ? (side === 'R' ? DEMON : GOLD)[med] : QC[med][side === 'R' ? 'R' : 'M'];
}

// ---- time on drawing frames ---------------------------------------------------------------------------------------
const FR = 12;                                             // drawings per second (the boil)
const bf = t => Math.floor(t * FR + 1e-6);                 // drawing frame number
const tq = t => bf(t) / FR;                                // time held on the drawing
const boil = (t, n = 3) => (bf(t) % n) * 37;               // seed offset that cycles through n drawings
const ease = u => 1 - Math.pow(1 - u, 3);
const PI = Math.PI, TAU = PI * 2;
const H0 = 340;                                            // body height the film's numbers were drawn for

// ---- the six media, batched ------------------------------------------------------------------------------------------
// The same marks as MEDIA[med].fill / outline / stroke (media.js), but a fill takes one polygon OR a list of polygons and
// hatches them in one clip, and strokes take a list of segments drawn as one path: an aura of 13 tongues is 2 fills,
// not 13, and 24 rays are 2 strokes. Hatch lines go into a single path (one stroke call instead of one per line).
const isMulti = p => Array.isArray(p[0]?.[0]);
const ccw = p => { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % n]; a += x0 * y1 - x1 * y0; } return a >= 0 ? p : p.slice().reverse(); };
function hatchB(g, clip, [x0, y0, x1, y1], { angle, gap, width, color, alpha, wobble = 0, seed = 1, zig = false }) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 4, ca = Math.cos(angle), sa = Math.sin(angle), r = rng(seed);
  g.save(); g.clip(clip);
  g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = alpha; g.lineWidth = width;
  g.beginPath();
  if (zig) {
    let first = true;
    for (let d = -R; d <= R; d += gap) {
      const w = wobble * (r() - 0.5) * 2, sd = (Math.round((d + R) / gap) % 2) ? 1 : -1;
      const ax = cx + ca * (-R * sd) - sa * (d + w), ay = cy + sa * (-R * sd) + ca * (d + w);
      first ? g.moveTo(ax, ay) : g.lineTo(ax, ay); first = false;
      g.lineTo(cx + ca * (R * sd) - sa * (d + gap * 0.5 + w), cy + sa * (R * sd) + ca * (d + gap * 0.5 + w));
    }
  } else {
    for (let d = -R; d <= R; d += gap * (0.8 + 0.4 * r())) {
      const w = wobble * (r() - 0.5) * 2;
      g.moveTo(cx - ca * R - sa * (d + w), cy - sa * R + ca * (d + w)); g.lineTo(cx + ca * R - sa * (d - w), cy + sa * R + ca * (d - w));
    }
  }
  g.stroke(); g.restore();
}
function mfill(g, med, polys, color, seed, o = {}) {
  if (!polys.length) return;
  if (!isMulti(polys)) polys = [polys];
  const a = o.alpha ?? 1; if (a <= 0.004) return;
  const sm = o.smooth !== false;
  if (med === 'water') { polys.forEach((p, i) => wash(g, dense(p, 9), { color, alpha: a * (o.strength ?? 0.8), passes: 3, jitter: o.jitter ?? 1.8, pool: 1, seed: seed + 1 + i * 7 })); return; }
  const P = new Path2D(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of polys) {
    if (p.length < 3) continue;
    P.addPath(path(ccw(p), true, sm));
    for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < x0) return;
  const box = [x0, y0, x1, y1];
  g.save(); g.fillStyle = color;
  if (med === 'crayon') {
    const J = new Path2D(); polys.forEach((p, i) => J.addPath(path(ccw(jit(p, 3, seed + i)), true, sm)));
    g.globalAlpha = 0.3 * a; g.fill(J);
    hatchB(g, P, box, { angle: 0.6 + (hash(seed) - 0.5) * 0.5, gap: o.gap ?? 4.6, width: o.width ?? 6.5, color, alpha: 0.92 * a, zig: true, wobble: 1.4, seed });
  } else if (med === 'pencil') {
    g.globalAlpha = (o.base ?? 0.12) * a; g.fill(P);
    hatchB(g, P, box, { angle: 0.85 + (hash(seed) - 0.5) * 0.3, gap: o.gap ?? 4.2, width: 1.4, color, alpha: 0.7 * a, wobble: 0.8, seed });
  } else if (med === 'woodcut') {
    g.globalAlpha = a; g.fill(P);
    if (color === MEDIA.woodcut.ink && o.cuts !== false) cuts(g, P, box, { angle: 1.1, gap: 9, width: 3.2, color: MEDIA.woodcut.halo, alpha: a, seed, density: 0.55, len: [20, 90] });
  } else if (med === 'charcoal') {
    g.globalAlpha = 0.85 * a; g.fill(P);
    hatchB(g, P, box, { angle: 1.05, gap: 7, width: 5, color: '#000000', alpha: 0.12 * a, wobble: 2, seed });
  } else {                                                                     // chalk
    g.globalAlpha = (o.base ?? 0.22) * a; g.fill(P);
    hatchB(g, P, box, { angle: 0.95 + (hash(seed) - 0.5) * 0.4, gap: o.gap ?? 5.5, width: o.width ?? 4, color, alpha: 0.75 * a, zig: true, wobble: 2, seed });
  }
  g.restore();
}
// [passes, offset, alpha] of a stroke; [width, passes, offset, alpha, resample] of an outline (media.js)
const STK = { crayon: [2, 1.2, 1], pencil: [2, 1.4, 0.9], woodcut: [1, 0, 1], charcoal: [2, 1.5, 1], water: [2, 0.8, 0.85], chalk: [2, 1.2, 1] };
const OUT = { crayon: [4.2, 2, 1.6, 1, 14], pencil: [2.2, 3, 2.2, 0.9, 16], woodcut: [3.4, 1, 0, 1, 18], charcoal: [3.6, 2, 1.8, 0.9, 14], water: [1.8, 1, 0, 0.75, 14], chalk: [4.2, 2, 1.4, 1, 14] };
function mstroke(g, med, segs, color, w, seed, alpha = 1) {
  if (alpha <= 0.004 || !segs.length) return;
  const P = new Path2D(); for (const s of segs) if (s.length > 1) P.addPath(path(s, false, true));
  const [passes, off, k] = STK[med];
  handLine(g, P, { color, width: w, passes, off, seed, alpha: alpha * k });
}
function moutline(g, med, polys, closed, seed, o = {}) {
  if (!polys.length) return;
  if (!isMulti(polys)) polys = [polys];
  const [W, passes, off, k, st] = OUT[med], P = new Path2D();
  for (const p of polys) P.addPath(path(dense(p, st, closed), closed, true));
  handLine(g, P, { color: o.color ?? MEDIA[med].line, width: o.w ?? W, passes, off, seed, alpha: k * (o.alpha ?? 1) });
}
const KITS = {};
const kit = med => KITS[med] ??= {
  fill: (g, p, c, s, o) => mfill(g, med, p, c, s, o),
  outline: (g, p, closed, s, o) => moutline(g, med, p, closed, s, o),
  stroke: (g, pts, c, w, s, a) => mstroke(g, med, [pts], c, w, s, a),
  strokes: (g, segs, c, w, s, a) => mstroke(g, med, segs, c, w, s, a),
};
// a fade goes through the alpha arguments (the media set their own globalAlpha)
const fadeM = (M, k) => (k >= 0.999 ? M : {
  fill: (q, pts, c, s, o = {}) => M.fill(q, pts, c, s, { ...o, alpha: (o.alpha ?? 1) * k }),
  outline: (q, pts, cl, s, o = {}) => M.outline(q, pts, cl, s, { ...o, alpha: (o.alpha ?? 1) * k }),
  stroke: (q, pts, c, w, s, a = 1) => M.stroke(q, pts, c, w, s, a * k),
  strokes: (q, segs, c, w, s, a = 1) => M.strokes(q, segs, c, w, s, a * k),
});
// two batches of segments, by colour
const two = () => [[], []];

// ---- pieces (from qi.js) --------------------------------------------------------------------------------------------
function glowDisc(q, x, y, r0, r1, col, a) {               // additive glow on dark paper only
  const gr = q.createRadialGradient(x, y, r0, x, y, r1);
  gr.addColorStop(0, col); gr.addColorStop(1, rgba(col, 0));      // fade to the same hue, not to grey
  q.save(); q.globalCompositeOperation = 'lighter'; q.globalAlpha = a; q.fillStyle = gr;
  q.fillRect(x - r1, y - r1, 2 * r1, 2 * r1); q.restore();
}
const blobPts = (x, y, rr, n, s, t, sy = 1) => {
  const f = bf(t), tt = tq(t);
  return Array.from({ length: n }, (_, k) => {
    const an = k / n * TAU, w = 1 + 0.13 * Math.sin(an * 5 + tt * 23 + s) + 0.08 * (hash(s + k + f * 7.3) - 0.5);
    return [x + Math.cos(an) * rr * w, y + Math.sin(an) * rr * w * sy];
  });
};

// a qi orb: glow, body, white core, deep outline, two swirls
function orb(q, M, med, col, x, y, r, seed, t, a = 1, lite = false) {
  if (r < 2 || a <= 0.01) return;
  const b = boil(t);
  q.save(); q.globalAlpha = a;
  if (DARK[med]) glowDisc(q, x, y, r * 0.2, r * 2.4, col[0], 0.55 * a);
  const nn = r > 40 ? 20 : 14;
  M.fill(q, blobPts(x, y, r * 1.35, nn + 2, seed, t), col[0], seed + b, { gap: 4, width: 6, base: 0.6, alpha: 0.7 * a });
  M.fill(q, blobPts(x, y, r, nn, seed + 3, t), col[1], seed + 1 + b, { gap: 4, width: 6, base: 0.75, alpha: a });
  M.fill(q, blobPts(x, y, r * 0.55, 12, seed + 7, t), CORE, seed + 2 + b, { gap: 3, width: 5, base: 0.9, alpha: a });
  if (lite) { q.restore(); return; }
  if (!DARK[med]) M.outline(q, blobPts(x, y, r, nn, seed + 3, t), true, seed + 3 + b, { w: 3, color: col[2], alpha: 0.9 * a });
  q.lineCap = 'round';
  const tt = tq(t);
  for (let k = 0; k < 2; k++) {
    const a0 = tt * 9 + k * PI + seed, pts = [];
    for (let j = 0; j <= 8; j++) { const an = a0 + j * 0.27, rr = r * (0.75 - 0.035 * j); pts.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.8]); }
    M.stroke(q, pts, k ? CORE : col[2], 3, seed + 9 + k + b, 0.8 * a);
  }
  q.restore();
}

// flame tongues rising round a body: centre (cx, cy) is about the middle of the body, sc = body scale
function aura(q, M, med, col, cx, cy, s, t, seed, sc) {
  if (s <= 0.02) return;
  const n = 13, f = bf(t), tt = tq(t), b = boil(t), P = two();
  for (let k = 0; k < n; k++) {
    const an = -PI / 2 + (k / (n - 1) - 0.5) * 3.6, fl = 0.7 + 0.5 * hash(seed + k + f * 7);
    const bx = cx + Math.cos(an) * 120 * sc * (0.8 + 0.4 * s), by = cy + (Math.sin(an) * 200 * (0.8 + 0.3 * s) + 60) * sc;
    const len = (60 + 90 * s) * fl * sc, w = (26 + 10 * s) * sc;
    const tip = [bx + Math.cos(an) * len * 0.3 + 10 * sc * Math.sin(tt * 13 + k), by - len];
    const pts = [[bx - w / 2, by], [bx - w * 0.3, by - len * 0.45], tip, [bx + w * 0.3, by - len * 0.45], [bx + w / 2, by]];
    P[k % 2].push(pts);
  }
  const o = { gap: 4, width: 5, base: 0.6, alpha: Math.min(0.85, 0.55 * s) };
  M.fill(q, P[1], col[0], seed + b, o); M.fill(q, P[0], col[1], seed + 1 + b, o);
}

// streaks pulled in towards the palms
function gather(q, M, med, col, x, y, s, t, seed, sc) {
  const tt = tq(t), b = boil(t), S = two();
  for (let k = 0; k < 9; k++) {
    const ph = (tt * 2.2 + hash(seed + k)) % 1, an = hash(seed + k * 3) * TAU, r0 = (260 * (1 - ph) + 40) * sc, r1 = r0 + 60 * sc * Math.sin(PI * ph);
    if (r1 - r0 > 3) S[k % 2].push([[x + Math.cos(an) * r1, y + Math.sin(an) * r1 * 0.7], [x + Math.cos(an) * r0, y + Math.sin(an) * r0 * 0.7]]);
  }
  M.strokes(q, S[0], col[2], 3.5, seed + b, 0.75 * s); M.strokes(q, S[1], col[1], 3.5, seed + 1 + b, 0.75 * s);
}

// qi bursting (rings, rays, a shrinking orb); u in seconds since the burst
function burstQi(q, M, med, col, x, y, u, s, seed, big, t, ring = false) {   // ring: no orb (keeps a body visible)
  const e = ease(clamp(u / 0.4)), fade = 1 - clamp((u - 0.2) / 0.45);
  if (fade <= 0) return;
  const R = (big ? 230 : 150) * (0.6 + 0.4 * s), M0 = M;
  M = fadeM(M, fade);
  q.save(); q.lineCap = 'round';
  if (DARK[med] && u < 0.25) glowDisc(q, x, y, R * 0.2, R * 2, col[0], 0.35 * (1 - u / 0.25));
  for (let k = 0; k < 3; k++) {
    const rr = R * (0.4 + (1.15 + 0.35 * k) * e);
    M.stroke(q, ellipsePts(x, y, rr, rr * 0.72, 28, seed + k, 0.04), k ? col[0] : col[1], (14 - 4 * k) * (1 - e) + 2.5, seed + 20 + k);
  }
  const n = big ? 18 : 12, S = two();
  for (let k = 0; k < n; k++) {
    const an = k / n * TAU + hash(seed + k), d0 = R * (0.5 + 1.2 * e), d1 = d0 + R * (0.5 + 0.5 * hash(seed + k * 3)) * (1 - 0.5 * e);
    S[k % 2].push([[x + Math.cos(an) * d0, y + Math.sin(an) * d0 * 0.75], [x + Math.cos(an) * d1, y + Math.sin(an) * d1 * 0.75]]);
  }
  M.strokes(q, S[0], CORE, big ? 8 : 6, seed + 5); M.strokes(q, S[1], col[1], big ? 8 : 6, seed + 6);
  q.restore();
  if (!ring) orb(q, M0, med, col, x, y, R * 0.55 * (1 - 0.6 * e), seed, t, fade);
}

// a spiky star polygon
const star = (cx, cy, r0, r1, n, rot, seed) => Array.from({ length: n * 2 }, (_, k) => {
  const a = rot + k * PI / n, r = k % 2 ? r0 : r1 * (0.75 + 0.5 * hash(seed + k));
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85];
});

// a band polygon along a→b: half width hw(s) for s in 0..1, sampled n times
function band(ax, ay, ux, uy, L, n, hw) {
  const nx = -uy, ny = ux, top = [], bot = [];
  for (let j = 0; j <= n; j++) {
    const s = j / n, x = ax + ux * L * s, y = ay + uy * L * s, h = hw(s);
    top.push([x + nx * h, y + ny * h]); bot.push([x - nx * h, y - ny * h]);
  }
  return [...top, ...bot.reverse()];
}
// fill a long band: hatching media cost grows with the bbox, so long bands are filled in pieces
function fillBand(q, M, med, ax, ay, ux, uy, L, hw, col, seed, o) {
  const pieces = med === 'water' || med === 'woodcut' ? 1 : Math.max(1, Math.round(L / 320)), n = 24;
  const per = Math.ceil(n / pieces);
  for (let p = 0; p < pieces; p++) {
    const j0 = p * per, j1 = Math.min(n, j0 + per); if (j1 <= j0) break;
    const s0 = j0 / n, s1 = j1 / n;
    const pts = band(ax + ux * L * s0, ay + uy * L * s0, ux, uy, L * (s1 - s0), j1 - j0, s => hw(s0 + (s1 - s0) * s));
    M.fill(q, pts, col, seed + p * 3, o);
  }
}

// ---- 蓄气 charge ------------------------------------------------------------------------------------------------------
// f = { x, y (feet), hx, hy (palms), h (body height), side, level, k (fill 0..1), big? }
// layer: 'back' = the flame aura (behind him), 'front' = the gathering streaks and the ball in his palms; omitted = both
export function drawCharge(g, med, f, t, layer) {
  med = medOk(med);
  const M = kit(med), col = qiColor(med, f.side, f.level ?? 0), sc = (f.h || H0) / H0, k = clamp(f.k ?? 0);
  const sd = f.side === 'R' ? 200 : 100;
  if (layer !== 'front') {
    const s = (0.25 + 0.75 * ease(k)) * (f.big ? 1.35 : 1);
    aura(g, M, med, col, f.x, f.y - 160 * sc, s, t, sd, sc);
    // a ring of light on the ground under him
    const rr = (110 + 60 * k) * sc, fl = 0.75 + 0.25 * hash(bf(t) + sd);
    g.save(); g.lineCap = 'round';
    M.stroke(g, ellipsePts(f.x, f.y - 4, rr, rr * 0.16, 20, sd, 0.05), col[1], 4, sd + 5 + boil(t), 0.5 * fl * (0.4 + 0.6 * k));
    g.restore();
  }
  if (layer !== 'back') {
    const hx = f.hx ?? f.x + 80 * sc, hy = f.hy ?? f.y - 190 * sc;
    const r = (12 + (f.big ? 70 : 40) * ease(k)) * sc * (1 + 0.08 * Math.sin(tq(t) * 30));
    gather(g, M, med, col, hx, hy, 0.4 + 0.6 * k, t, sd + 11, sc);
    orb(g, M, med, col, hx, hy, r, sd + 31, t);
  }
}

// ---- 变身 standing aura --------------------------------------------------------------------------------------------
// f = { x, y (feet), h, side, level (0..2), dir? (+1 faces right) }. 'back': flames round the body, and at level 2 the
// monk's 佛光 halo + thousand golden arms, or the red one's shadow-demon avatar. 'front': a few embers rising.
export function drawPowerAura(g, med, f, t, layer = 'back') {
  med = medOk(med);
  const lv = f.level ?? 0; if (lv < 0.45) return;
  const M = kit(med), sc = (f.h || H0) / H0, dir = f.dir ?? 1, isM = f.side !== 'R', col = (isM ? GOLD : DEMON)[med];
  const on = clamp((lv - 0.45) / 0.3), k2 = clamp(lv - 1);
  if (layer === 'back') {
    if (k2 > 0.01) (isM ? halo : avatar)(g, M, med, col, f.x, f.y, sc, dir, k2, t);
    aura(g, M, med, col, f.x, f.y - 170 * sc, 0.55 * Math.min(lv, 2) * on, t + (isM ? 0 : 0.5), isM ? 500 : 600, sc);
  } else {
    const n = 5 + Math.round(4 * k2), tt = tq(t), b = boil(t), sd = isM ? 700 : 800;
    const S = two();
    for (let j = 0; j < n; j++) {
      const ph = (tt * 0.9 + hash(sd + j)) % 1, x = f.x + (hash(sd + j * 3) - 0.5) * 200 * sc + 14 * sc * Math.sin(tt * 4 + j), y = f.y - (20 + ph * 380) * sc;
      const L = (6 + 14 * hash(sd + j * 5)) * sc * Math.sin(PI * ph);
      if (L > 2) S[j % 2].push([[x, y], [x + 2, y - L]]);
    }
    M.strokes(g, S[0], col[1], 3.5, sd + b, 0.8 * on); M.strokes(g, S[1], col[0], 3.5, sd + 1 + b, 0.8 * on);
  }
}

// the 佛光 halo and thousand golden arms behind the monk (k = 0..1 into level 2)
function halo(q, M, med, col, fx, fy, sc, dir, k, t, bloom = 0) {
  const tt = tq(t), b = boil(t);
  const hx = fx - dir * 10 * sc, hy = fy - 330 * sc, ax = fx - dir * 20 * sc, ay = fy - 230 * sc;
  q.save();
  const n = 14, arms = [], palms = [];
  for (let j = 0; j < n; j++) {
    const an = PI * (0.08 + 0.84 * j / (n - 1)) + PI, a = an + 0.05 * Math.sin(tt * 3 + j * 0.9);
    const L = (250 + 50 * (j % 2)) * sc * (0.6 + 0.4 * k);
    const s0 = [ax + Math.cos(a) * 70 * sc, ay + Math.sin(a) * 70 * sc], e = [ax + Math.cos(a) * L, ay + Math.sin(a) * L * 0.95];
    const nx = -Math.sin(a), ny = Math.cos(a), w0 = 22 * sc, w1 = 14 * sc;
    const arm = [[s0[0] + nx * w0, s0[1] + ny * w0], [e[0] + nx * w1, e[1] + ny * w1], [e[0] - nx * w1, e[1] - ny * w1], [s0[0] - nx * w0, s0[1] - ny * w0]];
    arms.push(arm);
    palms.push(Array.from({ length: 10 }, (_, i) => { const a2 = i / 10 * TAU; return [e[0] + Math.cos(a2) * 26 * sc + Math.cos(a) * 16 * sc, e[1] + Math.sin(a2) * 22 * sc + Math.sin(a) * 16 * sc]; }));
  }
  M.fill(q, arms, col[1], 300 + b, { gap: 4, width: 5, base: 0.6, alpha: 0.45 * k, smooth: false });
  M.fill(q, palms, col[0], 330 + b, { gap: 4, width: 5, base: 0.7, alpha: 0.55 * k });
  const R = 150 * sc * (0.7 + 0.3 * k) * (1 + 0.6 * bloom);
  if (DARK[med]) glowDisc(q, hx, hy, R * 0.3, R * 2, col[0], 0.5 * k);
  q.lineCap = 'round';
  for (let r = 0; r < 3; r++) {
    const rr = R * (1 - 0.16 * r);
    M.stroke(q, ellipsePts(hx, hy, rr, rr, 28, 350 + r, 0.02), r === 1 ? col[0] : col[1], (9 - 2 * r) * Math.min(1, sc), 350 + r + b, 0.85 * k);
  }
  const S = two();
  for (let j = 0; j < 24; j++) {
    const a = j / 24 * TAU + tt * 0.3, r0 = R * 1.08, r1 = R * (1.35 + 0.2 * Math.sin(tt * 5 + j));
    S[j % 2].push([[hx + Math.cos(a) * r0, hy + Math.sin(a) * r0], [hx + Math.cos(a) * r1, hy + Math.sin(a) * r1]]);
  }
  M.strokes(q, S[0], col[1], 4, 360 + b, 0.85 * k); M.strokes(q, S[1], col[0], 4, 361 + b, 0.85 * k);
  q.restore();
}

// the giant shadow demon rising behind the red one (k = 0..1 into level 2)
function avatar(q, M, med, col, fx, fy, sc, dir, k, t) {
  const tt = tq(t), b = boil(t, 2);
  const cx = fx + dir * 40 * sc, cy = fy - 530 * sc - 20 * sc * Math.sin(tt * 2), S = 2.15 * sc;
  const P = pts => pts.map(([x, y]) => [cx + x * S * dir, cy + y * S]);
  const head = P([[-70, 60], [-85, 0], [-70, -50], [-110, -150], [-40, -70], [0, -85], [40, -70], [110, -150], [70, -50], [85, 0], [70, 60], [30, 95], [-30, 95]]);
  const shoulders = P([[-200, 230], [-150, 120], [-60, 90], [60, 90], [150, 120], [200, 230]]);
  q.save();
  // a shadow: the deep red on dark paper, a thin red veil on light paper
  const sh = DARK[med] ? col[2] : col[1], sa = DARK[med] ? 1 : med === 'woodcut' ? 0.45 : 0.55;
  M.fill(q, shoulders, sh, 400 + b, { gap: 6, width: 6, base: 0.5, alpha: 0.35 * k * sa, smooth: true });
  M.fill(q, head, sh, 401 + b, { gap: 6, width: 6, base: 0.55, alpha: 0.42 * k * sa, smooth: false });
  const blink = hash(bf(t) * 0.37) > 0.06 ? 1 : 0.3;
  const eyes = [-1, 1].map(sx => P([[sx * 22 - 16, -12], [sx * 22 + 16, -18], [sx * 22 + 12, -4], [sx * 22 - 14, 0]]));   // blazing eyes
  M.fill(q, eyes, col[0], 402 + b, { gap: 3, width: 4, base: 0.9, alpha: 0.9 * k * blink, smooth: false });
  q.restore();
}

// ---- 变身 the transformation act ------------------------------------------------------------------------------------
// f = { x, y (feet), h, side, level (being reached: 1 or 2), dir?, dur? (act length s, default 1.6) }; u = 0..1 through
// the act, ub = u of the burst. 'back': ground cracks, the light column, the flare of the aura, the halo blooming.
// 'front': trembling crackle, sparks rising, rocks lifted then flung, the flash ring and the shockwave along the ground.
// Everything has finished by u = 1 (returns false from then on).
export function drawPowerup(g, med, f, u, ub, t, layer = 'back') {
  med = medOk(med);
  const D = f.dur ?? 1.6, at = ub * D, ts = u * D, after = ts - at, build = clamp(ts / Math.max(0.05, at));
  if (after > 0.62) return false;
  const M = kit(med), sc = (f.h || H0) / H0, lv = f.level ?? 1, isM = f.side !== 'R', col = (isM ? GOLD : DEMON)[med];
  const { x: fx, y: fy } = f, dir = f.dir ?? 1, seed = (isM ? 900 : 950) + 20 * lv, b = boil(t), tt = tq(t);
  g.save(); g.lineCap = 'round';
  if (layer === 'back') {
    // cracks in the ground, growing until the burst, then fading
    const fade = after > 0 ? 1 - clamp((after - 0.25) / 0.35) : 1, len = (after > 0 ? 1 : ease(build)) * (180 + 160 * lv) * Math.max(0.8, sc);
    if (len > 8) {
      const cr = [];
      for (let c = 0; c < 7; c++) {
        let x = fx + (c - 3) * 22 * sc, y = fy + 2; const pts = [[x, y]], d = c < 3.5 ? -1 : 1;
        for (let j = 0; j < 6; j++) { x += d * len / 6 * (0.6 + 0.8 * hash(seed + c * 7 + j)); y += (hash(seed + c * 5 + j * 3) - 0.4) * 14; pts.push([x, y]); }
        cr.push(pts);
      }
      M.strokes(g, cr, STONE[med], 4, seed, 0.85 * fade);
      if (after > -0.5) M.strokes(g, cr, col[1], 2.2, seed + 50, 0.75 * fade * clamp((after + 0.5) / 0.5));
    }
    // the column of light: a thin shaft growing from the ground through the build-up, full and fading after the burst
    const top = fy - 1600, colm = (w, ytop) => [[fx - w, fy], [fx - w * 0.7, ytop], [fx + w * 0.7, ytop], [fx + w, fy]];
    let w = 0, a = 0, ytop = top;
    if (after < 0) { const kb = clamp((build - 0.35) / 0.65); w = (18 + 30 * kb) * sc; a = 0.55 * kb; ytop = fy - 1600 * ease(kb); }
    else { const k = 1 - clamp(after / 0.5); w = (90 + 60 * lv) * sc * (0.6 + 0.4 * k); a = k; }
    if (a > 0.02 && fy - ytop > 20) {
      const flick = 0.85 + 0.15 * hash(bf(t) + seed);
      if (DARK[med]) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * a * flick; g.fillStyle = col[0]; g.fill(pathOf(colm(w * 1.3, ytop))); g.restore(); }
      // tall: filled in slabs so hatching stays cheap
      const slabs = med === 'water' || med === 'woodcut' ? 1 : Math.max(1, Math.round((fy - ytop) / 300));
      for (let s = 0; s < slabs; s++) {
        const y0 = fy - (fy - ytop) * s / slabs, y1 = fy - (fy - ytop) * (s + 1) / slabs, wy = y => w * (1 - 0.3 * (fy - y) / (fy - ytop || 1));
        M.fill(g, [[fx - wy(y0), y0], [fx - wy(y1), y1], [fx + wy(y1), y1], [fx + wy(y0), y0]], col[0], seed + 70 + s + b, { gap: 5, width: 7, base: 0.5, alpha: (DARK[med] ? 0.25 : 0.6) * a * flick, smooth: false });
        const wc = v => wy(v) * 0.35;
        M.fill(g, [[fx - wc(y0), y0], [fx - wc(y1), y1], [fx + wc(y1), y1], [fx + wc(y0), y0]], CORE, seed + 80 + s + b, { gap: 4, width: 6, base: 0.8, alpha: 0.8 * a * flick, smooth: false });
      }
    }
    // the aura flaring: building with the strain, blazing at the burst
    const s = after < 0 ? 0.9 * build : 1.3 * Math.exp(-after / 0.35);
    aura(g, M, med, col, fx, fy - 170 * sc, Math.min(1.8, s), t, seed + 3, sc);
    // reaching level 2: the halo / the demon appear at the burst
    // reaching level 2: a pulse of rings from behind his head (the halo / the demon themselves come with drawPowerAura)
    if (lv >= 2 && after > 0 && after < 0.5) {
      const e = ease(after / 0.5), hx = fx - dir * 10 * sc, hy = fy - 330 * sc;
      for (let r = 0; r < 2; r++) {
        const rr = (150 + 260 * e + 50 * r) * sc;
        M.stroke(g, ellipsePts(hx, hy, rr, rr, 30, seed + 90 + r, 0.03), r ? col[0] : col[1], (12 - 4 * r) * (1 - e) + 2, seed + 92 + r + b, 0.9 * (1 - e));
      }
    }
  } else {
    // trembling energy: jagged crackle round the body, more as the strain builds
    if (after < 0.1) {
      const n = Math.round(2 + 6 * build), f0 = bf(t), S = two();
      for (let k = 0; k < n; k++) {
        const an = -PI / 2 + (hash(seed + k + f0 * 13) - 0.5) * 3.4, r = (110 + 60 * hash(seed + k * 3 + f0)) * sc;
        let px = fx + Math.cos(an) * r * 0.7, py = fy - 170 * sc + Math.sin(an) * r; const pts = [[px, py]];
        for (let j = 0; j < 4; j++) { const a2 = an + (hash(seed + k * 7 + j + f0 * 3) - 0.5) * 2; px += Math.cos(a2) * 26 * sc; py += Math.sin(a2) * 26 * sc; pts.push([px, py]); }
        S[k % 2].push(pts);
      }
      M.strokes(g, S[0], col[1], 3, seed + 30 + b, 0.9 * build); M.strokes(g, S[1], CORE, 3, seed + 31 + b, 0.9 * build);
    }
    // sparks rising off him while he builds
    if (after < 0.3) {
      const S = two();
      for (let j = 0; j < 14; j++) {
        const ph = (tt * 1.6 + hash(seed + j)) % 1, x = fx + (hash(seed + j * 3) - 0.5) * 260 * sc, y = fy - 40 - ph * 520 * sc, L = 30 * sc * Math.sin(PI * ph);
        if (L > 3) S[j % 2].push([[x, y], [x, y - L]]);
      }
      const a = 0.9 * build * (after > 0 ? 1 - after / 0.3 : 1);
      M.strokes(g, S[0], col[1], 4, seed + b, a); M.strokes(g, S[1], col[0], 4, seed + 1 + b, a);
    }
    // rocks: lifted and trembling during the build-up, flung out at the burst
    const rocks = [];
    for (let r = 0; r < 9; r++) {
      const side = r % 2 ? 1 : -1, d0 = (70 + 200 * hash(seed + r)) * sc, sz = (10 + 18 * hash(seed + r * 3)) * Math.max(0.7, sc), h0 = (60 + 140 * hash(seed + r * 5)) * sc;
      let x = fx + side * d0, y = fy - 4;
      if (after < 0) { const lift = clamp((build - 0.2) / 0.8); y -= lift * lift * h0; x += 2 * Math.sin(tt * 40 + r); }
      else { x += side * after * (500 + 400 * hash(seed + r * 7)); y += -h0 - after * 500 + 1400 * after * after; if (y > fy) continue; }
      const rk = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU + r + (after > 0 ? tt * 6 : 0); return [x + Math.cos(a) * sz * (0.7 + 0.4 * hash(seed + r + i)), y + Math.sin(a) * sz * 0.8]; });
      rocks.push(rk);
    }
    if (rocks.length) {
      M.fill(g, rocks, STONE[med], seed, { gap: 3, width: 4, base: 0.8, smooth: false });
      if (!DARK[med]) M.outline(g, rocks, true, seed + 1, { w: 2 });
    }
    if (after >= 0) {
      // the flash ring at his chest
      burstQi(g, M, med, col, fx, fy - 190 * sc, after, 1, seed + 40, true, t, true);
      // the shockwave along the ground, out to ~650 px
      const e = ease(clamp(after / 0.55)), R = 140 + 520 * e + 0 * lv;
      const wa = 1 - clamp((after - 0.15) / 0.4);
      for (let j = 0; j < 2; j++) {
        const pts = ellipsePts(fx, fy - 30 * sc, R * (1 - 0.06 * j), R * 0.17 * (1 - 0.06 * j), 32, seed + j, 0.03);
        M.stroke(g, pts, j ? CORE : col[1], (16 - 7 * j) * (1 - e) + 3, seed + 60 + j + b, wa);
      }
      // dust thrown along the ground by the wave
      const puffs = [];
      for (let k = 0; k < 8; k++) {
        const side = k % 2 ? 1 : -1, d = R * (0.85 + 0.2 * hash(seed + k)), rr = (16 + 24 * hash(seed + k * 3)) * (0.5 + e);
        puffs.push(ellipsePts(fx + side * d, fy - rr * 0.5, rr, rr * 0.6, 9));
      }
      M.fill(g, puffs, STYLE[med].dust, seed + 70, { gap: 4, width: 5, base: 0.5, alpha: 0.7 * (1 - e) });
    }
  }
  g.restore();
  return true;
}
const pathOf = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
// an ellipse as points (closed when used as a stroke: the first point is repeated); wob = hand wobble of the radius
const ellipsePts = (x, y, rx, ry, n = 10, seed = 0, wob = 0) => Array.from({ length: n + 1 }, (_, i) => {
  const a = i / n * TAU, w = 1 + wob * (hash(seed + (i % n) * 1.7) - 0.5) * 2;
  return [x + Math.cos(a) * rx * w, y + Math.sin(a) * ry * w];
});

// ---- 气功弹 a ball in flight ----------------------------------------------------------------------------------------
// b = { x, y, vx, r, side, level, age, seed, reflected }
export function drawBall(g, med, b, t) {
  med = medOk(med);
  const M = kit(med), col = qiColor(med, b.side, b.level ?? 0), age = b.age ?? 1, sd = 50 + ((b.seed ?? 0) % 50) * 7;
  const grow = 0.55 + 0.45 * ease(clamp(age / 0.1)), r = (b.r || 40) * grow * (1 + 0.07 * Math.sin(tq(t) * 40 + sd)), vx = b.vx || 0;
  const vy = b.vy || 0, d = Math.sign(vx) || 1, bb = boil(t);
  g.save(); g.lineCap = 'round';
  // the tail: fading blobs where it just was (never further back than where it was fired)
  const spd = Math.hypot(vx, vy) || 1, gap = Math.min(0.05, r * 0.7 / spd);
  const T3 = [[], [], []];
  for (let k = 4; k >= 1; k--) {
    const dt = Math.min(k * gap, age);
    if (dt <= 0.004) continue;
    const x = b.x - vx * dt, y = b.y - vy * dt + Math.sin(tq(t) * 30 + k) * 4, rk = r * (1 - k * 0.17);
    T3[0].push(blobPts(x, y, rk * 1.3, 14, sd + k, t)); T3[1].push(blobPts(x, y, rk, 12, sd + k + 3, t)); if (k < 3) T3[2].push(blobPts(x, y, rk * 0.5, 10, sd + k + 7, t));
  }
  M.fill(g, T3[0], col[0], sd + bb, { gap: 4, width: 6, base: 0.6, alpha: 0.3 });
  M.fill(g, T3[1], col[1], sd + 1 + bb, { gap: 4, width: 6, base: 0.7, alpha: 0.35 });
  M.fill(g, T3[2], CORE, sd + 2 + bb, { gap: 3, width: 5, base: 0.8, alpha: 0.4 });
  // a few speed lines
  const sp = Math.min(1, Math.abs(vx) / 1400), SL = [];
  for (let k = 0; k < 3; k++) {
    const yy = b.y + (k - 1) * r * 0.55, x0 = b.x - d * r * (0.9 + 0.2 * hash(sd + k + bf(t))), L = r * (1.4 + 1.2 * hash(sd + k * 5 + bf(t))) * sp;
    if (L > 3) SL.push([[x0, yy], [x0 - d * L, yy]]);
  }
  M.strokes(g, SL, col[2], 3, sd + 20 + bb, 0.7);
  if (b.reflected) {                                                            // batted away: it spins
    const a0 = tq(t) * 14, arc = Array.from({ length: 9 }, (_, i) => { const a = a0 + i * 0.3; return [b.x + Math.cos(a) * r * 1.5, b.y + Math.sin(a) * r * 1.2]; });
    M.stroke(g, arc, col[0], 4, sd + 30 + bb, 0.85);
    M.stroke(g, arc.map(([x, y]) => [2 * b.x - x, 2 * b.y - y]), col[1], 4, sd + 31 + bb, 0.85);
  }
  g.restore();
  orb(g, M, med, col, b.x, b.y, r, sd, t);
}

// ---- 气功波 a beam -------------------------------------------------------------------------------------------------
// bm = { x0, y0 (palms), x1, y1 (tip / meeting point), side, level, w (half width of the outer glow, ~40-90), age }
export function drawBeam(g, med, bm, t) {
  med = medOk(med);
  const M = kit(med), col = qiColor(med, bm.side, bm.level ?? 0), sd = bm.side === 'R' ? 130 : 120, bb = boil(t);
  const grow = ease(clamp((bm.age ?? 1) / 0.18));
  const dx = bm.x1 - bm.x0, dy = bm.y1 - bm.y0, D = Math.hypot(dx, dy); if (D < 4) return;
  const ux = dx / D, uy = dy / D, L = D * grow, W = (bm.w || 50) * (0.5 + 0.5 * grow), tt = tq(t);
  const hw = (k, ph) => s => {
    const taper = 0.55 + 0.45 * Math.min(1, s * 6 * L / 600);
    const rip = 1 + 0.16 * Math.sin(s * L / 45 - tt * 38 + ph) + 0.06 * Math.sin(s * L / 17 + tt * 21);
    return W / 1.5 * k * taper * rip;
  };
  if (DARK[med]) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25; g.fillStyle = col[0];
    g.fill(pathOf(band(bm.x0, bm.y0, ux, uy, L, 24, hw(1.8, 1)))); g.restore();
  }
  fillBand(g, M, med, bm.x0, bm.y0, ux, uy, L, hw(1.5, 0), col[0], sd + bb, { gap: 4, width: 6, base: 0.6, alpha: 0.75, smooth: false });
  fillBand(g, M, med, bm.x0, bm.y0, ux, uy, L, hw(1.0, 2), col[1], sd + 1 + bb, { gap: 4, width: 6, base: 0.8, smooth: false });
  fillBand(g, M, med, bm.x0, bm.y0, ux, uy, L, hw(0.42, 4), CORE, sd + 2 + bb, { gap: 3, width: 5, base: 0.95, smooth: false });
  if (!DARK[med]) M.outline(g, band(bm.x0, bm.y0, ux, uy, L, 24, hw(1.0, 2)), true, sd + 3 + bb, { w: 2.5, color: col[2], alpha: 0.8 });
  // streaks running along the beam
  const S = two();
  for (let k = 0; k < 6; k++) {
    const ph = (tt * 3 + hash(sd + k)) % 1, s0 = ph * 0.85, off = (hash(sd + k * 3) - 0.5) * W * 0.9, l = Math.min(0.15 * L, 240) * Math.sin(PI * ph);
    const a = [bm.x0 + ux * L * s0 - uy * off, bm.y0 + uy * L * s0 + ux * off];
    if (l > 4) S[k % 2].push([a, [a[0] + ux * l, a[1] + uy * l]]);
  }
  M.strokes(g, S[0], col[0], 3, sd + 10 + bb, 0.8); M.strokes(g, S[1], CORE, 3, sd + 11 + bb, 0.8);
  // the glow in the palms and the beam's head
  orb(g, M, med, col, bm.x0, bm.y0, W * 0.6, sd + 5, t, 0.9);
  if (bm.head !== false) orb(g, M, med, col, bm.x0 + ux * L, bm.y0 + uy * L, W * (0.75 + 0.1 * Math.sin(tt * 25)), sd + 7, t);
}

// ---- the knot where two beams meet ---------------------------------------------------------------------------------
// k = 0..1 intensity; o = { levelM, levelR } picks the two colours (default untransformed)
export function drawBeamKnot(g, med, x, y, k, t, o = {}) {
  med = medOk(med);
  const M = kit(med), cM = qiColor(med, 'M', o.levelM ?? 0), cR = qiColor(med, 'R', o.levelR ?? 0), f = bf(t), tt = tq(t), bb = boil(t);
  const r = (80 + 14 * Math.sin(tt * 25) + 12 * hash(f)) * (0.6 + 0.5 * clamp(k));
  if (DARK[med]) glowDisc(g, x, y, r * 0.3, r * 2.6, CORE, 0.45);
  orb(g, M, med, cR, x + 12, y, r * 0.95, 140, t, 0.9);
  orb(g, M, med, cM, x - 12, y, r * 0.85, 150, t + 0.3, 0.9);
  M.fill(g, blobPts(x, y, r * 0.5, 14, 155, t), CORE, 156 + bb, { gap: 3, width: 5, base: 0.95 });
  // rays flaring off the knot and crackle, batched by colour: [white, blue, red]
  const RA = [[], [], []], CR = [[], [], []], ci = j => (j % 2 ? 0 : j % 4 ? 1 : 2), kk = 0.7 + 0.5 * k;
  for (let j = 0; j < 10; j++) {
    const an = j / 10 * TAU + hash(j + f * 5) * 0.5, d0 = r * 1.05, d1 = r * (1.4 + 0.6 * hash(j * 3 + f));
    RA[ci(j)].push([[x + Math.cos(an) * d0, y + Math.sin(an) * d0 * 0.8], [x + Math.cos(an) * d1, y + Math.sin(an) * d1 * 0.8]]);
  }
  const n = 4 + Math.round(4 * clamp(k));
  for (let j = 0; j < n; j++) {
    const an = hash(j + f * 13) * TAU; let px = x, py = y; const pts = [[px, py]];
    for (let i = 0; i < 4; i++) { px += Math.cos(an + (hash(j * 7 + i + f) - 0.5) * 1.4) * 40 * kk; py += Math.sin(an + (hash(j * 5 + i + f * 3) - 0.5) * 1.4) * 30 * kk; pts.push([px, py]); }
    CR[ci(j)].push(pts);
  }
  const cols = [CORE, cM[1], cR[1]];
  for (let c = 0; c < 3; c++) { M.strokes(g, RA[c], cols[c], 5, 190 + c + bb, 0.9); M.strokes(g, CR[c], cols[c], 3, 160 + c + bb, 0.9); }
  const SP = two();                                                               // sparks spat out
  for (let j = 0; j < 6; j++) {
    const ph = (tt * 2.5 + hash(170 + j)) % 1, an = hash(171 + j * 3 + Math.floor(tt * 2.5 + hash(170 + j))) * TAU, d = r * (0.9 + 2.2 * ph);
    const px = x + Math.cos(an) * d, py = y + Math.sin(an) * d * 0.8 + 120 * ph * ph, L = 16 * (1 - ph);
    if (L > 2) SP[j % 2].push([[px, py], [px - Math.cos(an) * L, py - Math.sin(an) * L * 0.85]]);
  }
  M.strokes(g, SP[0], cR[0], 3.5, 180 + bb, 0.9); M.strokes(g, SP[1], cM[0], 3.5, 181 + bb, 0.9);
}

// ---- impacts ---------------------------------------------------------------------------------------------------------
const LIFE = { hit: 0.45, big: 0.7, clang: 0.4, parry: 0.45, qi: 0.65, qiclash: 0.8, reflect: 0.45, power: 0.65, land: 0.6, dust: 0.5, step: 0.32 };
// e = { kind, x, y, t0, seed, side, dir (+1/-1 the blow's direction), s (0..1), level? }. Returns false once finished.
export function drawBurst(g, med, e, t) {
  med = medOk(med);
  const kind = e.kind, u = t - e.t0, life = LIFE[kind] ?? 0.5;
  if (u > life) return false;
  if (u < 0) return true;
  const M = kit(med), St = STYLE[med], s = e.s ?? 0.8, seed = 40 + ((e.seed ?? 0) % 97) * 17, dir = e.dir || 1, { x, y } = e;
  switch (kind) {
    case 'hit': case 'big': burst(g, St, M, x, y, u, s, seed, kind, dir); break;
    case 'clang': sparks(g, St, M, x, y, u, s, seed, dir); break;
    case 'parry': parry(g, St, M, med, x, y, u, s, seed, dir); break;
    case 'qi': burstQi(g, M, med, qiColor(med, e.side, e.level ?? 0), x, y, u, s, seed, false, t); break;
    case 'qiclash':
      burstQi(g, M, med, qiColor(med, 'R', e.levelR ?? e.level ?? 0), x, y, u, s, seed, true, t);
      burstQi(g, M, med, qiColor(med, 'M', e.levelM ?? e.level ?? 0), x, y, u * 1.1, s * 0.8, seed + 5, true, t);
      break;
    case 'reflect': reflect(g, St, M, med, qiColor(med, e.side, e.level ?? 0), x, y, u, s, seed, dir); break;
    case 'power': burstQi(g, M, med, (e.side === 'R' ? DEMON : GOLD)[med], x, y, u, s, seed, true, t, true); break;
    case 'land': dust(g, St, M, x, y, u, s, seed); break;
    case 'dust': skid(g, St, M, x, y, u, s, seed, dir, t); break;
    case 'step': puff(g, St, M, x, y, u, s, seed, dir); break;
    default: burst(g, St, M, x, y, u, s, seed, 'hit', dir);
  }
  return true;
}

function burst(q, St, M, x, y, u, s, seed, kind, dir) {           // a star with rays, biased along the blow
  const e = ease(clamp(u / 0.3)), fade = 1 - clamp((u - (kind === 'big' ? 0.2 : 0.12)) / (kind === 'big' ? 0.45 : 0.3));
  if (fade <= 0) return;
  const big = kind === 'big', R = (big ? 190 : 120) * (0.6 + 0.4 * s), cx = x + dir * R * 0.15 * e;
  M = fadeM(M, fade);
  q.save();
  const r1 = R * (0.4 + 0.6 * e), rot = hash(seed) * 6, n = big ? 11 : 8;
  M.fill(q, star(cx, y, r1 * 0.45, r1, n, rot, seed), St.warm, seed, { gap: 4, width: 6, base: 0.6 });
  M.fill(q, star(cx, y, r1 * 0.25, r1 * 0.62, n, rot + 0.2, seed + 9), St.hot, seed + 1, { gap: 4, width: 6, base: 0.7 });
  M.outline(q, star(cx, y, r1 * 0.45, r1, n, rot, seed), true, seed + 2, { w: 3 });
  const nr = big ? 14 : 9, S = two();
  for (let k = 0; k < nr; k++) {
    const a = k / nr * TAU + hash(seed + k) * 0.4, fw = 1 + 0.5 * Math.cos(a) * dir;
    const d0 = R * (0.7 + 1.1 * e) * fw, d1 = d0 + R * (0.35 + 0.4 * hash(seed + k * 3)) * (1 - e * 0.6) * fw;
    S[k % 2].push([[cx + Math.cos(a) * d0, y + Math.sin(a) * d0 * 0.8], [cx + Math.cos(a) * d1, y + Math.sin(a) * d1 * 0.8]]);
  }
  M.strokes(q, S[0], St.ink, big ? 7 : 5, seed + 3); M.strokes(q, S[1], St.hot, big ? 7 : 5, seed + 4);
  if (big) {
    const rr = R * (0.8 + 1.6 * e);
    M.stroke(q, ellipsePts(cx, y, rr, rr * 0.7, 28, seed, 0.04), St.hot, 10 * (1 - e) + 2.5, seed + 40, 0.8);
  }
  q.restore();
}

function sparks(q, St, M, x, y, u, s, seed, dir) {                // weapon on weapon: a fan of short bright streaks
  const fade = 1 - clamp((u - 0.05) / 0.3);
  if (fade <= 0) return;
  const M0 = M; M = fadeM(M, fade);
  q.save();
  const n = 10 + Math.round(8 * s), S = two();
  for (let k = 0; k < n; k++) {
    const a = -PI / 2 + (hash(seed + k) - 0.5) * 3.4 + 0.3 * dir, sp = 160 + 300 * hash(seed + k * 7), d = sp * (1 - Math.exp(-u / 0.1));
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + 500 * u * u, L = 16 + 26 * hash(seed + k * 3);
    S[k % 3 ? 0 : 1].push([[px, py], [px - Math.cos(a) * L, py - Math.sin(a) * L]]);
  }
  M.strokes(q, S[0], St.hot, 4 + 2 * s, seed); M.strokes(q, S[1], St.warm, 4 + 2 * s, seed + 1);
  const fl = 1 - clamp(u / 0.12);
  if (fl > 0) { fadeM(M0, fl).fill(q, star(x, y, 18 + 20 * s, 60 + 50 * s, 6, hash(seed) * 6, seed), St.star, seed, { gap: 3, width: 5, base: 0.85 }); }
  q.restore();
}

function parry(q, St, M, med, x, y, u, s, seed, dir) {            // a perfect guard: a bright ting ring, a cross glint, sparks
  sparks(q, St, M, x, y, u * 0.8, s, seed, dir);
  const e = ease(clamp(u / 0.25)), fade = 1 - clamp((u - 0.1) / 0.3);
  if (fade <= 0) return;
  const col = med === 'pencil' || med === 'woodcut' ? St.ink : St.star, R = 50 + 120 * e;
  M = fadeM(M, fade);
  q.save(); q.lineCap = 'round';
  M.stroke(q, ellipsePts(x, y, R, R * 0.85, 24, seed, 0.03), col, 6 * (1 - e) + 2, seed + 30);
  if (DARK[med] && u < 0.2) glowDisc(q, x, y, 4, 90, '#ffffff', 0.6 * (1 - u / 0.2));
  const gl = (1 - clamp(u / 0.2)) * (90 + 40 * s);
  if (gl > 2) M.strokes(q, [[[x - gl, y], [x + gl, y]], [[x, y - gl], [x, y + gl]]], col, 5, seed + 31);
  q.restore();
}

function reflect(q, St, M, med, col, x, y, u, s, seed, dir) {     // a ball batted away: a swat crescent and a spray of its qi
  const fade = 1 - clamp((u - 0.1) / 0.3);
  if (fade <= 0) return;
  const e = ease(clamp(u / 0.15)), M0 = M;
  M = fadeM(M, fade);
  q.save(); q.lineCap = 'round';
  // the crescent of the swat: an arc from below to above in front of the contact, thick in the middle
  const cx = x - dir * 70, R = 110, a0 = 1.3, a1 = 1.3 - 2.6 * e, n = 12, outer = [], inner = [];
  for (let j = 0; j <= n; j++) {
    const a = a0 + (a1 - a0) * j / n, th = 30 * Math.sin(PI * j / n);
    outer.push([cx + dir * Math.cos(a) * (R + th / 2), y + Math.sin(a) * (R + th / 2) * 0.9]);
    inner.push([cx + dir * Math.cos(a) * (R - th / 2), y + Math.sin(a) * (R - th / 2) * 0.9]);
  }
  if (e > 0.1) {
    M.fill(q, [...outer, ...inner.reverse()], col[0], seed, { gap: 4, width: 5, base: 0.7, alpha: 0.85 });
    M.stroke(q, outer, St.ink, 3, seed + 1, 0.7);
  }
  // the spray of its qi, flung up and away
  const S = two();
  for (let k = 0; k < 10; k++) {
    const a = -PI / 2 + dir * (0.5 + 0.9 * hash(seed + k)), d = (60 + 260 * hash(seed + k * 3)) * (1 - Math.exp(-u / 0.1));
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d, L = 18 + 22 * hash(seed + k * 5);
    S[k % 2].push([[px, py], [px - Math.cos(a) * L, py - Math.sin(a) * L]]);
  }
  M.strokes(q, S[0], CORE, 5, seed + 10); M.strokes(q, S[1], col[1], 5, seed + 11);
  q.restore();
  orb(q, M0, med, col, x, y, 34 * (1 - e) + 6, seed + 30, u, fade * (1 - e));
  const fl = 1 - clamp(u / 0.12);
  if (fl > 0) fadeM(M0, fl).fill(q, star(x, y, 18, 60 + 30 * s, 6, hash(seed) * 6, seed), St.star, seed + 20, { gap: 3, width: 5, base: 0.85 });
}

function dust(q, St, M, x, y, u, s, seed) {                       // a landing: puffs rolling out both ways
  const fade = 1 - clamp((u - 0.1) / 0.45);
  if (fade <= 0) return;
  const P = [];
  for (let k = 0; k < 8; k++) {
    const side = k % 2 ? 1 : -1, d = (60 + 200 * s * hash(seed + k)) * ease(clamp(u / 0.5)), r = (20 + 34 * s * hash(seed + k * 5)) * (0.6 + 0.8 * clamp(u / 0.4));
    const px = x + side * (30 + d), py = y - r * 0.6 - 40 * u * hash(seed + k * 2);
    P.push(ellipsePts(px, py, r, r * 0.75, 10, seed + k, 0.12));
  }
  M.fill(q, P, St.dust, seed, { gap: 4, width: 5, base: 0.6, alpha: 0.85 * fade });
}

function skid(q, St, M, x, y, u, s, seed, dir, t) {               // feet skidding (pushed in dir): dust kicked up, scuffs
  const fade = 1 - clamp((u - 0.1) / 0.4);
  if (fade <= 0) return;
  const P = [], S = [];
  for (let k = 0; k < 5; k++) {
    const d = (20 + 120 * hash(seed + k)) * ease(clamp(u / 0.4)), r = (12 + 22 * s * hash(seed + k * 5)) * (0.6 + 0.8 * clamp(u / 0.3));
    const px = x + dir * (10 + d * 0.6) - dir * 20, py = y - r * 0.5 - 60 * u * hash(seed + k * 2);
    P.push(ellipsePts(px, py, r, r * 0.7, 9, seed + k, 0.12));
  }
  M.fill(q, P, St.dust, seed, { gap: 4, width: 5, base: 0.6, alpha: 0.8 * fade });
  for (let k = 0; k < 3; k++) {
    const yy = y - 2 + k * 3, L = (40 + 60 * s) * (0.6 + 0.4 * hash(seed + k * 9));
    S.push([[x - dir * L, yy], [x - dir * 6, yy]]);
  }
  M.strokes(q, S, St.ink, 2.5, seed + 20, 0.5 * fade);
}

function puff(q, St, M, x, y, u, s, seed, dir) {                  // a footstep: two small puffs
  const fade = 1 - clamp((u - 0.06) / 0.26);
  if (fade <= 0) return;
  const d = 16 + 30 * ease(clamp(u / 0.3)), r = (8 + 10 * s) * (0.7 + clamp(u / 0.25));
  M.fill(q, [-1, 1].map(side => ellipsePts(x + side * d - dir * 8, y - r * 0.5 - 10 * u, r, r * 0.7, 8)), St.dust, seed, { gap: 4, width: 4, base: 0.6, alpha: 0.75 * fade });
}

// ---- speed lines behind a fast-moving fighter ------------------------------------------------------------------------
// s = { x, y (feet), vx, vy (+ = rising, as in the pose contract), h }; nothing below ~600 px/s
export function drawStreak(g, med, s, t) {
  med = medOk(med);
  const sp = Math.hypot(s.vx || 0, s.vy || 0), k = clamp((sp - 600) / 900); if (k <= 0) return;
  const M = kit(med), St = STYLE[med], ux = (s.vx || 0) / sp, uy = -(s.vy || 0) / sp, nx = -uy, ny = ux, h = s.h || H0;
  const cx = s.x, cy = s.y - h * 0.5, f = bf(t), bb = boil(t);
  const S = [];
  for (let j = 0; j < 6; j++) {
    const off = (j / 5 - 0.5) * h * 0.85 + 10 * hash(j + f * 3), back = h * (0.22 + 0.12 * hash(j * 5 + f)), L = (120 + 160 * hash(j * 3 + f)) * (0.6 + 0.4 * k);
    const x0 = cx + nx * off - ux * back, y0 = cy + ny * off - uy * back;
    S.push([[x0, y0], [x0 - ux * L, y0 - uy * L]]);
  }
  M.strokes(g, S, St.ink, 4, 7 + bb, 0.6 * k);
}

// ---- whole-screen pops (SCREEN space: call with the screen transform, W x H in those units) --------------------------
// list of { t0, k (0..1 strength), color (default white), d (duration s, default 0.12) }
export function screenFlash(g, W, H, list, t) {
  let any = false;
  for (const f of list) {
    const d = f.d || 0.12, u = (t - f.t0) / d;
    if (u < 0 || u >= 1) continue;
    const a = Math.min(0.85, (f.k ?? 0.5) * (1 - u) * (1 - u));
    if (a < 0.01) continue;
    any = true;
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = a; g.fillStyle = f.color || '#ffffff';
    g.fillRect(0, 0, W, H); g.restore();
  }
  return any;
}
