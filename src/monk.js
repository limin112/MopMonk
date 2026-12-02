// The hero: one monk, a small rig (hip, bent spine, two-bone legs and arms, a big head) dressed as a list of parts
// (polygons and lines with a colour role) in his own coordinates: feet at 0,0, facing right, y up is negative.
// Every sheet draws the same rig in its own medium and at its own age, so a torn edge can cut him in two.
// Identity on every sheet: the orange robe, the red prayer beads, the blue headband (blue side), and the broom.
//
// The fight: ACTS_M (world.js) says which act he is in; each act below builds his body from key poses timed on
// the act's contact moment `at` (the broom is at its extreme / on target exactly then). The act decides the body,
// the form (st = sheet 0..5) decides proportions, costume and face. Acts blend into each other: a short blend at
// each act's start (from the previous act as it was when it was cut). In the game the next act is never known, so
// there is no pre-roll; acts the game holds open (t1 = t0 + 1e5) run on their own clocks (t − t0, P.air, P.vy, P.push).
// A pose may also turn his whole body (rot about piv, placed at pos): falls, lying flat, kip-ups, flips.
import { ellipse } from './tex.js';
import { X, slopeAt, ACTS_M, poseM } from './world.js';

// per age: H feet to head top, D head height, L hip height, dz half body depth, arm length, hem height above the
// ground, stoop (upper-spine bend), belly (front bulge), hand radius
const AGE = [
  { H: 312, D: 166, L: 56, dz: 50, arm: 76, hem: 10, stoop: 0, belly: 1.3, hand: 12, cheek: 0.18 },   // baby novice (chibi: head ≈ body)
  { H: 318, D: 142, L: 72, dz: 45, arm: 86, hem: 12, stoop: 0, belly: 1.2, hand: 11.5, cheek: 0.14 }, // boy (still small)
  { H: 336, D: 118, L: 100, dz: 41, arm: 104, hem: 22, stoop: 0, belly: 1.1, hand: 12, cheek: 0.09 },  // young novice
  { H: 362, D: 98, L: 134, dz: 42, arm: 122, hem: 34, stoop: 0, belly: 1.0, hand: 12, cheek: 0.05 },   // young monk
  { H: 372, D: 84, L: 150, dz: 43, arm: 130, hem: 42, stoop: 0, belly: 1.0, hand: 12.5, cheek: 0.02 }, // grown monk
  { H: 372, D: 88, L: 142, dz: 42, arm: 124, hem: 16, stoop: 0.55, belly: 1.0, hand: 12, cheek: 0.02 }, // old 扫地僧
];
for (const A of AGE) { A.ank = 0.06 * A.L + 7; A.TL = A.H - A.L - 0.92 * A.D; A.lt = (A.L - A.ank) * 1.04; A.fl = 0.17 * A.L + 18; }
const BROOM = 330, BL = 104, HANDLE = BROOM - BL, BMID = HANDLE + BL * 0.55;   // one broom for life: the baby's is taller than he is

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const lerp = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
const hyp = a => Math.hypot(a[0], a[1]);
const nrm = a => { const l = hyp(a) || 1; return [a[0] / l, a[1] / l]; };
const prp = a => [-a[1], a[0]];
const dir = th => [Math.cos(th), Math.sin(th)];
const rot = (p, th) => [p[0] * Math.cos(th) - p[1] * Math.sin(th), p[0] * Math.sin(th) + p[1] * Math.cos(th)];
const TAU = Math.PI * 2, PI = Math.PI;
const wrapA = a => a - TAU * Math.round(a / TAU);
const EASE = { io: u => u * u * (3 - 2 * u), lin: u => u, out: u => 1 - (1 - u) ** 3, in: u => u * u * u, in2: u => u * u };

