// The red one's own effects, drawn LIVE by the game in a sheet's medium (owned by the foe work). Nothing here reads a
// timeline: everything comes from the arguments (his pose P, where he is) and the game clock.
//
// API (all coordinates are WORLD px, y down; draw with the camera transform already on `g`; medium = 'crayon' | 'pencil'
// | 'woodcut' | 'charcoal' | 'water' | 'chalk' = the sheet the thing is in):
//
//   drawShuriken(g, medium, x, y, angle, t)
//       one flying star centred at (x, y). angle = its heading (radians, 0 = flying right, PI = left); it spins on
//       its own from t (game seconds); a short speed streak trails behind it.
//   drawCloneTrail(g, medium, x0, x1, y, age, dir, form) → boolean
//       the afterimages of a shadow-clone dash: he warped from feet x0 to feet x1 (feet height y, world), age = seconds
//       since the warp, dir = his facing during the dash (+1 right / −1 left), form = 0..5 (his form = the sheet he
//       dashed in). Fading red shadow-figures along the path and the white line of the cut. Returns false once it has
//       nothing left to draw (~0.45 s): drop it then.
//   drawFoeExtras(g, medium, R, t, layer)
//       anything tied to his body. R = { x, y (his feet, world), P (his pose this frame), form (0..5 the form being
//       drawn; default = the medium's) }; layer 'back' (call before drawing him) | 'front' (after). Draws:
//         · form 5 (chalk) the flame aura: always burning, flaring with charge / blast / powerup / beam (P.push) and
//           his power, out when he is knocked out;
//         · form 3 (charcoal) feathers shed while the crow's wings are out (a burst when they open);
//         · KO (act 'blown'): the red leaves he comes apart into, from P.at on their own clock (gone by at + ~2.6 s).
//       Call it every frame for every form he is drawn in (on a torn edge: once per sheet, clipped like him); feathers
//       and leaves are only drawn by the call whose form = P.sheet, so they are not doubled.
//   resetFoeFx()   forget feathers / leaves (a new round). Also happens by itself when the clock jumps back.
//
// Feathers and leaves keep a little state (each is born where he was when it fell off), so call drawFoeExtras in
// clock order. Everything else is a pure function of its arguments. Cheap: no offscreen layers, figure paths cached.
import { MEDIA } from './media.js';
import { FOE_PAL } from './foe-pal.js';
import { path } from './tex.js';
import { rig, skeleton, stillSrc, MEDIUMS, wingGrow, KO_DIS, clamp, ss, mix, add, sub, mul, nrm, prp, dir, rot, hsh } from './foe-rig.js';

const PI = Math.PI, TAU = PI * 2;
const step = (t, r = 15) => Math.floor(t * r + 1e-6) / r;
const boil = (t, n = 4) => Math.floor(t * 12) % n + 1;               // the drawings change on twos-ish
const palOf = m => FOE_PAL[m] ?? FOE_PAL.chalk;
const medOf = m => MEDIA[m] ?? MEDIA.chalk;

// ---- the flying shuriken -----------------------------------------------------------------------------------------
export function drawShuriken(g, medium, x, y, angle, t) {
  const M = medOf(medium), C = palOf(medium), r = 21, spin = t * 30, hd = dir(angle), n = prp(hd), sd = boil(t);
  g.save();
  // speed streak: three thin lines trailing behind
  for (const [o, l, w] of [[0, 110, 3], [-9, 70, 2], [9, 80, 2]]) {
    const a = add([x, y], add(mul(hd, -r * 0.9), mul(n, o))), b = add(a, mul(hd, -l));
    M.stroke(g, [a, b], C.smear, w, 300 + sd + o, 0.55);
  }
  const star = Array.from({ length: 8 }, (_, i) => add([x, y], mul(dir(spin + i * PI / 4), i % 2 ? r * 0.36 : r)));
  M.fill(g, star, C.blade, 310 + sd, { smooth: false, gap: 3, width: 3, base: 0.6 });
  M.outline(g, star, true, 320 + sd, { w: 1.6, color: M.line });
  g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, r * 0.17, 0, TAU); g.fill();
  g.restore();
}

