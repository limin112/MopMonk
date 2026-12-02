// 气功 (owned by the lead): every qi visual — charge auras, the ball gathering between the palms, qi balls in flight
// (with tails), their impacts, two balls meeting, and the final beam struggle. Drawn per sheet in that sheet's medium
// (the torn edges cut a beam in two: half crayon, half pencil…). The monk's qi is blue (blue side), the red one's red.
import { hash, clamp, step } from '../kit/core.js';
import { T, FPS, QI, HITS, ACTS_M, ACTS_R, XM, XR, YM, YR, poseM, poseR, sheetAt, beamMeet, powerM, powerR, gy } from './film.js';
import { MEDIA } from './media.js';
import * as MK from './monk.js';
import * as FO from './foe.js';

const MEDS = ['crayon', 'pencil', 'woodcut', 'charcoal', 'water', 'chalk'];
const DARK = { charcoal: true, chalk: true };
// [glow, body, deep] per side per medium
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
const pw = (who, t) => (who === 'M' ? powerM(t) : powerR(t));
// the qi colours of a fighter at time t: his own, or the transformed ones
const colOf = (med, who, t) => (pw(who, t) > 0.5 ? (who === 'M' ? GOLD : DEMON)[med] : QC[med][who]);
const ease = u => 1 - Math.pow(1 - u, 3);
const lerp = (a, b, u) => a + (b - a) * u;

// ---- where the qi comes out of each fighter (world), from the rigs' hand exports when they exist
const tt2 = t => step(t, FPS / 2);
export function handsW(who, t) {
  const tt = tt2(t);
  if (who === 'M') {
    const P = poseM(tt), st = sheetAt(XM(tt)), h = MK.monkHands?.(st, P) ?? [80, -190], k = 1 + 0.06 * powerM(t);
    return [XM(t) + P.dir * h[0] * k, YM(t) + h[1] * k];
  }
  const P = poseR(tt), f = sheetAt(XR(tt)), h = FO.foeHands?.(f, P) ?? [80, -200], k = 1 + 0.1 * powerR(t);
  return [XR(t) + P.dir * h[0] * k, YR(t) + h[1] * k];
}
const chest = (who, t) => (who === 'M' ? [XM(t), YM(t) - 200] : [XR(t), YR(t) - 210]);

// ---- the acts that hold qi: [t0, t1, who, kind] (charge grows; blast holds the ball until `at`; beam keeps a glow)
function actsOf(ACT, who) { return ACT.filter(a => ['charge', 'blast', 'palm', 'beam'].includes(a[2])).map(a => [a[0], a[1], who, a[2], a[3] ?? {}]); }
const QACTS = [...actsOf(ACTS_M, 'M'), ...actsOf(ACTS_R, 'R')];
const qacts = () => QACTS;

// ---- drawing pieces
function orb(q, M, med, col, x, y, r, seed, t, a = 1) {
  if (r < 2) return;
  q.save(); q.globalAlpha = a;
  if (DARK[med]) {                                             // glow on dark paper
    const gr = q.createRadialGradient(x, y, r * 0.2, x, y, r * 2.4);
    gr.addColorStop(0, col[0]); gr.addColorStop(1, 'rgba(0,0,0,0)');
    q.globalCompositeOperation = 'lighter'; q.globalAlpha = 0.55 * a; q.fillStyle = gr;
    q.beginPath(); q.arc(x, y, r * 2.4, 0, 7); q.fill(); q.globalCompositeOperation = 'source-over'; q.globalAlpha = a;
  }
  const blob = (rr, n, s) => Array.from({ length: n }, (_, k) => { const an = k / n * Math.PI * 2, w = 1 + 0.13 * Math.sin(an * 5 + t * 23 + s) + 0.08 * (hash(s + k + Math.floor(t * 15)) - 0.5); return [x + Math.cos(an) * rr * w, y + Math.sin(an) * rr * w]; });
  M.fill(q, blob(r * 1.35, 22, seed), col[0], seed, { gap: 4, width: 6, base: 0.6, alpha: 0.7 * a });
  M.fill(q, blob(r, 20, seed + 3), col[1], seed + 1, { gap: 4, width: 6, base: 0.75, alpha: a });
  M.fill(q, blob(r * 0.55, 16, seed + 7), CORE, seed + 2, { gap: 3, width: 5, base: 0.9, alpha: a });
  if (!DARK[med]) M.outline(q, blob(r, 20, seed + 3), true, seed + 3, { w: 3, color: col[2], alpha: 0.9 * a });
  // two swirl strokes
  q.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    const a0 = t * 9 + k * Math.PI, pts = [];
    for (let j = 0; j <= 10; j++) { const an = a0 + j * 0.22, rr = r * (0.75 - 0.03 * j); pts.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.8]); }
    M.stroke(q, pts, k ? CORE : col[2], 3, seed + 9 + k, 0.8 * a);
  }
  q.restore();
}