// blend two pose specs (numbers and points mix, anything else flips half way)
function blend(a, b, u) {
  if (u <= 0) return a;
  if (u >= 1) return b;
  if (typeof a === 'number' && typeof b === 'number') return mix(a, b, u);
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((x, i) => blend(x, b[i], u));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = k in a && k in b ? blend(a[k], b[k], u) : (u < 0.5 ? a[k] : b[k]);
    return o;
  }
  return u < 0.5 ? a : b;
}
const brAt = (b, s) => add(b.g, mul(dir(b.phi), s));
// a hand that rides the broom (`on`) becomes a plain point when the other pose holds it differently
const handAbs = (S, hs) => (hs && hs.on !== undefined && S.broom ? { h: brAt(S.broom, hs.on), e: hs.e, k: hs.k, pd: hs.pd } : hs);
// blend whole specs: hands made comparable; across acts (wrap) angles take the short way round
function blendX(a, b, u, wrap = false) {
  if (u <= 0) return a;
  if (u >= 1) return b;
  a = { ...a }; b = { ...b };
  for (const k of ['hN', 'hF']) {
    const both = a[k]?.on !== undefined && b[k]?.on !== undefined && a.broom && b.broom;
    if (!both) { a[k] = handAbs(a, a[k]); b[k] = handAbs(b, b[k]); }
  }
  if (a.broom && b.broom && wrap) b.broom = { ...b.broom, phi: a.broom.phi + wrapA(b.broom.phi - a.broom.phi) };
  if (wrap) b.rot = a.rot + wrapA(b.rot - a.rot);
  return blend(a, b, u);
}
// key poses along a time line: [[w, spec, ease], ...]
function keys(w, K) {
  if (w <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (w < K[i][0]) {
    const u = (w - K[i - 1][0]) / Math.max(1e-6, K[i][0] - K[i - 1][0]);
    return blendX(K[i - 1][1], K[i][1], EASE[K[i][2] ?? 'io'](u));
  }
  return K[K.length - 1][1];
}
// monotone cubic through [t, v] keys (the spinning broom's angle)
function pchip(K) {
  const n = K.length, ts = K.map(k => k[0]), vs = K.map(k => k[1]), d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / Math.max(1e-6, ts[i + 1] - ts[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return t => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

// the body's frame: hip, spine (bent at the chest by the stoop), neck, head centre, shoulders
function frame(A, hip, lean, stoop, chest = 1, neck = 0, nx = 0) {
  const TL = A.TL * chest, u1 = [Math.sin(lean), -Math.cos(lean)], n1 = [Math.cos(lean), Math.sin(lean)];
  const a2 = lean + stoop, u2 = [Math.sin(a2), -Math.cos(a2)], n2 = [Math.cos(a2), Math.sin(a2)], sc = TL * 0.5, C = add(hip, mul(u1, sc));
  const bp = (s, f) => (s <= sc ? add(add(hip, mul(u1, s)), mul(n1, f)) : add(add(C, mul(u2, s - sc)), mul(n2, f)));
  const N = bp(TL, 0), ah = lean * 0.55 + stoop * 0.15 + neck;
  const hc = add(N, mul([Math.sin(ah), -Math.cos(ah)], A.D * (0.42 + nx)));        // nx: the neck stretched (held by it)
  return { TL, bp, N, hc, SN: bp(TL * 0.86, -A.dz * 0.2), SF: bp(TL * 0.86, A.dz * 0.08), a2 };
}
const fr = (A, S) => frame(A, S.hip, S.lean, S.stoop, S.chest, S.neck ?? 0, S.nx ?? 0);
// a hand placed by shoulder and elbow angles (0 = hanging, + = forward)
const armAng = (S, A, ts, te) => {
  const e = add(S, mul([Math.sin(ts), Math.cos(ts)], A.arm * 0.48));
  return { h: add(e, mul([Math.sin(ts + te), Math.cos(ts + te)], A.arm * 0.52)), e };
};
// two-bone reach: the middle joint nearest the hint
function ik(a, t, l1, l2, hint) {
  const d0 = sub(t, a), d = Math.max(Math.abs(l1 - l2) + 0.35 * Math.min(l1, l2), Math.min(hyp(d0), l1 + l2 - 0.5)), u = nrm(d0);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = prp(u);
  const m1 = add(add(a, mul(u, x)), mul(n, h)), m2 = sub(add(a, mul(u, x)), mul(n, h));
  const m = hint && hyp(sub(m1, hint)) > hyp(sub(m2, hint)) ? m2 : m1;
  return [m, add(a, mul(u, d))];
}
// a tapered capsule along a polyline
function limb(pts, ws, cap = 5) {
  const Ls = [], Rs = [], n = pts.length;
  const dI = i => nrm(sub(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]));
  for (let i = 0; i < n; i++) { const q = prp(dI(i)); Ls.push(add(pts[i], mul(q, ws[i]))); Rs.push(sub(pts[i], mul(q, ws[i]))); }
  const capPts = (c, d, w, s) => Array.from({ length: cap - 1 }, (_, k) => { const a = Math.PI * (k + 1) / cap; return add(c, add(mul(prp(d), Math.cos(a) * w * s), mul(d, Math.sin(a) * w * s))); });
  const e = capPts(pts[n - 1], dI(n - 1), ws[n - 1], 1), b = capPts(pts[0], mul(dI(0), -1), ws[0], 1);
  return [...Ls, ...e, ...Rs.reverse(), ...b];
}

// ---------------------------------------------------------------------------------------------------------------
// pose building blocks
function gait(st, A, P, gY, o = {}) {
  const mv = P.mv, run = P.run, ph = P.ph, L = A.L, slope = o.slope;
  const str = L * (o.stride ?? (0.26 + 0.3 * run)) * mv, lift = L * (o.lift ?? (0.1 + 0.36 * run)) * mv;
  const foot = phi => {
    const s = Math.sin(phi), c = Math.cos(phi), sw = Math.max(0, c), x = str * s + run * L * 0.1;
    return { a: [x, gY(x) - A.ank - lift * Math.pow(sw, 1.3) * (s < 0.2 ? 1 : 0.7)], p: -slope + sw * mv * (s < 0 ? 0.55 + run * 0.5 : -0.2), x, sw };
  };
  const F = foot(ph), B = foot(ph + Math.PI);
  let hy = -1e9;
  for (const f of [F, B]) if (f.sw < 0.3 + 0.7 * (1 - run)) hy = Math.max(hy, f.a[1] - Math.sqrt(Math.max(0, (A.lt * 0.97) ** 2 - f.x * f.x)));
  hy = Math.max(hy, -A.L * 1.02);
  hy -= run * L * 0.05 * Math.abs(Math.cos(ph));
  const sw = (0.32 + 0.75 * run) * mv;
  return { hip: [0, hy], ankF: F.a, ankB: B.a, pitchF: F.p, pitchB: B.p, swN: -sw * Math.sin(ph), swF: sw * Math.sin(ph), run };
}

// the film drew on twos and snapped contacts to that grid; the game draws every frame, so the extreme pose is
// exactly at the contact time `at` (kept as a function so the film's call sites stay as they were)
const onTwos = x => x;
const isOpen = P => P.t1 - P.t0 > 1e3;                 // an act the game holds until it ends it
function ctx(st, A, P) {
  const t = P.t, slope = slopeAt(X(t)), tn = Math.tan(slope), at = P.at !== undefined ? Math.max(P.t0, onTwos(P.at)) : undefined;
  return { st, A, P, t, L: A.L, arm: A.arm, slope, gY: x => -x * tn, at, w: t - (at ?? P.t0), opp: P.opp ?? [400, 0] };
}
// a pose on two feet (fF / fB: feet along x in hip heights; hk: hip height; air: feet placed freely by aF / aB)
function mk(c, o = {}) {
  const { A, gY } = c, L = A.L;
  const fF = o.fF ?? 0.4, fB = o.fB ?? -0.36, hk = o.hk ?? 0.88, hx = o.hx ?? 0;
  const S = {
    hip: [hx * L, -hk * L], lean: o.lean ?? 0.1, stoop: A.stoop, chest: 1, neck: o.neck ?? 0, nx: 0,
    ankF: [fF * L, gY(fF * L) - A.ank - (o.liftF ?? 0) * L], ankB: [fB * L, gY(fB * L) - A.ank - (o.liftB ?? 0) * L],
    pitchF: -c.slope + (o.pF ?? 0), pitchB: -c.slope + (o.pB ?? 0),
    tilt: o.tilt ?? 0, fx: 0.36, look: [0.4, 0], eyes: 'dot', mouth: 'flat', brows: 'det',
    fly: o.fly ?? 0, wind: 0, up: 0, aura: 0, farFront: true, stars: 0, puff: 0, sweat: 0, whirl: 0,
    broom: null, rot: 0, piv: [0, -L], pos: [0, -L], rest: 0, grounded: !o.air,
  };
  if (o.aF) { S.ankF = [o.aF[0] * L, o.aF[1] * L - A.ank]; S.pitchF = o.pF ?? 0.3; }
  if (o.aB) { S.ankB = [o.aB[0] * L, o.aB[1] * L - A.ank]; S.pitchB = o.pB ?? 0.4; }
  const F = fr(A, S);
  S.hN = { ...armAng(F.SN, A, 0.1, 0.25), k: 'open' };
  S.hF = { ...armAng(F.SF, A, 0.15, 0.25), k: 'open' };
  return S;
}
// the broom in both hands: the near hand grips at g; the far hand sits `sep` along the handle (− = nearer the top)
function two(S, g, phi, gT, sep, o = {}) {
  S.broom = { g, phi, gT, drag: o.drag ?? [0, 0], layer: o.layer ?? 'mid' };
  const on = sep < 0 ? Math.max(sep, -(gT - 6)) : Math.min(sep, BROOM - gT - BL - 4);
  S.hN = { on: 0, k: 'grip', e: o.eN }; S.hF = { on, k: 'grip', e: o.eF }; S.farFront = o.ff ?? true;
  return S;
}
function one(S, g, phi, gT, o = {}) {
  S.broom = { g, phi, gT, drag: o.drag ?? [0, 0], layer: o.layer ?? 'front' };
  S.hN = { on: 0, k: 'grip', e: o.e };
  return S;
}
// gripping at g, the point s along the broom (from its top end) lands on target T
function aim(g, T, s, lo = -9, hi = 9) {
  const d = sub(T, g), phi = clamp(Math.atan2(d[1], d[0]), lo, hi);
  return { phi, gT: clamp(s - hyp(d), 14, HANDLE - 24) };
}
const face = (S, eyes, mouth, brows = S.brows) => Object.assign(S, { eyes, mouth, brows });
const sh = (c, S) => { const F = fr(c.A, S); return F; };

// ---------------------------------------------------------------------------------------------------------------
// the acts

// the fighting guard: wide feet, knees bent, the broom two-handed like a staff, the bristles at the foe's chest
function guardP(c, o = {}) {
  const { A, t, st, arm } = c, br = Math.sin(t * 5.5 + st);
  const S = mk(c, { fF: 0.5, fB: -0.44, hk: 0.8 + 0.012 * br, lean: 0.14, ...o });
  guardBroom(c, S, o.up, br);
  if (o.up) { S.tilt = -0.3; S.neck = -0.15; S.lean = 0.04; S.brows = 'det'; }
  face(S, 'dot', 'grit');
  return S;
}
// the guard's broom: two-handed like a staff, the bristles at the foe's chest (S's hip and lean already set)
function guardBroom(c, S, up = false, br = 0) {
  const { arm } = c, F = sh(c, S), g = add(F.SN, [arm * 0.62, arm * 0.4]);
  const T = [c.opp[0], c.opp[1] - 210];
  const a = Math.atan2(T[1] - g[1], Math.max(80, T[0] - g[0]));
  two(S, g, clamp(a, up ? -1.25 : -0.62, 0.15) + 0.03 * br, 150, -Math.min(72, arm * 0.7));
  S.look = nrm(sub(T, F.hc));
  return S;
}
const stanceP = c => {
  const S = guardP(c, { up: c.P.look === 'up' });
  if (c.P.look === 'up') { S.look = [0.35, -0.95]; S.eyes = c.st <= 1 ? 'round' : 'dot'; S.mouth = 'o'; }
  return S;
};

// calm sweeping (the baby: a happy rocking sweep; the old monk: slow, eyes closed)
function sweepP(c) {
  const { A, st, t, arm } = c;
  const per = st === 5 ? 1.1 : st === 0 ? 0.64 : 0.85, ph = t / per * TAU, k = 0.5 - 0.5 * Math.cos(ph);
  const S = mk(c, { fF: 0.24, fB: -0.24, hk: 0.94 - 0.04 * k, lean: 0.12 + 0.08 * k + (st === 0 ? 0.04 * Math.sin(ph) : 0) });
  const F = sh(c, S), g = add(F.SN, [arm * (0.5 + 0.2 * k), arm * 0.62]);
  const tipX = A.L * 0.5 + (st === 0 ? 70 : 90) + (st === 0 ? 90 : 130) * k, tip = [tipX, c.gY(tipX) - 4 - 16 * k ** 3], d = sub(tip, g);
  S.broom = { g, phi: Math.atan2(d[1], d[0]), gT: clamp(BROOM - hyp(d), 10, HANDLE - 20), drag: [-24 * Math.sin(ph), 0], layer: 'mid' };
  S.hN = { on: 0, k: 'grip' }; S.hF = { on: -Math.min(80, arm * 0.8), k: 'grip' }; S.farFront = true;
  face(S, 'dot', 'smile', 'flat');
  if (st === 0) { S.eyes = 'arc'; S.mouth = 'happy'; S.tilt = 0.12 * Math.sin(ph); }
  if (st === 5) { S.eyes = 'closed'; S.mouth = 'calm'; S.tilt = 0.14; S.look = [0.3, 0.3]; }
  return S;
}

// a little hop of surprise (the track lifts him); eyes round, arms (and broom) flung up
function startleP(c) {
  const { A, arm, P } = c, w = P.t - P.t0;
  const squash = mk(c, { fF: 0.22, fB: -0.24, hk: 0.72, lean: 0.02 });
  { const F = sh(c, squash); one(squash, add(F.SN, [arm * 0.5, arm * 0.3]), -1.2, 120, { layer: 'mid' }); squash.hF = { h: add(F.SF, [arm * 0.4, arm * 0.2]), k: 'open' }; }
  face(squash, 'round', 'o', 'up');
  const pop = mk(c, { air: true, aF: [0.08, 0.02], aB: [-0.1, -0.04], hk: 1.02, lean: -0.12, tilt: -0.22, pF: 0.6, pB: 0.7 });
  { const F = sh(c, pop); one(pop, add(F.SN, [arm * 0.3, -arm * 0.92]), -1.75, 150, { layer: 'mid' }); pop.hF = { h: add(F.SF, [arm * 0.55, -arm * 0.75]), k: 'open' }; }
  face(pop, 'round', 'O', 'up'); pop.sweat = 1; pop.look = [0.3, -0.5]; pop.farFront = false;
  const land = guardP(c, { hk: 0.72 }); face(land, 'round', 'o', 'up');
  const set = guardP(c); face(set, c.st <= 1 ? 'round' : 'dot', 'grit');
  return keys(w, [[0, squash], [0.04, squash], [0.12, pop, 'out'], [0.26, pop], [0.33, land, 'in2'], [0.38, set]]);
}

// running: lean in; the broom trails in the near hand (the little ones drag it behind them)
function runP(c) {
  const { A, P, st, arm } = c, L = A.L;
  if ((P.vf ?? 0) < -20) return backstepP(c);
  const g = gait(st, A, P, c.gY, { slope: c.slope, stride: st === 0 ? 0.3 : undefined, lift: st === 0 ? 0.16 : undefined });
  const run = P.run, mv = P.mv;
  const S = mk(c, {});
  Object.assign(S, { hip: g.hip, ankF: g.ankF, ankB: g.ankB, pitchF: g.pitchF, pitchB: g.pitchB });
  S.lean = 0.06 + 0.12 * mv + 0.28 * run + (st === 0 ? 0.05 * Math.sin(P.ph * 2) * mv : 0);
  S.hip = [S.hip[0], S.hip[1] - (st <= 1 ? 9 : 3) * Math.abs(Math.sin(P.ph)) * mv];          // the little ones bounce
  S.fly = 0.25 * mv + 0.75 * run; S.farFront = false;
  const F = sh(c, S), swing = (Sh, sw) => armAng(Sh, A, sw + S.lean * 0.3, 0.25 + 1.35 * run + 0.25 * Math.max(0, sw));
  S.hF = { ...swing(F.SF, g.swF), k: run > 0.3 ? 'fist' : 'open' };
  if (P.lance) {                                     // charging in: the broom carried forward, two-handed, like a lance
    two(S, add(F.SN, [arm * 0.7, arm * 0.25]), -0.1 + 0.04 * Math.sin(P.ph), 120, -arm * 0.6);
    S.farFront = true;
  } else if (st <= 1) {                              // dragged behind, bristles bumping along the ground
    const gp = add(F.SN, [-arm * 0.15, arm * 0.62]), tx = -250 - 30 * run + 8 * Math.sin(P.ph), tip = [tx, c.gY(tx) - 3 - 6 * Math.abs(Math.sin(P.ph * 2)) * run], d = sub(tip, gp);
    S.broom = { g: gp, phi: Math.atan2(d[1], d[0]), gT: Math.max(20, BROOM - hyp(d)), drag: [-10, 0], layer: 'back' };
    S.hN = { on: 0, k: 'grip' };
  } else {
    const h = armAng(F.SN, A, -0.4 + 0.3 * Math.sin(P.ph) * mv + S.lean * 0.3, 0.7);
    S.broom = { g: h.h, phi: PI - 0.2 + 0.2 * h.h[0] / arm - 0.1 * run, gT: 64, drag: [-10 * run, 0], layer: 'front' };
    S.hN = { on: 0, k: 'grip', e: h.e };
  }
  face(S, run > 0.4 ? 'squint' : 'dot', run > 0.4 ? 'grit' : 'flat');
  if (st === 0) S.mouth = 'happy';
  S.look = [0.6, 0.1];
  return S;
}
// walking backwards while facing him: a guarded back-step, low, the broom kept on him, small shuffling steps
function backstepP(c) {
  const { A, P, st } = c, L = A.L, mv = P.mv;
  const g = gait(st, A, { ...P, ph: -P.ph, run: 0 }, c.gY, { slope: c.slope, stride: 0.3, lift: 0.09 });
  const S = mk(c, { lean: 0.1 });
  Object.assign(S, { hip: add(g.hip, [-L * 0.04 * mv, L * (0.1 + 0.02 * Math.abs(Math.sin(P.ph))) * mv]), ankF: g.ankF, ankB: g.ankB, pitchF: g.pitchF, pitchB: g.pitchB });
  S.fly = 0.12 * mv;
  guardBroom(c, S, false, Math.sin(P.ph));
  face(S, c.st <= 1 ? 'dot' : 'squint', 'grit', 'det');
  return S;
}

// block: the broom held crosswise in front (top end up-forward, bristles down-back), the blade lands between the hands
function blockP(c) {
  const { arm } = c, w = c.w;
  const cross = (push, o = {}) => {
    const S = mk(c, { fF: 0.52, fB: -0.52, hk: 0.74, lean: 0.04 + 0.1 * push, ...o });
    const hi = c.opp[1] < -150 ? (c.st <= 1 ? 0.6 : 1.0) : c.st <= 1 ? 0.12 : 0.55, F = sh(c, S), g = add(F.SN, [arm * (0.74 + 0.1 * push), -arm * (hi + 0.05 * push)]);
    two(S, g, o.phi ?? PI - 0.3, 40, arm * 0.95, { layer: 'over' });
    face(S, 'squint', 'grit', 'det'); S.look = [0.8, -0.2];
    return S;
  };
  const ready = guardP(c), brace = cross(0), hit = cross(1);
  const recoil = cross(0, { fF: 0.36, fB: -0.68, hk: 0.78, lean: -0.18, hx: -0.14, phi: PI - 0.02, neck: -0.12 });
  face(recoil, 'squeeze', 'wavy', 'worry'); recoil.tilt = -0.12; recoil.fly = 0.3;
  // the game: the guard raised and held (no impact) — up into the brace and kept there, a little breathing;
  // a blocked hit (ex.hit, or a block started with its contact at its start) — the jolt, then back into the brace
  const impact = c.P.hit || (c.at !== undefined && c.at - c.P.t0 < 0.01);
  if (isOpen(c.P) || impact) {
    const held = { ...brace, hip: add(brace.hip, [0, 1.5 * Math.sin(c.t * 5.5 + c.st)]) };
    if (!impact) return keys(w, [[-0.05, ready], [0, held, 'out']]);
    return keys(w, [[0, recoil], [0.05, recoil], [0.2, held, 'io']]);
  }
  return keys(w, [[-0.14, ready], [-0.04, brace, 'out'], [0, hit, 'in2'], [0.07, recoil, 'out'], [0.24, ready]]);
}

// bonk: up on the toes, broom raised high behind, then a comic overhead smash onto the head; it bounces
function bonkP(c) {
  const { arm } = c, w = c.w;
  const ready = guardP(c);
  const wind = mk(c, { fF: 0.26, fB: -0.34, hk: 0.98, lean: -0.24, pF: -0.35 });
  { const F = sh(c, wind); two(wind, add(F.SN, [arm * 0.1, -arm * 0.95]), -2.2, arm * 0.55 + 16, -arm * 0.55); }
  face(wind, 'dot', 'grin', 'det'); wind.tilt = -0.12; wind.look = [0.6, -0.5];
  const smash = mk(c, { fF: 0.58, fB: -0.5, hk: 0.8, lean: 0.38, hx: 0.08 });
  { const F = sh(c, smash), g = add(F.SN, [arm * 0.85, -arm * 0.42]), a = aim(g, [c.opp[0] - 10, c.opp[1] - 330], BMID, -0.85, 1.2); two(smash, g, a.phi, a.gT, -arm * 0.5); }
  face(smash, 'squeeze', 'shout', 'det'); smash.fly = 0.4;
  const bounce = { ...smash, broom: { ...smash.broom, phi: smash.broom.phi - 0.55 }, lean: 0.24 };
  face(bounce, 'arc', 'grin', 'up');
  const smug = guardP(c, { hk: 0.86, lean: 0.06 }); face(smug, 'arc', 'grin', 'up');
  return keys(w, [[-0.2, ready], [-0.08, wind, 'out'], [0, smash, 'in'], [0.07, bounce, 'out'], [0.3, smug]]);
}

// strike: wind-up, lunge, follow-through. Alternates forehand (from over the shoulder) and backhand (from low);
// big = the uppercut lunge that sends him flying
function strikeP(c) {
  const { P, arm } = c, w = c.w, big = !!P.big;
  let back = big || P.back;
  if (back === undefined) {                           // alternate along an unbroken chain of strikes
    let k = 0;
    for (let i = actIdx(P.t0) - 1; i >= 0 && ACTS_M[i][2] === 'strike' && Math.abs(ACTS_M[i][1] - ACTS_M[i + 1][0]) < 1e-6; i--) k++;
    back = k % 2 === 1;
  }
  const pre = Math.max(P.t0 - c.at, -0.16), post = P.t1 - c.at;
  const ready = guardP(c);
  const T = [c.opp[0] - 30, c.opp[1] - (big ? 150 : 200)];
  const wind = mk(c, { fF: 0.42, fB: -0.52, hk: back ? 0.7 : 0.8, lean: back ? 0.3 : -0.1, hx: -0.08 });
  { const F = sh(c, wind); back ? two(wind, add(F.SN, [arm * 0.3, arm * 0.8]), 2.65, 46, -34) : two(wind, add(F.SN, [-arm * 0.15, -arm * 0.4]), -2.55, 46, -34); }
  face(wind, 'squint', 'grit', 'det');
  const hit = mk(c, { fF: big ? 0.95 : 0.74, fB: -0.62, hk: big ? 0.62 : 0.72, lean: big ? 0.42 : 0.34, hx: big ? 0.26 : 0.16 });
  { const F = sh(c, hit), g = add(F.SN, [arm * 0.95, arm * 0.05]), a = aim(g, T, 300, -0.75, 0.75); two(hit, g, a.phi, a.gT, -34); }
  face(hit, 'squint', 'shout', 'det'); hit.fly = 0.5;
  let follow = { ...hit, broom: { ...hit.broom, phi: hit.broom.phi + (back ? -0.75 : 0.6) } };
  if (big) {
    follow = mk(c, { fF: 0.9, fB: -0.45, hk: 0.96, lean: -0.08, hx: 0.3, liftB: 0.5, pB: 0.8, neck: -0.2 });
    const F = sh(c, follow); two(follow, add(F.SN, [arm * 0.45, -arm * 0.98]), -1.5, 30, -24);
    face(follow, 'squint', 'shout', 'det'); follow.fly = 0.7; follow.tilt = -0.15;
  }
  const end = big ? { ...follow } : ready;
  return keys(w, [[pre, ready], [Math.max(pre + 0.01, -0.06), wind, 'out'], [0, hit, 'in'], [0.06, follow, 'out'], [Math.max(0.07, post), end]]);
}

// thrust: coil back, then a long lunge, arms straight, the broom poked bristles-first at him
function thrustP(c) {
  const { P, arm } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at;
  const T = [c.opp[0] - 10, c.opp[1] - 175];
  const coil = mk(c, { fF: 0.34, fB: -0.58, hk: 0.72, lean: -0.04, hx: -0.12 });
  { const F = sh(c, coil); two(coil, add(F.SN, [-arm * 0.25, arm * 0.7]), 0.05, 26, arm * 0.7); }
  face(coil, 'squint', 'grit', 'det');
  const lunge = mk(c, { fF: 1.0, fB: -0.8, hk: 0.56, lean: c.st <= 1 ? 0.62 : 0.48, hx: c.st <= 1 ? 0.45 : 0.25, pB: 0.3 });
  { const F = sh(c, lunge), g = add(F.SN, [arm * 1.0, arm * 0.1]), a = aim(g, T, BROOM - 10, -0.35, 0.35); two(lunge, g, a.phi, a.gT, arm * 0.55); }
  face(lunge, 'squint', 'shout', 'det'); lunge.fly = 0.7;
  const hold = { ...lunge, hip: add(lunge.hip, [6, 2]) };
  return keys(w, [[pre, coil], [-0.07, coil], [0, lunge, 'out'], [0.1, hold], [post, guardP(c, { hk: 0.76 }), 'io']]);
}

// spin: the broom whirled in front, gripped in the middle; the bristles come over the top onto each hit
function spinP(c) {
  const { P, t, arm } = c;
  const S = guardP(c, { hk: 0.76, lean: 0.12, fF: 0.52 });
  const F = sh(c, S), g = add(F.SN, [arm * 0.82, -arm * 0.08]);
  const g0 = S.broom.phi, th = -0.12, hits = P.hits ?? [];
  const K = [[P.t0, g0], ...hits.map((h, i) => [onTwos(h), th + TAU * (i + 1)]), [P.t1, g0 + TAU * (hits.length + 1)]];
  const f = pchip(K), phi = f(t), om = (f(t + 0.01) - f(t - 0.01)) / 0.02;
  S.broom = { g, phi, gT: 160, drag: [0, 0], layer: 'front' };
  S.hN = { on: 0, k: 'grip' }; S.hF = { h: add(F.SF, [arm * 0.55, -arm * 0.05]), k: 'open' }; S.farFront = false;
  S.whirl = clamp(om / 30); S.fly = 0.3 * S.whirl;
  face(S, 'squint', 'grit', 'det'); if (c.st === 0) S.mouth = 'happy';
  return S;
}

// clash: they charge, the broom (crosswise, pushed out) meets the blade; strain; pushed apart
function clashP(c) {
  const { arm, t } = c, w = c.w;
  const charge = mk(c, { fF: 0.5, fB: -0.6, hk: 0.76, lean: 0.42, fly: 0.7 });
  { const F = sh(c, charge); two(charge, add(F.SN, [arm * 0.75, arm * 0.2]), -0.12, 120, -arm * 0.6); }
  face(charge, 'squint', 'shout', 'det');
  const push = (j) => {
    const S = mk(c, { fF: 0.62, fB: -0.82, hk: 0.7, lean: 0.44, pB: 0.25 });
    const F = sh(c, S); two(S, add(F.SN, [arm * 0.95 + j, -arm * (c.st <= 1 ? 0.05 : 0.32) + j * 0.5]), PI - 0.18, 40, arm * 0.95, { layer: 'over' });
    face(S, 'squeeze', 'grit', 'det'); S.sweat = 1; S.fly = 0.4;
    return S;
  };
  const jit = 3 * Math.sin(t * 71) + 2 * Math.sin(t * 43);
  const apart = mk(c, { fF: 0.3, fB: -0.6, hk: 0.8, lean: -0.14, hx: -0.12 });
  { const F = sh(c, apart); two(apart, add(F.SN, [arm * 0.62, -arm * 0.2]), PI + 0.12, 40, arm * 0.95); }
  face(apart, 'squint', 'wavy', 'worry'); apart.fly = 0.4;
  const post = c.P.t1 - c.at;
  if (post < 0.45) return keys(w, [[-0.22, charge], [0, push(0), 'in'], [0.03, push(jit)], [0.4 * post, push(jit)], [0.75 * post, apart, 'out'], [post, guardP(c)]]);
  return keys(w, [[-0.22, charge], [0, push(0), 'in'], [0.04, push(jit)], [0.2, push(jit)], [0.3, apart, 'out'], [0.5, guardP(c)]]);
}

// in the air: knees tucked, the broom wound up overhead, swung through him at `at`, legs down to land
function jumpP(c) {
  const { P, arm, A } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at;
  if (P.vault) return vaultP(c);
  if (c.at === undefined) return jumpAirP(c);
  const T = [c.opp[0] - 40, c.opp[1] - 230];
  const take = mk(c, { fF: 0.22, fB: -0.42, hk: 0.66, lean: 0.34 });
  { const F = sh(c, take); two(take, add(F.SN, [arm * 0.35, arm * 0.75]), 2.7, 60, -34); }
  face(take, 'squint', 'grit');
  const rise = mk(c, { air: true, aF: [0.32, -0.55], aB: [-0.22, -0.28], hk: 0.98, lean: 0.1, pF: 0.5, pB: 0.7 });
  { const F = sh(c, rise); two(rise, add(F.SN, [arm * 0.05, -arm * 0.92]), -2.35, 46, -34); }
  face(rise, 'squint', 'grin'); rise.fly = 0.5;
  const hit = mk(c, { air: true, aF: [0.6, -0.28], aB: [-0.38, -0.46], hk: 0.94, lean: 0.34, pF: 0.2, pB: 0.8 });
  { const F = sh(c, hit), g = add(F.SN, [arm * 0.92, -arm * 0.12]), a = aim(g, T, BMID + 20, -0.7, 1.1); two(hit, g, a.phi, a.gT, -34); }
  face(hit, 'squint', 'shout'); hit.fly = 0.6;
  const follow = { ...hit, broom: { ...hit.broom, phi: hit.broom.phi + 0.75 }, lean: 0.4 };
  const drop = mk(c, { air: true, aF: [0.26, 0], aB: [-0.22, -0.12], hk: 0.9, lean: 0.22, pF: 0.1, pB: 0.3 });
  { const F = sh(c, drop); two(drop, add(F.SN, [arm * 0.65, arm * 0.4]), 0.45, 120, -40); }
  face(drop, 'dot', 'grit'); drop.fly = 0.4;
  return keys(w, [[pre, take], [pre + 0.07, rise, 'out'], [-0.06, rise], [0, hit, 'in'], [0.07, follow, 'out'], [post - 0.07, drop], [post, guardP(c, { hk: 0.7 })]]);
}
// the game's jump (held until he lands): read from his own flight — springing up (P.vy > 0), knees tucked over the
// top, legs reaching down as he falls; the broom kept two-handed on the foe all the way
function jumpAirP(c) {
  const { P, arm, t } = c, vy = P.vy ?? 0, w = t - P.t0;
  const pose = (o, phi) => {
    const S = mk(c, { air: true, ...o });
    const F = sh(c, S); two(S, add(F.SN, [arm * 0.6, arm * 0.3]), phi, 150, -Math.min(72, arm * 0.7));
    S.look = nrm(sub([c.opp[0], c.opp[1] - 200], F.hc));
    return S;
  };
  const rise = pose({ aF: [0.24, -0.42], aB: [-0.2, -0.06], hk: 1.0, lean: 0.02, pF: 0.5, pB: 0.9, neck: -0.12 }, -0.75);
  face(rise, 'squint', 'grit', 'det'); rise.fly = 0.45; rise.up = 0.2;
  const tuck = pose({ aF: [0.42, -0.72], aB: [0.12, -0.6], hk: 1.0, lean: 0.3, pF: 0.4, pB: 0.6 }, -0.25);
  face(tuck, 'squint', 'grin', 'det'); tuck.fly = 0.3; tuck.up = 0.35;
  const drop = pose({ aF: [0.3, -0.06], aB: [-0.24, -0.16], hk: 0.94, lean: 0.16, pF: 0.1, pB: 0.35 }, -0.1);
  face(drop, 'dot', 'grit', 'det'); drop.fly = 0.35; drop.up = 0.5;
  const S = keys(-vy, [[-750, rise], [-200, tuck, 'io'], [250, tuck], [800, drop, 'io']]);
  if (w < 0.06) { const push = mk(c, { fF: 0.26, fB: -0.3, hk: 0.92, lean: 0.06, liftB: 0.04, pB: 0.6 }); guardBroom(c, push); face(push, 'squint', 'grit'); return blendX(push, S, ss(0, 0.06, w)); }
  return S;
}

// the vault over the felled bamboo: the bristles bite the ground ahead, he springs off the broom, tucks over, and
// the broom comes up over his head for the next strike
function vaultP(c) {
  const { P, arm, A, t } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at, L = A.L;
  const plant = [130 - (P.vf ?? 0) * (t - P.t0), P.air];          // the plant stays where it bit (he moves at P.v)
  const pole = (S, o = 0) => { const F = sh(c, S), g = add(F.SN, [arm * 0.55, arm * (0.45 - o)]), d = sub(plant, g); two(S, g, Math.atan2(d[1], d[0]), clamp(BROOM - 8 - hyp(d), 10, 200), arm * 0.6); return S; };
  const take = pole(mk(c, { fF: 0.2, fB: -0.5, hk: 0.7, lean: 0.4 }));
  face(take, 'squint', 'grit');
  const spring = pole(mk(c, { air: true, aF: [0.1, -0.1], aB: [-0.3, 0.02], hk: 1.0, lean: 0.5, pF: 0.6, pB: 0.8 }), 0.2);
  face(spring, 'squint', 'grin'); spring.fly = 0.5;
  const tuck = mk(c, { air: true, aF: [0.4, -0.7], aB: [0.2, -0.55], hk: 1.0, lean: 0.3, pF: 0.3, pB: 0.5 });
  { const F = sh(c, tuck); two(tuck, add(F.SN, [arm * 0.2, -arm * 0.85]), -2.0, 50, -34); }
  face(tuck, 'squint', 'grin'); tuck.fly = 0.6; tuck.up = 0.3;
  const wind = mk(c, { air: true, aF: [0.35, -0.2], aB: [-0.2, -0.3], hk: 0.96, lean: 0.0, pF: 0.3, pB: 0.6 });
  { const F = sh(c, wind); two(wind, add(F.SN, [-arm * 0.1, -arm * 0.6]), -2.6, 46, -34); }
  face(wind, 'squint', 'grit'); wind.fly = 0.5;
  return keys(w, [[pre, take], [pre + 0.08, spring, 'out'], [-0.1, spring], [-0.02, tuck, 'io'], [0.08, tuck], [post - 0.04, wind], [post, wind]]);
}

// land: a crouch that soaks it up (the free hand touches down), then rising
function landP(c) {
  const { P, arm, A } = c, u = P.u;
  // (the game: the broom stays out in front, so it flows on from the jump/dive and into the guard)
  const hit = mk(c, { fF: 0.58, fB: -0.58, hk: 0.48, lean: 0.5 });
  { const F = sh(c, hit); one(hit, add(F.SN, [arm * 0.55, arm * 0.3]), -0.12, 120); hit.hF = { h: [A.L * 0.55, c.gY(A.L * 0.55) - A.hand], k: 'flat' }; hit.farFront = true; }
  face(hit, 'squeeze', 'grit', 'det'); hit.fly = 0.4;
  const rise = guardP(c, { hk: 0.66, lean: 0.3 });
  face(rise, 'squint', 'grit', 'det');
  return keys(u, [[0, hit], [0.3, hit], [1, rise]]);
}

// the leap off the cliff: spring, then a long fall, arms out wide, robe and cape billowing up, legs pedalling;
// legs come down for the whale's back
function leapP(c) {
  const { P, arm, A, t, st } = c, u = P.u;
  const take = mk(c, { fF: 0.22, fB: -0.7, hk: 0.95, lean: 0.38, pB: 0.6 });
  { const F = sh(c, take); one(take, add(F.SN, [arm * 0.5, -arm * 0.7]), -1.2, 90); take.hF = { h: add(F.SF, [-arm * 0.6, arm * 0.3]), k: 'fist' }; take.farFront = false; }
  face(take, 'squint', 'shout', 'det'); take.fly = 0.8;
  const glide = k => {
    const p = Math.sin(t * 9 + k), q = Math.cos(t * 9 + k);       // windmilling arms, pedalling legs
    const S = mk(c, { air: true, aF: [0.3 + 0.2 * p, -0.34 + 0.2 * q], aB: [-0.25 - 0.16 * p, -0.1 - 0.16 * q], hk: 1.0, lean: 0.06 + 0.06 * q, pF: 0.4, pB: 0.6, tilt: 0.12 + 0.06 * p });
    const F = sh(c, S);
    one(S, add(F.SN, [arm * 0.9, -arm * (0.42 + 0.28 * p)]), -1.35 + 0.3 * p, 110, { layer: 'front' });
    S.hF = { h: add(F.SF, [-arm * 0.9, -arm * (0.38 - 0.32 * p)]), k: 'open' }; S.farFront = false;
    S.up = 1; S.fly = 0.5; S.look = [0.5, 0.7];
    face(S, 'round', 'O', 'up');
    if (st === 0 || st === 1) S.mouth = 'happy';
    return S;
  };
  const g1 = glide(0), g2 = glide(0); face(g2, 'squint', st >= 4 ? 'grin' : 'shout', 'det');
  const prep = mk(c, { air: true, aF: [0.25, -0.02], aB: [-0.25, -0.1], hk: 0.95, lean: 0.2, pF: 0.1, pB: 0.2 });
  { const F = sh(c, prep); one(prep, add(F.SN, [arm * 0.6, -arm * 0.6]), -1.0, 100); prep.hF = { h: add(F.SF, [-arm * 0.7, -arm * 0.5]), k: 'open' }; prep.farFront = false; }
  face(prep, 'squint', 'grit', 'det'); prep.up = 0.6; prep.fly = 0.4;
  return keys(u, [[0, take], [0.1, g1, 'out'], [0.45, g1], [0.6, g2], [0.86, g2], [1, prep]]);
}

// dive: the spout shoots him straight up, a forward flip at the top, then down broom-first onto the foe at `at`
function diveP(c) {
  if (!c.P.spout) return diveAirP(c);
  const { P, arm, A, t } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at, L = A.L;
  const crouch = mk(c, { fF: 0.3, fB: -0.3, hk: 0.62, lean: 0.12 });
  { const F = sh(c, crouch); two(crouch, add(F.SN, [arm * 0.5, arm * 0.4]), 0.3, 140, -40); }
  face(crouch, 'round', 'O', 'up');
  const rocket = mk(c, { air: true, aF: [0.06, 0.0], aB: [-0.06, 0.0], hk: 1.04, lean: 0.0, pF: 0.9, pB: 0.9 });
  { const F = sh(c, rocket); two(rocket, add(F.SN, [arm * 0.2, -arm * 0.98]), -1.5, 40, -36); }
  face(rocket, 'squeeze', 'shout', 'up'); rocket.fly = 0.2;
  // the flip: tucked into a ball, turning about his middle
  const ball = k => {
    const S = mk(c, { air: true, aF: [0.42, -0.72], aB: [0.28, -0.6], hk: 1.0, lean: 0.35, pF: 0.6, pB: 0.6 });
    const F = sh(c, S); two(S, add(F.SN, [arm * 0.55, arm * 0.35]), -0.9, 120, -40);
    const C = add(S.hip, [0, -A.TL * 0.45]);
    S.rot = k; S.piv = C; S.pos = C;
    face(S, 'squeeze', 'grit', 'det'); S.fly = 0.3;
    return S;
  };
  const T = [c.opp[0], c.opp[1] - 300];
  const plunge = mk(c, { air: true, aF: [-0.15, -0.45], aB: [-0.45, -0.2], hk: 1.0, lean: 0.25, pF: 0.8, pB: 0.9 });
  { const C = add(plunge.hip, [0, -A.TL * 0.45]); plunge.rot = 0.6; plunge.piv = C; plunge.pos = C;
    const Tu = add(C, rot(sub(T, C), -0.6)), F = sh(c, plunge), g = add(F.SN, [arm * 0.8, arm * 0.4]), a = aim(g, Tu, BMID, 0.2, 1.5); two(plunge, g, a.phi, a.gT, -arm * 0.55); }
  face(plunge, 'squint', 'shout', 'det'); plunge.up = 0.8; plunge.fly = 0.3;
  const smack = { ...plunge, hip: add(plunge.hip, [0, 10]), broom: { ...plunge.broom, phi: plunge.broom.phi + 0.15 } };
  const tA = -0.46;                                   // ≈ the top of the spout
  return keys(w, [[pre, crouch], [pre + 0.06, rocket, 'out'], [tA - 0.06, rocket], [tA + 0.04, ball(0), 'io'], [tA + 0.26, ball(TAU), 'io'],
    [-0.08, { ...plunge, rot: TAU + 0.6 }], [0, { ...smack, rot: TAU + 0.6 }, 'in'], [post, { ...smack, rot: TAU + 0.45 }]]);
}

// the game's air attack (held until he lands): the broom raised overhead, chopped down-forward at `at` onto him,
// then the striking pose is held as he drops diagonally, body pitched in behind the broom
function diveAirP(c) {
  const { P, arm, t } = c, at = c.at ?? P.t0 + 0.1, w = t - at, pre = Math.min(-0.02, P.t0 - at);
  const T = [Math.max(110, c.opp[0] - 20), c.opp[1] - 150];
  const wind = mk(c, { air: true, aF: [0.38, -0.62], aB: [0.06, -0.5], hk: 1.0, lean: -0.06, pF: 0.4, pB: 0.6, neck: -0.1 });
  { const F = sh(c, wind); two(wind, add(F.SN, [arm * 0.05, -arm * 0.95]), -2.45, 46, -34); }
  face(wind, 'squint', 'grit', 'det'); wind.fly = 0.4; wind.up = 0.3; wind.look = [0.7, 0.4];
  const hit = mk(c, { air: true, aF: [0.46, -0.16], aB: [-0.42, -0.52], hk: 0.96, lean: 0.5, pF: 0.2, pB: 0.9 });
  { const F = sh(c, hit), g = add(F.SN, [arm * 0.9, arm * 0.18]), a = aim(g, T, BMID + 30, 0.25, 1.15); two(hit, g, a.phi, a.gT, -34); hit.look = nrm(sub(T, F.hc)); }
  face(hit, 'squint', 'shout', 'det'); hit.fly = 0.6; hit.up = 0.4;
  const hold = { ...hit, broom: { ...hit.broom, phi: hit.broom.phi + 0.12 + 0.03 * Math.sin(t * 23) }, lean: hit.lean + 0.04 };
  face(hold, 'squint', 'grit', 'det');
  return keys(w, [[pre, wind], [-0.035, wind], [0, hit, 'in'], [0.1, hold, 'out']]);
}

// knocked off his feet at `at`: head snaps back, flung back through the air, lands on his back
function fallP(c) {
  const { P, arm, A } = c, w = c.w, post = P.t1 - c.at, L = A.L;
  const hip0 = [0, -0.9 * L];
  const hit = mk(c, { fF: 0.34, fB: -0.3, hk: 0.9, lean: -0.32, neck: -0.25 });
  { const F = sh(c, hit); one(hit, add(F.SN, [arm * 0.55, -arm * 0.72]), -2.0, 110); hit.hF = { h: add(F.SF, [arm * 0.75, -arm * 0.5]), k: 'open' }; hit.farFront = false; }
  Object.assign(hit, { rot: -0.2, piv: hip0, pos: hip0, grounded: false, fly: 0.6, sweat: 1 });
  face(hit, 'squeeze', 'shout', 'worry');
  const air = mk(c, { air: true, aF: [0.55, -0.75], aB: [0.35, -0.45], hk: 0.9, lean: -0.15, neck: -0.2, pF: 0.2, pB: 0.3 });
  { const F = sh(c, air); one(air, add(F.SN, [arm * 0.2, -arm * 0.95]), -2.3, 110); air.hF = { h: add(F.SF, [arm * 0.4, -arm * 0.9]), k: 'open' }; air.farFront = false; }
  Object.assign(air, { rot: -1.05, piv: hip0, pos: [0, -1.05 * L], fly: 0.7, sweat: 1 });
  face(air, 'squeeze', 'shout', 'worry');
  return keys(w, [[0, hit], [0.1, air, 'out'], [Math.max(0.16, post), downP(c, true), 'in2']]);
}

// lying flat on his back (head away from the foe), the broom flung on the ground past his head
function downP(c, fromFall = false) {
  const { P, arm, A, t, st } = c, u = fromFall ? 0 : P.u, L = A.L, dz = A.dz;
  const S = mk(c, { air: true, aF: [0.16, 0.6], aB: [0.0, 1.0], hk: 1.0, lean: 0, pF: 0.2, pB: 0 });
  S.ankB = [0.02 * L, -A.ank]; S.ankF = [0.2 * L, -0.5 * L];
  S.rot = -PI / 2; S.piv = [...S.hip]; S.pos = [0.15 * L, -dz * 0.92]; S.rest = 1;
  const F = sh(c, S), hx = S.piv[0] + S.pos[1] + 12;
  one(S, [hx, F.SN[1] - arm * 0.75], -PI / 2 - 0.04, 50, { layer: 'back' });
  S.hN.k = 'open';
  S.hF = { h: add(F.SF, [arm * 0.3, arm * 0.88]), k: 'open' }; S.farFront = false;
  const wob = Math.sin(t * 6);
  S.tilt = 0.08 * wob; S.fly = 0;
  face(S, 'spiral', 'wavy', 'worry'); S.stars = fromFall ? 0 : 1;
  if (P.ko && !fromFall) {                              // knocked out: lies still, eyes spinning, stars, the broom let go
    S.tilt = 0.04; S.hN = { ...S.hN, k: 'open' };
    face(S, 'spiral', c.st === 5 ? 'calm' : 'wavy', 'worry');
    S.stars = 1;
  }
  if (P.rain && !fromFall) {
    const wake = ss(0.5, 0.62, u), fist = ss(0.62, 0.74, u);
    S.stars = 0; S.tilt = 0.03 * wob;
    face(S, wake > 0.5 ? 'squint' : 'closed', fist > 0.5 ? 'grit' : 'flat', wake > 0.5 ? 'det' : 'worry');
    S.hN = { ...S.hN, k: fist > 0.5 ? 'fist' : 'open' };
    S.broom = { ...S.broom, g: add(S.broom.g, [14 * fist + 2 * Math.sin(t * 40) * fist, 0]), phi: S.broom.phi + 0.05 * fist };
    S.wind = 1;
  }
  return S;
}

// get up: the kip-up (rock back, spring up through the air, land in guard) or a slow, determined rise on the broom
function getupP(c) {
  const { P, arm, A, t } = c, u = P.u, L = A.L, dz = A.dz;
  const flat = downP(c, true); face(flat, 'squint', 'grit', 'det');
  if (P.kip) {
    const rock = mk(c, { air: true, aF: [0.8, -0.85], aB: [0.65, -0.72], hk: 1.0, lean: 0.25, pF: 0.3, pB: 0.3 });
    const F = sh(c, rock);
    one(rock, add(F.SN, [-arm * 0.1, -arm * 0.85]), -PI / 2, 60, { layer: 'back' }); rock.hF = { h: add(F.SF, [-arm * 0.2, -arm * 0.8]), k: 'flat' }; rock.farFront = false;
    rock.neck = 0.8; rock.rest = 1; rock.rot = -PI / 2 - 1.1; rock.piv = F.SN; rock.pos = [-A.TL * 0.86 * 0.95, -dz * 0.8];
    face(rock, 'squint', 'grit', 'det');
    const spring = mk(c, { air: true, aF: [0.35, -0.1], aB: [0.1, -0.25], hk: 1.0, lean: -0.1, pF: 0.6, pB: 0.6 });
    { const F2 = sh(c, spring); one(spring, add(F2.SN, [arm * 0.3, -arm * 0.8]), -1.9, 120); spring.hF = { h: add(F2.SF, [arm * 0.5, -arm * 0.6]), k: 'open' }; spring.farFront = false; }
    spring.rot = -0.55; spring.piv = [...spring.hip]; spring.pos = [0.1 * L, -1.05 * L];
    face(spring, 'squint', 'grin', 'det'); spring.fly = 0.6;
    const crouch = guardP(c, { hk: 0.62, lean: 0.3 });
    return keys(u, [[0, flat], [0.25, rock, 'io'], [0.55, spring, 'out'], [0.8, crouch, 'in2'], [1, guardP(c)]]);
  }
  // slow: sit up, one knee, leaning on the planted broom, stand
  const sit = mk(c, { air: true, aF: [0.75, 0], aB: [0.55, 0], hk: 0.22, hx: -0.1, lean: -0.25, neck: 0.2 });
  sit.ankF = [0.8 * L, -A.ank]; sit.ankB = [0.6 * L, -A.ank]; sit.pitchF = -0.3; sit.pitchB = -0.2;
  { const F = sh(c, sit), g = add(F.SN, [arm * 0.55, arm * 0.25]), tip = [sit.hip[0] + 0.45 * L, 0], d = sub(tip, g);
    one(sit, g, Math.atan2(d[1], d[0]), clamp(BROOM - hyp(d), 10, 200), { layer: 'mid' }); sit.hF = { h: [sit.hip[0] - arm * 0.5, -A.hand * 0.6], k: 'flat' }; sit.farFront = false; }
  face(sit, 'squint', 'grit', 'det'); sit.sweat = 0.8; sit.wind = 1;
  const kneel = mk(c, { air: true, hk: 0.5, lean: 0.45, neck: 0.25 });
  kneel.ankF = [0.42 * L, c.gY(0.42 * L) - A.ank]; kneel.ankB = [-0.62 * L, c.gY(-0.62 * L) - A.ank * 0.7]; kneel.pitchF = -c.slope; kneel.pitchB = 1.2;
  { const F = sh(c, kneel), g = add(F.SN, [arm * 0.6, arm * 0.2]), tip = [g[0] + 25, 0], d = sub(tip, g); two(kneel, g, Math.atan2(d[1], d[0]), clamp(BROOM - hyp(d), 10, 200), -arm * 0.35); }
  face(kneel, 'squint', 'grit', 'det'); kneel.sweat = 1; kneel.wind = 1;
  const rise = mk(c, { fF: 0.4, fB: -0.45, hk: 0.8, lean: 0.25, neck: -0.1 });
  { const F = sh(c, rise), g = add(F.SN, [arm * 0.6, arm * 0.3]), tip = [g[0] + 60, 0], d = sub(tip, g); two(rise, g, Math.atan2(d[1], d[0]), clamp(BROOM - hyp(d), 10, 200), -arm * 0.35); }
  face(rise, 'squint', 'grit', 'det'); rise.wind = 1;
  return keys(u, [[0, flat], [0.3, sit, 'io'], [0.6, kneel, 'io'], [0.85, rise, 'io'], [1, guardP(c, { up: true })]]);
}

// the parry (climax): crouch and coil, then step in and swing the broom up into the diving crow-man; hold the
// silhouette through the lightning
function parryP(c) {
  const { P, arm, A } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at;
  const ready = guardP(c, { up: true });
  const coil = mk(c, { fF: 0.6, fB: -0.6, hk: 0.6, lean: 0.42, hx: 0.04, neck: -0.45, tilt: -0.2 });
  { const F = sh(c, coil); two(coil, add(F.SN, [arm * 0.05, arm * 0.8]), 2.75, 50, -40); }
  face(coil, 'squint', 'grit', 'det'); coil.look = [0.4, -0.9]; coil.fly = 0.3;
  const hero = mk(c, { fF: 0.7, fB: -0.78, hk: 0.8, lean: -0.2, hx: 0.16, neck: -0.32, tilt: -0.34, pB: 0.35 });
  { const F = sh(c, hero), g = add(F.SN, [arm * 0.42, -arm * 1.02]), a = aim(g, [c.opp[0] + 10, c.opp[1] - 140], BMID, -1.3, -0.8); two(hero, g, a.phi, 26, arm * 0.45); }
  face(hero, 'squint', 'shout', 'det'); hero.look = [0.5, -0.8]; hero.fly = 0.9;
  const press = { ...hero, hip: add(hero.hip, [6, 0]), broom: { ...hero.broom, phi: hero.broom.phi - 0.12 } };
  const go = guardP(c, { hk: 0.74, lean: 0.3 });
  return keys(w, [[pre, ready], [-0.17, coil, 'io'], [-0.1, coil], [0, hero, 'in'], [0.14, press], [post, go]]);
}

// the old master's one sweep: the broom drawn back low behind him, then a single huge low sweep along the ground
// and up, eyes closed, never looking
function bigsweepP(c) {
  const { P, arm } = c, w = c.w;
  const calm = sweepP(c);
  const back = mk(c, { fF: 0.32, fB: -0.46, hk: 0.86, lean: 0.0, hx: -0.06 });
  { const F = sh(c, back); two(back, add(F.SN, [arm * 0.2, arm * 0.78]), 2.35, 120, -arm * 0.75); }
  const sweep = mk(c, { fF: 0.62, fB: -0.55, hk: 0.8, lean: 0.36, hx: 0.12 });
  { const F = sh(c, sweep); two(sweep, add(F.SN, [arm * 0.85, arm * 0.62]), 0.42, 110, -arm * 0.75); }
  sweep.fly = 0.4;
  const rise = mk(c, { fF: 0.62, fB: -0.42, hk: 0.86, lean: 0.2, hx: 0.16, liftB: 0.06, pB: 0.5 });
  { const F = sh(c, rise); two(rise, add(F.SN, [arm * 0.9, -arm * 0.1]), -0.55, 110, -arm * 0.75); }
  rise.fly = 0.5;
  for (const S of [back, sweep, rise]) { face(S, 'closed', 'calm', 'flat'); S.tilt = 0.14; }
  return keys(w, [[-0.25, calm], [-0.1, back, 'io'], [0, sweep, 'in'], [0.12, rise, 'out'], [0.22, rise], [0.42, calm]]);
}


// ---------------------------------------------------------------------------------------------------------------
// qi (version 2). While the palms work, the broom rides across his back (or in the far hand for a one-palm strike).
function onBack(c, S) {
  const F = sh(c, S), g = F.bp(F.TL * 0.55, -c.A.dz * 1.15);
  S.broom = { g, phi: -PI / 2 - 0.55 + S.lean, gT: 150, drag: [0, 0], layer: 'back' };
  return S;
}
function farHeld(c, S) {                               // the broom trailing back low in the far hand
  const F = sh(c, S), g = add(F.SF, [-c.arm * 0.45, c.arm * 0.6]);
  S.broom = { g, phi: PI - 0.3, gT: 70, drag: [0, 0], layer: 'back' };
  S.hF = { on: 0, k: 'grip' }; S.farFront = false;
  return S;
}
// both palms at p, one above the other (palms facing: a cupped ball, or heels together thrust forward)
const palms = (c, S, p, gap = 0.75) => {
  S.hN = { h: add(p, [0, -c.A.hand * gap]), k: 'palm' }; S.hF = { h: add(p, [0, c.A.hand * gap]), k: 'palm' };
  S.qi = p; S.qiHand = 'both';
  return S;
};
// gathering qi: a wide low stance, palms cupped at the back hip, the energy lifting robe and ribbons
function chargePose(c, k) {
  const { A, arm, st, t } = c;
  const calm = st === 5;
  const small = st <= 1;
  const S = calm ? mk(c, { fF: 0.42, fB: -0.42, hk: 0.82, lean: 0.04 }) : mk(c, { fF: 0.7, fB: -0.7, hk: 0.64 - 0.06 * k, lean: small ? 0.02 : -0.06, neck: 0.1 });
  if (!calm) S.hip = add(S.hip, [1.6 * k * Math.sin(t * 61), 1.2 * k * Math.sin(t * 47)]);     // the tremble of the effort
  onBack(c, S);
  const p = calm || small ? add(S.hip, [A.dz * 1.05 + arm * 0.15, -A.TL * 0.24]) : add(S.hip, [-A.dz * 1.3, -A.TL * 0.3]);
  palms(c, S, p);
  S.farFront = calm || small; S.fly = 0.15 + 0.3 * k; S.up = 0.25 * k; S.aura = k;
  face(S, 'squeeze', 'grit', 'det'); S.look = [0.6, 0];
  if (st === 0) {                                       // the baby: puffed cheeks, then proud, chin up
    S.lean = -0.06; S.tilt = -0.14 * k;
    if (k < 0.45) face(S, 'squeeze', 'o', 'det'); else face(S, 'arc', 'happy', 'det');
  }
  if (calm) { face(S, 'closed', 'calm', 'flat'); S.tilt = 0.08; S.fly = 0.1; S.up = 0.1 * k; }
  return S;
}
function chargeP(c) { return chargePose(c, ss(0, 1, c.P.u)); }

// blast: from the cup, both palms thrust forward, heels together; the ball leaves them at `at`
function blastP(c) {
  const { P, A, arm, st } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at;
  const cup = chargePose(c, 1), deep = { ...cup, hip: add(cup.hip, [-A.L * 0.06, A.L * 0.04]), lean: cup.lean - 0.06 };
  const thrust = mk(c, { fF: 0.88, fB: -0.78, hk: 0.66, lean: 0.26, hx: 0.16, pB: 0.3 });
  onBack(c, thrust); { const F = sh(c, thrust); palms(c, thrust, add(F.SN, [arm * 1.0, -arm * 0.06]), 0.6); }
  face(thrust, 'squint', 'shout', 'det'); thrust.fly = 0.6; thrust.look = [1, 0]; thrust.farFront = true;
  const kick = { ...thrust, hip: add(thrust.hip, [-A.L * 0.12, 0]), lean: 0.08, qi: thrust.qi,
    hN: { ...thrust.hN, h: add(thrust.hN.h, [-12, -14]) }, hF: { ...thrust.hF, h: add(thrust.hF.h, [-12, -14]) } };
  if (st === 0) { face(thrust, 'squeeze', 'shout', 'det'); face(kick, 'arc', 'happy', 'det'); kick.tilt = -0.15; kick.lean = -0.04; }
  if (st === 5) { face(thrust, 'closed', 'calm', 'flat'); face(kick, 'closed', 'calm', 'flat'); }
  return keys(w, [[pre, cup], [-0.06, deep], [0, thrust, 'in'], [0.12, kick, 'out'], [Math.max(0.13, post), kick]]);
}

// palm: a one-palm qi strike at close range: the palm drawn back to the hip, then driven into his chest
function palmP(c) {
  const { P, A, arm } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at;
  const T = [c.opp[0] - 45, c.opp[1] - 200];
  const wind = mk(c, { fF: 0.42, fB: -0.58, hk: 0.72, lean: 0.0, hx: -0.06 });
  farHeld(c, wind); { const F = sh(c, wind); wind.hN = { h: add(wind.hip, [-arm * 0.05, -A.TL * 0.3]), k: 'palm' }; }
  face(wind, 'squint', 'grit', 'det'); wind.qiHand = 'N';
  const hit = mk(c, { fF: 0.95, fB: -0.78, hk: 0.62, lean: 0.42, hx: 0.26, pB: 0.3 });
  farHeld(c, hit);
  { const F = sh(c, hit), d = nrm(sub(T, F.SN)), a = clamp(Math.atan2(d[1], d[0]), -0.5, 0.4); hit.hN = { h: add(F.SN, mul(dir(a), arm * 0.98)), k: 'palm' }; }
  face(hit, 'squint', 'shout', 'det'); hit.fly = 0.6; hit.qiHand = 'N';
  const hold = { ...hit, hip: add(hit.hip, [6, 2]) };
  return keys(w, [[pre, guardP(c)], [Math.max(pre + 0.01, -0.08), wind, 'out'], [0, hit, 'in'], [0.1, hold], [Math.max(0.12, post), hold]]);
}

// the beam struggle: both palms pushing a beam; P.push −1 (driven back: skidding, leaning in, knees buckling)
// … +1 (stepping forward, chest out). The old master stays calm while he slides, until he digs in.
function beamP(c) {
  const { P, A, arm, st, t } = c, L = A.L, push = P.push ?? 0, lose = clamp(-push), win = clamp(push);
  const pose = (o, walk = false) => {
    const S = mk(c, o);
    if (walk) {
      const g = gait(st, A, { ...P, mv: Math.min(P.mv, 0.8), run: 0 }, c.gY, { slope: c.slope, stride: 0.3 });
      Object.assign(S, { hip: add(g.hip, [0, L * 0.08]), ankF: g.ankF, ankB: g.ankB, pitchF: g.pitchF, pitchB: g.pitchB });
    }
    onBack(c, S); const F = sh(c, S); palms(c, S, add(F.SN, [arm * 0.98, -arm * 0.04]), 0.6);
    S.farFront = true; S.look = [1, 0]; S.fly = 0.7; S.aura = 0.6;
    return S;
  };
  const even = pose({ fF: 0.66, fB: -0.74, hk: 0.64, lean: 0.24 }); face(even, 'squint', 'grit', 'det');
  const back = pose({ fF: 0.5, fB: -1.0, hk: 0.56, lean: 0.44, neck: 0.22, pB: 0.45 }); face(back, 'squeeze', 'grit', 'worry'); back.sweat = 1;
  back.hip = add(back.hip, [2.5 * Math.sin(t * 57), 2 * Math.sin(t * 43)]);
  const fwd = (P.mv ?? 0) > 0.2 ? pose({ lean: 0.12 }, true) : pose({ fF: 0.8, fB: -0.72, hk: 0.68, lean: 0.3, pB: 0.3 });   // walking it in, or pressing in a lunge
  fwd.chest = 1.04; face(fwd, 'squint', 'shout', 'det');
  let S = lose > 0 ? blendX(even, back, ss(0, 0.6, lose)) : blendX(even, fwd, ss(0, 0.5, win));
  // digging in at the turn (driven back, but pushing it back now: P.push rising over the last moments): lowest,
  // widest, eyes open
  const H = poseM(t - 0.25), trend = H.act === 'beam' && Math.abs(H.t0 - P.t0) < 1e-6 ? push - (H.push ?? 0) : 0;
  const dig = ss(-0.05, -0.3, push) * ss(0.02, 0.12, trend);
  if (dig > 0) { const D = pose({ fF: 0.8, fB: -0.9, hk: 0.5, lean: 0.32 }); face(D, 'squint', 'shout', 'det'); S = blendX(S, D, dig); }
  if (st === 5) {                                       // the old master: calm and immovable while the beam drives him,
    const calm = (1 - ss(0.05, 0.3, push)) * (1 - ss(0.15, 0.5, dig));     // until he digs in or wins
    const C = pose({ fF: 0.45, fB: -0.55, hk: 0.8, lean: 0.1 });
    face(C, 'closed', 'calm', 'flat'); C.sweat = 0; C.fly = 0.5;
    S = blendX(S, C, calm);
    if (calm < 0.5) face(S, 'squint', 'grit', 'flat');
  }
  return S;
}

// blasted: thrown a long way by qi, back first, limbs flung forward; ends in a tumble (or lands skidding)
function blastedP(c) {
  const { P, A, arm, t } = c, u = P.u, L = A.L;
  const toFeet = !!P.feet;                               // (ex.feet: he lands on his feet, skidding)
  const fling = (r, k) => {
    const S = mk(c, { air: true, aF: [0.6 + 0.12 * Math.sin(t * 9 + k), -0.45 + 0.1 * Math.cos(t * 9 + k)], aB: [0.38, -0.22 - 0.1 * Math.sin(t * 9 + k)], hk: 0.95, lean: 0.3, neck: 0.25, pF: 0.6, pB: 0.6 });
    const F = sh(c, S), C = add(S.hip, [0, -A.TL * 0.45]);
    one(S, add(F.SN, [arm * 0.85, -arm * (0.25 + 0.15 * Math.sin(t * 8 + k))]), 0.35 + 0.3 * Math.sin(t * 6 + k), 120, { layer: 'front' });
    S.hF = { h: add(F.SF, [arm * 0.8, arm * (0.1 - 0.2 * Math.cos(t * 8 + k))]), k: 'open' }; S.farFront = false;
    S.rot = r; S.piv = C; S.pos = C; S.up = 0.6; S.sweat = 1;
    face(S, 'squeeze', 'shout', 'worry');
    return S;
  };
  const hit = fling(-1.05, 0), mid = fling(-1.3 + 0.14 * Math.sin(t * 7), 1); face(mid, 'round', 'O', 'up');
  let end;
  if (toFeet) {                                          // legs swing down to land skidding
    end = mk(c, { air: true, aF: [0.45, 0], aB: [-0.45, -0.05], hk: 0.7, lean: 0.45 });
    farHeld(c, end); end.hN = { h: add(sh(c, end).SN, [arm * 0.8, arm * 0.3]), k: 'open' };
    face(end, 'squint', 'grit', 'det'); end.fly = 0.4;
  } else { end = fling(-1.5, 2); end.rest = 1; face(end, 'squeeze', 'shout', 'worry'); }
  if (isOpen(P)) {                                       // the game: thrown until he lands — read from his flight
    const w = t - P.t0, vy = P.vy ?? 0, air = P.air ?? 0;
    const fly = keys(w, [[0, hit], [0.1, hit], [0.4, mid, 'io']]);
    const near = vy < 0 ? ss(320, 60, air) : air < 30 && w > 0.15 ? 1 : 0;     // coming down: ready to hit the ground
    return blendX(fly, end, near);
  }
  return keys(u, [[0, hit], [0.12, hit], [0.55, mid], [toFeet ? 0.75 : 0.85, toFeet ? mid : end], [1, end]]);
}

// hurt: a light hit lands at `at` (the act's start): head and chest snap back, the broom kept but jerked up and in,
// eyes squeezed; then he recovers into his guard
function hurtP(c) {
  const { P, arm, st } = c, w = c.w, post = Math.max(0.14, P.t1 - (c.at ?? P.t0));
  const snap = k => {
    const S = mk(c, { fF: 0.46 - 0.04 * k, fB: -0.5 - 0.06 * k, hk: 0.8 - 0.03 * k, lean: -0.2 - 0.1 * k, hx: -0.07 - 0.05 * k, neck: -0.3 - 0.1 * k, tilt: -0.2 - 0.08 * k, pF: -0.15 * k });
    const F = sh(c, S); two(S, add(F.SN, [arm * (0.42 - 0.08 * k), arm * (0.22 - 0.1 * k)]), -0.95 - 0.2 * k, 140, -Math.min(64, arm * 0.62));
    face(S, 'squeeze', k > 0.5 ? 'wavy' : 'shout', 'worry'); S.look = [0.5, -0.4];
    S.sweat = 1; S.fly = 0.35 + 0.15 * k;
    return S;
  };
  const back = guardP(c, { hk: 0.76, lean: 0.06 }); face(back, st <= 1 ? 'round' : 'squint', 'wavy', 'worry'); back.sweat = 0.6;
  return keys(w, [[0, snap(0)], [0.06, snap(1), 'out'], [0.6 * post, back, 'io'], [post, guardP(c), 'io']]);
}

// tumble: rolled over backwards along the ground, coming to rest on his back
function tumbleP(c) {
  const { P, A, arm } = c, u = P.u;
  const ball = r => {
    const S = mk(c, { air: true, aF: [0.45, -0.75], aB: [0.3, -0.6], hk: 1.0, lean: 0.4, neck: 0.3, pF: 0.5, pB: 0.5 });
    const F = sh(c, S), C = add(S.hip, [0, -A.TL * 0.4]);
    one(S, add(F.SN, [arm * 0.55, arm * 0.3]), -0.8, 120, { layer: 'front' }); S.hF = { h: add(F.SF, [arm * 0.5, arm * 0.4]), k: 'fist' };
    S.rot = r; S.piv = C; S.pos = C; S.rest = 1; face(S, 'squeeze', 'wavy', 'worry');
    return S;
  };
  const flat = downP(c, true); flat.rot -= TAU;
  flat.rot += TAU;
  return keys(u, [[0, ball(-1.5)], [0.45, ball(-2.7)], [1, flat]]);           // legs flip over the head, then flop flat
}

// slide: driven back on his feet, skidding low, one hand on the ground
function slideP(c) {
  const { P, A, arm } = c, u = P.u, L = A.L;
  const skid = k => {
    const S = mk(c, { fF: 0.5, fB: -0.72, hk: 0.48 + 0.14 * k, lean: 0.5 - 0.12 * k, pF: -0.25 });
    farHeld(c, S); S.hN = { h: [L * 0.85, c.gY(L * 0.85) - A.hand * 0.6], k: 'flat' };
    face(S, 'squint', 'grit', 'det'); S.fly = 0.3;
    return S;
  };
  return keys(u, [[0, skid(0)], [0.6, skid(0.2)], [1, skid(0.8)]]);
}


// ---------------------------------------------------------------------------------------------------------------
// version 3: 变身 · 金身 (the golden body). P.power 0..2. (The film showed level 1 only in forms 2–5 and level 2 in
// forms 4–5; in the game the power is a fighter's state, so every form shows it.)
const powerOf = (st, P) => clamp(P.power ?? 0, 0, 2);
// the powered body: broader (main.js scales the whole figure; here only the build changes)
const ageFor = (st, P) => { const e = powerOf(st, P), A = AGE[st]; return e > 0 ? { ...A, dz: A.dz * (1 + 0.1 * clamp(e) + 0.06 * clamp(e - 1)) } : A; };

// powerup: crouched, fists clenched at the sides, trembling and straining; at `at` the head goes back in a roar,
// arms flung out, chest open (in the beam: the palms keep pushing); then a strong upright transformed stance
function powerupP(c) {
  const { P, A, arm, t, st } = c, w = c.w, pre = P.t0 - c.at, post = P.t1 - c.at;
  if (P.held) return heldP(c);
  const ramp = ss(pre, 0, w), jit = (1 + 4 * ramp) * Math.sin(t * 63), jit2 = (1 + 3 * ramp) * Math.sin(t * 47);
  if (P.beam) {                                         // powering up while the palms hold the beam
    const hold = (o) => { const S = mk(c, o); onBack(c, S); const F = sh(c, S); palms(c, S, add(F.SN, [arm * 0.98, -arm * 0.04]), 0.6); S.farFront = true; S.look = [1, 0]; S.fly = 0.7; S.aura = 1; return S; };
    const strain = k => { const S = hold({ fF: 0.62, fB: -0.85, hk: 0.6 - 0.08 * k, lean: 0.36 + 0.06 * k, neck: 0.2 + 0.15 * k });
      S.hip = add(S.hip, [jit * k, jit2 * k]); face(S, 'squeeze', 'grit', 'det'); S.sweat = k; return S; };
    const roar = hold({ fF: 0.66, fB: -0.8, hk: 0.72, lean: -0.08, neck: -0.5, tilt: -0.45 }); roar.chest = 1.08; roar.up = 0.6;
    face(roar, 'squeeze', 'shout', 'det');
    const strong = hold({ fF: 0.6, fB: -0.7, hk: 0.8, lean: 0.12 }); strong.chest = 1.05; face(strong, 'squint', 'flat', 'det');
    return keys(w, [[pre, strain(0)], [-0.12, strain(1)], [0, roar, 'in'], [0.25, roar], [Math.max(0.3, post), strong]]);
  }
  const fists = (S, k) => { const F = sh(c, S); S.hN = { h: add(F.SN, [arm * 0.12, arm * 0.9]), e: add(F.SN, [arm * 0.4, arm * 0.35]), k: 'fist' }; S.hF = { h: add(F.SF, [arm * 0.05, arm * 0.9]), k: 'fist' }; S.farFront = false; return S; };
  const crouch = k => {
    const S = mk(c, { fF: 0.6, fB: -0.6, hk: 0.62 - 0.08 * k, lean: 0.24 + 0.1 * k, neck: 0.2 + 0.2 * k });
    onBack(c, S); fists(S, k);
    S.hip = add(S.hip, [jit * k, jit2 * k]); S.aura = k; S.fly = 0.2 * k; S.up = 0.2 * k;
    face(S, 'squeeze', 'grit', 'det'); S.sweat = k;
    return S;
  };
  const roar = mk(c, { fF: 0.6, fB: -0.6, hk: 0.86, lean: -0.22, neck: -0.5, tilt: -0.45 });
  onBack(c, roar); { const F = sh(c, roar); roar.hN = { h: add(F.SN, [arm * 0.7, -arm * 0.72]), k: 'open' }; roar.hF = { h: add(F.SF, [-arm * 0.72, -arm * 0.7]), k: 'open' }; roar.farFront = false; }
  roar.chest = 1.1; roar.up = 0.7; roar.fly = 0.4; roar.aura = 1; face(roar, 'squeeze', 'shout', 'det');
  const strong = mk(c, { fF: 0.46, fB: -0.46, hk: 0.88, lean: 0.02 }); onBack(c, strong); fists(strong, 0);
  { const F = sh(c, strong); strong.hN = { h: add(F.SN, [arm * 0.25, arm * 0.85]), k: 'fist' }; strong.hF = { h: add(F.SF, [-arm * 0.15, arm * 0.85]), k: 'fist' }; }
  strong.chest = 1.05; strong.aura = 0.6; face(strong, 'squint', 'flat', 'det');
  return keys(w, [[pre, crouch(0)], [-0.12, crouch(1)], [-0.04, { ...crouch(1), neck: 0.55, lean: 0.4 }], [0, roar, 'in'], [0.22, roar], [Math.max(0.3, post - 0.05), strong]]);
}

// brace: a forearm across the face against the blast of wind from his transformation; robe and ribbons blown back,
// feet skidding a little
function braceP(c) {
  const { P, A, arm, t, st } = c, u = P.u, L = A.L, burst = P.at ?? (P.t0 + 0.3);
  const k = ss(burst - 0.35, burst - 0.05, t) * (isOpen(P) ? 1 : 1 - 0.5 * ss(P.t1 - 0.35, P.t1, t));   // how hard the wind blows
  const skid = -24 * ss(burst - 0.1, burst + 0.5, t);
  const S = mk(c, { fF: 0.55 + 0.05 * k, fB: -0.62 - 0.1 * k, hk: 0.76 - 0.08 * k, lean: 0.14 + 0.2 * k, neck: 0.1 + 0.2 * k, hx: skid / L });
  S.ankF = add(S.ankF, [skid, 0]); S.ankB = add(S.ankB, [skid, 0]);
  S.hip = add(S.hip, [1.5 * k * Math.sin(t * 59), 0]);
  const F = sh(c, S);
  // the broom planted ahead in the far hand, an anchor against the gale
  const g = add(F.SF, [arm * 0.6, arm * 0.45]), tip = [g[0] + L * 0.45, c.gY(g[0] + L * 0.45) - 2], d = sub(tip, g);
  S.broom = { g, phi: Math.atan2(d[1], d[0]), gT: clamp(BROOM - hyp(d), 10, 200), drag: [-14 * k, 0], layer: 'mid' };
  S.hF = { on: 0, k: 'grip' }; S.farFront = true;
  // the near forearm comes up across the face
  const guardH = add(F.hc, [A.D * 0.45, A.D * 0.05]), low = add(F.SN, [arm * 0.4, arm * 0.6]);
  S.hN = { h: lerp(low, guardH, ss(0, 0.6, k + 0.3 * ss(0, 0.3, u))), e: add(F.SN, [arm * 0.55, arm * 0.1]), k: 'fist' };
  S.fly = 0.5 + 0.8 * k; S.wind = 1; S.look = [0.7, 0];
  face(S, k > 0.4 ? 'squeeze' : 'squint', 'grit', k > 0.4 ? 'worry' : 'det');
  return S;
}

// ---------------------------------------------------------------------------------------------------------------
// version 5: the whale ride, the choke (锁喉) and breaking the grip

// ---- the choke. His throat: the front of the neck under the chin, where the red one's hand closes
function throatPt(A, F) {
  const u = nrm(sub(F.hc, F.N)), n = prp(u);            // u up the neck, n forward
  return add(add(F.N, mul(u, A.D * 0.09)), mul(n, A.D * 0.1));
}
const KICK = 2.3 * TAU, YANK = 40;                       // YANK: pulled this far towards him (his frame)                                  // his legs kick 2.3 times a second
const HANG = { air: true, hk: 1.0, lean: -0.1, neck: -0.45, tilt: -0.32 };
const NX = 0.42;                                         // the neck, stretched by the lift
const hangRef = c => { const S = mk(c, HANG); S.nx = NX; return throatPt(c.A, sh(c, S)); };   // the throat of the plain hanging pose (feet just touching at AIRM 0)
// hanging from the throat: whatever the legs and body do, the throat stays on hangRef (the body turns about it)
function hangPose(c, o = {}) {
  const { A, t } = c, kk = o.kick ?? 1, ph = t * KICK, sf = o.stiff ?? 0, fl = o.flail ?? 0;
  const k1 = kk * (Math.sin(ph) + 0.6 * fl * Math.sin(ph * 1.9 + 1)), k2 = kk * (Math.sin(ph + 2.6) + 0.6 * fl * Math.sin(ph * 2.3 + 2));
  const S = mk(c, { ...HANG, lean: o.lean ?? HANG.lean, neck: o.neck ?? HANG.neck, tilt: o.tilt ?? HANG.tilt,
    aF: [mix(0.1 + 0.3 * k1, 0.08, sf), mix(-0.04 - 0.34 * Math.max(0, k1), -0.06, sf)],
    aB: [mix(-0.1 + 0.28 * k2, -0.04, sf), mix(-0.08 - 0.3 * Math.max(0, k2), -0.02, sf)],
    pF: mix(0.9 - 0.6 * Math.max(0, k1), 1.15, sf), pB: mix(1.0 - 0.5 * Math.max(0, k2), 1.2, sf) });
  S.nx = o.nx ?? NX;
  const Tp = throatPt(A, sh(c, S));
  S.piv = Tp; S.pos = add(hangRef(c), [o.dx ?? 0, 0]); S.rot = o.rot ?? 0;
  S.fly = 0.3; S.sweat = 1; S.look = [0.6, -0.6];
  return S;
}
// the red one's forearm leaves the throat this way (towards him and down), in his frame
const GD = nrm([1, 0.63]), GU = [GD[1], -GD[0]];     // GU: the top edge of his forearm
// both hands up at the grip: the near one round his wrist, the far one clawing at the fingers under the chin
function clawGrip(c, S, wob = 0) {
  const { A, arm } = c, F = sh(c, S), Tp = S.piv;
  S.hN = { h: add(Tp, add(mul(GD, A.hand * 3.0 + 3 * wob), mul(GU, A.hand * 2.3))), e: add(F.SN, [arm * 0.3, arm * 0.1]), k: 'grip' };
  S.hF = { h: add(Tp, add(mul(GD, A.hand * 1.8 - 2 * wob), mul(GU, -A.hand * 2.3))), e: add(F.SF, [-arm * 0.05, arm * 0.5]), k: 'open' };
  S.farFront = true;
  return S;
}
// the broom, dropped at the grab: it was planted ahead of him (brace); it topples back and lies on the ground,
// where it stays (in the world, wherever he is lifted to) until he breaks free
function droppedBroom(c, S) {
  const { P, A, arm } = c, k = 1 + 0.06 * (P.power ?? 0), at = onTwos(P.grab ?? P.t0);   // game: grab time / x come with the act
  const w = Math.max(0, P.t - at), gl = (P.air ?? 0) / k;
  const tip = [(A.L * 0.45 + arm * 0.6 + 34 + ((P.gx ?? X(at)) - X(P.t)) * (P.dir ?? 1)) / k, gl - 20 / k];
  const f = clamp(w / 0.3), phi = mix(0.9, -0.03, f * f) + (w > 0.3 ? 0.07 * Math.sin(PI * clamp((w - 0.3) / 0.14)) : 0);
  const gT = 150, g = sub(tip, mul(dir(phi), BROOM - gT));
  const inv = p => add(S.piv, rot(sub(p, S.pos), -S.rot));        // he is drawn turned: undo it, the broom lies flat
  return { g: inv(g), phi: phi - S.rot, gT, drag: [0, 0], layer: 'back', free: true };
}
const joltOf = (P, t) => { let j = 0; for (const s of P.squeeze ?? []) { const x = t - onTwos(s); if (x >= 0 && x < 0.3) j = Math.max(j, clamp(x / 0.03) * (1 - ss(0.03, 0.3, x))); } return j; };

// choked: bracing, eyes going wide as the giant lunges; at `at` grabbed by the throat and lifted: head tipped back,
// both hands clawing at the grip, legs kicking; each squeeze jolts him and the legs flail
function chokedP(c) {
  const { P, arm, t } = c, w = c.w;
  if (w < 0) { const S = braceP(c); face(S, 'round', 'O', 'up'); S.look = [0.8, -0.4]; S.sweat = 1; return S; }
  const jolt = joltOf(P, t), lift = ss(0, 0.35, w);
  const grab = hangPose(c, { kick: 0.15, neck: -0.6, tilt: -0.45, rot: -0.05 });
  { const F = sh(c, grab); grab.hN = { h: add(F.SN, [arm * 0.6, -arm * 0.45]), k: 'open' }; grab.hF = { h: add(F.SF, [-arm * 0.5, -arm * 0.4]), k: 'open' }; grab.farFront = false; }
  face(grab, 'round', 'O', 'up'); grab.fly = 0.6;
  const wob = Math.sin(t * 31);
  const claw = hangPose(c, { dx: YANK * ss(0, 0.25, w), kick: (0.45 + 0.55 * lift) * (1 + 0.8 * jolt), flail: jolt, neck: -0.45 - 0.15 * jolt, tilt: -0.32 - 0.12 * jolt,
    rot: 0.045 * Math.sin(t * 2.7) + jolt * 0.09 * Math.sin(t * 47) });
  clawGrip(c, claw, wob + 2 * jolt * Math.sin(t * 53));
  const gasp = Math.sin(t * 4.3) > 0.55;
  if (jolt > 0.2) face(claw, 'squeeze', 'shout', 'worry');
  else if (gasp) face(claw, 'round', 'O', 'worry');
  else face(claw, 'squeeze', 'grit', 'worry');
  const S = keys(w, [[0, grab], [0.06, grab], [0.18, claw, 'out']]);
  S.broom = droppedBroom(c, S);
  return S;
}

// powerup while still held (16.0 → M2): the kicking stops, the body stiffens, eyes open with resolve; at M1 the
// golden body bursts out (fists clenched, arms forced out); then both hands force the wrist open, trembling; at
// breakFree he tears loose, arms flung wide, drops and lands in a powerful stance (the broom flies back to him)
function heldP(c) {
  const { P, A, arm, t } = c, h0 = P.t0, M1 = onTwos(P.at ?? h0 + 0.6), M2 = P.brk ?? M1 + 0.5;   // game: times from the act
  if (t >= M2) return breakP(c, t - M2);
  const stiff = ss(h0, h0 + 0.45, t), det = ss(h0 + 0.2, h0 + 0.4, t), tr = 1 + 5 * ss(h0, M2, t), jit = tr * Math.sin(t * 63), jit2 = tr * Math.sin(t * 47);
  const hang = o => hangPose(c, { dx: YANK, kick: 0.5 * (1 - stiff), stiff, neck: mix(-0.45, -0.2, det), tilt: mix(-0.32, -0.08, det), lean: mix(-0.1, 0.02, stiff), rot: 0.004 * jit, ...o });
  // gripping his wrist, the far fist clenched at his side, trembling
  const a = hang();
  clawGrip(c, a, 0.4 * jit); { const F = sh(c, a); a.hF = { h: add(F.SF, [arm * 0.1 + 0.6 * jit, arm * 0.78]), e: add(F.SF, [-arm * 0.25, arm * 0.4]), k: 'fist' }; a.farFront = false; a.hN.k = 'fist'; }
  if (det > 0.5) face(a, 'squint', 'grit', 'det'); else face(a, 'squeeze', 'grit', 'worry');
  a.aura = ss(h0 + 0.1, M1, t);
  // M1: the golden body: chest out, both fists forced out and down
  const flex = hang({ neck: -0.3, tilt: -0.2 });
  { const F = sh(c, flex); flex.hN = { h: add(F.SN, [arm * 0.55 + jit, arm * 0.6]), e: add(F.SN, [arm * 0.6, arm * 0.1]), k: 'fist' };
    flex.hF = { h: add(F.SF, [-arm * 0.5 + jit2, arm * 0.62]), e: add(F.SF, [-arm * 0.6, arm * 0.1]), k: 'fist' }; flex.farFront = false; }
  flex.chest = 1.08; flex.up = 0.4; flex.aura = 1; face(flex, 'squeeze', 'shout', 'det');
  // then: both hands on his wrist, forcing it open
  const pry = hang({ neck: -0.25, tilt: -0.12 });
  { const F = sh(c, pry), Tp = pry.piv;
    pry.hN = { h: add(Tp, add(mul(GD, A.hand * 3.2 + jit), mul(GU, A.hand * 2.3))), e: add(F.SN, [arm * 0.45, arm * 0.05]), k: 'fist' };
    pry.hF = { h: add(Tp, add(mul(GD, A.hand * 1.9), mul(GU, -A.hand * 2.3 + jit2 * 0.5))), e: add(F.SF, [arm * 0.1, arm * 0.55]), k: 'fist' }; pry.farFront = true; }
  pry.chest = 1.06; pry.aura = 1; pry.up = 0.2; face(pry, 'squint', 'grit', 'det');
  const S = keys(t, [[h0, a], [M1 - 0.08, a], [M1, flex, 'in'], [M1 + 0.14, flex], [M1 + 0.3, pry, 'io'], [M2, pry]]);
  S.broom = droppedBroom(c, S);
  return S;
}
// torn loose at M2: burst (arms flung wide), the drop, a landing with one fist to the ground, a powerful stance
function breakP(c, w2) {
  const { A, arm } = c, L = A.L;
  const burst = mk(c, { air: true, aF: [0.42, -0.1], aB: [-0.38, -0.05], hk: 1.0, lean: -0.15, neck: -0.4, tilt: -0.35, pF: 0.6, pB: 0.8 });
  { const F = sh(c, burst); burst.hN = { h: add(F.SN, [arm * 0.75, -arm * 0.65]), k: 'open' }; burst.hF = { h: add(F.SF, [-arm * 0.8, -arm * 0.6]), k: 'open' }; burst.farFront = false; }
  burst.pos = add(burst.piv, [YANK, 0]);
  burst.chest = 1.1; burst.up = 0.8; burst.fly = 0.6; burst.aura = 1; face(burst, 'squeeze', 'shout', 'det');
  const fall = mk(c, { air: true, aF: [0.32, -0.08], aB: [-0.3, -0.04], hk: 0.98, lean: 0.06, pF: 0.3, pB: 0.5 });
  { const F = sh(c, fall); fall.hN = { h: add(F.SN, [arm * 0.85, -arm * 0.3]), k: 'fist' }; fall.hF = { h: add(F.SF, [-arm * 0.85, -arm * 0.25]), k: 'fist' }; fall.farFront = false; }
  fall.pos = add(fall.piv, [YANK * 0.5, 0]);
  fall.up = 0.6; fall.fly = 0.4; fall.aura = 1; face(fall, 'squint', 'shout', 'det');
  const land = mk(c, { fF: 0.58, fB: -0.58, hk: 0.52, lean: 0.36 });
  { const F = sh(c, land); land.hN = { h: add(F.SN, [arm * 0.5, arm * 0.7]), e: add(F.SN, [arm * 0.6, arm * 0.2]), k: 'fist' };
    land.hF = { h: [L * 0.62, c.gY(L * 0.62) - A.hand * 0.9], e: add(F.SF, [arm * 0.4, arm * 0.4]), k: 'fist' }; land.farFront = true; }
  land.aura = 1; land.fly = 0.5; face(land, 'squint', 'grit', 'det');
  const strong = mk(c, { fF: 0.6, fB: -0.6, hk: 0.72, lean: 0.1 });
  { const F = sh(c, strong); strong.hN = { h: add(F.SN, [arm * 0.3, arm * 0.82]), k: 'fist' }; strong.hF = { h: add(F.SF, [-arm * 0.2, arm * 0.82]), k: 'fist' }; strong.farFront = false; }
  strong.chest = 1.06; strong.aura = 0.7; face(strong, 'squint', 'flat', 'det');
  const S = keys(w2, [[0, burst], [0.06, burst], [0.13, fall, 'io'], [0.2, fall], [0.24, land, 'in2'], [0.27, land], [0.44, strong, 'io']]);
  const gb = droppedBroom(c, { piv: [0, 0], pos: [0, 0], rot: 0 }), ob = onBack(c, { ...S }).broom;
  S.broom = blend(gb, ob, EASE.io(ss(0.04, 0.3, w2)));
  return S;
}

// the choke (v5): where his throat is, in world px relative to his feet (x along his facing, y up negative), for
// form st (default: the sheet he stands in) at his drawn scale (main.js draws him 1 + 0.06·power). Any act.
export function throatOf(P, st = P.sheet ?? 3) {
  const A = ageFor(st, P), S = fullSpec(st, P), F = fr(A, S), k = 1 + 0.06 * (P.power ?? 0);
  const p = xform(S)(throatPt(A, F));
  return [p[0] * k, p[1] * k];
}

export function monkHands(st, P) {
  const A = ageFor(st, P), S = fullSpec(st, P), F = fr(A, S), f = xform(S);
  const b = S.broom, at = s => add(b.g, mul(dir(b.phi), s));
  const hand = (hs, Sh) => {
    const h = hs.on !== undefined && b ? at(hs.on) : hs.h;
    return ik(Sh, h, A.arm * 0.48, A.arm * 0.52, hs.e ?? add(lerp(Sh, h, 0.5), [0, A.arm * 0.3]))[1];
  };
  const n = hand(S.hN, F.SN), m = S.qiHand === 'N' ? n : lerp(n, hand(S.hF, F.SF), 0.5);
  const r = f(add(m, [A.hand * 0.9, 0]));
  return [r[0], r[1]];
}

const SMEAR = new Set(['bonk', 'strike', 'thrust', 'jump', 'parry', 'bigsweep', 'dive', 'clash']);
const ACT = {
  sweep: sweepP, startle: startleP, stance: stanceP, run: runP, block: blockP, bonk: bonkP, strike: strikeP, thrust: thrustP,
  spin: spinP, clash: clashP, jump: jumpP, leap: leapP, dive: diveP, land: landP, fall: fallP, down: c => downP(c),
  getup: getupP, parry: parryP, bigsweep: bigsweepP,
  charge: chargeP, blast: blastP, palm: palmP, beam: beamP, blasted: blastedP, tumble: tumbleP, slide: slideP,
  powerup: powerupP, brace: braceP, hurt: hurtP,
  choked: chokedP,
};
const raw = (st, A, P) => (ACT[P.act] ?? stanceP)(ctx(st, A, P));
// the act that started at t0 (the last one: an act cut in the same instant it started never showed)
const actIdx = t0 => { for (let i = ACTS_M.length - 1; i >= 0; i--) if (Math.abs(ACTS_M[i][0] - t0) < 1e-9) return i; return -1; };
// an earlier act i as it was when it ended (acts are cut at any moment): its clock stops at its end, and its u and
// motion are what was on screen then (from the pose history; plain u = 1 if that is out of reach)
function actP(P, i) {
  const [t0, t1, act, ex = {}] = ACTS_M[i], te = Math.min(P.t, t1);
  const H = poseM(te - 1e-4), seen = H.act === act && Math.abs(H.t0 - t0) < 1e-6, M = seen ? H : P;
  return { t: te, dir: P.dir, v: M.v, vf: M.vf, air: M.air, vy: M.vy, mv: M.mv, run: M.run, ph: M.ph, sheet: P.sheet, opp: M.opp ?? P.opp,
    power: P.power, act, t0, t1, ...ex, push: seen ? H.push : P.push, u: seen ? H.u : clamp((te - t0) / Math.max(1e-6, t1 - t0)) };
}
const SNAP = new Set(['fall', 'blasted', 'hurt', 'slide']);
function blendIn(P) {
  if (SNAP.has(P.act)) return 0;                     // a hit is a hit: no easing into it (the hit-stop shows the snap)
  if (P.act === 'block' && (P.hit || (P.at !== undefined && P.at - P.t0 < 0.01))) return 0.02;
  if (P.act === 'jump' && P.at === undefined) return 0.08;
  const len = P.t1 - P.t0;
  const at = P.at !== undefined ? onTwos(P.at) : undefined;
  if (at === undefined) return Math.min(0.2, 0.3 * len);           // free acts: a longer settle
  return Math.min(0.1, 0.35 * len, at > P.t0 ? Math.max(0.02, 0.4 * (at - P.t0)) : 1);
}
function spec(st, A, P, depth = 0) {
  const i = actIdx(P.t0);
  let S = raw(st, A, P);
  if (depth < 2 && i > 0) {                          // blend in from the act before, frozen as it was when cut
    const bl = blendIn(P), w = P.t - P.t0;
    if (bl > 0 && w < bl) S = blendX(spec(st, A, actP(P, i - 1), depth + 1), S, ss(0, bl, w), true);
  }
  return S;
}

// after blending: feet that can't reach pull the hip down; a grounded broom never digs into the ground; the face
// follows the form (the baby stays a baby; the storm blows)
function finish(st, A, P, S) {
  S = { ...S };
  if (S.grounded && Math.abs(S.rot) < 1e-3) {
    let hy = S.hip[1];
    for (const a of [S.ankF, S.ankB]) {
      const dx = a[0] - S.hip[0], r = A.lt * 0.985;
      if (Math.abs(dx) < r) hy = Math.max(hy, a[1] - Math.sqrt(r * r - dx * dx));
    }
    S.hip = [S.hip[0], hy];
  }
  if (S.broom && !S.broom.free && Math.abs(wrapA(S.rot)) < 0.35) {
    const b = S.broom, gl = (P.air ?? 0) - 3;              // the ground, in his frame
    let phi = b.phi;
    const sT = BROOM - b.gT;                               // grip → bristle tip
    if (b.g[1] + sT * Math.sin(phi) > gl) { const v = clamp((gl - b.g[1]) / sT, -1, 1), a = Math.asin(v); phi = Math.cos(phi) >= 0 ? a : PI - a; }
    if (b.g[1] - b.gT * Math.sin(phi) > gl && b.gT > 1) { const v = clamp(-(gl - b.g[1]) / b.gT, -1, 1), a = Math.asin(v); phi = Math.cos(phi) >= 0 ? a : PI - a; }
    if (phi !== b.phi) S.broom = { ...b, phi: b.phi + wrapA(phi - b.phi) };
  }
  if (Math.abs(wrapA(S.rot)) > 0.05 && (P.air ?? 0) < 60) {   // a turned body rests on the ground, never in it
    const F = fr(A, S), f = xform(S), gl = (P.air ?? 0) - 2;
    let over = 0;
    for (const [p, r] of [[F.hc, A.D * 0.5], [F.N, A.dz * 0.6], [F.bp(F.TL * 0.5, 0), A.dz * 0.95], [S.hip, A.dz * 0.9]]) over = Math.max(over, f(p)[1] + r - gl);
    if (over > 0 || (S.rest ?? 0) > 0) S.pos = [S.pos[0], S.pos[1] - (over > 0 ? over : over * (S.rest ?? 0))];
  }
  const pe = powerOf(st, P);
  if (pe > 0 && Math.abs(S.rot) < 1e-3 && P.act !== 'powerup') {      // stronger: taller in the chest, more upright
    S.chest = (S.chest ?? 1) * (1 + 0.05 * clamp(pe) + 0.04 * clamp(pe - 1));
    S.lean -= 0.04 * clamp(pe);
  }
  if (pe > 1.5 && P.act !== 'powerup' && P.act !== 'sweep' && P.act !== 'bigsweep') {   // level 2: calm and fierce
    if (S.eyes !== 'closed') S.eyes = 'squint';
    if (S.mouth !== 'shout') S.mouth = 'flat';
    S.brows = 'det'; S.sweat = 0;
  }
  if (st === 0) {                                          // the baby: cute whatever happens
    if (S.mouth === 'grit' || S.mouth === 'flat') S.mouth = 'happy';
    if (S.mouth === 'wavy') S.mouth = 'o';
    if (S.eyes === 'squint') S.eyes = 'dot';
  }
  if (st === 0 && P.act === 'getup' && P.u > 0.45) { S.mouth = 'pout'; S.brows = 'worry'; S.eyes = 'dot'; }
  if (st === 1 && S.mouth === 'grit') S.mouth = 'grin';
  if (st === 3) S.wind = Math.max(S.wind, 0.6);
  if (st === 5 && (P.act === 'sweep' || P.act === 'bigsweep')) { S.eyes = 'closed'; S.mouth = 'calm'; }
  return S;
}
const fullSpec = (st, P) => { const A = ageFor(st, P); return finish(st, A, P, spec(st, A, P)); };
// the body turn of a pose, applied to any point
const xform = S => (Math.abs(S.rot) < 1e-4 && Math.abs(S.pos[0] - S.piv[0]) < 1e-4 && Math.abs(S.pos[1] - S.piv[1]) < 1e-4
  ? p => p : p => add(S.pos, rot(sub(p, S.piv), S.rot)));
const broomEnds = S => {
  if (!S.broom) return null;
  const b = S.broom, d = dir(b.phi), top = sub(b.g, mul(d, b.gT)), f = xform(S);
  return [f(add(top, mul(d, HANDLE * 0.75))), f(add(add(top, mul(d, BROOM)), b.drag))];
};

// ---------------------------------------------------------------------------------------------------------------
export function monk(st, P) {
  const A = ageFor(st, P), S = fullSpec(st, P), t = P.t, R = A.D / 2;
  const pw = powerOf(st, P), p1 = clamp(pw), p2 = clamp(pw - 1), gold = p1 > 0.95;   // the golden body: build-up, then the burst
  const parts = [];
  const fill = (role, pts, o = {}) => parts.push({ role, pts, kind: 'fill', ...o });
  const flat = (role, pts, o = {}) => parts.push({ role, pts, kind: 'flat', ...o });
  const line = (role, pts, w, o = {}) => parts.push({ role, pts, kind: 'stroke', w, ...o });
  const F = fr(A, S), { bp, TL, hc } = F;
  const wind = S.wind, fly = S.fly, wv = k => Math.sin(t * 11 + k) * (6 * wind + 4 * fly + 5 * S.up);
  const XF = xform(S), inv = p => add(S.piv, rot(sub(p, S.pos), -S.rot));
  const speed = clamp(Math.abs(P.v ?? 0) / 700 + Math.abs(P.vy ?? 0) / 700 + 0.5 * fly + 0.4 * wind + 0.5 * S.up);

  // ---- the broom
  let BR = null;
  if (S.broom) {
    const b = S.broom, d = dir(b.phi), top = sub(b.g, mul(d, b.gT)), bind = add(top, mul(d, HANDLE));
    BR = { ...b, d, top, bind, at: s => add(b.g, mul(d, s)) };
  }
  const drawBroom = () => {
    if (!BR) return;
    const { d, top, bind, drag } = BR, n = prp(d), tip = add(add(bind, mul(d, BL)), drag), w0 = 9, w1 = 30;
    line('wood', [top, bind], 8, { edge: true });
    line('ink', [add(top, mul(d, 6)), add(top, mul(d, 12))], 2, { faint: true });
    const fan = [add(bind, mul(n, w0)), add(add(bind, mul(d, BL * 0.35)), mul(n, w0 + 6)), add(add(tip, mul(n, w1)), mul(d, -4)),
      add(tip, mul(n, w1 * 0.3)), add(tip, mul(d, 3)), add(tip, mul(n, -w1 * 0.4)), add(add(tip, mul(n, -w1)), mul(d, -6)),
      add(add(bind, mul(d, BL * 0.35)), mul(n, -w0 - 6)), add(bind, mul(n, -w0))];
    fill('straw', fan);
    for (let k = 0; k < 9; k++) {
      const f = (k / 8 - 0.5) * 2, a0 = add(add(bind, mul(d, 14)), mul(n, f * w0 * 0.8)), a1 = add(add(tip, mul(n, f * w1 * 0.9)), mul(d, -4 - 6 * Math.abs(f)));
      line(k % 3 ? 'ink' : 'strawD', [a0, lerp(a0, a1, 0.5), a1], k % 3 ? 1.6 : 2.6, { faint: k % 3 > 0 });
    }
    for (const s of [6, 15]) line('cord', [add(add(bind, mul(d, s)), mul(n, w0 + 2 + s * 0.2)), add(add(bind, mul(d, s)), mul(n, -w0 - 2 - s * 0.2))], 3.2);
  };
  // the whirl of a spinning broom: a pale disc and trailing arcs
  const drawWhirl = () => {
    if (!BR || S.whirl < 0.05) return;
    const c0 = BR.g, r1 = BROOM - BR.gT, r0 = BR.gT, k = S.whirl;
    flat('smear', ellipse(c0[0], c0[1], r1 * 0.98, r1 * 0.98, 30), { alpha: 0.34 * k, knock: false });
    for (const [r, a0, len, wd] of [[r1 * 0.95, 0, 3.2, 6], [r1 * 0.75, 0.3, 2.4, 4], [r0 * 0.9, PI, 2.4, 4], [r0 * 0.55, PI + 0.4, 1.6, 3]]) {
      const pts = []; for (let j = 0; j <= 16; j++) { const a = BR.phi + a0 - len * k * j / 16; pts.push(add(c0, mul(dir(a), r))); }
      line(a0 === 0 ? 'strawD' : 'ink', pts, wd, { knock: false, alpha: 0.85 * k });
    }
  };

  // ---- arms: resolve hands (gripping the broom where asked), elbows by reach (they hang down-back by default)
  const resolve = (hs, Sh) => {
    const h = hs.on !== undefined && BR ? BR.at(hs.on) : hs.h;
    let hint = hs.e;
    if (!hint) { const d = nrm(sub(h, Sh)), n = prp(d), m = lerp(Sh, h, 0.5); hint = add(m, mul(n[0] * -0.5 + n[1] > 0 ? n : mul(n, -1), A.arm * 0.3)); }
    const [e, hh] = ik(Sh, h, A.arm * 0.48, A.arm * 0.52, hint);
    return { S: Sh, e, h: hh, k: hs.k, pd: hs.pd };
  };
  const armN = resolve(S.hN, F.SN), armF = resolve(S.hF, F.SF);
  const drawSleeve = (arm, role) => {
    const { S: s0, e, h } = arm, d1 = nrm(sub(e, s0)), d2 = nrm(sub(h, e)), n1 = prp(d1), n2 = prp(d2), ne = nrm(add(n1, n2));
    const w0 = A.dz * 0.46, w1 = A.dz * 0.42, w2 = A.dz * 0.56, droop = A.dz * (st === 0 ? 0.25 : 0.55);
    const a = [add(s0, mul(n1, w0)), add(e, mul(ne, w1)), add(h, mul(n2, w2))], b = [sub(s0, mul(n1, w0)), sub(e, mul(ne, w1)), sub(h, mul(n2, w2))];
    const D = [-(fly * 16 + wind * 10) + wv(1) * 0.5, droop * (1 - 0.5 * fly - 1.6 * S.up)];
    const low = n2[1] > 0 ? a : b;
    low[2] = add(low[2], D); low[1] = add(low[1], mul(D, 0.4));
    const poly = [...a, add(h, mul(d2, -A.dz * 0.05)), ...b.reverse(), sub(s0, mul(d1, w0 * 0.9))];
    fill(role, poly);
    line('ink', [lerp(s0, e, 0.6), add(e, mul(ne, -w1 * 0.3)), lerp(e, h, 0.5)], 1.8, { faint: true });
    if (p1 > 0.02) line('gold', [a[2], add(h, mul(d2, -A.dz * 0.05)), b[0]], A.dz * 0.12, { alpha: p1, knock: false });   // golden cuff (b is reversed above: b[0] is at the wrist)
  };
  const drawHand = (arm, role = 'skin') => {
    const { e, h, k } = arm, d = nrm(sub(h, e)), n = prp(d), r = A.hand, ang = Math.atan2(d[1], d[0]);
    if (k === 'flat') { fill(role, ellipse(h[0] + r * 0.3, h[1], r * 1.35, r * 0.6, 14), { lw: 0.7 }); return; }
    const c = add(h, mul(d, r * 0.55));
    fill(role, ellipse(c[0], c[1], r * (k === 'fist' ? 1.15 : 1.05), r * (k === 'fist' ? 0.98 : 0.86), 14, ang), { lw: 0.7 });
    const up = n[1] < 0 ? n : mul(n, -1);
    if (k === 'point') { const pd = arm.pd ? nrm(arm.pd) : d; line(role, [add(c, mul(pd, r * 0.5)), add(c, mul(pd, r * 1.9))], r * 0.62, { edge: true }); }
    else if (k === 'palm') {                               // a flat palm pushed out: fingers up (drawn big to read)
      fill(role, ellipse(c[0], c[1], r * 1.3, r * 1.1, 14, ang), { lw: 0.7 });
      for (const f of [-0.4, -0.13, 0.13, 0.4]) line(role, [add(c, add(mul(up, r * 0.6), mul(d, f * r * 1.5))), add(c, add(mul(up, r * 1.9), mul(d, f * r * 1.8 + r * 0.2)))], r * 0.46, { edge: true });
      line(role, [add(c, mul(up, -r * 0.3)), add(add(c, mul(up, r * 0.3)), mul(d, -r * 1.2))], r * 0.45, { edge: true });   // the thumb
    } else if (k === 'open') {                               // spread fingers
      for (const f of [-0.7, -0.2, 0.3, 0.8]) line(role, [add(c, mul(dir(ang + f * 0.9), r * 0.7)), add(c, mul(dir(ang + f * 0.9), r * 1.55))], r * 0.36, { edge: true });
    } else fill(role, ellipse(...add(add(h, mul(d, r * 0.5)), mul(up, r * 0.75)), r * 0.42, r * 0.32, 10, ang - 0.6), { lw: 0.6 });
    if (k === 'grip' || k === 'fist') line('ink', [add(c, mul(up, -r * 0.2)), add(add(c, mul(d, r * 0.6)), mul(up, -r * 0.1))], 1.4, { faint: true });
  };

  // ---- legs: two-bone, leggings, straw sandals
  const knee = ank => ik(S.hip, ank, A.lt / 2, A.lt / 2, add(lerp(S.hip, ank, 0.5), [A.L, 0]))[0];
  const drawLeg = (ank, pitch, role) => {
    const k = knee(ank), [, a] = ik(S.hip, ank, A.lt / 2, A.lt / 2, k), L = A.L;
    fill(role, limb([S.hip, k, a], [0.14 * L + 6, 0.09 * L + 5, 0.06 * L + 4.5]), { lw: 0.8 });
    for (let j = 1; j <= 3; j++) { const p = lerp(k, a, 0.25 + j * 0.18), q = nrm(sub(a, k)), n = prp(q); line('ink', [add(p, mul(n, 0.08 * L + 4)), add(add(p, mul(n, -0.08 * L - 4)), mul(q, 6))], 1.4, { faint: true }); }
    const fl = A.fl, an = A.ank, P = (x, y) => add(a, rot([x, y], pitch));
    fill('sandal', [P(-0.32 * fl, 0.78 * an), P(0.86 * fl, 0.78 * an), P(0.9 * fl, 0.78 * an + 6), P(-0.34 * fl, 0.78 * an + 6)], { smooth: false, lw: 0.6 });
    fill('skin', [P(-0.24 * fl, -0.3 * an), P(0.12 * fl, -0.5 * an), P(0.5 * fl, 0.05 * an), P(0.76 * fl, 0.4 * an), P(0.8 * fl, 0.8 * an), P(-0.28 * fl, 0.8 * an), P(-0.32 * fl, 0.3 * an)], { lw: 0.7 });
    line('cord', [P(0.52 * fl, 0.78 * an), P(0.3 * fl, 0.05 * an), P(0.0 * fl, -0.35 * an)], 3);
    line('cord', [P(0.12 * fl, 0.78 * an), P(0.18 * fl, 0.1 * an)], 2.6);
    return k;
  };

  // ---- the robe: torso, skirt over the knees, hem flying back when he runs or the wind blows, up when he falls
  const drawRobe = (kF, kB) => {
    const dz = A.dz, be = A.belly, tn = Math.tan(slopeAt(X(t))), sole = Math.max(S.ankF[1], S.ankB[1]) + A.ank;
    const hemY = x => Math.min(-x * tn, sole) - A.hem;
    const sitting = S.hip[1] > -A.L * 0.45;
    const front = [bp(TL * 0.98, dz * 0.42), bp(TL * 0.8, dz * 0.95), bp(TL * 0.5, dz * 1.0 * be), bp(TL * 0.22, dz * 1.02 * be), bp(TL * 0.06, dz * 0.98 * be)];
    const back = [bp(TL * 0.05, -dz * 1.05), bp(TL * 0.35, -dz * 0.92), bp(TL * 0.62, -dz * (0.98 + S.stoop * 0.3)), bp(TL * 0.84, -dz * (0.9 + S.stoop * 0.5)), bp(TL * 0.99, -dz * 0.5)];
    let skirtF, skirtB, hem;
    if (sitting) {        // the skirt drapes over the raised knees
      const kn = kF, ankx = Math.max(S.ankF[0], S.ankB[0]);
      skirtF = [add(kn, [6, -A.L * 0.12]), add(kn, [A.L * 0.18, A.L * 0.1]), [ankx - A.L * 0.05, S.ankF[1] - 6]];
      hem = [[ankx - A.L * 0.25, S.ankF[1] + 4], [S.hip[0], S.hip[1] + A.L * 0.22]];
      skirtB = [[S.hip[0] - dz * 1.2, S.hip[1] + A.L * 0.2]];
    } else {
      const upF = S.up * A.L * 0.3, upB = S.up * A.L * 0.55;
      const fx = Math.max(front[4][0] + dz * 0.2, kF[0] + A.L * 0.14, S.ankF[0] + A.L * 0.02) + dz * 0.15 + S.up * 10;
      const fy = Math.min(hemY(fx), kF[1] + A.L * 0.36 + (S.ankF[1] - kF[1]) * 0.15) - upF + wv(6) * S.up;
      const bx = Math.min(back[0][0] - dz * 0.25, kB[0] - A.L * 0.14, S.ankB[0] - A.L * 0.05) - dz * 0.2 - fly * A.L * 0.5 - wind * 26 - S.up * 14;
      const by = hemY(bx) - fly * A.L * 0.28 - wind * 14 + wv(2) - upB;
      skirtF = kF[0] + A.L * 0.12 > front[4][0] ? [add(kF, [A.L * 0.13, -A.L * 0.05]), [fx, fy]] : [[fx, fy]];
      const spread = clamp((S.ankF[0] - S.ankB[0]) / A.L - 0.3) * 0.85, crotch = (kF[1] + kB[1]) / 2 + A.L * 0.22;
      const hy = (u, w) => mix(mix(fy, by, u), crotch, spread * w);
      hem = [[mix(fx, bx, 0.3), hy(0.3, 0.5) + 5 + wv(3) * 0.3], [mix(fx, bx, 0.55), hy(0.55, 1) - 2], [mix(fx, bx, 0.8), hy(0.8, 0.5) + 6 + wv(4) * 0.5]];
      skirtB = [[bx, by], [mix(back[0][0], bx, 0.55) - 6 - fly * 14, mix(back[0][1], by, 0.5)]];
      S._hem = { fx, fy, bx, by };
    }
    const poly = [...front, ...skirtF, ...hem, ...skirtB, ...back];
    fill('robe', poly);
    if (p1 > 0.02) {
      const edge = [...skirtF.slice(-1), ...hem, ...skirtB.slice(0, 1)];
      line('gold', edge, dz * (0.12 + 0.06 * p2), { alpha: p1, knock: false });
      if (p2 > 0.02) line('gold', [...poly, poly[0]], 3 + 2 * p2, { alpha: 0.85 * p2, knock: false });
    }
    if (!sitting) {
      const h = S._hem;
      fill('robe2', [bp(TL * 0.04, -dz * 0.95), [h.bx + 4, h.by - 4], [mix(h.bx, h.fx, 0.35), mix(h.by, h.fy, 0.35) - 2], lerp(kB, kF, 0.3), bp(TL * 0.0, -dz * 0.2)], { line: false, alpha: 0.75 });
      line('ink', [bp(TL * 0.02, dz * 0.4), add(kF, [-A.L * 0.02, 0]), [h.fx - dz * 0.4, h.fy - 4]], 2, { faint: true });
      line('ink', [bp(TL * 0.0, -dz * 0.1), lerp(kB, kF, 0.4), [mix(h.bx, h.fx, 0.45), mix(h.by, h.fy, 0.45) - 2]], 2, { faint: true });
      line('ink', [bp(TL * 0.02, -dz * 0.7), add(kB, [-A.L * 0.08, 0]), [h.bx + dz * 0.35, h.by - 3]], 1.8, { faint: true });
    } else {
      line('ink', [bp(TL * 0.05, dz * 0.5), add(kF, [-4, 2])], 2, { faint: true });
    }
    fill('robe2', [bp(TL * 0.7, -dz * 0.85), bp(TL * 0.45, -dz * 0.9), bp(TL * 0.3, -dz * 0.3), bp(TL * 0.62, -dz * 0.2)], { line: false, alpha: 0.5 });
    line('collar', [bp(TL * 0.99, -dz * 0.4), bp(TL * 1.0, dz * 0.25), bp(TL * 0.84, dz * 0.72), bp(TL * 0.55, dz * 0.92 * be), bp(TL * 0.26, dz * 0.96 * be)], dz * 0.26, { edge: true });
    if (p1 > 0.02) line('gold', [bp(TL * 0.99, -dz * 0.4), bp(TL * 1.0, dz * 0.25), bp(TL * 0.84, dz * 0.72), bp(TL * 0.55, dz * 0.92 * be), bp(TL * 0.26, dz * 0.96 * be)], dz * 0.1, { alpha: p1, knock: false });
    fill('sash', [bp(TL * 0.24, -dz * 1.0), bp(TL * 0.25, dz * 1.02 * be), bp(TL * 0.1, dz * 1.02 * be), bp(TL * 0.09, -dz * 1.04)], { smooth: false, lw: 0.8 });
    const kn = bp(TL * 0.17, dz * 0.92 * be);
    fill('sash', ellipse(kn[0], kn[1], dz * 0.2, dz * 0.17, 10), { lw: 0.7 });
    for (const [j, L] of st === 3 ? [] : [[0, 1], [1, 0.8]]) {
      const tl = A.L * 0.42 * L * (1 - 0.45 * wind), sway = -(fly * 0.9 + wind * 0.7) * tl + wv(5 + j) * 0.6 + (j ? -6 : 4);
      line('sash', [kn, add(kn, [sway * 0.4 - 2, tl * 0.5 * (1 - 1.6 * S.up)]), add(kn, [sway, tl * (1 - 0.35 * fly) * (1 - 1.8 * S.up)])], dz * 0.13, { edge: true });
    }
  };

  // ---- the head and face
  const W = (x, y) => add(hc, rot([x * R, y * R], S.tilt));
  const bandY = st === 0 ? -0.5 : st === 1 ? -0.52 : st === 3 ? -0.36 : st === 5 ? -0.5 : -0.52;
  // the blue headband's two tails, streaming back from the knot with his speed (gravity and wind in the world)
  const drawTails = () => {
    const kn = W(-0.95, bandY), sv = P.v ?? 0, vy = P.vy ?? 0;
    const wdir = nrm([-(0.25 + 1.4 * clamp(Math.abs(sv) / 700 + 0.6 * wind + 0.6 * fly)) * (sv < -60 ? -1 : 1), 0.9 + clamp(vy / 500, -2.2, 2) - 0.3 * wind - 1.6 * (S.aura ?? 0) - 2.4 * p1 - 1.2 * p2]);
    const d0 = rot(wdir, -S.rot), n0 = prp(d0);
    for (const [j, Lk, role] of [[1, 1.15, gold ? 'gold2' : 'band2'], [0, 1.45, gold ? 'gold' : 'band']]) {
      const Lt = R * Lk * (0.9 + 0.4 * speed + 0.35 * p1 + 0.3 * p2) * (st <= 1 ? 0.85 : 1), pts = [], ws = [];
      const amp = R * (0.05 + 0.2 * speed + 0.12 * p1), om = 10 + 14 * speed + 10 * p1;
      for (let i = 0; i <= 7; i++) {
        const s = i / 7, wave = Math.sin(t * om - s * 5 + j * 1.7) * amp * s;
        pts.push(add(add(kn, mul(d0, s * Lt)), mul(n0, wave + (j ? -1 : 1) * R * 0.12 * s)));
        ws.push(Math.max(2.6, R * (0.1 - 0.035 * s)));
      }
      fill(role, limb(pts, ws, 3), { lw: 0.6, tail: true });
    }
  };
  const drawBand = () => {
    const hb = Math.max(0.1, 5.5 / R), top = [], bot = [];
    for (let i = 0; i <= 10; i++) {
      const x = -1 + 2 * i / 10, bow = 0.06 * (1 - x * x);
      const yt = bandY - hb + bow, yb = bandY + hb + bow, ext = y => Math.sqrt(Math.max(0, 1 - (y / 1.03) ** 2)) + 0.04;
      top.push([x * ext(yt), yt]); bot.push([x * ext(yb), yb]);
    }
    fill(gold ? 'gold' : 'band', [...top, ...bot.reverse()].map(p => W(...p)), { lw: 0.8 });
    line(gold ? 'gold2' : 'band2', bot.slice(2, 9).map(([x, y]) => W(x * 0.96, y - 0.03)), Math.max(1.6, R * 0.035), { faint: true });
    const kn = W(-0.95, bandY);
    fill(gold ? 'gold2' : 'band2', ellipse(kn[0], kn[1], R * 0.13, R * 0.11, 10, S.tilt), { lw: 0.6 });
    if (p2 > 0.95) flat('glow', ellipse(...W(S.fx - 0.05, bandY - 0.24), R * 0.09, R * 0.09, 10), { knock: false });   // the golden mark (level 2)
  };
  const drawHead = () => {
    const fcx = S.fx;
    const ear = W(fcx - 0.88, 0.1);
    const head = Array.from({ length: 36 }, (_, i) => {
      const a = i / 36 * Math.PI * 2, j = a - 0.95, jaw = A.cheek * Math.exp(-(((j > Math.PI ? j - 2 * Math.PI : j) / 0.6) ** 2));
      return W(Math.cos(a) * (1 + jaw * 1.3), Math.sin(a) * 1.03 * (1 + jaw));
    });
    if (st >= 2) fill('skin', limb([F.N, lerp(F.N, hc, 0.6)], [A.D * 0.13, A.D * 0.12]), { lw: 0.7 });
    drawTails();
    fill('skin', head);
    fill('skin2', head.slice(14, 26).concat([W(-0.55, 0.3), W(-0.6, -0.2)]), { line: false, alpha: 0.35 });
    fill('skin', ellipse(...ear, R * (st === 0 ? 0.1 : 0.14), R * (st === 0 ? 0.15 : 0.21), 12, S.tilt), { lw: 0.7 });
    if (st > 0) line('ink', [W(fcx - 0.86, 0.0), W(fcx - 0.92, 0.1), W(fcx - 0.85, 0.2)], 1.6, { faint: true });
    if (st <= 1) flat('white', ellipse(...W(-0.3, -0.7), R * 0.2, R * 0.09, 10, S.tilt - 0.5), { alpha: 0.55 });   // a shine on the round head
    // three 戒疤 on the crown (not on the baby)
    if (st > 0) for (const [x, y] of [[-0.12, -0.84], [0.12, -0.84], [0.34, -0.74]]) flat('scar', ellipse(...W(x + (fcx - 0.36) * 0.6, y), Math.max(3.6, R * 0.058), Math.max(3, R * 0.05), 8, S.tilt));
    drawBand();
    const ey = st === 0 ? 0.17 : st === 1 ? 0.12 : st === 2 ? 0.05 : 0, eN = [fcx - 0.22, -0.02 + ey], eF = [fcx + 0.3, -0.04 + ey], eyeR = R * (st === 0 ? 0.165 : st === 1 ? 0.13 : st === 2 ? 0.1 : 0.08);
    const bl = st === 1 ? 0.75 : st <= 2 ? 0.6 : st === 5 ? 0.35 : 0;
    if (st === 0) { flat('blush', ellipse(...W(fcx - 0.5, 0.45), R * 0.2, R * 0.13, 14, S.tilt), { alpha: 0.8 }); flat('blush', ellipse(...W(fcx + 0.58, 0.41), R * 0.12, R * 0.1, 12, S.tilt), { alpha: 0.65 }); }
    else if (bl) { flat('blush', ellipse(...W(fcx - 0.4, 0.3), R * 0.16, R * 0.1, 12, S.tilt), { alpha: bl }); flat('blush', ellipse(...W(fcx + 0.5, 0.26), R * 0.09, R * 0.08, 10, S.tilt), { alpha: bl * 0.8 }); }
    const lk = S.look;
    const eye = ([x, y], sx) => {
      const c = W(x, y), r = eyeR;
      if (S.eyes === 'dot') { const cc = add(c, mul(lk, r * 0.3)); flat('ink', ellipse(...cc, r * 0.85 * sx, r * 1.1, 14, S.tilt)); if (st <= 2) flat('white', ellipse(...add(cc, [-r * 0.22, -r * 0.4]), r * (st <= 1 ? 0.36 : 0.28), r * (st <= 1 ? 0.36 : 0.28), 8)); if (st <= 1) flat('white', ellipse(...add(cc, [r * 0.28, r * 0.38]), r * 0.16, r * 0.16, 6)); }
      else if (S.eyes === 'round') { fill('white', ellipse(...c, r * 1.35 * sx, r * 1.6, 14, S.tilt), { lw: 0.5 }); flat('ink', ellipse(...add(c, mul(lk, r * 0.6)), r * 0.75 * sx, r * 0.9, 12)); flat('white', ellipse(...add(add(c, mul(lk, r * 0.6)), [-r * 0.25, -r * 0.35]), r * 0.25, r * 0.25, 6)); }
      else if (S.eyes === 'arc') line('ink', [W(x - 0.1 * sx, y + 0.04), W(x, y - 0.06), W(x + 0.1 * sx, y + 0.04)], 3.2);
      else if (S.eyes === 'closed') line('ink', [W(x - 0.1 * sx, y - 0.01), W(x, y + 0.05), W(x + 0.1 * sx, y - 0.01)], 2.8);
      else if (S.eyes === 'squint') { line('ink', [W(x - 0.11 * sx, y - 0.02), W(x + 0.1 * sx, y + 0.01)], 3); flat('ink', ellipse(...W(x + 0.01, y + 0.04), r * 0.55 * sx, r * 0.5, 8)); }
      else if (S.eyes === 'squeeze') { const s = sx < 1 ? -1 : 1; line('ink', [W(x - 0.09 * s, y - 0.07), W(x + 0.08 * s, y), W(x - 0.09 * s, y + 0.07)], 3); }
      else if (S.eyes === 'spiral') { const p = []; for (let i = 0; i <= 18; i++) { const a = i * 0.75 + t * 9, rr = 0.012 + i * 0.0068; p.push(W(x + Math.cos(a) * rr * sx, y + Math.sin(a) * rr)); } line('ink', p, 2.2); }
    };
    eye(eN, 1); eye(eF, 0.75);
    if (p1 > 0.02) for (const [[x, y], sx] of [[eN, 1], [eF, 0.75]]) {          // the eyes glow
      const cc = W(x, y);
      flat('glow', ellipse(...cc, eyeR * (1.9 + 0.8 * p2) * sx, eyeR * (1.4 + 0.5 * p2), 14, S.tilt), { alpha: 0.6 * p1, knock: false });
      flat('gold', ellipse(...cc, eyeR * 0.75 * sx, eyeR * 0.6, 10, S.tilt), { alpha: 0.85 * p1, knock: false });
    }
    const br = st === 5 ? null : st === 4 ? 'beardDark' : 'ink';
    if (br && S.brows !== 'none') {
      const bw = st <= 1 ? 2.6 : 3.2, by = S.brows === 'up' ? -0.33 : -0.24;
      for (const [[x, y], sx, s] of [[eN, 1, 1], [eF, 0.75, -1]]) {
        let a = [x - 0.12 * sx, y + by], b = [x + 0.12 * sx, y + by];
        if (S.brows === 'det') { a[1] += s > 0 ? -0.04 : 0.05; b[1] += s > 0 ? 0.06 : -0.04; }
        if (S.brows === 'worry') { a[1] += s > 0 ? 0.05 : -0.05; b[1] += s > 0 ? -0.05 : 0.05; }
        if (S.brows === 'up') { a[1] += 0.02; b[1] += 0.02; }
        line(br, [W(...a), W((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.03), W(...b)], bw + (st >= 3 ? 1.2 : 0));
      }
    }
    if (st > 0) line('ink', [W(fcx + 0.12, 0.08), W(fcx + 0.2, 0.2), W(fcx + 0.1, 0.25)], st === 0 ? 2 : 2.4);
    if (st === 4) fill('beardDark', [W(fcx - 0.62, 0.22), W(fcx - 0.38, 0.62), W(fcx - 0.05, 0.82), W(fcx + 0.3, 0.75), W(fcx + 0.5, 0.5), W(fcx + 0.32, 0.5), W(fcx + 0.05, 0.56), W(fcx - 0.3, 0.45), W(fcx - 0.5, 0.18)], { line: false, alpha: 0.55 });
    if (st === 5) {
      const sw = wv(7) * 0.4 - fly * 20;
      fill('beard', [W(fcx - 0.72, 0.2), W(fcx - 0.62, 0.55), W(fcx - 0.35, 0.95), add(W(fcx - 0.18, 1.6), [sw * 0.6, 0]), add(W(fcx + 0.02, 2.3), [sw, 0]),
        add(W(fcx + 0.2, 1.65), [sw * 0.6, 0]), W(fcx + 0.5, 1.0), W(fcx + 0.66, 0.5), W(fcx + 0.42, 0.66), W(fcx + 0.05, 0.7), W(fcx - 0.3, 0.58), W(fcx - 0.56, 0.24)]);
      for (const k of [-0.25, 0, 0.22]) line('ink', [W(fcx + k, 0.78), add(W(fcx + k * 0.6, 1.4), [sw * 0.4, 0]), add(W(fcx + k * 0.3, 1.9), [sw * 0.8, 0])], 1.4, { faint: true });
      fill('beard', [W(fcx - 0.22, 0.4), W(fcx + 0.12, 0.3), W(fcx + 0.46, 0.4), W(fcx + 0.6, 0.66), W(fcx + 0.34, 0.5), W(fcx + 0.08, 0.46), W(fcx - 0.22, 0.62), W(fcx - 0.36, 0.5)], { lw: 0.7, edgeRole: 'ink' });
    }
    const m = [fcx + 0.03, st === 0 ? 0.56 : st === 1 ? 0.52 : st === 5 ? 0.56 : 0.45], M = (x, y) => W(m[0] + x, m[1] + y);
    const mo = S.mouth;
    if (mo === 'happy') { fill('mouth', [M(-0.17, -0.03), M(-0.06, -0.01), M(0.06, -0.01), M(0.17, -0.04), M(0.12, 0.09), M(0, 0.15), M(-0.12, 0.1)], { lw: 0.6 }); flat('tongue', ellipse(...M(0, 0.1), R * 0.065, R * 0.035, 8, S.tilt)); }
    else if (mo === 'smile') line('ink', [M(-0.13, -0.02), M(0, 0.06), M(0.12, -0.03)], 2.6);
    else if (mo === 'calm') line('ink', [M(-0.08, 0), M(0.01, 0.035), M(0.09, -0.01)], 2.4);
    else if (mo === 'flat') line('ink', [M(-0.1, 0.01), M(0.1, -0.01)], 2.6);
    else if (mo === 'pout') { line('ink', [M(-0.1, 0.05), M(0, -0.01), M(0.1, 0.05)], 2.8); fill('blush', ellipse(...M(-0.2, -0.04), R * 0.1, R * 0.08, 10, S.tilt), { alpha: 0.6, line: false }); }
    else if (mo === 'grit') { fill('white', [M(-0.13, -0.03), M(0.13, -0.04), M(0.12, 0.05), M(-0.12, 0.06)], { lw: 0.6, smooth: false }); line('ink', [M(-0.11, 0.01), M(0.11, 0.0)], 1.4); }
    else if (mo === 'wavy') line('ink', [M(-0.13, 0.01), M(-0.06, -0.03), M(0, 0.02), M(0.06, -0.03), M(0.13, 0.01)], 2.2);
    else if (mo === 'o') fill('mouth', ellipse(...M(0, 0.02), R * 0.05, R * 0.06, 10, S.tilt), { lw: 0.5 });
    else if (mo === 'O') { fill('mouth', ellipse(...M(0, 0.04), R * 0.09, R * 0.12, 14, S.tilt), { lw: 0.6 }); flat('tongue', ellipse(...M(0, 0.11), R * 0.05, R * 0.03, 8, S.tilt)); }
    else if (mo === 'pant') { fill('mouth', ellipse(...M(0, 0.03), R * 0.07, R * 0.08, 10, S.tilt), { lw: 0.6 }); }
    else if (mo === 'grin' || mo === 'shout') {
      const o = mo === 'shout' ? 0.22 : 0.15;
      fill('mouth', [M(-0.16, -0.03), M(0.16, -0.04), M(0.12, o * 0.6), M(0, o), M(-0.12, o * 0.6)], { lw: 0.6 });
      flat('tongue', ellipse(...M(0, o * 0.7), R * 0.07, R * 0.04, 8, S.tilt));
    }
    if (st === 5) {
      const sw = wv(8) * 0.3 - fly * 10;
      const brow = (pts, w0) => fill('beard', limb(pts.map(([x, y], i) => add(W(x, y), [sw * i / 3, 0])), [w0, w0 * 0.9, w0 * 0.6, w0 * 0.15], 3), { lw: 0.4, edgeRole: 'ink' });
      brow([[eN[0] + 0.14, eN[1] - 0.2], [eN[0] - 0.12, eN[1] - 0.2], [eN[0] - 0.3, eN[1] + 0.15], [eN[0] - 0.34, eN[1] + 0.78]], R * 0.11);
      brow([[eF[0] - 0.1, eF[1] - 0.21], [eF[0] + 0.16, eF[1] - 0.2], [eF[0] + 0.36, eF[1] + 0.15], [eF[0] + 0.44, eF[1] + 0.75]], R * 0.09);
      line('ink', [W(-0.3, -0.62), W(-0.05, -0.66), W(0.2, -0.62)], 1.4, { faint: true });
    }
    if (S.sweat > 0.05) fill('sweat', [W(-0.58, -0.3), W(-0.5, -0.1), W(-0.55, 0.0), W(-0.64, -0.08)], { lw: 0.5, alpha: S.sweat });
  };

  // ---- the straw hat (storm), the hat on his back (dawn)
  const drawHat = () => {
    const ht = -0.5 + S.tilt * 0.5 + 0.04 * Math.sin(t * 13);
    const H = (x, y) => add(add(hc, [-0.32 * R, -0.12 * R]), rot([x * R, y * R], ht));
    const hat = [H(-1.65, -0.38), H(-0.6, -0.85), H(0.05, -1.45), H(0.7, -0.85), H(1.75, -0.4), H(0.1, -0.5)];
    fill('hat', hat, { smooth: false });
    for (let k = -3; k <= 3; k++) line('ink', [H(0.05, -1.4), H(0.05 + k * 0.5, -0.47 - Math.abs(k) * 0.02)], 1.4, { faint: true });
    line('strawD', [H(-1.6, -0.36), H(0.1, -0.52), H(1.7, -0.4)], 3);
    line('cord', [H(-0.4, -0.5), W(S.fx - 0.4, 0.75), W(S.fx + 0.1, 0.85)], 2);
  };
  const drawCape = () => {
    const dz = A.dz, f = k => wv(k) * 0.8 - fly * 22, g = k => -S.up * 30 * (k / 5);
    const cape = [bp(TL * 1.02, dz * 0.45), bp(TL * 0.96, dz * 1.15), bp(TL * 0.55, dz * 1.35), add(bp(TL * 0.15, dz * 1.2), [f(1), g(1)]),
      add(bp(TL * 0.02, dz * 0.4), [f(2), 4 + g(2)]), add(bp(TL * 0.08, -dz * 0.5), [f(3) - 10, 6 + g(3)]), add(bp(TL * -0.04, -dz * 1.5), [f(4) - 30, g(5)]),
      add(bp(TL * 0.45, -dz * 1.7), [f(5) - 16, g(2)]), bp(TL * 0.9, -dz * 1.25), bp(TL * 1.05, -dz * 0.3)];
    fill('cape', cape);
    for (let k = 0; k < 11; k++) {
      const u = k / 10, a = bp(TL * (0.95 - 0.05 * Math.abs(u - 0.5)), dz * (1.1 - 2.3 * u)), b = add(bp(TL * (0.08 - 0.08 * Math.sin(u * 3)), dz * (1.2 - 2.7 * u)), [f(k) - 14 * u, g(3 + 2 * u)]);
      line(k % 2 ? 'ink' : 'strawD', [a, lerp(a, b, 0.5), b], k % 2 ? 1.5 : 2.4, { faint: k % 2 > 0 });
    }
    line('strawD', [bp(TL * 0.62, dz * 1.3), bp(TL * 0.6, -dz * 1.5)], 3);
  };

  // ---- the prayer beads (red), hanging round the neck onto the chest
  const drawBeads = () => {
    const dz = A.dz, a = bp(TL * 0.98, -dz * 0.15), c = bp(TL * 0.55, dz * 1.05 * A.belly), b = bp(TL * 0.92, dz * 0.75);
    const n = 11, r = Math.max(4.5, A.D * 0.045);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), p = add(add(mul(a, (1 - u) * (1 - u)), mul(c, 2 * u * (1 - u))), mul(b, u * u));
      fill('bead', ellipse(p[0], p[1] + 4 * Math.sin(u * Math.PI), r, r, 10), { lw: 0.45 });
    }
    const lo = add(mul(a, 0.25), add(mul(c, 0.5), mul(b, 0.25)));
    fill('bead', ellipse(lo[0], lo[1] + 8, r * 1.3, r * 1.3, 10), { lw: 0.45 });
    line('bead', [add(lo, [0, 12]), add(lo, [-2 - fly * 6, 24])], 3);
  };

  // ---- the smear behind a fast broom: where the bristles were over the last few frames
  const drawSmear = () => {
    if (P._probe || !BR || !SMEAR.has(P.act) || P.at === undefined || t - P.at < -0.15 || t - P.at > (P.act === 'bigsweep' ? 0.3 : 0.16)) return;
    const n = 5, dt = 1 / 75, ends = [broomEnds(S)];
    for (let k = 1; k <= n; k++) { const Pk = { ...poseM(t - k * dt), _probe: true }; ends.push(broomEnds(fullSpec(st, Pk))); }
    if (ends.some(e => !e)) return;
    let trav = 0; for (let k = 0; k < n; k++) trav += hyp(sub(ends[k][1], ends[k + 1][1]));
    const k = clamp((trav - 70) / 160);
    if (k <= 0) return;
    const loc = ends.map(([m, tp]) => [inv(m), inv(tp)]);
    flat('smear', [...loc.map(e => e[1]), ...loc.slice().reverse().map(e => e[0])], { alpha: 0.42 * k, knock: false });
    for (const f of [1, 0.82, 0.64]) line('ink', loc.map(([m, tp]) => lerp(m, tp, f)), 2.2, { faint: true, knock: false, alpha: 0.7 * k });
  };

  // ======================== assemble, back to front ========================
  if (st === 4) {   // the straw hat hangs on his back
    const c = bp(TL * 0.66, -A.dz * 1.12), hr = S.lean - 1.35;
    fill('hat', ellipse(c[0], c[1], 50, 17, 22, hr));
    fill('strawD', ellipse(...add(c, rot([0, -8], hr)), 12, 8, 10, hr), { lw: 0.5 });
    for (let k = -2; k <= 2; k++) line('ink', [add(c, rot([k * 18, -6], hr)), add(c, rot([k * 22, 12], hr))], 1.3, { faint: true });
    line('cord', [add(c, rot([-30, 8], hr)), bp(TL * 0.97, A.dz * 0.3)], 2);
  }
  drawSmear();
  if (BR && BR.layer === 'back') drawBroom();
  if (!S.farFront) { drawSleeve(armF, 'robeFar'); drawHand(armF, 'skin2'); }
  const kB = drawLeg(S.ankB, S.pitchB, 'leggingFar');
  const kF = drawLeg(S.ankF, S.pitchF, 'legging');
  drawRobe(kF, kB);
  if (st === 3) drawCape();
  drawBeads();
  if (BR && BR.layer === 'mid') { drawWhirl(); drawBroom(); }
  if (S.farFront) { drawSleeve(armF, 'robeFar'); drawHand(armF, 'skin'); }
  drawSleeve(armN, 'robe');
  if (BR && BR.layer === 'front') { drawWhirl(); drawBroom(); }
  const over = BR && BR.layer === 'over';
  if (!over) drawHand(armN, 'skin');
  drawHead();
  if (st === 3) drawHat();
  if (over) { drawBroom(); if (S.farFront) drawHand(armF, 'skin'); drawHand(armN, 'skin'); }   // a bar held across in front of the face
  // the whole body turn (falls, lying, flips)
  const gl = (P.air ?? 0) - 3;
  for (const p of parts) { p.pts = p.pts.map(XF); if (p.tail) p.pts = p.pts.map(([x, y]) => [x, Math.min(y, gl)]); }
  // dazed stars, circling over the head wherever it is
  if (S.stars > 0.02) {
    const h2 = XF(hc), up = nrm(sub(h2, XF(F.N)));
    for (let k = 0; k < 4; k++) {
      const a = t * 5 + k * Math.PI / 2, c = add(add(h2, mul(up, R * 1.1)), [Math.cos(a) * R * 1.1, Math.sin(a) * R * 0.3]), s = Math.max(14, R * 0.3) * S.stars * (0.7 + 0.3 * Math.sin(a));
      fill('star', Array.from({ length: 10 }, (_, i) => add(c, mul(dir(i * Math.PI / 5 - Math.PI / 2), i % 2 ? s * 0.45 : s))), { smooth: false, lw: 0.6 });
    }
  }
  return parts;
}
export const _debug = { fullSpec, xform, broomEnds, fr, AGE };