// ---- the clone dash: afterimages -----------------------------------------------------------------------------------
// three poses along the path (coiled to spring · mid-dash · arriving low), his parts drawn once per form as Path2Ds
const GHOST_P = [
  { act: 'clone', t0: 0, t1: 0.46, at: 0.2, t: 0.18, u: 0.4 },
  { act: 'run', t0: 0, t1: 1e5, t: 0.5, u: 0, mv: 1, run: 1, ph: 0.6, v: 900, vf: 900 },
  { act: 'run', t0: 0, t1: 1e5, t: 0.5, u: 0, mv: 1, run: 1, ph: 2.2, v: 900, vf: 900 },
  { act: 'clone', t0: 0, t1: 0.46, at: 0.2, t: 0.22, u: 0.5 },
];
const GHOSTS = {};
function ghost(form, k) {
  const key = form * 10 + k;
  if (GHOSTS[key]) return GHOSTS[key];
  const P = { dir: 1, v: 0, vf: 0, air: 0, vy: 0, mv: 0, run: 0, ph: 0, sheet: form, opp: [-300, 0], push: 0, power: 0, ...GHOST_P[k] };
  const parts = rig(form, P, stillSrc(P));
  const out = { fills: [], lines: [] };
  for (const p of parts) {
    if (p.faint || (p.alpha ?? 1) < 0.5 || p.role === 'smear' || p.role === 'glow' || p.role === 'scarf' || p.role === 'scarf2') continue;
    if (p.kind === 'stroke') out.lines.push([path(p.pts, false, true), p.w]);
    else out.fills.push(path(p.pts, true, p.smooth !== false));
  }
  return (GHOSTS[key] = out);
}
const CLONE_LIFE = 0.45;
export function drawCloneTrail(g, medium, x0, x1, y, age, dir1, form) {
  if (!(age >= 0) || age > CLONE_LIFE) return false;
  const C = palOf(medium), M = medOf(medium), f = clamp(Math.round(form ?? MEDIUMS.indexOf(medium)), 0, 5), d = dir1 < 0 ? -1 : 1;
  const N = 4, span = x1 - x0;
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  // the cut: a white line through where he passed, gone almost at once
  const cut = 1 - ss(0.04, 0.16, age);
  if (cut > 0) {
    const yc = y - 190;
    M.stroke(g, [[x0 + span * 0.05, yc + 18], [x1 - span * 0.04, yc - 10]], C.edge, 7 * cut + 1, 330, 0.9 * cut);
    M.stroke(g, [[x0 + span * 0.1, yc + 16], [x1 - span * 0.1, yc - 8]], C.scarf, 3, 331, 0.8 * cut);
  }
  // speed lines along the path
  for (let j = 0; j < 3; j++) {
    const a = (1 - ss(0.05 + 0.05 * j, 0.3 + 0.05 * j, age)) * 0.6;
    if (a <= 0.01) continue;
    const yy = y - 90 - 80 * j - 20 * hsh(j * 3.1), s0 = x0 + span * (0.05 + 0.2 * hsh(j + 1)), s1 = x1 - span * (0.15 + 0.15 * hsh(j + 2));
    M.stroke(g, [[s0, yy], [s1, yy]], j === 1 ? C.scarf : C.smear, 2.5, 340 + j, a);
  }
  // the shadow-figures he left behind: the ones nearest the start fade first
  for (let k = 0; k < N; k++) {
    const s = (k + 0.3) / N, a = (1 - ss(0.04 + 0.08 * k, CLONE_LIFE - 0.12 + 0.03 * k, age)) * (0.35 + 0.4 * s);
    if (a <= 0.01) continue;
    const G = ghost(f, k), gx = x0 + span * s * 0.92 + d * 30 * age;
    g.save(); g.translate(gx, y); g.scale(d * (1 + 0.25 * age), 1);
    g.globalAlpha = a * 0.4; g.fillStyle = C.scarf2;
    for (const p of G.fills) g.fill(p);
    g.globalAlpha = a; g.strokeStyle = C.scarf; g.lineWidth = 3;
    for (const p of G.fills) g.stroke(p);
    for (const [p, w] of G.lines) { g.lineWidth = w; g.stroke(p); }
    g.restore();
  }
  g.restore();
  return true;
}

