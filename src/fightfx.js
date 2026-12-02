// Impact effects (owned by the lead): every contact in HITS gets a burst in the medium of the sheet where it
// happens — crayon stars, pencil scribbles, woodcut red-and-black spikes, charcoal white sparks, watercolour splashes,
// chalk dust. Plus speed streaks behind anyone flying fast, the gust of the last sweep, and the lightning flashes.
import { hash, clamp } from '../kit/core.js';
import { W, H, T, HITS, XM, XR, YM, YR, AIRM, AIRR, VM, VR, sheetAt, contactAt, gy } from './film.js';
import { MEDIA } from './media.js';

const ease = u => 1 - Math.pow(1 - u, 3);
const STYLE = {
  crayon: { hot: '#ffd23a', warm: '#ff8a2a', ink: '#3a2d5c', dust: '#d9c9a4', star: '#ffe066' },
  pencil: { hot: '#38383e', warm: '#6a6a72', ink: '#38383e', dust: '#9a978f', star: '#38383e' },
  woodcut: { hot: '#b3311d', warm: '#1b130e', ink: '#1b130e', dust: '#e2c48e', star: '#f4e3bd' },
  charcoal: { hot: '#ffffff', warm: '#efece6', ink: '#1f1f21', dust: '#8a8780', star: '#ffffff' },
  water: { hot: '#ffb347', warm: '#e86a4a', ink: '#5a3b28', dust: '#9cc9e0', star: '#fff2c0' },
  chalk: { hot: '#f7e58a', warm: '#f2a07a', ink: '#eeede4', dust: '#eeede4', star: '#fff7c8' },
};
// a spiky star polygon
const star = (cx, cy, r0, r1, n, rot, seed) => Array.from({ length: n * 2 }, (_, k) => {
  const a = rot + k * Math.PI / n, r = k % 2 ? r0 : r1 * (0.75 + 0.5 * hash(seed + k));
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85];
});

// where the effect of a contact sits (world)
function spot(t0, kind, who) {
  if (kind === 'land') {                                        // the one who has just come down
    const m = AIRM(t0 - 0.12), r = AIRR(t0 - 0.12);
    return m > r ? [XM(t0), gy(XM(t0))] : [XR(t0), gy(XR(t0))];
  }
  if (kind === 'whoosh') { const x = who === 'M' ? XM(t0) + 170 : who === 'R' ? XR(t0) - 170 : XM(t0); return [x, (who === 'R' ? YR(t0) : YM(t0)) - 170]; }
  if (kind === 'bolt') return null;
  const [x, y] = contactAt(t0);
  if (kind === 'bonk') return [XR(t0) - 10, YR(t0) - 300];       // on his head
  return [x, y];
}

function burst(q, St, M, x, y, u, s, seed, kind) {
  const e = ease(clamp(u / 0.35)), fade = 1 - clamp((u - 0.15) / 0.3);
  if (fade <= 0) return;
  const R = (kind === 'big' ? 190 : kind === 'hit' ? 120 : kind === 'bonk' ? 90 : 95) * (0.6 + 0.4 * s);
  q.save(); q.globalAlpha = fade;
  // the star: outer warm, inner hot
  const r1 = R * (0.4 + 0.6 * e), rot = hash(seed) * 6;
  M.fill(q, star(x, y, r1 * 0.45, r1, kind === 'big' ? 11 : 8, rot, seed), St.warm, seed, { gap: 4, width: 6, base: 0.6 });
  M.fill(q, star(x, y, r1 * 0.25, r1 * 0.62, kind === 'big' ? 11 : 8, rot + 0.2, seed + 9), St.hot, seed + 1, { gap: 4, width: 6, base: 0.7 });
  M.outline(q, star(x, y, r1 * 0.45, r1, kind === 'big' ? 11 : 8, rot, seed), true, seed + 2, { w: 3 });
  // rays flying out
  q.lineCap = 'round';
  const n = kind === 'big' ? 14 : 9;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + hash(seed + k) * 0.4, d0 = R * (0.7 + 1.1 * e), d1 = d0 + R * (0.35 + 0.4 * hash(seed + k * 3)) * (1 - e * 0.6);
    M.stroke(q, [[x + Math.cos(a) * d0, y + Math.sin(a) * d0 * 0.8], [x + Math.cos(a) * d1, y + Math.sin(a) * d1 * 0.8]], k % 2 ? St.hot : St.ink, kind === 'big' ? 7 : 5, seed + k);
  }
  if (kind === 'big') {                                         // a shock ring
    const rr = R * (0.8 + 2.2 * e);
    q.globalAlpha = fade * 0.8; q.strokeStyle = St.hot; q.lineWidth = 10 * (1 - e) + 2;
    q.beginPath(); q.ellipse(x, y, rr, rr * 0.7, 0, 0, 7); q.stroke();
  }
  q.restore();
}