function aura(q, M, med, col, cx, cy, s, t, seed) {         // flame tongues rising round the body
  if (s <= 0.02) return;
  q.save();
  const n = 13;
  for (let k = 0; k < n; k++) {
    const an = -Math.PI / 2 + (k / (n - 1) - 0.5) * 3.6, fl = 0.7 + 0.5 * hash(seed + k + Math.floor(t * 15) * 7);
    const bx = cx + Math.cos(an) * 120 * (0.8 + 0.4 * s), by = cy + Math.sin(an) * 200 * (0.8 + 0.3 * s) + 60;
    const len = (60 + 90 * s) * fl, w = 26 + 10 * s;
    const tip = [bx + Math.cos(an) * len * 0.3 + 10 * Math.sin(t * 13 + k), by - len];
    const pts = [[bx - w / 2, by], [bx - w * 0.3, by - len * 0.45], tip, [bx + w * 0.3, by - len * 0.45], [bx + w / 2, by]];
    M.fill(q, pts, k % 2 ? col[0] : col[1], seed + k, { gap: 4, width: 5, base: 0.6, alpha: 0.55 * s });
  }
  q.restore();
}

function gather(q, M, med, col, x, y, s, t, seed) {          // streaks pulled in towards the palms
  q.save(); q.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const ph = (t * 2.2 + hash(seed + k)) % 1, an = hash(seed + k * 3) * Math.PI * 2, r0 = 260 * (1 - ph) + 40, r1 = r0 + 50 * (1 - ph);
    M.stroke(q, [[x + Math.cos(an) * r1, y + Math.sin(an) * r1 * 0.7], [x + Math.cos(an) * r0, y + Math.sin(an) * r0 * 0.7]], k % 2 ? col[1] : col[2], 3.5, seed + k, 0.8 * s * Math.sin(Math.PI * ph));
  }
  q.restore();
}

function burstQi(q, M, med, col, x, y, u, s, seed, big) {
  const e = ease(clamp(u / 0.4)), fade = 1 - clamp((u - 0.2) / 0.45);
  if (fade <= 0) return;
  const R = (big ? 230 : 150) * (0.6 + 0.4 * s);
  q.save(); q.globalAlpha = fade;
  q.lineCap = 'round';
  for (let k = 0; k < 3; k++) {                                // rings
    const rr = R * (0.4 + (1.6 + 0.5 * k) * e);
    q.strokeStyle = k ? col[0] : col[1]; q.lineWidth = (14 - 4 * k) * (1 - e) + 2;
    q.beginPath(); q.ellipse(x, y, rr, rr * 0.72, 0, 0, 7); q.stroke();
  }
  const n = big ? 18 : 12;
  for (let k = 0; k < n; k++) {                                // rays
    const an = k / n * Math.PI * 2 + hash(seed + k), d0 = R * (0.5 + 1.2 * e), d1 = d0 + R * (0.5 + 0.5 * hash(seed + k * 3)) * (1 - 0.5 * e);
    M.stroke(q, [[x + Math.cos(an) * d0, y + Math.sin(an) * d0 * 0.75], [x + Math.cos(an) * d1, y + Math.sin(an) * d1 * 0.75]], k % 2 ? col[1] : CORE, big ? 8 : 6, seed + k);
  }
  q.restore();
  orb(q, M, med, col, x, y, R * 0.55 * (1 - 0.6 * e), seed, u, fade);
}