// ---- body effects ------------------------------------------------------------------------------------------------
let LAST_T = -1e9, LAST_SPAWN = -1e9;
const FEATHERS = [];
let WING_ON = false, FEATHER_SLOT = -1;
const KO = { at: null, leaves: [] };
export function resetFoeFx() { FEATHERS.length = 0; WING_ON = false; FEATHER_SLOT = -1; KO.at = null; KO.leaves.length = 0; LAST_T = -1e9; LAST_SPAWN = -1e9; }

// where his body is (world): centre, head, spin
function bodyAt(R, form) {
  const sk = skeleton(form, R.P), d = R.P.dir ?? 1, W = p => [R.x + d * p[0], R.y + p[1]];
  return { c: W(sk.c), head: W(sk.head), spin: sk.S.spin * d, dis: sk.S.dis ?? 0, sk };
}

// feathers: born at the wings, drifting down and sideways, rocking
function spawnFeathers(R, B, t, n, burst, seed) {
  const d = R.P.dir ?? 1, c = add(B.c, [-d * 40, -100]);
  for (let k = 0; k < n; k++) {
    const s = seed + k * 7.3, a = -PI / 2 + (hsh(s) - 0.5) * (burst ? 5.5 : 2.6), sp = burst ? 220 + 480 * hsh(s + 1) : 60 + 120 * hsh(s + 1);
    FEATHERS.push({ t0: t, p0: add(c, [(hsh(s + 3) - 0.5) * 220, (hsh(s + 4) - 0.5) * 140]), v: add(mul(dir(a), sp), [(R.P.v ?? 0) * 0.3, 0]),
      r0: hsh(s + 5) * TAU, fall: 60 + 70 * hsh(s + 6), life: 1.6 + 0.8 * hsh(s + 7), L: 28 + 24 * hsh(s + 8), sd: s, dark: hsh(s + 9) > 0.5 });
  }
  if (FEATHERS.length > 40) FEATHERS.splice(0, FEATHERS.length - 40);
}
function featherAt(F, t) {
  const dt = t - F.t0;
  if (dt < 0 || dt > F.life) return null;
  const tau = 0.28, e = 1 - Math.exp(-dt / tau), sw = Math.sin(dt * 4.2 + F.sd) * Math.min(1, dt * 2);
  return { p: [F.p0[0] + F.v[0] * tau * e + 30 * sw, F.p0[1] + F.v[1] * tau * e + F.fall * dt + 10 * Math.cos(dt * 8.4 + F.sd)], a: F.r0 + dt * 2 * (1 - e) + 0.7 * sw, al: 1 - ss(F.life - 0.5, F.life, dt) };
}
function drawFeather(g, M, F, st, seed) {
  const d = dir(st.a), n = prp(d), c = st.p, L = F.L, w = L * 0.17;
  const pts = [add(c, mul(d, -L / 2)), add(add(c, mul(d, -L * 0.1)), mul(n, w)), add(add(c, mul(d, L * 0.3)), mul(n, w * 0.9)), add(c, mul(d, L / 2)),
    add(add(c, mul(d, L * 0.22)), mul(n, -w * 0.8)), add(add(c, mul(d, L * 0.1)), mul(n, -w * 0.35)), add(add(c, mul(d, -0.02 * L)), mul(n, -w * 0.9))];
  g.save(); g.globalAlpha = st.al;
  M.fill(g, pts, F.dark ? '#1c1c1f' : '#34343a', seed, { smooth: true, alpha: st.al });
  M.stroke(g, [add(c, mul(d, -L * 0.62)), add(c, mul(d, L * 0.42))], '#8a867e', 1.6, seed + 1, st.al);
  g.restore();
}