function sparks(q, St, M, x, y, u, s, seed) {                   // blade on broom: a bright fan of short streaks
  const fade = 1 - clamp((u - 0.05) / 0.3);
  if (fade <= 0) return;
  q.save(); q.globalAlpha = fade; q.lineCap = 'round';
  const n = 10 + Math.round(8 * s);
  for (let k = 0; k < n; k++) {
    const a = -Math.PI / 2 + (hash(seed + k) - 0.5) * 3.4, sp = 160 + 340 * hash(seed + k * 7), d = sp * Math.min(u, 0.35);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + 500 * u * u;
    const L = 16 + 26 * hash(seed + k * 3);
    M.stroke(q, [[px, py], [px - Math.cos(a) * L, py - Math.sin(a) * L]], k % 3 ? St.hot : St.warm, 4 + 2 * s, seed + k);
  }
  const fl = 1 - clamp(u / 0.12);                                // the flash at the contact
  if (fl > 0) { q.globalAlpha = fl; M.fill(q, star(x, y, 18 + 20 * s, 60 + 50 * s, 6, hash(seed) * 6, seed), St.star, seed, { gap: 3, width: 5, base: 0.85 }); }
  q.restore();
}

function bonkStars(q, St, M, x, y, u, seed) {                    // little stars circling the head
  const fade = 1 - clamp((u - 0.4) / 0.25);
  if (fade <= 0 || u < 0.05) return;
  q.save(); q.globalAlpha = fade;
  for (let k = 0; k < 4; k++) {
    const a = u * 9 + k * Math.PI / 2, sx = x + Math.cos(a) * 70, sy = y - 20 + Math.sin(a) * 18;
    M.fill(q, star(sx, sy, 7, 18, 5, a, seed + k), St.star, seed + k, { gap: 3, width: 4, base: 0.8 });
    M.outline(q, star(sx, sy, 7, 18, 5, a, seed + k), true, seed + k, { w: 2 });
  }
  q.restore();
}

function dust(q, St, M, x, y, u, s, seed) {                       // a landing: puffs rolling out both ways
  const fade = 1 - clamp((u - 0.1) / 0.45);
  if (fade <= 0) return;
  q.save(); q.globalAlpha = 0.85 * fade;
  for (let k = 0; k < 8; k++) {
    const side = k % 2 ? 1 : -1, d = (60 + 200 * s * hash(seed + k)) * ease(clamp(u / 0.5)), r = (20 + 34 * s * hash(seed + k * 5)) * (0.6 + 0.8 * clamp(u / 0.4));
    const px = x + side * (30 + d), py = y - r * 0.6 - 40 * u * hash(seed + k * 2);
    q.fillStyle = St.dust; q.beginPath(); q.ellipse(px, py, r, r * 0.75, 0, 0, 7); q.fill();
  }
  q.restore();
}

function whoosh(q, St, M, x, y, u, s, seed, big) {               // a swing's arc, or the last sweep's gust
  const fade = 1 - clamp((u - 0.1) / (big ? 0.9 : 0.25));
  if (fade <= 0) return;
  q.save(); q.globalAlpha = fade; q.lineCap = 'round';
  const n = big ? 9 : 4;
  for (let k = 0; k < n; k++) {
    if (big) {                                                   // gust lines rushing right along the ground and up
      const lead = 2200 * ease(clamp(u / 1.0)), y0 = y + 140 - k * 46, L = 380 + 200 * hash(seed + k);
      const x1 = x - 120 + lead * (0.8 + 0.3 * hash(seed + k * 3)), x0 = x1 - L;
      const pts = []; for (let j = 0; j <= 10; j++) { const a = j / 10, xx = x0 + L * a; pts.push([xx, y0 - 60 * a * a * (k / n) + 10 * Math.sin(a * 6 + k)]); }
      M.stroke(q, pts, k % 2 ? St.ink : St.dust, 5 - k * 0.3, seed + k);
    } else {
      const a0 = -1.9 + 0.15 * k, a1 = a0 + 2.2 * ease(clamp(u / 0.18)), r = 150 + 22 * k, pts = [];
      for (let j = 0; j <= 12; j++) { const a = a0 + (a1 - a0) * j / 12; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7]); }
      M.stroke(q, pts, St.ink, 4, seed + k, 0.6);
    }
  }
  q.restore();
}