// a beam from p to q (world), thickness w, rippling
function beam(q, M, med, col, a, b, w, t, seed, grow = 1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) * grow; if (L < 4) return;
  const ux = (b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]), uy = (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -uy, ny = ux;
  const band = (k, phase) => {
    const top = [], bot = [];
    for (let j = 0; j <= 24; j++) {
      const s = j / 24, x = a[0] + ux * L * s, y = a[1] + uy * L * s, taper = 0.55 + 0.45 * Math.min(1, s * 6);
      const rip = 1 + 0.16 * Math.sin(s * 22 - t * 38 + phase) + 0.06 * Math.sin(s * 57 + t * 21);
      const hw = w * k * taper * rip / 2;
      top.push([x + nx * hw, y + ny * hw]); bot.push([x - nx * hw, y - ny * hw]);
    }
    return [...top, ...bot.reverse()];
  };
  if (DARK[med]) {
    q.save(); q.globalCompositeOperation = 'lighter'; q.globalAlpha = 0.35; q.fillStyle = col[0];
    q.beginPath(); band(2.2, 1).forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.fill(); q.restore();
  }
  M.fill(q, band(1.5, 0), col[0], seed, { gap: 4, width: 6, base: 0.6, alpha: 0.75, smooth: false });
  M.fill(q, band(1.0, 2), col[1], seed + 1, { gap: 4, width: 6, base: 0.8, smooth: false });
  M.fill(q, band(0.42, 4), CORE, seed + 2, { gap: 3, width: 5, base: 0.95, smooth: false });
  if (!DARK[med]) M.outline(q, band(1.0, 2), true, seed + 3, { w: 2.5, color: col[2], alpha: 0.8 });
}


// ---- 变身: power-ups ---------------------------------------------------------------------------------------------
// every powerup act: [t0, t1, who, at, level]
const PUPS = [...ACTS_M.map(a => [...a, 'M']), ...ACTS_R.map(a => [...a, 'R'])].filter(a => a[2] === 'powerup').map(a => [a[0], a[1], a[4], a[3].at, a[3].level]);
const feet = (who, t) => (who === 'M' ? [XM(t), gy(XM(t))] : [XR(t), gy(XR(t))]);
const scaleOf = (who, t) => (who === 'M' ? 1 + 0.06 * powerM(t) : 1 + 0.1 * powerR(t));

// how hard the aura burns: the level, plus the build-up and the flare of a powerup
function burn(who, t) {
  let s = 0.55 * pw(who, t);
  for (const [t0, t1, w, at] of PUPS) {
    if (w !== who || t < t0 || t > at + 1.2) continue;
    s += t < at ? 0.9 * clamp((t - t0) / (at - t0)) : 1.3 * Math.exp(-(t - at) / 0.35);
  }
  if (who === 'R' && t > T.beam[1]) s *= 1 - clamp((t - T.beam[1]) / 0.4);      // he is gone
  return s;
}