// the flame aura (form 5): how hard it burns this frame
function auraLevel(P, t) {
  const act = P.act, w = t - (P.t0 ?? t), at = P.at ?? P.t0, pw = clamp((P.power ?? 0) / 2);
  let I = 0.55 + 0.35 * pw;
  if (act === 'charge') I = Math.max(I, 0.6 + 0.7 * clamp(P.u ?? 0));
  else if (act === 'blast') I = Math.max(I, 0.8 + 0.5 * ss(-0.15, 0, t - at) * (1 - ss(0.15, 0.4, t - at)));
  else if (act === 'powerup') I = Math.max(I, t < at ? 0.6 + 0.7 * ss(P.t0, at, t) : 1.5 - 0.3 * ss(0.3, 0.6, t - at));
  else if (act === 'beam') I = Math.max(I, 1.25 + 0.35 * clamp(P.push ?? 0, -1, 1));
  else if (act === 'clone') I = Math.max(I, 1.0);
  else if (act === 'hurt' || act === 'blasted' || act === 'tumble' || act === 'down') I *= 0.6;
  else if (act === 'blown') I *= 1 - ss(0, 0.5, w);
  return I;
}
const FLAME = ['#e8452c', '#f59a3a', '#f7e08a'];
// the back flames change 15 times a second: drawn once per change into a small layer round his centre, then placed
const AURA = { cv: null, key: '' }, AS = 420;
function aura(g, B, t, I, back) {
  const ts = step(t), sp = B.spin;
  if (!back) return auraFlames(g, B.c, ts, I, sp, false);
  const Iq = Math.round(I * 20) / 20, key = `${ts}|${Iq}|${sp.toFixed(1)}`;
  if (!AURA.cv) { AURA.cv = document.createElement('canvas'); AURA.cv.width = AURA.cv.height = AS * 2; }
  if (AURA.key !== key) {
    const q = AURA.cv.getContext('2d');
    q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, AS * 2, AS * 2); q.translate(AS, AS);
    auraFlames(q, [0, 0], ts, Iq, Math.round(sp * 10) / 10, true);
    AURA.key = key;
  }
  g.drawImage(AURA.cv, B.c[0] - AS, B.c[1] - AS);
}
function auraFlames(g, c, ts, I, sp, back) {
  const M = MEDIA.chalk, rx = 78, ry = 178, N = 13;
  if (back) {
    for (let L = 0; L < 3; L++) {
      const sc = [1, 0.68, 0.4][L];
      for (let k = 0; k < N; k++) {
        const th = k / N * TAU + 0.2 * Math.sin(ts * 2 + k), b = add(c, rot([Math.cos(th) * rx, Math.sin(th) * ry], sp));
        const nn = nrm(rot([Math.cos(th) / rx, Math.sin(th) / ry], sp)), f = nrm(add(mul(nn, 0.45), [0, -1]));
        const fl = 0.55 + 0.45 * hsh(Math.floor(ts * 15) * 0.37 + k * 1.91), h = (34 + 78 * I) * fl * sc * (th > PI * 1.1 && th < PI * 1.9 ? 1.25 : 0.85);
        const w = (24 + 14 * I) * sc, sd = prp(f), cu = 9 * Math.sin(ts * 9 + k * 2.3) * sc;
        const pts = [add(b, mul(sd, w / 2)), add(add(add(b, mul(f, h * 0.45)), mul(sd, w * 0.42)), [cu, 0]), add(add(b, mul(f, h)), [cu * 1.8, 0]),
          add(add(add(b, mul(f, h * 0.45)), mul(sd, -w * 0.42)), [cu, 0]), add(b, mul(sd, -w / 2))];
        M.fill(g, pts, FLAME[L], 50 + k + L * 17, { gap: 4, width: 3.6, base: 0.5, alpha: Math.min(1, I * 1.4) });
      }
    }
  } else {                                           // embers rising off him
    for (let k = 0; k < 14; k++) {
      const ph = (ts * (0.9 + 0.4 * hsh(k)) + hsh(k + 3)) % 1, p = add(c, [(hsh(k + 7) - 0.5) * 170 + 18 * Math.sin(ts * 5 + k), 140 - ph * 420]);
      M.stroke(g, [p, add(p, [2, -7 - 5 * I])], FLAME[k % 3 === 0 ? 2 : 1], 3.5, 70 + k, (1 - ph) * Math.min(1, I));
    }
  }
}