// streaks behind a fighter moving fast (world coords)
function streaks(q, St, M, x, y, v, seed, t, other) {
  const sp = Math.abs(v); if (sp < 1100) return;
  const k = clamp((sp - 1100) / 900), d = -Math.sign(v);
  q.save(); q.globalAlpha = 0.6 * k; q.lineCap = 'round';
  for (let j = 0; j < 6; j++) {
    const yy = y - 40 - j * 52 - 10 * hash(seed + j), L = 120 + 160 * hash(seed + j * 3 + Math.floor(t * 15)), x0 = x + d * (90 + 40 * hash(seed + j * 5));
    const a = Math.min(x0, x0 + d * L) - 110, b = Math.max(x0, x0 + d * L) + 110;     // never across the other one's body
    if (other[0] > a && other[0] < b && yy > other[1] - 420 && yy < other[1] + 10) continue;
    M.stroke(q, [[x0, yy], [x0 + d * L, yy]], St.ink, 4, seed + j, 0.7);
  }
  q.restore();
}

export function fightFx(g, sheet, t, C, withMedium) {
  const medium = MEDIA[['crayon', 'pencil', 'woodcut', 'charcoal', 'water', 'chalk'][sheet]] ? ['crayon', 'pencil', 'woodcut', 'charcoal', 'water', 'chalk'][sheet] : 'crayon';
  const M = MEDIA[medium], St = STYLE[medium];
  const todo = [];
  HITS.forEach(([t0, kind, s, who], i) => {
    if (kind === 'qi' || kind === 'qiclash' || kind === 'power') return;          // qi impacts are drawn by lib/qi.js
    const u = t - t0, span = kind === 'whoosh' && t0 === T.sweepOne ? 1.2 : 0.7;
    if (u < 0 || u > span) return;
    const p = spot(t0, kind, who);
    if (!p || sheetAt(p[0]) !== sheet) return;
    todo.push([kind, p, u, s, 40 + i * 17, who, t0]);
  });
  const runners = [[XM(t), YM(t), VM(t), 3, [XR(t), YR(t)]], [XR(t), YR(t), VR(t), 7, [XM(t), YM(t)]]].filter(([x, , v]) => sheetAt(x) === sheet && Math.abs(v) > 1100);
  if (!todo.length && !runners.length) return;
  withMedium(g, medium, Math.floor(t * 15) % 4 + 11, q => {
    q.save(); q.translate(-C[0], -C[1]);
    for (const [x, y, v, sd, o] of runners) streaks(q, St, M, x, y, v, sd, t, o);
    for (const [kind, [x, y], u, s, seed, who, t0] of todo) {
      if (kind === 'clang') sparks(q, St, M, x, y, u, s, seed);
      else if (kind === 'land') dust(q, St, M, x, y, u, s, seed);
      else if (kind === 'whoosh') whoosh(q, St, M, x, y, u, s, seed, t0 === T.sweepOne);
      else { burst(q, St, M, x, y, u, s, seed, kind); if (kind === 'bonk') bonkStars(q, St, M, x, y, u, seed); }
    }
    q.restore();
  });
}

// whole-frame flashes: lightning (two flickers), and a one-frame pop on each big hit
export function flash(g, t) {
  let a = 0, col = '#ffffff';
  for (const [t0, kind, s] of HITS) {
    const u = t - t0;
    // the parry's bolt (18.25) lights only the sky behind them (sheet fx), so here it is a faint flicker: they stay silhouettes
    const k = Math.abs(t0 - (T.power?.R1 ?? -9)) < 1e-3 ? 0.45 : 1;     // the transform bolt must not white out his roar
    if (kind === 'bolt' && u >= 0 && u < 0.4) a = Math.max(a, k * (0.75 * Math.exp(-u / 0.05) + (u > 0.1 && u < 0.16 ? 0.45 : 0)));
    if ((kind === 'big' || kind === 'qi') && u >= 0 && u < 1 / 30) a = Math.max(a, 0.22 * s);
    if (kind === 'qiclash' && u >= 0 && u < 0.12) a = Math.max(a, 0.5 * s * (1 - u / 0.12));
    if (kind === 'power' && u >= 0 && u < 0.15) a = Math.max(a, 0.4 * (1 - u / 0.15));
  }
  if (a <= 0.01) return;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = Math.min(0.85, a); g.globalCompositeOperation = 'screen';
  g.fillStyle = col; g.fillRect(0, 0, W, H); g.restore();
}