// the 佛光 halo and the thousand golden arms behind the monk at level 2
function halo(q, M, med, t) {
  const k = clamp(powerM(t) - 1); if (k <= 0.01) return;
  const col = GOLD[med], sc = scaleOf('M', t), [fx, fy] = [XM(t), YM(t)];
  const hx = fx - 10 * sc, hy = fy - 330 * sc;                               // behind his head
  const bloom = Math.exp(-Math.max(0, t - T.power.M2) / 0.5);
  q.save();
  // thousand arms: a fan of open palms behind his back
  const n = 14;
  for (let j = 0; j < n; j++) {
    const an = Math.PI * (0.08 + 0.84 * j / (n - 1)) + Math.PI, wav = 0.05 * Math.sin(t * 3 + j * 0.9);
    const L = (250 + 50 * (j % 2)) * sc * (0.6 + 0.4 * k), a = an + wav;
    const s0 = [fx - 20 * sc + Math.cos(a) * 70 * sc, fy - 230 * sc + Math.sin(a) * 70 * sc];
    const e = [fx - 20 * sc + Math.cos(a) * L, fy - 230 * sc + Math.sin(a) * L * 0.95];
    const nx = -Math.sin(a), ny = Math.cos(a), w0 = 22 * sc, w1 = 14 * sc;
    const arm = [[s0[0] + nx * w0, s0[1] + ny * w0], [e[0] + nx * w1, e[1] + ny * w1], [e[0] - nx * w1, e[1] - ny * w1], [s0[0] - nx * w0, s0[1] - ny * w0]];
    M.fill(q, arm, col[1], 300 + j, { gap: 4, width: 5, base: 0.6, alpha: 0.45 * k, smooth: false });
    const palm = Array.from({ length: 10 }, (_, i) => { const an2 = i / 10 * Math.PI * 2; return [e[0] + Math.cos(an2) * 26 * sc + Math.cos(a) * 16 * sc, e[1] + Math.sin(an2) * 22 * sc + Math.sin(a) * 16 * sc]; });
    M.fill(q, palm, col[0], 330 + j, { gap: 4, width: 5, base: 0.7, alpha: 0.55 * k });
  }
  // the halo: rings and rays
  const R = 150 * sc * (0.7 + 0.3 * k) * (1 + 0.6 * bloom);
  if (DARK[med]) { const gr = q.createRadialGradient(hx, hy, R * 0.3, hx, hy, R * 2); gr.addColorStop(0, col[0]); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.globalCompositeOperation = 'lighter'; q.globalAlpha = 0.5 * k; q.fillStyle = gr; q.beginPath(); q.arc(hx, hy, R * 2, 0, 7); q.fill(); q.globalCompositeOperation = 'source-over'; }
  q.globalAlpha = 0.85 * k; q.lineCap = 'round';
  for (let r = 0; r < 3; r++) { q.strokeStyle = r === 1 ? col[0] : col[1]; q.lineWidth = 9 - 2 * r; q.beginPath(); q.arc(hx, hy, R * (1 - 0.16 * r), 0, 7); q.stroke(); }
  for (let j = 0; j < 24; j++) {
    const a = j / 24 * Math.PI * 2 + t * 0.3, r0 = R * 1.08, r1 = R * (1.35 + 0.2 * Math.sin(t * 5 + j));
    M.stroke(q, [[hx + Math.cos(a) * r0, hy + Math.sin(a) * r0], [hx + Math.cos(a) * r1, hy + Math.sin(a) * r1]], j % 2 ? col[0] : col[1], 4, 360 + j, 0.8 * k);
  }
  q.restore();
}

// the giant shadow demon rising behind the red one at level 2
function avatar(q, M, med, t) {
  const k = clamp(powerR(t) - 1) * (t > T.beam[1] ? 1 - clamp((t - T.beam[1]) / 0.3) : 1); if (k <= 0.01) return;
  const col = DEMON[med], sc = scaleOf('R', t), [fx, fy] = [XR(t), YR(t)];
  const cx = fx + 40, cy = fy - 470 * sc - 20 * Math.sin(t * 2), S = 2.4 * sc;
  const P = pts => pts.map(([x, y]) => [cx + x * S, cy + y * S]);
  const head = P([[-70, 60], [-85, 0], [-70, -50], [-110, -150], [-40, -70], [0, -85], [40, -70], [110, -150], [70, -50], [85, 0], [70, 60], [30, 95], [-30, 95]]);
  const shoulders = P([[-200, 230], [-150, 120], [-60, 90], [60, 90], [150, 120], [200, 230]]);
  q.save();
  M.fill(q, shoulders, col[2], 400, { gap: 5, width: 6, base: 0.5, alpha: 0.35 * k, smooth: true });
  M.fill(q, head, col[2], 401, { gap: 5, width: 6, base: 0.55, alpha: 0.42 * k, smooth: false });
  for (const sx of [-1, 1]) {                                                 // blazing eyes
    const e = P([[sx * 22 - 16, -12], [sx * 22 + 16, -18], [sx * 22 + 12, -4], [sx * 22 - 14, 0]]);
    M.fill(q, e, col[0], 402 + sx, { gap: 3, width: 4, base: 0.9, alpha: 0.9 * k, smooth: false });
  }
  q.restore();
}