// KO: the leaves. Each leaf falls off him at its own moment (te, on the clock that starts at P.at), born where that
// part of him is then, carried on by his flight, then lifted and blown away up and back, turning, fading
const LEAF_COLS = ['#e0453a', '#f08a2c', '#f2c14e', '#d9342b', '#f5a35c'];
const NL = 64;
const leafTe = k => 0.15 + 1.7 * Math.pow(hsh(k * 7.13 + 1.71), 0.9);
function updateLeaves(R, B, t) {
  const P = R.P, at = P.at ?? P.t0;
  if (KO.at === null || Math.abs(KO.at - at) > 1e-6) { KO.at = at; KO.leaves.length = 0; }
  const w = t - at, born = new Set(KO.leaves.map(L => L.k)), d = P.dir ?? 1;
  for (let k = 0; k < NL; k++) {
    if (born.has(k) || w < leafTe(k)) continue;
    const h = i => hsh(k * 7.13 + i * 1.71);
    const s = add(B.c, rot([(h(2) - 0.5) * 90, (h(3) - 0.5) * 300], B.spin));
    KO.leaves.push({ k, te: t, s, v: [(P.v ?? 0) * 0.8 + (h(4) - 0.5) * 260, -(P.vy ?? 0) * 0.6 - 120 * h(5)], away: -d, h: h(6), r0: h(7) * TAU, spin: (h(8) - 0.5) * 14,
      col: LEAF_COLS[k % LEAF_COLS.length], up: 120 + 160 * h(9), life: 0.85 + 0.3 * h(10) });
  }
}
function drawLeaves(g, t) {
  for (const L of KO.leaves) {
    const dt = t - L.te;
    if (dt < 0 || dt > L.life) continue;
    const tau = 0.35, e = 1 - Math.exp(-dt / tau);
    const p = [L.s[0] + L.v[0] * tau * e + L.away * 140 * dt * dt + 26 * Math.sin(t * 7 + L.h * 20), L.s[1] + L.v[1] * tau * e - L.up * dt * (0.4 + dt) + 12 * Math.cos(t * 6 + L.h * 9)];
    const sz = 2.0 - 0.7 * dt / L.life, al = ss(0, 0.06, dt) * (1 - ss(L.life - 0.35, L.life, dt));
    g.save(); g.translate(p[0], p[1]); g.rotate(L.r0 + dt * L.spin); g.scale(sz, sz); g.globalAlpha = al;
    g.fillStyle = L.col; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(0, -6.5, 10, 0); g.quadraticCurveTo(0, 6.5, -10, 0); g.fill();
    g.strokeStyle = '#1d2925'; g.globalAlpha = al * 0.5; g.lineWidth = 1 / sz; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
    g.restore();
  }
}

export function drawFoeExtras(g, medium, R, t, layer = 'front') {
  const P = R && R.P;
  if (!P) return;
  if (t < LAST_T - 0.25) resetFoeFx();
  LAST_T = Math.max(LAST_T, t);
  const form = R.form ?? Math.max(0, MEDIUMS.indexOf(medium)), back = layer === 'back', own = (P.sheet ?? form) === form;
  const ko = P.act === 'blown';
  let B = null;
  const body = () => (B ??= bodyAt(R, form));
  g.save();
  try {
    // the flame aura of the chalk form
    if (form === 5) {
      const I = auraLevel(P, t);
      if (I > 0.02) aura(g, body(), t, I, back);
    }
    if (!back && own) {
      const fresh = t > LAST_SPAWN + 1e-6;              // feathers and leaves are born once per frame
      if (fresh) LAST_SPAWN = t;
      // crow feathers
      if (form === 3) {
        const wg = wingGrow(P), on = wg > 0.5;
        if (fresh) {
          if (on && !WING_ON) spawnFeathers(R, body(), t, 6, true, 3.1 + (t % 7));
          const slot = Math.floor(t / 0.09);
          if (on && slot !== FEATHER_SLOT && hsh(slot * 1.37) > 0.55) spawnFeathers(R, body(), t, 1, false, slot * 0.71);
          FEATHER_SLOT = slot; WING_ON = on;
        }
        if (FEATHERS.length) {
          const M = medOf(medium), sd = boil(t);
          FEATHERS.forEach((F, k) => { const st = featherAt(F, step(t)); if (st) drawFeather(g, M, F, st, 80 + k * 3 + sd); });
        }
      }
      // the KO leaves
      if (ko) { if (fresh) updateLeaves(R, body(), t); }
      if (KO.leaves.length) drawLeaves(g, t);
    }
  } finally { g.restore(); }
}
export { KO_DIS };