// rocks lifting off the ground and cracks spreading during a powerup, then thrown outward at the burst
function upheaval(q, M, med, t, back) {
  const St = { crayon: '#8a7a6a', pencil: '#6a6a70', woodcut: '#1b130e', charcoal: '#3a3a3c', water: '#8a8a9a', chalk: '#c8c6bc' }[med];
  for (const [t0, t1, who, at, level] of PUPS) {
    if (t < t0 || t > at + 2.5) continue;
    const [fx, fy] = feet(who, t0), build = clamp((t - t0) / (at - t0)), after = t - at;
    const col = (who === 'M' ? GOLD : DEMON)[med], seed = Math.round(at * 10);
    if (back) {
      // cracks in the ground, growing until the burst, then fading
      const fade = after > 0 ? 1 - clamp((after - 1.2) / 1.2) : 1, len = (after > 0 ? 1 : build) * (180 + 160 * level);
      q.save(); q.lineCap = 'round';
      for (let c = 0; c < 7; c++) {
        let x = fx + (c - 3) * 22, y = fy + 2; const pts = [[x, y]], dir = c < 3.5 ? -1 : 1;
        for (let j = 0; j < 6; j++) { x += dir * len / 6 * (0.6 + 0.8 * hash(seed + c * 7 + j)); y += (hash(seed + c * 5 + j * 3) - 0.4) * 14; pts.push([x, y]); }
        M.stroke(q, pts, St, 4, seed + c, 0.85 * fade);
        if (after > -0.5) M.stroke(q, pts, col[1], 2, seed + c + 50, 0.7 * fade * clamp((after + 0.5) / 0.5));
      }
      q.restore();
      // the column of light at the burst
      if (after > -0.05 && after < 0.8) {
        const k = 1 - clamp(after / 0.8), w = (90 + 60 * level) * (0.6 + 0.4 * k);
        const top = fy - 1600, colm = [[fx - w, fy], [fx - w * 0.7, top], [fx + w * 0.7, top], [fx + w, fy]];
        if (DARK[med]) { q.save(); q.globalCompositeOperation = 'lighter'; q.globalAlpha = 0.5 * k; q.fillStyle = col[0]; q.fill(new Path2D(`M${colm.map(p => p.join(',')).join('L')}Z`)); q.restore(); }
        M.fill(q, colm, col[0], seed + 70, { gap: 5, width: 7, base: 0.5, alpha: 0.6 * k, smooth: false });
        M.fill(q, [[fx - w * 0.35, fy], [fx - w * 0.2, top], [fx + w * 0.2, top], [fx + w * 0.35, fy]], CORE, seed + 71, { gap: 4, width: 6, base: 0.8, alpha: 0.8 * k, smooth: false });
      }
    } else {
      // rocks: lifted and trembling during the build-up, flung out at the burst
      for (let r = 0; r < 9; r++) {
        const side = r % 2 ? 1 : -1, d0 = 70 + 200 * hash(seed + r), sz = 10 + 18 * hash(seed + r * 3);
        let x = fx + side * d0, y = fy - 4;
        if (after < 0) { y -= build * build * (60 + 140 * hash(seed + r * 5)); x += 2 * Math.sin(t * 40 + r); }
        else { const h0 = 60 + 140 * hash(seed + r * 5); x += side * after * (500 + 400 * hash(seed + r * 7)); y += -h0 - after * 400 + 900 * after * after; if (y > fy) continue; }
        const rk = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2 + r + t * (after > 0 ? 6 : 0.5); return [x + Math.cos(a) * sz * (0.7 + 0.4 * hash(seed + r + i)), y + Math.sin(a) * sz * 0.8]; });
        M.fill(q, rk, St, seed + r, { gap: 3, width: 4, base: 0.8, smooth: false });
        if (!DARK[med]) M.outline(q, rk, true, seed + r + 1, { w: 2 });
      }
      // the shockwave along the ground at the burst
      if (after >= 0 && after < 0.7) {
        const e = ease(after / 0.7), R = 160 + 1300 * e;
        q.save(); q.globalAlpha = 1 - e; q.lineCap = 'round';
        for (let j = 0; j < 2; j++) { q.strokeStyle = j ? CORE : col[1]; q.lineWidth = (18 - 8 * j) * (1 - e) + 2; q.beginPath(); q.ellipse(fx, fy - 30, R * (1 - 0.08 * j), R * 0.16, 0, 0, 7); q.stroke(); }
        q.restore();
      }
      // sparks rising off him while he builds
      if (after < 0.4) for (let j = 0; j < 14; j++) {
        const ph = (t * 1.6 + hash(seed + j)) % 1, x = fx + (hash(seed + j * 3) - 0.5) * 260, y = fy - 40 - ph * 520;
        M.stroke(q, [[x, y], [x, y - 26]], j % 2 ? col[0] : col[1], 4, seed + j, 0.9 * build * Math.sin(Math.PI * ph));
      }
    }
  }
}

// the standing aura of a transformed fighter (plus his build-ups)
function powerAura(q, M, med, t) {
  for (const who of ['M', 'R']) {
    const s = burn(who, t); if (s <= 0.03) continue;
    const col = (who === 'M' ? GOLD : DEMON)[med], [cx, cy] = chest(who, t), sc = scaleOf(who, t);
    aura(q, M, med, col, cx, cy + 40 - 20 * (sc - 1) * 10, Math.min(1.8, s) * sc, t + (who === 'M' ? 0 : 0.5), who === 'M' ? 500 : 600);
  }
}

// ---- per sheet
function paintBack(q, M, med, t) {
  avatar(q, M, med, t); halo(q, M, med, t); upheaval(q, M, med, t, true); powerAura(q, M, med, t);
  for (const [t0, t1, who, kind, ex] of qacts()) {
    if (t < t0 - 0.05 || t > t1 + 0.15) continue;
    const u = clamp((t - t0) / (t1 - t0)), col = colOf(med, who, t);
    let s = kind === 'charge' ? 0.25 + 0.75 * ease(u) : kind === 'beam' ? 0.75 : kind === 'blast' ? (t < (ex.at ?? t1) ? 1 : 1 - clamp((t - ex.at) / 0.25)) : 0;
    if (ex.big) s *= 1.35;
    if (kind === 'beam' && who === 'R' && t > T.beam[1] - 0.6) s *= 1 - clamp((t - (T.beam[1] - 0.6)) / 0.6);
    const [cx, cy] = chest(who, t);
    aura(q, M, med, col, cx, cy + 40, s, t, who === 'M' ? 100 : 200);
  }
}

function paintFront(q, M, med, t) {
  upheaval(q, M, med, t, false);
  // the ball gathering in the palms (charge, and blast until it leaves)
  for (const [t0, t1, who, kind, ex] of qacts()) {
    if (t < t0 || t > t1) continue;
    const col = colOf(med, who, t), u = clamp((t - t0) / (t1 - t0)), [hx, hy] = handsW(who, t);
    if (kind === 'charge') {
      const r = (12 + (ex.big ? 70 : 40) * ease(u)) * (1 + 0.08 * Math.sin(t * 30));
      gather(q, M, med, col, hx, hy, 0.4 + 0.6 * u, t, who === 'M' ? 11 : 21);
      orb(q, M, med, col, hx, hy, r, who === 'M' ? 31 : 41, t);
    } else if (kind === 'blast' && t < (ex.at ?? t1)) {
      orb(q, M, med, col, hx, hy, (ex.air ? 40 : 46) * (1 + 0.1 * Math.sin(t * 40)), who === 'M' ? 31 : 41, t);
    } else if (kind === 'palm') {
      const at = ex.at ?? (t0 + t1) / 2, k = t < at ? ease(clamp((t - t0) / (at - t0))) : 1 - clamp((t - at) / 0.12);
      orb(q, M, med, col, hx, hy, 34 * k, who === 'M' ? 33 : 43, t);
    }
  }
  // balls in flight
  for (const [t0, t1, who, size, out] of QI) {
    const col = colOf(med, who, t0), r = (26 + 40 * size) * (1 + 0.3 * pw(who, t0));
    const p0 = handsW(who, t0);
    let p1 = chest(who === 'M' ? 'R' : 'M', t1);
    if (out === 'meet') { const a = handsW('M', t0), b = handsW('R', t0); p1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    if (out === 'deflect') p1 = [XM(t1) + 110, YM(t1) - 220];
    if (t >= t0 && t <= t1) {
      const u = (t - t0) / Math.max(0.01, t1 - t0);
      for (let k = 4; k >= 0; k--) {                               // the tail
        const uk = Math.max(0, u - k * 0.06), x = lerp(p0[0], p1[0], uk), y = lerp(p0[1], p1[1], uk) - Math.sin(Math.PI * uk) * 18;
        orb(q, M, med, col, x, y, r * (1 - k * 0.16), 50 + k, t, k ? 0.35 : 1);
      }
    } else if (out === 'deflect' && t > t1 && t < t1 + 0.6) {        // batted away into the sky
      const u = (t - t1) / 0.6, x = p1[0] + 300 * u + 200 * u * u, y = p1[1] - 700 * u;
      orb(q, M, med, col, x, y, r * (1 - 0.7 * u), 60, t, 1 - u);
    }
  }
  // impacts of qi on bodies
  for (const [t0, kind, s, by] of HITS) {
    const u = t - t0;
    if (u < 0 || u > 0.8 || (kind !== 'qi' && kind !== 'qiclash')) continue;
    if (kind === 'qi') {
      const who = by === '-' ? 'M' : by, col = colOf(med, who, t0), [x, y] = chest(who === 'M' ? 'R' : 'M', t0);
      burstQi(q, M, med, col, lerp(x, chest(who, t0)[0], 0.15), y, u, s, 70 + Math.round(t0 * 10), false);
    } else {
      let x, y;
      if (t0 >= T.beam[0] - 0.01) { x = beamMeet(t0); const a = handsW('M', t0), b = handsW('R', t0); y = (a[1] + b[1]) / 2; }
      else { const a = handsW('M', t0 - 0.2), b = handsW('R', t0 - 0.2); x = (a[0] + b[0]) / 2; y = (a[1] + b[1]) / 2; }
      burstQi(q, M, med, colOf(med, 'R', t0), x, y, u, s, 90 + Math.round(t0 * 10), true);
      burstQi(q, M, med, colOf(med, 'M', t0), x, y, u * 1.1, s * 0.8, 95 + Math.round(t0 * 10), true);
    }
  }
  // the beam struggle
  if (t >= T.beam[0] && t < T.beam[1] + 0.6) {
    const a = handsW('M', t), b = handsW('R', t), mx = beamMeet(t), my = lerp(a[1], b[1], clamp((mx - a[0]) / Math.max(1, b[0] - a[0]))) ;
    const grow = clamp((t - T.beam[0]) / 0.18), push = clamp((beamMeet(t + 0.05) - beamMeet(t - 0.05)) / 40, -1, 1);
    if (t < T.beam[1]) {
      beam(q, M, med, colOf(med, 'M', t), a, [mx, my], 54 * (1 + 0.25 * push) * (1 + 0.25 * powerM(t)), t, 120, grow);
      beam(q, M, med, colOf(med, 'R', t), b, [mx, my], 54 * (1 - 0.25 * push) * (1 + 0.2 * powerR(t)) * (t > T.beam[1] - 0.3 ? 1 - clamp((t - (T.beam[1] - 0.3)) / 0.3) : 1), t, 130, grow);
      if (grow >= 1) {                                                // the knot where they meet
        const r = 62 + 14 * Math.sin(t * 25) + 10 * hash(Math.floor(t * 15));
        orb(q, M, med, colOf(med, 'R', t), mx + 10, my, r * 0.95, 140, t, 0.9);
        orb(q, M, med, colOf(med, 'M', t), mx - 10, my, r * 0.85, 150, t + 0.3, 0.9);
        q.save(); q.lineCap = 'round';
        for (let k = 0; k < 6; k++) {                                 // crackle
          const an = hash(k + Math.floor(t * 15) * 13) * Math.PI * 2, pts = [[mx, my]];
          let px = mx, py = my;
          for (let j = 0; j < 4; j++) { px += Math.cos(an + (hash(k * 7 + j + Math.floor(t * 15)) - 0.5) * 1.4) * 40; py += Math.sin(an + (hash(k * 5 + j) - 0.5) * 1.4) * 30; pts.push([px, py]); }
          M.stroke(q, pts, k % 2 ? CORE : colOf(med, 'M', t)[1], 3, 160 + k, 0.9);
        }
        q.restore();
      }
    } else {                                                          // his beam swallows the red one, then fades
      const u = (t - T.beam[1]) / 0.6;
      beam(q, M, med, colOf(med, 'M', t), a, [b[0] + 500 + 400 * u, my - 40 * u], 90 * (1 - u * 0.8), t, 120, 1);
    }
  }
}

export function qiFx(g, sheet, t, C, withMedium, layer) {
  const med = MEDS[sheet];
  const M = MEDIA[med];
  withMedium(g, med, Math.floor(t * 15) % 4 + 21, q => {
    q.save(); q.translate(-C[0], -C[1]);
    (layer === 'back' ? paintBack : paintFront)(q, M, med, t);
    q.restore();
  });
}
