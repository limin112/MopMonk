// The red shadow's rig (owned by the foe work): one small skeleton (hip, a straight ninja spine, two-bone legs and
// arms, a masked head), posed per act from the LIVE act list (world.js ACTS_R: the game appends acts as the fight goes,
// held acts are open, t1 = t0 + 1e5, and are read off t − t0, P.air, P.vy; nothing looks ahead) and dressed per sheet as a list of
// parts (polygons and lines with a colour role) in his own coordinates: feet at 0,0, facing right, y up negative.
// Identity in every form: the long red scarf (a ribbon that trails along the path his neck really took), a mask with
// glowing slit eyes, a hooked blade (kama). Forms: 0 fox-mask kid · 1 origami · 2 oni ronin · 3 crow-tengu (wings)
// · 4 koi · 5 red shadow (flame aura and the leaf dissolve live in foe-fx.js).
import { ellipse } from './tex.js';
import { ACTS_R, HITS, poseR, poseM, XR, YR, redScale } from './world.js';
import { throatOf } from './monk.js';

export const MEDIUMS = ['crayon', 'pencil', 'woodcut', 'charcoal', 'water', 'chalk'];

// per form: H feet to head top, D head height, L hip height, dz half body depth, arm length, hand radius,
// hl handle length, lb blade length, sw/sl scarf width/length
const BUILD = [
  { H: 300, D: 140, L: 80, dz: 38, arm: 80, hand: 11, hl: 54, lb: 52, sw: 7, sl: 200, chibi: 1 },
  { H: 342, D: 90, L: 140, dz: 33, arm: 120, hand: 10, hl: 74, lb: 66, sw: 7.5, sl: 250 },
  { H: 352, D: 86, L: 138, dz: 42, arm: 126, hand: 12, hl: 80, lb: 74, sw: 8.5, sl: 270 },
  { H: 348, D: 90, L: 138, dz: 37, arm: 124, hand: 11, hl: 76, lb: 72, sw: 8, sl: 260 },
  { H: 344, D: 88, L: 140, dz: 35, arm: 122, hand: 11, hl: 74, lb: 70, sw: 8, sl: 290 },
  { H: 360, D: 88, L: 148, dz: 38, arm: 130, hand: 12, hl: 84, lb: 84, sw: 9, sl: 300 },
];
for (const A of BUILD) { A.ank = 0.06 * A.L + 6; A.TL = A.H - A.L - 0.92 * A.D; A.lt = (A.L - A.ank) * 1.04; A.fl = 0.2 * A.L + 16; }

// ---- small vector kit ----------------------------------------------------------------------------------------
const PI = Math.PI, TAU = PI * 2;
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
const ang = a => Math.atan2(a[1], a[0]);
const rot = (p, th) => [p[0] * Math.cos(th) - p[1] * Math.sin(th), p[0] * Math.sin(th) + p[1] * Math.cos(th)];
const hsh = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wrapA = a => a - TAU * Math.round(a / TAU);
const eOut = u => 1 - (1 - clamp(u)) ** 2;
const eIn = u => clamp(u) ** 2;
export { clamp, ss, mix, add, sub, mul, lerp, hyp, nrm, prp, dir, rot, hsh };

// blend two pose specs: numbers and points mix (angles the short way round), anything else flips half way
const ANG = new Set(['spin', 'ang', 'a']);
function blend(a, b, u, key) {
  if (u <= 0) return a;
  if (u >= 1) return b;
  if (typeof a === 'number' && typeof b === 'number') return ANG.has(key) ? a + wrapA(b - a) * u : mix(a, b, u);
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((x, i) => blend(x, b[i], u));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = k in a && k in b ? blend(a[k], b[k], u, k) : (u < 0.5 ? a[k] : b[k]);
    return o;
  }
  return u < 0.5 ? a : b;
}

// the body's frame: hip, a straight spine leaning by `lean` (+ = forward), neck, head centre, shoulders
function frame(A, hip, lean) {
  const TL = A.TL, u1 = [Math.sin(lean), -Math.cos(lean)], n1 = [Math.cos(lean), Math.sin(lean)];
  const bp = (s, f) => add(add(hip, mul(u1, s)), mul(n1, f));
  const N = bp(TL, 0), ah = lean * 0.6;
  const hc = add(N, mul([Math.sin(ah), -Math.cos(ah)], A.D * 0.42));
  return { TL, bp, N, hc, SN: bp(TL * 0.84, -A.dz * 0.2), SF: bp(TL * 0.84, A.dz * 0.1) };
}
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
  const capPts = (c, d, w) => Array.from({ length: cap - 1 }, (_, k) => { const a = PI * (k + 1) / cap; return add(c, add(mul(prp(d), Math.cos(a) * w), mul(d, Math.sin(a) * w))); });
  return [...Ls, ...capPts(pts[n - 1], dI(n - 1), ws[n - 1]), ...Rs.reverse(), ...capPts(pts[0], mul(dI(0), -1), ws[0])];
}
// a crescent (a swing's smear): outer edge at r1, inner edge bowing in to r0, thin at both ends
function crescent(c, r0, r1, a0, a1, flat = 1, n = 14) {
  const o = [], i = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, a = mix(a0, a1, u), th = Math.pow(Math.sin(PI * mix(0.08, 1, u)), 0.8) * (0.35 + 0.65 * u);
    const r = mix(r1, r0, th);
    o.push(add(c, [Math.cos(a) * r1, Math.sin(a) * r1 * flat]));
    i.push(add(c, [Math.cos(a) * r, Math.sin(a) * r * flat]));
  }
  return [...o, ...i.reverse()];
}
const bump = (w, a, b, c) => clamp((w - a) / Math.max(1e-4, b - a)) * (1 - ss(b, c, w));
// contacts: the game pushes [t, kind, strength, who] into the live HITS at the moment of contact (no lookahead: before
// the contact there is nothing to find, so every use below only changes the pose after it)
const BLOCKED = new Set(['clang', 'block', 'blocked', 'guard', 'parry', 'parried']);
const hitKind = (at, tol = 0.035) => {
  if (!(at > -1e8) || !HITS) return null;
  let k = null, bd = tol;
  for (const h of HITS) { if (!h || h[1] === 'bolt' || h[1] === 'land') continue; const d = Math.abs(h[0] - at); if (d < bd) { bd = d; k = h[1]; } }
  return k;
};
const isBlocked = k => k != null && BLOCKED.has(k);
// the latest contact in [a, b] (a blow landing on his guard while he holds block)
const lastHit = (a, b) => { let r = null; if (HITS) for (const h of HITS) if (h && h[1] !== 'bolt' && h[1] !== 'land' && h[0] >= a && h[0] <= b + 1e-6 && (r === null || h[0] > r)) r = h[0]; return r; };
const isOpen = P => P.t1 - P.t0 > 1e3;                        // held by the game until it ends it (t1 = t0 + 1e5)
const GRAV = 2600;                                            // the game's gravity (px/s²), to see the landing coming
const timeToLand = P => { const a = Math.max(0, P.air ?? 0), v = P.vy ?? 0; return a <= 0.5 && v <= 0 ? 0 : (v + Math.sqrt(v * v + 2 * GRAV * a)) / GRAV; };
// the crow's wings (form 3 only): out while he is off the ground (jump, flip, dive kick, anything in the air), folded
// away on the ground and when he is knocked out of the air
const NO_WINGS = new Set(['blasted', 'tumble', 'blown', 'down', 'hurt', 'slide', 'getup']);
const FILM_AIR = new Set(['takeoff', 'hover', 'dive', 'rise']);
export function wingGrow(P) {
  if (FILM_AIR.has(P.act)) return 1;
  if (NO_WINGS.has(P.act)) return 0;
  return ss(10, 70, P.air ?? 0);
}

// ---------------------------------------------------------------------------------------------------------------
// pose specs
function gait(A, P, o = {}) {
  const L = A.L, mv = P.mv ?? 0, run = P.run ?? 0, sg = (P.vf ?? 0) < -10 ? -1 : 1, ph = (P.ph ?? 0) * sg;
  const str = L * (o.stride ?? (0.3 + 0.36 * run)) * mv, lift = L * (o.lift ?? (0.12 + 0.42 * run)) * mv;
  const spread = (o.spread ?? (A.chibi ? 0.5 : 0.4)) * (1 - Math.min(1, mv * 1.3));
  const foot = (phi, base) => {
    const s = Math.sin(phi), c = Math.cos(phi), sw = Math.max(0, c), x = base * L + str * s + run * L * 0.14;
    return { a: [x, -A.ank - lift * Math.pow(sw, 1.3) * (s < 0.2 ? 1 : 0.7)], p: sw * mv * (s < 0 ? 0.5 + run * 0.5 : -0.2), x, sw };
  };
  const F = foot(ph, spread), B = foot(ph + PI, -spread * 0.95);
  let hy = -L * (o.crouch ?? 0.86);
  for (const f of [F, B]) if (f.sw < 0.3 + 0.7 * (1 - run)) hy = Math.max(hy, f.a[1] - Math.sqrt(Math.max(0, (A.lt * 0.97) ** 2 - f.x * f.x)));
  hy -= run * L * 0.07 * Math.abs(Math.cos(ph));
  return { hip: [0, hy], ankF: F.a, ankB: B.a, pitchF: F.p, pitchB: B.p, ph };
}

function base(A, P, crouch = 0.84) {
  const g = gait(A, P, { crouch });
  return {
    hip: add(g.hip, [0, 2.5 * Math.sin(P.t * 6.5) * (1 - (P.mv ?? 0))]), lean: 0.16 + 0.3 * (P.run ?? 0), ankF: g.ankF, ankB: g.ankB, pitchF: g.pitchF, pitchB: g.pitchB,
    tilt: 0.04, eyes: 'slit', glow: 1, spin: 0, pv: [0, -A.TL * 0.3], off: [0, 0], snap: 0,
    hN: null, hF: null, blade: { ang: -1.15, hook: 1, on: 1, back: 0 }, farFront: 0, smear: null, stars: 0, dis: 0,
    wing: { a: -2.6, fold: 1 }, bob: 0,
  };
}
// the fighting guard: blade forward at chest height, the other hand open in front of the face
function guard(S, A, P) {
  const F = frame(A, S.hip, S.lean), a = A.arm, b = 0.04 * Math.sin(P.t * 5);
  S.hN = { h: add(F.SN, [a * 0.6, a * (0.3 + b)]), e: add(F.SN, [a * 0.05, a * 0.6]), k: 'grip' };
  S.hF = { h: add(F.SF, [a * 0.82, -a * 0.04]), e: add(F.SF, [a * 0.3, a * 0.5]), k: 'open' };
  S.blade = { ang: -1.15 + b, hook: 1, on: 1, back: 0 };
  return S;
}
const stanceS = (A, P, c) => guard(base(A, P, c), A, P);
const legsAir = (S, A, tuck = 0.5, k = 1) => {           // knees drawn up in the air
  const L = A.L, hip = [0, -L * 0.95];
  const a = { ...S, hip, ankF: [L * (0.28 + 0.1 * tuck), -L * (0.12 + 0.4 * tuck)], ankB: [-L * 0.22, -L * (0.06 + 0.2 * tuck)], pitchF: 0.5, pitchB: 0.7 };
  return blend(S, a, k);
};

// a hand on a circle round the shoulder (the swing), the handle radial
const onCircle = (Sh, a, r) => add(Sh, mul(dir(a), r));
// v5: a point given in world px relative to his feet (x towards the other one), in his own frame: main.js draws him
// redScale(t) times bigger (the giant demon is 2.6x), so targets taken from P.opp are divided by it
const wl = (P, x, y) => { const k = redScale(P.t); return [x / k, y / k]; };
const GIANT_K = 1.6;

function slashS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? (P.t0 + P.t1) / 2, w = t - at;
  const kind = hitKind(at), blocked = isBlocked(kind);
  const S = base(A, P, P.dash ? 0.8 : 0.84);
  if (P.dash) S.lean = 0.35 + 0.25 * (P.run ?? 0);
  const sw = P.big ? 0.15 : P.wide ? 0.13 : 0.12;
  const tA = Math.max(P.t0, at - sw - 0.02), ant = ss(P.t0, tA, t);
  const sU = tt => clamp((tt - (at - sw)) / sw);                // swing progress
  const C0 = wl(P, P.opp[0] * 0.5, P.opp[1] * 0.5 - 190), C = [clamp(C0[0], 70, 330), clamp(C0[1], -330, -40)];   // where the blade meets the broom (contactAt; v5: his drawn scale)
  const rho = arm * 0.92, reach = rho + A.hl * 0.8;
  // the lunge that puts the blade on C at `at`
  const leanL = P.wide ? 0.42 : 0.34, hipL = add(S.hip, [0, L * 0.08]);
  const F0 = frame(A, hipL, leanL);
  const dy = C[1] - F0.SN[1];
  let dx = (Math.abs(dy) < reach ? C[0] - Math.sqrt(reach * reach - dy * dy) : C[0]) - F0.SN[0];
  const gi = redScale(t) > GIANT_K;                             // the giant: no long lunges (he towers over him)
  dx = clamp(dx, -L * 0.35, gi ? L * 0.3 : L * 0.95);
  const lungeAt = tt => (blocked ? ss(0, 1, sU(tt)) * (1 - 0.35 * bump(tt - at, 0, 0.03, 0.2)) : ss(0, 1, sU(tt)));
  const m = lungeAt(t);
  S.hip = add(lerp(add(S.hip, [-L * 0.14 * ant, L * 0.03 * ant]), add(hipL, [dx, 0]), m), [0, 0]);
  S.lean = mix(mix(S.lean, P.dash ? 0.5 : -0.06, ant), leanL, m);
  S.ankF = add(S.ankF, [m * (gi ? L * 0.1 : dx * 1.1 + L * 0.22), 0]);
  S.ankB = add(S.ankB, [-m * L * 0.12, 0]);
  S.tilt = mix(0.1, -0.08, m);
  S.eyes = 'slit'; S.glow = 1 + 0.5 * m;
  const F = frame(A, S.hip, S.lean);
  const ShC = add(F0.SN, [dx, 0]), aC = ang(sub(C, ShC));
  if (P.wide) {
    // a flat sweep at waist height: the hand runs round the body on a flattened circle (behind → near side → front)
    const c = F.bp(A.TL * 0.15, A.dz * 0.2), Rh = arm * 0.95;
    const th = tt => { const u = sU(tt), wa = tt - at; return wa < 0 ? mix(PI * 0.85, PI * 0.95, ss(P.t0, tA, tt)) + PI * 1.05 * eIn(u) : TAU + 1.3 * eOut(wa / 0.12); };
    const q = th(t), hp = add(c, [Math.cos(q) * Rh, -Math.sin(q) * Rh * 0.16]);
    S.hN = { h: hp, e: add(F.SN, [-arm * 0.1, arm * 0.5]), k: 'grip' };
    const rd = nrm([Math.cos(q), -Math.sin(q) * 0.16]);
    S.blade = { ang: ang(rd), hook: rd[0] > 0 ? -1 : 1, on: 1, back: Math.sin(q) > 0.25 ? 1 : 0 };
    S.hF = { h: add(F.SF, [-arm * 0.6 * ant + arm * 0.5 * m, arm * 0.4]), e: add(F.SF, [0, arm * 0.5]), k: 'fist' };
    S.ankF = add(S.ankF, [L * 0.2 * ant, 0]); S.hip = add(S.hip, [0, L * 0.12 * ant]);
    const q0 = th(t - 0.1);
    if (Math.abs(q - q0) > 0.35 && t > at - sw - 0.01 && t - at < 0.16) S.smear = { c, r0: Rh * 0.55, r1: Rh + A.hl * 0.8 + A.lb * 0.6, a0: -q0, a1: -q, flat: 0.16 };
    return S;
  }
  // an overhead chop: wind up over the shoulder, swing down through C
  const aW = -2.45, aG = Math.atan2(0.3, 0.6);
  const aH = tt => {
    const u = sU(tt), wa = tt - at;
    if (wa < 0) return mix(mix(aG, aW, ss(P.t0, tA, tt)), aC, eIn(u));
    if (blocked) return aC - 0.45 * bump(wa, 0, 0.035, 0.22);
    return aC + 1.25 * eOut(wa / 0.1);
  };
  const a = aH(t), r = mix(arm * 0.7, rho, Math.max(m, ant * 0.6));
  const h = onCircle(F.SN, a, r);
  S.hN = { h, e: add(F.SN, mul(dir(a + 0.9), arm * 0.5)), k: 'grip' };
  S.blade = { ang: a - 0.5 * ant * (1 - sU(t)), hook: 1, on: 1, back: 0 };
  if (P.big) S.hF = { h: add(h, mul(dir(a), -A.hl * 0.05)), e: add(F.SF, mul(dir(a + 1.2), arm * 0.5)), k: 'grip' };
  else S.hF = { h: lerp(add(F.SF, [arm * 0.85, -arm * 0.25]), add(F.SF, [-arm * 0.25, arm * 0.62]), m), e: add(F.SF, [arm * 0.1, arm * 0.55]), k: m > 0.5 ? 'fist' : 'open' };
  const a0 = aH(t - (P.big ? 0.12 : 0.09));
  if (Math.abs(a - a0) > 0.3 && t > at - sw - 0.01 && t - at < (blocked ? 0.05 : 0.14)) {
    S.smear = { c: F.SN, r0: r * 0.62, r1: r + A.hl * 0.8 + A.lb * 0.75, a0, a1: a, flat: 1 };
  }
  return S;
}

function hurtS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? P.t0, w = t - at, bonk = hitKind(at) === 'bonk';
  const S = stanceS(A, P, 0.86);
  if (w < 0) { S.eyes = 'wide'; S.lean = 0.02; S.tilt = -0.1; return S; }   // it's coming
  const r = clamp(w / 0.035) * (1 - ss(0.1, 0.4, w));
  const F = frame(A, S.hip, S.lean);
  if (bonk) {                                   // a whack on the head: squashed down, then wobbly
    S.hip = add(S.hip, [-L * 0.05 * r, L * 0.2 * r]); S.lean = mix(S.lean, 0.45, r); S.tilt = mix(0.04, 0.45, r);
    S.ankF = add(S.ankF, [L * 0.1 * r, 0]); S.ankB = add(S.ankB, [-L * 0.1 * r, 0]);
  } else {
    S.hip = add(S.hip, [-L * 0.25 * r, L * 0.04 * r]); S.lean = mix(S.lean, -0.55, r); S.tilt = mix(0.04, -0.6, r);
    S.ankF = add(S.ankF, [L * 0.2 * r, -L * 0.1 * r]);
  }
  const fl = { h: add(F.SN, [-arm * 0.55, -arm * 0.8]), e: add(F.SN, [-arm * 0.5, -arm * 0.2]), k: 'open' };
  const fr = { h: add(F.SF, [arm * 0.45, -arm * 0.85]), e: add(F.SF, [arm * 0.5, -arm * 0.2]), k: 'open' };
  S.hN = blend(S.hN, fl, r); S.hF = blend(S.hF, fr, r);
  S.blade = blend(S.blade, { ang: -2.6, hook: 1, on: 1, back: 0 }, r);
  S.eyes = w < 0.22 ? 'x' : P.dizzy ? 'spiral' : 'slit'; S.glow = w < 0.22 ? 0.6 : 1;
  if (P.dizzy && w > 0.1) {                     // seeing stars: a slow drunken wobble, the blade dangling
    const k = ss(0.1, 0.22, w), wob = Math.sin(t * 9);
    S.lean = mix(S.lean, 0.05 + 0.16 * wob, k); S.tilt = mix(S.tilt, 0.25 * Math.sin(t * 7 + 1), k);
    S.hip = add(S.hip, [8 * wob * k, 0]);
    const Fd = frame(A, S.hip, S.lean);
    S.hN = blend(S.hN, { h: add(Fd.SN, [arm * 0.2, arm * 0.9]), e: add(Fd.SN, [arm * 0.2, arm * 0.3]), k: 'grip' }, k);
    S.hF = blend(S.hF, { h: add(Fd.SF, [arm * 0.3, arm * 0.85]), e: add(Fd.SF, [arm * 0.3, arm * 0.3]), k: 'open' }, k);
    S.blade = blend(S.blade, { ang: 1.75 + 0.3 * wob, hook: 1, on: 1, back: 0 }, k);
    S.stars = ss(0.08, 0.18, w);
  }
  return S;
}

function flipS(A, P) {
  const u = P.u, L = A.L, arm = A.arm;
  const S = stanceS(A, P, 0.84);
  const k = ss(0.04, 0.9, u), tuck = Math.sin(PI * clamp((u - 0.04) / 0.86));
  S.spin = -TAU * k; S.pv = [0, -A.TL * 0.25];
  const air = legsAir(S, A, 1, 1);
  Object.assign(S, blend(S, air, tuck));
  const F = frame(A, S.hip, S.lean);
  S.hN = blend(S.hN, { h: add(F.SN, [arm * 0.2, arm * 0.55]), e: add(F.SN, [arm * 0.4, arm * 0.2]), k: 'grip' }, tuck);
  S.hF = blend(S.hF, { h: add(F.SF, [arm * 0.5, arm * 0.4]), e: add(F.SF, [arm * 0.4, 0]), k: 'fist' }, tuck);
  S.blade = blend(S.blade, { ang: 0.4, hook: -1, on: 1, back: 0 }, tuck);
  S.eyes = u > 0.3 ? 'narrow' : 'slit';
  return S;
}

// the shuriken (crouch special): he drops low, cocks the star back past his ear and flings it flat at the other one;
// the star is in his hand until `at` (the game launches the flying one there, from foeHands)
function throwS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? P.t0 + 0.14, w = t - at;
  const S = stanceS(A, P, 0.84);
  const low = ss(P.t0, P.t0 + 0.07, t) * (1 - ss(P.t1 - 0.1, P.t1, t));
  const wind = ss(-0.12, -0.05, w) * (1 - ss(-0.04, 0.0, w)), rel = ss(-0.04, 0.0, w) * (1 - ss(0.14, 0.3, w));
  S.hip = add(S.hip, [-L * 0.1 * wind + L * 0.2 * rel, L * 0.2 * low]);
  S.ankF = add(S.ankF, [L * (0.14 * low + 0.2 * rel), 0]); S.ankB = add(S.ankB, [-L * 0.16 * low, 0]); S.pitchB = 0.4 * low;
  S.lean = S.lean + 0.12 * low - 0.25 * wind + 0.3 * rel;
  const F = frame(A, S.hip, S.lean);
  const cock = { h: add(F.SF, [-arm * 0.55, -arm * 0.6]), e: add(F.SF, [-arm * 0.3, 0]), k: 'open' };
  const fling = { h: add(F.SF, [arm * 0.98, -arm * 0.08]), e: add(F.SF, [arm * 0.4, arm * 0.3]), k: 'open' };
  S.hF = blend(blend(S.hF, cock, wind), fling, rel);
  if (w < 0) S.hF.k = 'grip';
  S.farFront = rel > 0.05 || wind > 0.5 ? 1 : 0;
  S.hN = blend(S.hN, { h: add(F.SN, [-arm * 0.3, arm * 0.7]), e: add(F.SN, [-arm * 0.1, arm * 0.5]), k: 'grip' }, Math.max(wind, rel));
  S.blade = blend(S.blade, { ang: 2.5, hook: 1, on: 1, back: 0 }, Math.max(wind, rel));
  S.glow = 1 + 0.5 * rel; S.eyes = rel > 0.2 ? 'narrow' : 'slit';
  S.star = w < 0 && t > P.t0 + 0.02 ? 1 : 0;
  if (rel > 0.1 && w < 0.08) S.smear = { c: F.SF, r0: arm * 0.5, r1: arm * 1.05, a0: -2.1, a1: -0.15, flat: 1, thin: 1 };
  return S;
}

function runS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, run = P.run ?? 0;
  const S = stanceS(A, P, 0.86);
  if ((P.mv ?? 0) < 0.04) return S;
  if ((P.vf ?? 0) < -10) {
    // walking backwards: a guarded back-step, weight on the back foot, the blade up across the body, eyes on him
    const B = { ...S, lean: 0.03, tilt: 0.08, eyes: 'narrow' };
    const F = frame(A, B.hip, B.lean);
    B.hN = { h: add(F.SN, [arm * 0.48, -arm * 0.42]), e: add(F.SN, [arm * 0.3, arm * 0.3]), k: 'grip' };
    B.blade = { ang: -0.55, hook: 1, on: 1, back: 0 };
    B.hF = { h: add(F.SF, [arm * 0.72, -arm * 0.18]), e: add(F.SF, [arm * 0.25, arm * 0.45]), k: 'open' };
    return blend(S, B, ss(0.04, 0.5, P.mv));
  }
  // the ninja run: leaning hard in, both arms swept straight back, the blade trailing like a fin
  const N = { ...S, lean: 0.35 + 0.28 * run, tilt: -0.2 * run, eyes: 'slit' };
  const F = frame(A, N.hip, N.lean), wv = 0.08 * Math.sin(P.ph * 2);
  N.hN = { h: add(F.SN, mul(dir(PI - 0.55 + wv), arm * 0.97)), e: add(F.SN, [-arm * 0.4, -arm * 0.2]), k: 'grip' };
  N.hF = { h: add(F.SF, mul(dir(PI - 0.4 - wv), arm * 0.97)), e: add(F.SF, [-arm * 0.4, -arm * 0.2]), k: 'open' };
  N.blade = { ang: PI - 0.75, hook: -1, on: 1, back: 0 };
  return blend(S, N, ss(0.0, 0.5, run + 0.25 * (P.mv ?? 0)));
}

// the jump (held until he lands): read off his vertical speed — shooting up stretched with the knee driven up, tucked
// at the top (a somersault when he jumps forward or back; the crow beats his wings instead), legs reaching down to land
function jumpS(A, P, form) {
  if (P.at) {                                    // a slash in mid-air
    const S = slashS(A, P);
    return legsAir(S, A, 0.8, ss(P.t0, P.t0 + 0.08, P.t) * (1 - ss(P.t1 - 0.08, P.t1, P.t)));
  }
  const t = P.t, L = A.L, arm = A.arm, vy = P.vy ?? 0, vf = P.vf ?? 0;
  const S = stanceS(A, { ...P, mv: 0, run: 0 }, 0.84);
  const s = clamp(0.5 - vy / 2200);              // 0 shooting up … 0.5 the top … 1 dropping fast
  const R = legsAir({ ...S }, A, 0.55, 1);
  R.lean = 0.22; R.ankB = [-L * 0.35, -L * 0.14]; R.pitchB = 1.0; R.eyes = 'narrow'; R.tilt = -0.15;
  let F = frame(A, R.hip, R.lean);
  R.hN = { h: add(F.SN, mul(dir(PI - 0.9), arm * 0.95)), e: add(F.SN, [-arm * 0.4, -arm * 0.1]), k: 'grip' };
  R.blade = { ang: PI - 1.2, hook: -1, on: 1, back: 0 };
  R.hF = { h: add(F.SF, [arm * 0.6, -arm * 0.55]), e: add(F.SF, [arm * 0.35, 0]), k: 'open' };
  const T2 = legsAir({ ...S }, A, 1, 1);
  T2.lean = 0.45; T2.eyes = 'narrow';
  F = frame(A, T2.hip, T2.lean);
  T2.hN = { h: add(F.SN, [arm * 0.35, arm * 0.5]), e: add(F.SN, [arm * 0.35, arm * 0.1]), k: 'grip' };
  T2.hF = { h: add(F.SF, [arm * 0.55, arm * 0.35]), e: add(F.SF, [arm * 0.4, 0]), k: 'fist' };
  T2.blade = { ang: 0.5, hook: -1, on: 1, back: 0 };
  let out = blend(R, T2, ss(0.2, 0.46, s));
  out = blend(out, reachDown(S, A), ss(0.62, 0.92, s));
  const sg = form === 3 || Math.abs(vf) < 140 ? 0 : Math.sign(vf);
  out.spin = sg * TAU * ss(0.22, 0.8, s); out.pv = [0, -A.TL * 0.3];
  out.wing = vy > -250 ? wingBeat(t) : { a: -2.45, fold: 0.05 };     // beating up, gliding down
  return out;
}

function flyS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? P.t0, w = t - at, dur = Math.max(0.2, P.t1 - at);
  if (w < 0) { const S = hurtS(A, { ...P, at: P.t1 + 1 }); return S; }
  const S = stanceS(A, P, 0.9);
  S.pv = [0, -A.TL * 0.4]; S.eyes = w < 0.3 ? 'x' : 'spiral'; S.glow = 0.7; S.tilt = -0.3;
  // impact: jack-knifed, hips shot back, arms and legs whipped forward
  const j = 1 - ss(0.06, 0.24, w);
  const turns = Math.round(0.4 + 1.1 * dur), tau = Math.max(0.2, dur * 0.4);
  S.spin = -TAU * turns * (1 - Math.exp(-Math.max(0, w - 0.05) / tau)) / (1 - Math.exp(-(dur - 0.05) / tau));
  const hip = [0, -L * 0.95];
  const Fj = frame(A, hip, -0.75);
  const jack = { ...S, hip, lean: -0.75, ankF: [L * 0.75, -L * 0.85], ankB: [L * 0.55, -L * 0.6], pitchF: 0.4, pitchB: 0.4,
    hN: { h: add(Fj.SN, [arm * 0.95, arm * 0.1]), e: add(Fj.SN, [arm * 0.5, -arm * 0.2]), k: 'open' },
    hF: { h: add(Fj.SF, [arm * 0.9, -arm * 0.3]), e: add(Fj.SF, [arm * 0.5, -arm * 0.4]), k: 'open' },
    blade: { ang: -0.3, hook: 1, on: 1, back: 0 } };
  // tumbling: limbs flung out, windmilling
  const Ft = frame(A, hip, -0.2), wm = t * 17;
  const tumble = { ...S, hip, lean: -0.2, ankF: add(hip, mul(dir(PI / 2 - 0.7 + 0.5 * Math.sin(wm)), A.lt * 0.95)), ankB: add(hip, mul(dir(PI / 2 + 0.7 + 0.5 * Math.sin(wm + 2)), A.lt * 0.9)),
    pitchF: 0.5, pitchB: 0.5,
    hN: { h: add(Ft.SN, mul(dir(-PI / 2 - 0.9 + 0.6 * Math.sin(wm + 1)), arm * 0.95)), e: add(Ft.SN, [-arm * 0.3, -arm * 0.6]), k: 'open' },
    hF: { h: add(Ft.SF, mul(dir(-PI / 2 + 0.9 + 0.6 * Math.sin(wm + 3)), arm * 0.95)), e: add(Ft.SF, [arm * 0.3, -arm * 0.6]), k: 'open' },
    blade: { ang: -1.6 + 0.5 * Math.sin(wm), hook: 1, on: 1, back: 0 } };
  const out = blend(tumble, jack, j);
  out.spin = S.spin; out.eyes = S.eyes; out.glow = S.glow; out.tilt = S.tilt; out.pv = S.pv;
  return out;
}
const ballPose = (S, A) => {                     // curled into a ball, rolling
  const L = A.L, arm = A.arm, hip = [0, -L * 0.75], F = frame(A, hip, 0.9);
  return { ...S, hip, lean: 0.9, ankF: [L * 0.45, -L * 0.85], ankB: [L * 0.3, -L * 0.62], pitchF: 0.8, pitchB: 0.8,
    hN: { h: add(F.SN, [arm * 0.55, arm * 0.45]), e: add(F.SN, [arm * 0.2, arm * 0.4]), k: 'fist' },
    hF: { h: add(F.SF, [arm * 0.6, arm * 0.35]), e: add(F.SF, [arm * 0.3, arm * 0.35]), k: 'fist' },
    blade: { ang: 1.3, hook: -1, on: 1, back: 0 }, pv: [L * 0.12, -A.TL * 0.45], tilt: 0.4, eyes: 'x', glow: 0.7 };
};
// down on one knee, a hand on the ground: the landing, the skid at the end of a roll, the start of a getup
function crouchS(A, P) {
  const L = A.L, arm = A.arm, S = base(A, { ...P, mv: 0, run: 0 }, 0.84);
  S.hip = [L * 0.02, -L * 0.5]; S.lean = 0.45; S.ankF = [L * 0.46, -A.ank]; S.ankB = [-L * 0.42, -A.ank]; S.pitchF = 0; S.pitchB = 0.5;
  const F = frame(A, S.hip, S.lean);
  S.hF = { h: [L * 0.62 + arm * 0.2, -A.hand * 0.7], e: add(F.SF, [arm * 0.2, arm * 0.3]), k: 'flat' };
  S.hN = { h: add(F.SN, [-arm * 0.75, -arm * 0.45]), e: add(F.SN, [-arm * 0.4, arm * 0.1]), k: 'grip' };
  S.blade = { ang: PI - 0.25, hook: -1, on: 1, back: 0 };
  S.tilt = -0.4; S.glow = 1.3;
  return S;
}

function tumbleS(A, P, s0) {
  const u = P.u, R1 = 0.6, ru = clamp(u / R1);
  const sEnd = TAU * Math.floor(s0 / TAU) - TAU;
  const S = ballPose(base(A, P), A);
  S.spin = mix(s0, sEnd, eOut(ru)); S.snap = ru < 1 ? 1 : 0;
  const C = crouchS(A, P); C.spin = sEnd;
  const k = ss(R1 - 0.05, R1 + 0.25, u);
  const out = blend(S, C, k);
  out.spin = k > 0 ? sEnd : S.spin;
  out.eyes = u > R1 ? 'spiral' : 'x';
  if (u > R1 + 0.1) out.eyes = 'slit';
  return out;
}

// getup: from flat on his back (after `down`) he rolls up onto a knee, else from the knee; then stands and shakes it off
function getupS(A, P, fromDown) {
  const u = P.u, C = crouchS(A, P), S = stanceS(A, P, 0.84);
  let out = blend(C, S, ss(0.45, 1, u));
  if (fromDown) {
    const D = downS(A, { ...P, t0: P.t0 - 1 });
    const k = ss(0, 0.42, u);
    out = blend(blend(D, C, k), S, ss(0.45, 1, u));
    out.snap = k < 0.6 ? 1 : 0;
  }
  out.tilt += 0.28 * Math.sin(u * PI * 4) * ss(0.3, 0.45, u) * (1 - ss(0.6, 1, u));       // shake it off
  out.eyes = u < 0.45 ? 'shut' : 'slit';
  return out;
}

function landS(A, P) {
  const u = P.u, w = P.t - P.t0, L = A.L;
  const C = crouchS(A, P);
  const sq = 1 - ss(0, 0.1, w);
  C.hip = add(C.hip, [0, L * 0.1 * sq]); C.lean += 0.1 * sq;
  const S = stanceS(A, P, 0.84);
  return blend(C, S, ss(0.5, 1, u));
}

// the shadow-clone dash: the seal, down low coiled to spring, and at `at` (the game warps him `warp` px on, through the
// other one) he is there already — sliding low past him, the blade swept out behind, the cut made
function cloneS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? P.t0 + 0.2, w = t - at;
  const S = stanceS(A, P, 0.88);
  const Sg = { ...S, lean: 0.02, tilt: -0.05, glow: 1.8, eyes: 'flare' };
  Sg.ankF = add(S.ankF, [A.L * 0.06, 0]); Sg.ankB = add(S.ankB, [-A.L * 0.06, 0]);
  let F = frame(A, S.hip, Sg.lean);
  const c = F.bp(A.TL * 0.74, A.dz * 1.15 + arm * 0.18);
  Sg.hN = { h: add(c, [-2, 2]), e: add(F.SN, [arm * 0.15, arm * 0.5]), k: 'sign' };
  Sg.hF = { h: add(c, [5, -4]), e: add(F.SF, [arm * 0.4, arm * 0.45]), k: 'sign' };
  Sg.farFront = 0;
  Sg.blade = { ang: 1.95, hook: 1, on: 1, back: 0 };
  if (w >= 0) {
    const Th = { ...S, hip: [L * 0.05, -L * 0.56], lean: 0.55, ankF: [L * 0.62, -A.ank], ankB: [-L * 0.72, -A.ank], pitchF: -0.1, pitchB: 0.7, tilt: 0.05, eyes: 'flare', glow: 2.2 };
    F = frame(A, Th.hip, Th.lean);
    Th.hN = { h: add(F.SN, mul(dir(PI - 0.2), arm * 0.97)), e: add(F.SN, [-arm * 0.4, arm * 0.25]), k: 'grip' };
    Th.blade = { ang: PI - 0.05, hook: 1, on: 1, back: 0 };
    Th.hF = { h: [L * 0.62 + arm * 0.25, -A.hand * 0.7], e: add(F.SF, [arm * 0.3, arm * 0.35]), k: 'flat' };
    if (w < 0.09) Th.smear = { c: F.SN, r0: arm * 0.55, r1: arm + A.hl * 0.8 + A.lb * 0.75, a0: 0.25, a1: PI - 0.2, flat: 0.35 };
    const out = blend(Th, stanceS(A, P, 0.84), 0.55 * ss(at + 0.12, Math.max(at + 0.2, P.t1 + 0.05), t));
    out.smear = Th.smear ?? null;
    return out;
  }
  const Dz = { ...S, hip: [-L * 0.1, -L * 0.6], lean: 0.75, ankF: [L * 0.55, -A.ank], ankB: [-L * 0.6, -A.ank], pitchB: 0.6, tilt: -0.35, eyes: 'flare', glow: 2 };
  F = frame(A, Dz.hip, Dz.lean);
  Dz.hN = { h: add(F.SN, [-arm * 0.35, arm * 0.55]), e: add(F.SN, [-arm * 0.05, arm * 0.45]), k: 'grip' };
  Dz.blade = { ang: PI - 0.3, hook: -1, on: 1, back: 0 };
  Dz.hF = { h: add(F.SF, [arm * 0.7, arm * 0.1]), e: add(F.SF, [arm * 0.3, arm * 0.45]), k: 'open' };
  return blend(blend(S, Sg, ss(P.t0, P.t0 + 0.08, t)), Dz, ss(at - 0.08, at - 0.015, t));
}

// the dive kick. In the air (the game holds it open until he lands): tucked, then the kick shoots down-forward and stays
// out till the ground. On the ground (the heavy, a timed act): a hop with the knee up, the kick level at `at`, the leg
// pulled back under him before he comes down.
function divekickS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, open = isOpen(P), at = P.at ?? (open ? P.t0 + 0.1 : P.t1), w = t - at;
  const S = stanceS(A, P, 0.84);
  const rise = ss(P.t0, P.t0 + 0.08, t), kick = ss(at - 0.2, at - 0.04, t);
  const tuck = legsAir({ ...S }, A, 1, 1);
  tuck.lean = 0.25; tuck.eyes = 'narrow'; tuck.wing = wingBeat(t);
  const F1 = frame(A, tuck.hip, tuck.lean);
  tuck.hN = { h: add(F1.SN, [-arm * 0.3, -arm * 0.85]), e: add(F1.SN, [-arm * 0.4, -arm * 0.2]), k: 'grip' };
  tuck.hF = { h: add(F1.SF, [arm * 0.5, -arm * 0.6]), e: add(F1.SF, [arm * 0.4, 0]), k: 'fist' };
  tuck.blade = { ang: -2.2, hook: 1, on: 1, back: 0 };
  const hip = [0, -L * 0.95], tg = wl(P, P.opp[0] - 20, P.opp[1] - 215);
  const ka = open ? clamp(ang(sub(tg, hip)), 0.6, 1.1) : clamp(ang(sub(tg, hip)), -0.25, 0.4);
  const kd = dir(ka);
  const K = { ...tuck, hip, lean: open ? -0.6 : -0.5, ankF: add(hip, mul(kd, A.lt * 0.99)), ankB: [-L * 0.3, -L * 0.45], pitchF: -0.4 + (open ? 0.3 : 0), pitchB: 0.8, eyes: 'slit', glow: 1.6, tilt: 0.1,
    wing: { a: -3.05, fold: 0.75 } };
  const F2 = frame(A, hip, K.lean);
  K.hN = { h: add(F2.SN, [-arm * 0.85, -arm * 0.4]), e: add(F2.SN, [-arm * 0.4, arm * 0.1]), k: 'grip' };
  K.hF = { h: add(F2.SF, [arm * 0.45, -arm * 0.1]), e: add(F2.SF, [arm * 0.2, arm * 0.4]), k: 'fist' };
  K.blade = { ang: -2.9, hook: -1, on: 1, back: 0 };
  let out = blend(blend(S, tuck, rise), K, kick);
  if (!open) out = blend(out, reachDown(S, A), ss(at + 0.07, Math.max(at + 0.12, P.t1 - 0.02), t));
  if (kick > 0.3 && w < 0.06) out.smear = { c: hip, r0: A.lt * 0.6, r1: A.lt * 1.15, a0: ka - 0.9, a1: ka + 0.05, flat: 1 };
  return out;
}

function clashS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, u = P.u;
  const S = stanceS(A, P, 0.84), push = 1 - ss(0.6, 0.95, u), tr = 3 * Math.sin(t * 71) * push;
  const C = wl(P, P.opp[0] * 0.5 + 8, P.opp[1] * 0.5 - 192);
  const gi = redScale(t) > GIANT_K;
  const K = { ...S, hip: [L * (gi ? 0.05 : 0.22) + tr, -L * (gi ? 0.62 : 0.68)], lean: gi ? 0.62 : 0.5, ankF: [L * (gi ? 0.45 : 0.85), -A.ank], ankB: [-L * (gi ? 0.65 : 0.55), -A.ank], pitchB: 0.5, tilt: 0.12, eyes: 'narrow', glow: 1.6 };
  const ba = gi ? 0.85 : -0.7, d = dir(ba), hN = sub(add(C, [tr, 0]), mul(d, A.hl * 0.85));   // the giant brings it down onto the broom
  const F = frame(A, K.hip, K.lean);
  K.hN = { h: hN, e: add(F.SN, [arm * 0.2, arm * 0.5]), k: 'grip' };
  K.hF = { h: add(hN, mul(d, A.hl * 0.42)), e: add(F.SF, [arm * 0.4, arm * 0.45]), k: 'grip' };
  K.blade = { ang: ba, hook: 1, on: 1, back: 0 };
  return blend(S, K, push);
}

// guard (held): the blade up across his face; a blow landing on it jolts him back (the game restarts the guard with
// { at, hit: true } then; otherwise a contact in the live HITS during the guard does it).
// The parry (`parry`, short): at `at` the blade flicks the blow aside and up
function blockS(A, P) {
  const t = P.t, L = A.L, arm = A.arm;
  const hitT = P.parry ? (P.at ?? P.t0 + 0.06) : P.hit ? (P.at ?? P.t0) : lastHit(P.t0 + 0.005, t);
  const w = hitT === null ? -1 : t - hitT;
  const S = stanceS(A, P, 0.84);
  const up = ss(P.t0, P.t0 + 0.06, t), imp = hitT === null || P.parry ? 0 : bump(w, 0, 0.03, 0.16);
  const K = { ...S, lean: 0.04 - 0.14 * imp, hip: add(S.hip, [-L * 0.08 * imp, L * 0.1 * imp]), tilt: -0.2, eyes: w > 0 && w < 0.12 && !P.parry ? 'shut' : 'slit' };
  const gi = redScale(t) > GIANT_K && !P.parry;
  if (gi) {                                        // the giant: crouched, the blade low across the broom's path (contactAt)
    Object.assign(K, { hip: add([0, -L * 0.66], [-L * 0.08 * imp, L * 0.06 * imp]), lean: 0.55 - 0.12 * imp, ankF: [L * 0.42, -A.ank], ankB: [-L * 0.6, -A.ank], tilt: 0.1 });
  }
  const F = frame(A, K.hip, K.lean), d = dir(-0.2);
  const hN = gi ? sub(wl(P, P.opp[0] * 0.5, P.opp[1] * 0.5 - 190), mul(d, A.hl * 0.45 - 6 * imp))
    : add(F.SN, [arm * 0.42, -arm * 0.62 + arm * 0.12 * imp]);
  K.hN = { h: hN, e: add(F.SN, [arm * 0.5, arm * 0.1]), k: 'grip' };
  K.hF = { h: add(hN, mul(d, A.hl * 0.55)), e: add(F.SF, [arm * 0.6, arm * 0.2]), k: 'grip' };
  K.blade = { ang: -0.2, hook: -1, on: 1, back: 0 };
  if (P.parry) {
    const pk = bump(w, 0, 0.035, 0.22), a = -0.2 - 1.5 * pk;
    K.hN = { h: add(F.SN, add(mul(dir(-0.75 - 0.6 * pk), arm * 0.9), [0, 0])), e: add(F.SN, [arm * 0.5, arm * 0.15]), k: 'grip' };
    K.hF = { h: add(F.SF, [arm * 0.75, -arm * 0.15]), e: add(F.SF, [arm * 0.3, arm * 0.4]), k: 'open' };
    K.blade = { ang: a, hook: -1, on: 1, back: 0 };
    K.lean = 0.12 + 0.12 * pk; K.eyes = w > -0.02 && w < 0.2 ? 'flare' : 'narrow'; K.glow = 1 + pk;
    if (w > 0 && w < 0.08) K.smear = { c: F.SN, r0: arm * 0.6, r1: arm + A.hl * 0.8 + A.lb * 0.6, a0: -0.25, a1: -1.6, flat: 1 };
  }
  return blend(S, K, up);
}

// ---- wings: the crow-tengu's acts (other forms pose the same, without wings)
function hoverS(A, P, freq = 3.2) {
  const t = P.t, L = A.L, ph = t * TAU * freq, beat = Math.sin(ph);
  const S = stanceS(A, P, 0.9);
  S.hip = [0, -L * 0.95 + 5 * beat]; S.lean = 0.1;
  S.ankF = [L * 0.12, -A.ank - L * 0.16 + 5 * Math.cos(ph)]; S.ankB = [-L * 0.14, -A.ank - L * 0.05]; S.pitchF = 0.7; S.pitchB = 0.6;
  S.wing = { a: -2.75 + 1.05 * beat, fold: 0 };
  S.tilt = 0.28; S.glow = 1.2;
  guard(S, A, P);
  return S;
}
function takeoffS(A, P) {
  const u = P.u, L = A.L, arm = A.arm;
  const S = stanceS(A, P, 0.84);
  const cr = ss(0, 0.25, u) * (1 - ss(0.32, 0.45, u));
  const C = { ...S, hip: [0, -L * 0.58], lean: 0.4, ankF: [L * 0.4, -A.ank], ankB: [-L * 0.36, -A.ank], wing: { a: -2.0, fold: 1 - ss(0.0, 0.3, u) }, tilt: -0.2, eyes: 'narrow' };
  guard(C, A, P);
  const H = hoverS(A, P, 3.2);
  const launch = ss(0.32, 0.5, u);
  const Lp = { ...H, hip: [0, -L * 1.0], lean: 0.05, ankF: [L * 0.05, -A.ank + 4], ankB: [-L * 0.12, -A.ank + 2], pitchF: 0.9, pitchB: 0.9, wing: { a: 0.75, fold: 0 } };
  let out = blend(S, C, cr > 0 ? 1 : ss(0, 0.2, u));
  if (u > 0.3) out = blend(C, Lp, launch);
  if (u > 0.5) out = blend(Lp, H, ss(0.5, 0.75, u));
  return out;
}
function diveS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? P.t1, w = t - at, lvl = P.at ? 0 : ss(0.72, 1, P.u);
  const H = hoverS(A, P);
  const go = ss(P.t0, P.t0 + 0.12, t);
  const S = { ...H, spin: 0.8, pv: [0, -A.TL * 0.35], hip: [0, -L], lean: 0.25, tilt: -0.35, eyes: 'slit', glow: 1.7,
    ankF: [-L * 0.25, -L * 0.2], ankB: [-L * 0.45, -L * 0.12], pitchF: 1.0, pitchB: 1.0, wing: { a: -3.05, fold: 0.75 } };
  const piv = add(S.hip, S.pv), C = wl(P, P.opp[0] * 0.5, P.opp[1] * 0.5 - 190);
  const Cb = add(rot(sub(C, piv), -S.spin), piv);                  // the target in his own (rotated) frame
  const F = frame(A, S.hip, S.lean), d = nrm(sub(Cb, F.SN));
  const reach = Math.min(hyp(sub(Cb, F.SN)) - A.hl * 0.75, arm * 0.97);
  const hit = ss(at - 0.12, at - 0.02, t);
  S.hN = { h: add(F.SN, mul(lerp(dir(-2.3), d, hit), mix(arm * 0.7, reach, hit))), e: add(F.SN, [0, arm * 0.4]), k: 'grip' };
  S.blade = { ang: mix(-2.0, ang(d) - 0.25, hit), hook: 1, on: 1, back: 0 };
  S.hF = { h: add(F.SF, [-arm * 0.6, arm * 0.4]), e: add(F.SF, [-arm * 0.2, arm * 0.5]), k: 'open' };
  if (hit > 0.2 && hit < 1 && w < 0.02) S.smear = { c: F.SN, r0: arm * 0.5, r1: arm + A.hl * 0.8 + A.lb * 0.5, a0: -2.3, a1: ang(d), flat: 1 };
  if (lvl > 0) { const Rn = runS(A, { ...P, mv: 1, run: 1 }); Rn.spin = 0; Object.assign(S, blend(S, Rn, lvl)); S.smear = null; }
  return blend(H, S, go);
}
function riseS(A, P) {
  const u = P.u, H = hoverS(A, P, 4.6);
  H.lean = -0.15; H.eyes = 'narrow'; H.tilt = 0.1;
  const L = A.L; H.ankF = [L * 0.3, -L * 0.45]; H.ankB = [-L * 0.05, -L * 0.3];
  return H;
}

// ---- qi (气功): the lead draws the qi itself at foeHands(); the rig only puts the palms where it comes out
// two palms side by side, thrust along d (heels together, fingers up)
function palmsOut(S, F, A, d, reach, gap = 7) {
  const n = prp(d), arm = A.arm, c = add(lerp(F.SN, F.SF, 0.5), mul(d, reach));
  S.hN = { h: add(c, mul(n, -gap)), e: add(F.SN, add(mul(d, arm * 0.35), [0, arm * 0.3])), k: 'palm', pd: d };
  S.hF = { h: add(c, mul(n, gap)), e: add(F.SF, add(mul(d, arm * 0.35), [0, arm * 0.3])), k: 'palm', pd: d };
}
// cupped round a ball of radius r centred at c: one palm under it, one over it
function cupBall(S, F, A, c, r) {
  S.hN = { h: add(c, [-r * 0.25, r * 0.85]), e: add(F.SN, [-A.arm * 0.05, A.arm * 0.55]), k: 'cup', pd: [0, -1] };
  S.hF = { h: add(c, [r * 0.25, -r * 0.85]), e: add(F.SF, [A.arm * 0.25, A.arm * 0.4]), k: 'cup', pd: [0, 1] };
}
const aimAt = (P, from) => nrm(sub(wl(P, P.opp[0], P.opp[1] - 170), from));

// charge: crouched wide, shaking harder and harder, the qi ball growing between his palms; `air`: hovering on the
// crow's wings; `big`: the huge one, held up over his head
function chargeS(A, P) {
  const t = P.t, u = clamp(P.u ?? 0), L = A.L, arm = A.arm, k = ss(P.t0, P.t0 + 0.12, t);
  const inAir = (P.air ?? 0) > 40;
  const S = inAir ? hoverS(A, P) : stanceS(A, P, 0.84);
  const sh = (1 + 4 * u) * k * (P.big ? 1.5 : 1);
  const C = { ...S, eyes: u < 0.3 ? 'shut' : 'flare', glow: 1 + 1.2 * u, off: [sh * Math.sin(t * 61), sh * 0.6 * Math.cos(t * 53)], blade: { ...S.blade, on: 0 } };
  if (!inAir) Object.assign(C, { hip: [0, -L * (P.big ? 0.72 : 0.64)], lean: P.big ? -0.05 : 0.2, ankF: [L * 0.52, -A.ank], ankB: [-L * 0.52, -A.ank], pitchB: 0.3,
    tilt: P.big ? -0.35 : mix(0.3, -0.05, ss(0.3, 0.8, u)) });
  const F = frame(A, C.hip, C.lean), r = (A.chibi ? 12 : 16) + (P.big ? 46 : 22) * ss(0, 1, u);
  if (P.big) {                                     // both arms up, the ball overhead
    const c = add(F.hc, [A.D * 0.15, -A.D * 0.55 - arm * 0.45 - r]);
    C.hN = { h: add(c, [-r * 0.75, r * 0.6]), e: add(F.SN, [-arm * 0.3, -arm * 0.35]), k: 'cup', pd: [0.6, -0.8] };
    C.hF = { h: add(c, [r * 0.75, r * 0.6]), e: add(F.SF, [arm * 0.35, -arm * 0.35]), k: 'cup', pd: [-0.6, -0.8] };
  } else cupBall(C, F, A, F.bp(A.TL * 0.32, A.dz + arm * 0.42 + r * 0.3), r);
  return blend(S, C, k);
}

// blast: palms drawn back to the hip, then thrust at the other one; the ball leaves at `at` (the game fires it then)
function blastS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, inAir = (P.air ?? 0) > 40;
  const S = inAir ? hoverS(A, P) : stanceS(A, P, 0.84);
  S.blade = { ...S.blade, on: 0 };
  const f0 = P.at ?? P.t0 + 0.12;
  const wind = ss(P.t0, Math.max(P.t0 + 0.02, f0 - 0.06), t) * (1 - ss(f0 - 0.05, f0, t));
  const out = ss(f0 - 0.05, f0, t) * (1 - ss(f0 + 0.2, f0 + 0.4, t));
  const rec = bump(t - f0, 0, 0.02, 0.09) * 0.6;
  const W = { ...S, lean: inAir ? S.lean : -0.05, hip: inAir ? S.hip : add(S.hip, [-L * 0.1, L * 0.06]), tilt: 0.05, eyes: 'flare', glow: 1.7 };
  const Fw = frame(A, W.hip, W.lean);
  cupBall(W, Fw, A, add(Fw.bp(A.TL * 0.3, -A.dz * 0.4), [-arm * 0.1, 0]), A.chibi ? 16 : 22);
  const T2 = { ...S, eyes: 'flare', glow: 2 };
  if (!inAir) Object.assign(T2, { lean: 0.38, hip: add(S.hip, [L * 0.14 - L * 0.08 * rec, L * 0.05]), ankF: add(S.ankF, [L * 0.22, 0]), ankB: add(S.ankB, [-L * 0.08, 0]) });
  const Ft = frame(A, T2.hip, T2.lean), d = aimAt(P, lerp(Ft.SN, Ft.SF, 0.5));
  palmsOut(T2, Ft, A, d, arm * (0.95 - 0.25 * rec));
  return blend(blend(S, W, wind), T2, out);
}

// beam: both palms pushing the beam; P.push > 0 = he is winning (stepping in, chest out), < 0 = losing (skidding
// back, leaning in, knees buckling, straining)
function beamS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, p = clamp(P.push ?? 0, -1, 1), lose = ss(0, 0.7, -p), win = ss(0, 0.7, p);
  const k = ss(P.t0, P.t0 + 0.15, t), tr = (1.5 + 3.5 * lose + 1.5 * win) * Math.sin(t * 67);
  const S = base(A, { ...P, mv: 0, run: 0 }, 0.84);
  S.hip = [L * (0.14 * win - 0.12 * lose) + tr * 0.4, -L * (0.72 - 0.2 * lose + 0.1 * win)];
  S.lean = 0.3 + 0.32 * lose - 0.22 * win;
  S.ankF = [L * (0.55 + 0.2 * win - 0.05 * lose), -A.ank]; S.ankB = [-L * (0.6 + 0.3 * lose), -A.ank];
  S.pitchF = -0.25 * lose; S.pitchB = 0.4 + 0.4 * lose;
  S.tilt = -0.3 * win + 0.2 * lose; S.eyes = lose > 0.5 ? 'shut' : 'flare'; S.glow = 1.4 + 0.8 * win;
  S.blade = { ang: 2.0, hook: 1, on: 0, back: 0 };
  S.off = [tr * 0.3, 0];
  const F = frame(A, S.hip, S.lean);
  const gd = redScale(t) > GIANT_K ? nrm(sub(wl(P, P.opp[0] - 140, P.opp[1] - 200), lerp(F.SN, F.SF, 0.5))) : nrm([1, -0.04]);   // the giant aims down at him
  palmsOut(S, F, A, gd, arm * (0.9 - 0.12 * lose));
  void k;
  return S;
}

// blasted: thrown by qi, back first, limbs flung forward, flailing. Held open by the game until he lands: the landing
// is read off his height and fall speed — he goes over backwards and curls up just before it, to roll (tumble)
function blastedS(A, P) {
  const t = P.t, at = P.at ?? P.t0, w = t - at, open = isOpen(P), L = A.L, arm = A.arm;
  if (w < 0) return hurtS(A, { ...P, at: P.t1 + 1 });
  const S = stanceS(A, P, 0.9), fl = Math.sin(t * 13), f2 = Math.sin(t * 17 + 1);
  const hip = [0, -L * 0.95], lean = -0.95 + 0.12 * Math.sin(t * 4);
  const F = frame(A, hip, lean);
  const J = { ...S, hip, lean, pv: [0, -A.TL * 0.4], ankF: [L * (0.78 + 0.1 * fl), -L * (0.8 + 0.12 * f2)], ankB: [L * (0.55 - 0.1 * f2), -L * (0.42 + 0.12 * fl)],
    pitchF: 0.3, pitchB: 0.5,
    hN: { h: add(F.SN, mul(dir(-0.15 + 0.45 * fl), arm * 0.95)), e: add(F.SN, [arm * 0.3, -arm * 0.4]), k: 'open' },
    hF: { h: add(F.SF, mul(dir(-0.6 + 0.45 * f2), arm * 0.95)), e: add(F.SF, [arm * 0.3, -arm * 0.5]), k: 'open' },
    blade: { ang: -0.4 + 0.6 * fl, hook: 1, on: 1, back: 0 }, eyes: w < 0.3 ? 'x' : 'wide', glow: 0.9, tilt: 0.4, stars: 0 };
  let over, curl;
  if (open) {
    const g = ss(0.08, 0.22, w), tl = timeToLand(P);
    over = (1 - ss(0.03, 0.34, tl)) * g; curl = (1 - ss(0.06, 0.2, tl)) * g;
    J.spin = -0.4 * ss(0, 0.15, w) - TAU * eIn(over);
  } else {
    const u = clamp(w / Math.max(0.3, P.t1 - at));
    J.spin = -0.4 * ss(0, 0.25, u) - TAU * eIn(ss(0.72, 1, u));
    curl = ss(0.7, 0.9, u);
  }
  if (curl > 0) { const b = ballPose(J, A); b.spin = J.spin; Object.assign(J, blend(J, b, curl)); J.spin = b.spin; }
  return J;
}

// slide: driven back on his feet by a palm, skidding, one hand dragging on the ground
function slideS(A, P) {
  const t = P.t, at = P.at ?? P.t0, w = t - at, L = A.L, arm = A.arm;
  const S = stanceS(A, P, 0.84);
  if (w < 0) { S.eyes = 'wide'; S.lean = 0.05; return S; }
  const C = crouchS(A, P), hit = bump(w, 0, 0.03, 0.16);
  C.hip = [-L * 0.06, -L * 0.56]; C.lean = 0.42 - 0.5 * hit; C.tilt = -0.25 - 0.35 * hit;
  C.ankF = [L * 0.6, -A.ank]; C.pitchF = -0.35; C.ankB = [-L * 0.5, -A.ank]; C.pitchB = 0.4;
  const F = frame(A, C.hip, C.lean);
  C.hF = { h: [-L * 0.05, -A.hand * 0.7], e: add(F.SF, [-arm * 0.1, arm * 0.4]), k: 'flat' };
  C.eyes = w < 0.18 ? 'x' : 'slit'; C.glow = 1.3;
  return blend(blend(S, C, ss(0, 0.05, w)), stanceS(A, P, 0.84), ss(P.t1 - 0.12, P.t1, t));
}

// powerup (变身): hunched, clawing at the air, trembling harder and harder; at `at` he rears up and roars with his arms
// flung wide; then he settles into the new form's menacing stance (`big`: straight on into the beam)
function powerupS(A, P) {
  P = P.beam && !P.big ? { ...P, big: true } : P;
  const t = P.t, L = A.L, arm = A.arm, at = P.at ?? (P.t0 + P.t1) / 2, w = t - at;
  const S = stanceS(A, P, 0.84);
  const pre = clamp((t - P.t0) / Math.max(0.1, at - P.t0)), sh = (1.5 + 6 * pre * pre) * (w < 0 ? 1 : Math.max(0, 1 - w / 0.4)) * (P.big ? 1.4 : 1);
  const off = [sh * Math.sin(t * 63), sh * 0.7 * Math.cos(t * 57)];
  // hunched, clawing
  const H = { ...S, hip: [-L * 0.05, -L * 0.62], lean: 0.62, ankF: [L * 0.45, -A.ank], ankB: [-L * 0.48, -A.ank], pitchB: 0.4,
    tilt: 0.45, eyes: pre < 0.5 ? 'shut' : 'flare', glow: 1 + 1.5 * pre, off, blade: { ...S.blade, on: 0 } };
  const Fh = frame(A, H.hip, H.lean), cl = Math.sin(t * 9);
  H.hN = { h: add(Fh.SN, [arm * (0.55 + 0.12 * cl), arm * (0.25 - 0.15 * cl)]), e: add(Fh.SN, [arm * 0.1, arm * 0.55]), k: 'claw' };
  H.hF = { h: add(Fh.SF, [arm * (0.7 - 0.12 * cl), arm * (0.05 + 0.15 * cl)]), e: add(Fh.SF, [arm * 0.35, arm * 0.45]), k: 'claw' };
  // reared up, roaring, arms flung wide
  const Rr = { ...S, hip: [0, -L * 0.82], lean: -0.32, ankF: [L * 0.5, -A.ank], ankB: [-L * 0.5, -A.ank], tilt: -0.55, eyes: 'flare', glow: 2.6, roar: 1, off, blade: { ...S.blade, on: 0 } };
  const Fr = frame(A, Rr.hip, Rr.lean);
  Rr.hN = { h: add(Fr.SN, mul(dir(-2.55), arm * 0.96)), e: add(Fr.SN, [-arm * 0.4, 0]), k: 'claw' };
  Rr.hF = { h: add(Fr.SF, mul(dir(-0.55), arm * 0.96)), e: add(Fr.SF, [arm * 0.4, 0]), k: 'claw' };
  // the new form's menace: low, leaning in, claws out (the blade back in hand), or palms ready for the beam
  const M = { ...S, hip: [L * 0.04, -L * 0.7], lean: 0.32, ankF: [L * 0.52, -A.ank], ankB: [-L * 0.5, -A.ank], tilt: 0.12, eyes: 'slit', glow: 2, off: [0, 0] };
  const Fm = frame(A, M.hip, M.lean);
  if (P.big) { palmsOut(M, Fm, A, nrm([1, -0.04]), arm * 0.8); M.blade = { ...S.blade, on: 0 }; }
  else { M.hF = { h: add(Fm.SF, [arm * 0.85, arm * 0.05]), e: add(Fm.SF, [arm * 0.3, arm * 0.5]), k: 'claw' }; M.hN = { h: add(Fm.SN, [arm * 0.5, arm * 0.45]), e: add(Fm.SN, [0, arm * 0.6]), k: 'grip' }; M.blade = { ang: 0.35, hook: 1, on: 1, back: 0 }; }
  let out = blend(S, H, ss(P.t0, P.t0 + 0.2, t));
  if (w > -0.12) out = blend(out, Rr, ss(-0.12, 0, w));
  if (w > 0.35) out = blend(Rr, M, ss(0.35, Math.max(0.5, P.t1 - at - 0.05), w));
  out.roar = w > -0.05 && w < 0.5 ? 1 : 0;
  return out;
}

// blown (KO): thrown backwards, spinning slowly, and coming apart into red leaves from `at` on its own clock: the
// first parts go at ~0.2 s, the last at ~1.8 s — by 2 s he is gone (foe-fx drawFoeExtras draws the leaves)
export const KO_DIS = w => 1.0 * ss(0.15, 2.0, w);
function blownS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, w = Math.max(0, t - (P.at ?? P.t0));
  if (P.ko && (P.air ?? 0) < 30) {
    // knocked out on the ground (the game plays it after the roll): he is lifted off it, limp, head back, turning
    // slowly over backwards as the wind takes him apart
    const S = stanceS(A, { ...P, mv: 0, run: 0 }, 0.9), up = ss(0.05, 2.2, w), hip = [6 * Math.sin(t * 3) * up, -L * 0.95 - 170 * up];
    const K = { ...S, hip, lean: -0.22, tilt: -0.45, eyes: w < 0.4 ? 'x' : 'shut', glow: 0.8, spin: -0.5 * ss(0.3, 2.2, w), pv: [0, -A.TL * 0.4], snap: 0,
      ankF: add(hip, [L * 0.16, A.lt * 0.96]), ankB: add(hip, [-L * 0.08, A.lt * 0.9]), pitchF: 0.9, pitchB: 1.0 };
    const F = frame(A, hip, K.lean), sw = 0.12 * Math.sin(t * 2.6);
    K.hN = { h: add(F.SN, mul(dir(PI / 2 + 0.5 + sw), arm * 0.95)), e: add(F.SN, [-arm * 0.5, arm * 0.2]), k: 'open' };
    K.hF = { h: add(F.SF, mul(dir(PI / 2 - 0.35 - sw), arm * 0.95)), e: add(F.SF, [arm * 0.5, arm * 0.2]), k: 'open' };
    K.blade = { ang: PI / 2 + 0.3, hook: 1, on: w < 0.35 ? 1 : 0, back: 0 };
    K.dis = KO_DIS(w);
    return K;
  }
  const S = stanceS(A, P, 0.9), hip = [0, -L * 0.95], F = frame(A, hip, -0.6), wm = t * 11;
  const B = { ...S, hip, lean: -0.6, spin: -(1.4 * w + 0.6 * w * w), pv: [0, -A.TL * 0.4], eyes: w < 0.35 ? 'x' : 'wide', glow: 1.4, tilt: -0.4,
    ankF: add(hip, mul(dir(0.75 + 0.2 * Math.sin(wm)), A.lt * 0.97)), ankB: add(hip, mul(dir(2.0 + 0.2 * Math.sin(wm + 2)), A.lt * 0.95)), pitchF: 0.6, pitchB: 0.6,
    hN: { h: add(F.SN, mul(dir(-2.5 + 0.35 * Math.sin(wm + 1)), arm * 0.97)), e: add(F.SN, [-arm * 0.3, -arm * 0.6]), k: 'open' },
    hF: { h: add(F.SF, mul(dir(-0.7 + 0.35 * Math.sin(wm + 3)), arm * 0.97)), e: add(F.SF, [arm * 0.3, -arm * 0.6]), k: 'open' },
    blade: { ang: -0.6 + 3 * w, hook: 1, on: w < 0.3 ? 1 : 0, back: 0 } };
  B.dis = KO_DIS(w);
  return B;
}

function dropS(A, P) {
  const t = P.t, L = A.L, arm = A.arm;
  const S = stanceS(A, P, 0.84);
  const spinK = ss(-1.5, -0.05, t);
  const ball = ballPose(S, A); ball.spin = -2 * TAU * spinK; ball.eyes = 'narrow';
  // feet first, knees up, arms up: a cannonball about to hit
  const D = legsAir({ ...S }, A, 0.8, 1);
  const F = frame(A, D.hip, D.lean);
  D.hN = { h: add(F.SN, [-arm * 0.4, -arm * 0.85]), e: add(F.SN, [-arm * 0.45, -arm * 0.2]), k: 'grip' };
  D.hF = { h: add(F.SF, [arm * 0.4, -arm * 0.85]), e: add(F.SF, [arm * 0.45, -arm * 0.2]), k: 'open' };
  D.blade = { ang: -2.4, hook: 1, on: 1, back: 0 }; D.tilt = 0.3; D.eyes = 'slit'; D.glow = 1.5; D.lean = 0.1;
  const brace = { ...crouchS(A, P) };
  brace.hip = [0, -A.L * 0.7];
  let out = blend(ball, D, ss(-0.25, 0.0, t));
  out = blend(out, brace, ss(0.3, 0.45, t));
  if (t > -0.05) out.spin = 0;
  return out;
}

// in the air, coming down: legs reaching for the ground, the free arm out for balance, the blade ready
function reachDown(S, A) {
  const L = A.L, arm = A.arm;
  const D = { ...S, hip: [0, -L * 0.98], lean: 0.12, ankF: [L * 0.24, -A.ank - L * 0.12], ankB: [-L * 0.18, -A.ank - L * 0.03], pitchF: 0.35, pitchB: 0.5, eyes: 'slit', spin: 0 };
  const F = frame(A, D.hip, D.lean);
  D.hN = { h: add(F.SN, [arm * 0.55, -arm * 0.15]), e: add(F.SN, [arm * 0.1, arm * 0.45]), k: 'grip' };
  D.blade = { ang: -1.0, hook: 1, on: 1, back: 0 };
  D.hF = { h: add(F.SF, [-arm * 0.7, -arm * 0.3]), e: add(F.SF, [-arm * 0.3, arm * 0.2]), k: 'open' };
  return D;
}
const wingBeat = (t, f = 3.4) => ({ a: -2.75 + 1.0 * Math.sin(t * TAU * f), fold: 0 });

// down: flat on his back after the roll, head away from the other one, one knee up, the blade arm flung out
// (rocks once as he hits the ground)
function downS(A, P) {
  const t = P.t, L = A.L, arm = A.arm, w = t - P.t0;
  const S = base(A, { ...P, mv: 0, run: 0 }, 0.84);
  S.hip = [0, -L * 0.9]; S.lean = -0.08;
  S.ankF = [L * 0.36, -L * 0.3]; S.ankB = [L * 0.04, -A.ank]; S.pitchF = 0.2; S.pitchB = -0.3;
  const F = frame(A, S.hip, S.lean);
  S.hN = { h: add(F.SN, [-arm * 0.25, -arm * 0.9]), e: add(F.SN, [-arm * 0.5, -arm * 0.3]), k: 'grip' };
  S.hF = { h: add(F.SF, [arm * 0.5, arm * 0.6]), e: add(F.SF, [arm * 0.55, arm * 0.1]), k: 'open' };
  S.blade = { ang: -PI / 2 - 0.15, hook: 1, on: 1, back: 0 };
  S.spin = -PI / 2 + 0.16 * bump(w, 0, 0.05, 0.22); S.pv = [0, -A.TL * 0.3]; S.snap = 1;
  S.tilt = -0.25; S.eyes = w < 0.3 ? 'x' : 'spiral'; S.glow = 0.7;
  return S;
}

// ---- v5: the grab and the choke (锁喉). The monk's throat (monk.js throatOf: world px from his feet, his scale) in
// this rig's own frame: feet 0,0, facing right, at this figure's drawn scale (main.js: 1 + 0.15·power)
const onTwos = x => Math.floor(x * 15 + 1e-6) / 15;
// (each drawing is shown on two frames that place the figures 1/30 s apart: aim between the two)
export function throatTarget(P) {
  const PM = poseM(P.t), th = throatOf(PM), k = redScale(P.t), o = lerp(P.opp, poseR(P.t + 1 / 30).opp, 0.5);
  return [(o[0] + PM.dir * P.dir * th[0]) / k, (o[1] + th[1]) / k];
}
const squeezeK = (P, t) => { let j = 0; for (const s of P.squeeze ?? []) j = Math.max(j, bump(t - onTwos(s), 0, 0.03, 0.3)); return j; };
// the near hand closed on the throat, whatever the blends did; legs kept on the ground; the arm (demon) stretches
// to reach, so it is always held out nearly straight: at arm's length
function pinThroat(S, A, P) {
  S = { ...S, off: [0, 0], spin: 0 };
  const Tg = throatTarget(P), lt = A.lt * 0.985;
  for (const a of [S.ankF, S.ankB]) { const dx = a[0] - S.hip[0]; if (Math.abs(dx) < lt) S.hip = [S.hip[0], Math.max(S.hip[1], a[1] - Math.sqrt(lt * lt - dx * dx))]; }
  const F = frame(A, S.hip, S.lean), d = hyp(sub(Tg, F.SN));
  S.armN = Math.max(A.arm, d / 0.97);                              // (stretches only if he ever over-reaches)
  S.armBack = 1;
  S.hN = { h: Tg, e: add(lerp(F.SN, Tg, 0.5), [A.arm * 0.12, A.arm * 0.4]), k: 'throttle' };
  return S;
}

// grab: a coil, then a lunge (the track carries him ~310 px), the near hand shooting out for the throat; contact at
// `at` (on twos: the drawing that shows it)
function grabS(A, P) {
  const t = P.t, L = A.L, a0 = A.arm, at = onTwos(P.at ?? P.t1);
  const S = stanceS(A, { ...P, mv: 0, run: 0 }, 0.8);
  S.blade = { ...S.blade, on: 0 };
  const coil = ss(P.t0, P.t0 + 0.07, t), go = ss(P.t0 + 0.07, at, t);
  const C = { ...S, hip: [-L * 0.1, -L * 0.62], lean: 0.22, ankF: [L * 0.4, -A.ank], ankB: [-L * 0.55, -A.ank], pitchB: 0.4, tilt: 0.18, eyes: 'flare', glow: 2.2 };
  const Fc = frame(A, C.hip, C.lean);
  C.hN = { h: add(Fc.SN, [-a0 * 0.55, a0 * 0.15]), e: add(Fc.SN, [-a0 * 0.2, a0 * 0.55]), k: 'claw' };
  C.hF = { h: add(Fc.SF, [a0 * 0.55, a0 * 0.35]), e: add(Fc.SF, [a0 * 0.3, a0 * 0.5]), k: 'claw' };
  const G = { ...S, hip: [L * 0.2, -L * 0.66], lean: 0.55, ankF: [L * 0.85, -A.ank], ankB: [-L * 0.55, -A.ank], pitchB: 0.55, tilt: 0.02, eyes: 'flare', glow: 2.6 };
  const Fg = frame(A, G.hip, G.lean), Tg = throatTarget(P), d = nrm(sub(Tg, Fg.SN)), e = eOut(go), dT = hyp(sub(Tg, Fg.SN));
  const rch = go >= 1 ? dT : mix(a0 * 0.4, Math.min(dT, a0 * 1.3), e);           // the arm shoots out ahead of the body
  G.hN = { h: add(Fg.SN, mul(d, rch)), e: add(Fg.SN, [a0 * 0.2, a0 * 0.5]), k: go > 0.85 ? 'throttle' : 'claw' };
  G.armN = Math.max(a0, rch / 0.955);
  G.hF = { h: add(Fg.SF, [-a0 * 0.85, a0 * 0.15]), e: add(Fg.SF, [-a0 * 0.4, a0 * 0.4]), k: 'claw' };
  G.grip = 0;
  const out = blend(blend(S, C, coil), G, ss(0, 0.45, go));
  if (go > 0.04) { out.hN = G.hN; out.armN = G.armN; }            // the hand itself goes straight out (no blend)
  if (go > 0.15 && go < 0.98) out.smear = { c: Fg.SN, r0: a0 * 0.4, r1: hyp(sub(G.hN.h, Fg.SN)) + A.hand, a0: ang(d) - 0.18, a1: ang(d) + 0.04, flat: 1, thin: 1 };
  return out;
}

// choke: holding the monk up by the throat at arm's length, one arm; the other fist clenched, then raised in
// triumph. Gloating laugh after the lift, leaning into his face after the first squeeze, head thrown back in a roar at
// the peak (the lightning); from the golden light on (16.0) he strains: shaking, recoiling, shielding his eyes
function chokeS(A, P) {
  // game: g0 = the grab; P.peak (roar), P.strain (the monk starts powering up), P.m1 (his burst) are set live
  const t = P.t, L = A.L, a0 = A.arm, g0 = P.at ?? P.t0, pk = P.peak ?? g0 + 2.05, st0 = P.strain ?? 1e9, M1 = P.m1 ?? 1e9, end = st0 + 1.1;
  const sq = squeezeK(P, t);
  const laugh = ss(g0 + 0.4, g0 + 0.55, t) * (1 - ss(g0 + 1.0, g0 + 1.15, t));
  const lean = ss(g0 + 1.35, g0 + 1.5, t) * (1 - ss(pk - 0.2, pk - 0.08, t));
  const roar = ss(pk - 0.1, pk, t) * (1 - ss(pk + 0.6, pk + 0.8, t));
  const strain = ss(st0 - 0.05, st0 + 0.35, t), cower = ss(M1, M1 + 0.15, t);
  const S = stanceS(A, { ...P, mv: 0, run: 0 }, 0.84);
  Object.assign(S, { hip: [0, -L * 0.88], lean: -0.04, ankF: [L * 0.48, -A.ank], ankB: [-L * 0.42, -A.ank], pitchF: 0, pitchB: 0.3, tilt: 0.12, eyes: 'flare', glow: 2.2, grip: 0 });
  S.blade = { ...S.blade, on: 0 };
  const fist = F => ({ h: add(F.SF, [a0 * 0.3, a0 * 0.3]), e: add(F.SF, [-a0 * 0.15, a0 * 0.55]), k: 'fist' });
  let F = frame(A, S.hip, S.lean); S.hF = fist(F);
  // the gloating laugh: head bobbing back, maw open, the fist shaking
  const Lh = { ...S, lean: -0.12, tilt: -0.32 + 0.1 * Math.sin(t * 29), roar: 1 };
  F = frame(A, Lh.hip, Lh.lean); Lh.hF = { ...fist(F), h: add(F.SF, [a0 * 0.35 + 4 * Math.sin(t * 31), a0 * 0.1]) };
  // leaning into his face, snarling
  const Ln = { ...S, hip: [L * 0.04, -L * 0.82], lean: 0.12, tilt: 0.3, eyes: 'narrow', glow: 2.6 };
  F = frame(A, Ln.hip, Ln.lean); Ln.hF = { h: add(F.SF, [a0 * 0.2, a0 * 0.55]), e: add(F.SF, [-a0 * 0.3, a0 * 0.4]), k: 'claw' };
  // the roar: head thrown back, the free fist raised high in triumph
  const Rr = { ...S, hip: [0, -L * 0.86], lean: -0.1, tilt: -0.62, roar: 1, glow: 3, ankF: [L * 0.45, -A.ank], ankB: [-L * 0.45, -A.ank] };
  F = frame(A, Rr.hip, Rr.lean); Rr.hF = { h: add(F.SF, [-a0 * 0.72, -a0 * 0.62]), e: add(F.SF, [-a0 * 0.5, a0 * 0.05]), k: 'fist' };
  // straining against the golden light: recoiling, face turned from the glare behind the free forearm, shaking
  const sh = strain * (2 + 6 * ss(st0, end, t)), jx = sh * Math.sin(t * 61), jy = sh * 0.6 * Math.cos(t * 53);
  const Sn = { ...S, hip: [jx, -L * 0.82 + jy], lean: -0.12 - 0.04 * cower, tilt: 0.32, eyes: cower > 0.5 ? 'narrow' : 'flare', glow: 2.4, ankB: [-L * 0.6, -A.ank], pitchB: 0.5 };
  F = frame(A, Sn.hip, Sn.lean);
  Sn.hF = { h: add(F.hc, [A.D * (0.45 + 0.1 * cower), A.D * 0.2]), e: add(F.SF, [a0 * 0.6, a0 * 0.15]), k: 'open' }; Sn.farFront = 1;
  let out = S;
  if (laugh > 0) out = blend(out, Lh, laugh);
  if (lean > 0) out = blend(out, Ln, lean);
  if (roar > 0) out = blend(out, Rr, roar);
  if (strain > 0) out = blend(out, Sn, strain);
  out.roar = laugh > 0.5 && Math.sin(t * 29) > -0.6 || roar > 0.5 ? 1 : 0;
  out.farFront = strain > 0.5 ? 1 : 0;
  // each squeeze: the arm tightens (leaning in, shaking), the fingers dig in
  if (sq > 0) { out.lean += 0.08 * sq; out.hip = add(out.hip, [4 * sq * Math.sin(t * 67), 3 * sq * Math.cos(t * 59)]); out.eyes = 'flare'; out.glow = 3; }
  out.grip = sq;
  return pinThroat(out, A, P);
}

function actSpec(form, A, P, src) {
  const acts = src.acts;
  switch (P.act) {
    case 'drop': return dropS(A, P);
    case 'land': return landS(A, P);
    case 'slash': return slashS(A, P);
    case 'hurt': return hurtS(A, P);
    case 'flip': return flipS(A, P);
    case 'throw': return throwS(A, P);
    case 'run': return runS(A, P);
    case 'jump': return jumpS(A, P, form);
    case 'fly': return flyS(A, P);
    case 'tumble': {
      const pa = prevAct(acts, P);
      const s0 = pa && pa[2] !== 'tumble' ? actSpec(form, A, withAct(P, pa, pa[1] - 1e-4, src), src).spin : 0;
      return tumbleS(A, P, Number.isFinite(s0) ? s0 : 0);
    }
    case 'down': return downS(A, P);
    case 'getup': { const pa = prevAct(acts, P); return getupS(A, P, !!pa && pa[2] === 'down'); }
    case 'clone': return cloneS(A, P);
    case 'divekick': return divekickS(A, P);
    case 'clash': return clashS(A, P);
    case 'block': return blockS(A, P);
    case 'takeoff': return takeoffS(A, P);
    case 'hover': return hoverS(A, P);
    case 'dive': return diveS(A, P);
    case 'rise': return riseS(A, P);
    case 'charge': return chargeS(A, P);
    case 'blown': return blownS(A, P);
    case 'blast': return blastS(A, P);
    case 'powerup': return powerupS(A, P);
    case 'beam': return beamS(A, P);
    case 'blasted': return blastedS(A, P);
    case 'slide': return slideS(A, P);
    case 'grab': return grabS(A, P);
    case 'choke': return chokeS(A, P);
    case 'stance': default: {
      const S = runS(A, P);
      if (P.look === 'up') { S.tilt = -0.55; S.eyes = 'wide'; S.lean = Math.min(S.lean, 0.05); const F = frame(A, S.hip, S.lean); S.hN = { h: add(F.SN, [A.arm * 0.35, A.arm * 0.6]), e: add(F.SN, [0, A.arm * 0.5]), k: 'grip' }; S.blade = { ang: 1.2, hook: 1, on: 1, back: 0 }; }
      if (P.taunt) taunt(S, A, P);
      return S;
    }
  }
}
// the taunt: strutting backwards, head bobbing, beckoning "come on", the blade twirling round his finger
function taunt(S, A, P) {
  const t = P.t, arm = A.arm, k = ss(P.t0, P.t0 + 0.12, t) * (1 - ss(P.t1 - 0.12, P.t1, t));
  const F = frame(A, S.hip, -0.06);
  const T2 = { ...S, lean: -0.06, tilt: 0.2 * Math.sin(t * 10), eyes: 'narrow', glow: 1.2 };
  const curl = 0.5 + 0.5 * Math.sin(t * 16);
  T2.hF = { h: add(F.SF, [arm * (0.82 - 0.12 * curl), -arm * (0.25 + 0.1 * curl)]), e: add(F.SF, [arm * 0.35, arm * 0.4]), k: curl > 0.5 ? 'fist' : 'open' };
  T2.hN = { h: add(F.SN, [-arm * 0.1, -arm * 0.75]), e: add(F.SN, [-arm * 0.35, -arm * 0.1]), k: 'grip' };
  T2.blade = { ang: wrapA(t * 15), hook: 1, on: 1, back: 0 };
  Object.assign(S, blend(S, T2, k));
  if (k > 0.5) S.blade = T2.blade;
}

const BLEND_IN = { grab: 0.06, choke: 0.1, fly: 0.03, hurt: 0.03, blown: 0.22, slash: 0.07, getup: 0.08, tumble: 0.05, run: 0.14, stance: 0.12, land: 0.04,
  divekick: 0.08, clash: 0.04, block: 0.05, throw: 0.08, flip: 0.06, jump: 0.08, clone: 0.08, takeoff: 0.1, hover: 0.1, dive: 0.08, rise: 0.06, charge: 0.1, blast: 0.06, beam: 0.12, blasted: 0.03, slide: 0.03, powerup: 0.1, down: 0.07 };
const idxOf = (acts, t) => {
  if (!acts || !acts.length) return -1;
  for (let i = acts.length - 1; i >= 0; i--) if (t >= acts[i][0] && t < acts[i][1]) return i;
  return t < acts[0][0] ? 0 : acts.length - 1;
};
// the act this one cut in on (it ended exactly when this one started), if any
function prevAct(acts, P) {
  const i = idxOf(acts, P.t);
  if (i <= 0) return null;
  const a = acts[i - 1];
  return a && Math.abs(a[1] - P.t0) < 1e-6 && Math.abs(acts[i][0] - P.t0) < 1e-6 ? a : null;
}
// the pose of act `a` at time tt: as it was really drawn then (the pose history: open acts, the qi fill, height and
// speeds as they were), else rebuilt from the act list
function withAct(P, a, tt, src) {
  const [t0, t1, act, ex = {}] = a;
  const H = src && src.pose ? src.pose(tt) : null;
  if (H && H.act === act && Math.abs(H.t0 - t0) < 1e-6) return { ...H, t: tt, opp: H.opp ?? P.opp, power: H.power ?? P.power };
  return { t: tt, act, u: clamp((tt - t0) / (t1 - t0)), t0, t1, ...ex, dir: P.dir, v: P.v, vf: P.vf, air: P.air, vy: P.vy, mv: P.mv, run: P.run, ph: P.ph, opp: P.opp, power: P.power, push: P.push };
}
// 魔化: the demon forms bulk up (broader, bigger fists, a heavier scarf); main.js scales the whole figure
function bulk(form, pw) {
  const A = BUILD[form];
  if (!(pw > 0.001)) return A;
  const k1 = clamp(pw), k2 = clamp(pw - 1), kz = 1 + 0.3 * k1 + 0.22 * k2;
  return { ...A, dz: A.dz * kz, hand: A.hand * (1 + 0.25 * k1 + 0.15 * k2), sw: A.sw * (1 + 0.35 * k1 + 0.2 * k2) };
}
function spec(form, P, src) {
  const A = bulk(form, P.power ?? 0);
  let S = actSpec(form, A, P, src);
  const bl = BLEND_IN[P.act] ?? 0.1, w = P.t - P.t0;
  if (w < bl && w >= 0) {
    const pa = prevAct(src.acts, P);
    if (pa) {
      const S0 = actSpec(form, A, withAct(P, pa, pa[1] - 1e-4, src), src);
      S = blend(S0, S, ss(0, bl, w));
    }
  }
  if (P.act === 'choke' || (P.act === 'grab' && P.t >= onTwos(P.at ?? P.t1) - 1e-6)) S = pinThroat(S, A, P);
  return S;
}

// ---- the skeleton: the posed spec, the whole-body turn (flips, tumbles, dives) and the ground
export function skeleton(form, P, src = SRC) {
  const A = bulk(form, P.power ?? 0), S = spec(form, P, src), F = frame(A, S.hip, S.lean);
  const piv = add(S.hip, S.pv), c = Math.cos(S.spin), s = Math.sin(S.spin);
  const X0 = p => { const dx = p[0] - piv[0], dy = p[1] - piv[1]; return [piv[0] + dx * c - dy * s + S.off[0], piv[1] + dx * s + dy * c + S.off[1]]; };
  const R = A.D / 2;
  const J = [S.ankF, S.ankB, add(S.ankF, [A.fl * 0.9, A.ank]), add(S.ankB, [A.fl * 0.9, A.ank]), add(S.ankF, [-A.fl * 0.3, A.ank]), add(S.ankB, [-A.fl * 0.3, A.ank]),
    S.hip, F.N, add(F.hc, [0, R]), add(F.hc, [0, -R]), add(F.hc, [R, 0]), add(F.hc, [-R, 0]), S.hN.h, S.hF.h];
  if (S.blade.on > 0.5 && (S.snap > 0.5 || Math.abs(wrapA(S.spin)) > 0.3)) {   // rolling / lying: nor the kama
    const d = dir(S.blade.ang), n = mul(prp(d), S.blade.hook >= 0 ? 1 : -1), top = add(S.hN.h, mul(d, A.hl * 0.8));
    J.push(top, add(add(top, mul(d, -A.lb * 0.2)), mul(n, A.lb * 1.02)), add(S.hN.h, mul(d, -A.hl * 0.2)));
  }
  const rolling = S.snap > 0.5 || Math.abs(wrapA(S.spin)) > 0.3;
  if (rolling) {                                 // on his back or rolling: the trunk and the knees touch the ground too
    const kn = ank => ik(S.hip, ank, A.lt / 2, A.lt / 2, add(lerp(S.hip, ank, 0.5), [A.L, 0]))[0];
    J.push(F.bp(0, A.dz), F.bp(0, -A.dz), F.bp(A.TL * 0.5, A.dz), F.bp(A.TL * 0.5, -A.dz), F.bp(A.TL * 0.95, A.dz), F.bp(A.TL * 0.95, -A.dz), kn(S.ankF), kn(S.ankB), add(F.hc, [-A.D * 0.6, A.D * 0.2]));
  }
  for (let i = 0; i < J.length; i++) J[i] = X0(J[i]);
  let maxY = -1e9; for (const q of J) maxY = Math.max(maxY, q[1]);
  if (rolling) maxY += A.chibi ? 12 : 9;          // limbs have thickness
  const g = P.air ?? 0, dy = S.snap > 0.5 || maxY > g + 1 ? g - maxY : 0;
  const X = p => { const q = X0(p); return [q[0], q[1] + dy]; };
  const lN = S.armN ?? A.arm, rN = ik(F.SN, S.hN.h, lN * 0.48, lN * 0.52, S.hN.e), rF = ik(F.SF, S.hF.h, A.arm * 0.48, A.arm * 0.52, S.hF.e);
  const palm = r => add(r[1], mul(nrm(sub(r[1], r[0])), A.hand * 0.6));
  return { form, A, S, F, X, root: X(F.bp(A.TL * 0.93, -A.dz * 0.7)), c: X(F.bp(A.TL * 0.45, 0)), head: X(F.hc), hN: X(palm(rN)), hF: X(palm(rF)) };
}

// ---------------------------------------------------------------------------------------------------------------
// dressing the skeleton: parts in body coordinates (X turns them into his own frame)
function wingState(P) { return { grow: wingGrow(P), broken: false }; }

function drawBody(sk, P) {
  const { A, S, F, form } = sk, t = P.t, R = A.D / 2, dz = A.dz, L = A.L, { bp, TL, hc } = F;
  const parts = [];
  const fac = form === 1 ? { smooth: false } : {};
  const fill = (role, pts, o = {}) => parts.push({ role, pts, kind: 'fill', ...fac, ...o });
  const flat = (role, pts, o = {}) => parts.push({ role, pts, kind: 'flat', ...o });
  const line = (role, pts, w, o = {}) => parts.push({ role, pts, kind: 'stroke', w, ...o });
  const flut = k => Math.sin(t * 13 + k);

  // ---- arms and the blade
  const arm = (hs, Sh, l = A.arm) => { const [e, h] = ik(Sh, hs.h, l * 0.48, l * 0.52, hs.e); return { S: Sh, e, h, k: hs.k, pd: hs.pd }; };
  const aN = arm(S.hN, F.SN, S.armN ?? A.arm), aF = arm(S.hF, F.SF);
  const drawHand = (a, role) => {
    const { e, h, k } = a, d = nrm(sub(h, e)), r = A.hand * (A.chibi ? 1.2 : 1), an = ang(d), c = add(h, mul(d, r * 0.45));
    if (k === 'flat') { fill(role, ellipse(h[0] + r * 0.3, h[1], r * 1.4, r * 0.55, 12), { lw: 0.7 }); return; }
    if (k === 'throttle') {                        // closed round a throat at h: the palm on its front, four fingers
      const R2 = r * 0.95, fd = nrm([1, -0.12]), fn = prp(fd), cu = 0.25 + 0.25 * (S.grip ?? 0);   // wrapped across it
      fill(role, ellipse(...add(h, mul(fd, -R2 * 0.45)), R2 * 0.85, R2 * 0.66, 12, ang(fd)), { lw: 0.7 });
      for (const f of [-0.62, -0.2, 0.22, 0.62]) {
        const b = add(add(h, mul(fd, -R2 * 0.2)), mul(fn, f * R2 * 0.55)), q = add(b, mul(fd, R2 * (1.05 - 0.15 * Math.abs(f))));
        line(role, [b, q, add(add(q, mul(fd, -R2 * cu)), mul(fn, R2 * 0.3))], R2 * 0.3, { edge: true });
      }
      line(role, [add(h, add(mul(fd, -R2 * 0.6), mul(fn, -R2 * 0.5))), add(h, add(mul(fd, R2 * 0.05), mul(fn, -R2 * 0.85)))], R2 * 0.34, { edge: true });
      return;
    }
    if (k === 'claw') {                            // a demon's hand: fingers hooked into claws
      fill(role, ellipse(...add(h, mul(d, r * 0.5)), r * 1.15, r * 0.95, 12, ang(d)), { lw: 0.7 });
      for (const f of [-0.75, 0, 0.75]) {
        const b = add(add(h, mul(d, r * 1.1)), mul(prp(d), f * r * 0.7)), cd = nrm(add(d, mul(prp(d), f * 0.4)));
        line(role, [b, add(b, mul(cd, r * 0.9)), add(add(b, mul(cd, r * 1.3)), mul(prp(cd), r * 0.45))], r * 0.38, { edge: true });
      }
      return;
    }
    if (k === 'palm' || k === 'cup') {
      const pd = nrm(a.pd || d), pn = prp(pd), up = pn[1] < 0 ? pn : mul(pn, -1);
      const pc = add(h, mul(pd, r * 0.35));
      fill(role, ellipse(...add(pc, mul(up, r * 0.35)), r * 0.62, r * 1.3, 12, ang(pd)), { lw: 0.7 });
      line(role, [add(pc, mul(up, -r * 0.3)), add(add(pc, mul(up, -r * 0.75)), mul(pd, r * 0.55))], r * 0.45, { edge: true });
      return;
    }
    if (k === 'open') {
      fill(role, ellipse(...add(h, mul(d, r * 0.85)), r * 1.3, r * 0.62, 12, an), { lw: 0.7 });
      const up = prp(d)[1] < 0 ? prp(d) : mul(prp(d), -1);
      line(role, [add(h, mul(up, r * 0.4)), add(add(h, mul(up, r * 1.0)), mul(d, r * 0.5))], r * 0.5, { edge: true });
      return;
    }
    fill(role, ellipse(...c, r * 1.05, r * 0.9, 12, an), { lw: 0.7 });
    if (k === 'sign') line(role, [add(c, [0, -r * 0.4]), add(c, [r * 0.1, -r * 1.9])], r * 0.48, { edge: true });
  };
  const drawArm = (a, role, near) => {
    const ws = A.chibi ? [dz * 0.4 + 3, dz * 0.34 + 3, dz * 0.33 + 3] : [dz * 0.34 + 3, dz * 0.28 + 3, dz * 0.25 + 2];
    fill(near ? 'limb' : role, limb([a.S, a.e, a.h], ws), { lw: 0.8, ...(near ? { edgeRole: 'rim' } : {}) });
    const fd = nrm(sub(a.h, a.e)), fn = prp(fd);
    for (const s of [0.62, 0.78]) { const p = lerp(a.e, a.h, s); line('wrap', [add(p, mul(fn, ws[1] * 0.95)), add(add(p, mul(fn, -ws[1] * 0.95)), mul(fd, 5))], 2.4); }
    if (form === 4) fill('fin', [add(a.e, mul(fn, -ws[1] * 0.4)), add(add(a.e, mul(fd, -A.arm * 0.12)), mul(fn, -ws[1] * 2.6)), add(a.e, mul(fd, A.arm * 0.22))], { lw: 0.6 });
    if (near) armMarks(a);
    drawHand(a, near ? 'hand' : 'hand2');
    if (a === aF && S.star > 0.5) {                // the shuriken, held between the fingers
      const r = A.hand * (A.chibi ? 2.0 : 1.8), c = add(a.h, mul(nrm(sub(a.h, a.e)), A.hand * 0.6)), q = t * 3;
      fill('blade', Array.from({ length: 8 }, (_, i) => add(c, mul(dir(q + i * PI / 4), i % 2 ? r * 0.36 : r))), { smooth: false, lw: 0.6 });
      flat('ink', ellipse(c[0], c[1], r * 0.16, r * 0.16, 8));
    }
  };
  let BL = null;
  if (S.blade.on > 0.5) {
    const d = dir(S.blade.ang), n = mul(prp(d), S.blade.hook >= 0 ? 1 : -1), h = aN.h, hl = A.hl, lb = A.lb;
    const butt = add(h, mul(d, -hl * 0.2)), top = add(h, mul(d, hl * 0.8));
    const Q = (a, b) => add(add(top, mul(d, a)), mul(n, b));
    BL = { d, n, butt, top, Q, blade: [Q(7, -4), Q(lb * 0.2, lb * 0.28), Q(lb * 0.12, lb * 0.66), Q(-lb * 0.2, lb * 1.02), Q(-lb * 0.03, lb * 0.66), Q(-lb * 0.04, lb * 0.3), Q(-7, 2)] };
  }
  const drawBlade = () => {
    if (!BL) return;
    const { butt, top, Q, blade } = BL, lb = A.lb;
    line('handle', [butt, top], A.chibi ? 7 : 8, { edge: true });
    for (const s of [0.25, 0.4, 0.55]) { const p = lerp(butt, top, s); line('ink', [add(p, mul(BL.n, 4)), add(p, mul(BL.n, -4))], 1.6, { faint: true }); }
    fill('blade', blade, { lw: 0.8, smooth: true });
    line('edge', [Q(-lb * 0.15, lb * 0.93), Q(-lb * 0.01, lb * 0.64), Q(-lb * 0.02, lb * 0.3)], 2.2, { faint: true });
    fill('handle', ellipse(...top, 6, 6, 8), { lw: 0.5 });
  };

  // ---- legs
  const knee = ank => ik(S.hip, ank, A.lt / 2, A.lt / 2, add(lerp(S.hip, ank, 0.5), [L, 0]))[0];
  const drawLeg = (ank, pitch, role) => {
    const k = knee(ank), [, a] = ik(S.hip, ank, A.lt / 2, A.lt / 2, k);
    const ws = A.chibi ? [0.22 * L + 6, 0.16 * L + 5, 0.13 * L + 4.5] : form === 2 ? [0.15 * L + 7, 0.13 * L + 7, 0.15 * L + 8] : [0.12 * L + 5, 0.085 * L + 4, 0.06 * L + 3.5];
    fill(form === 2 ? (role === 'suit' ? 'hakama' : 'hakama2') : role === 'suit' ? 'limb' : role, limb([S.hip, k, a], ws), { lw: 0.8, ...(role === 'suit' ? { edgeRole: 'rim' } : {}) });
    const q = nrm(sub(a, k)), n = prp(q);
    if (form === 2) { for (const s of [-0.4, 0.3]) line('ink', [add(S.hip, mul(n, ws[0] * s)), add(lerp(k, a, 0.9), mul(n, ws[2] * s * 1.4))], 1.8, { faint: true }); }
    else for (let j = 1; j <= (A.chibi ? 1 : 3); j++) { const p = lerp(k, a, 0.3 + j * 0.16); line('wrap', [add(p, mul(n, ws[2] + 1.5)), add(add(p, mul(n, -ws[2] - 1.5)), mul(q, 6))], 2.4); }
    const fl = A.fl, an = A.ank, Pq = (x, y) => add(a, rot([x * fl, y * an], pitch));
    fill('foot', [Pq(-0.28, -0.4), Pq(0.22, -0.5), Pq(0.5, 0.15), Pq(0.92, 0.5), Pq(0.98, 0.95), Pq(-0.32, 0.95), Pq(-0.36, 0.3)], { lw: 0.7 });
    if (form !== 2) line('ink', [Pq(0.62, 0.35), Pq(0.66, 0.92)], 1.5, { faint: true });     // the tabi's split toe
    return k;
  };

  // ---- wings (crow-tengu)
  const W = wingState(P);
  const drawWing = far => {
    if (form !== 3 || W.grow <= 0.01) return;
    const root = bp(TL * 0.8, -dz * 0.55), broken = W.broken, Lw = 300 * W.grow * (broken ? 0.32 : 1);
    const a = S.wing.a + (far ? -0.26 : 0), fold = S.wing.fold, l1 = Lw * 0.32, l2 = Lw * 0.3 * (1 - 0.25 * fold);
    const elbow = add(root, mul(dir(a), l1)), bend = 0.3 + fold * 2.1, wrist = add(elbow, mul(dir(a + bend), l2));
    const role = far ? 'wing2' : 'wing', N = broken ? 4 : 9;
    for (let k = 0; k < N; k++) {
      const s = k / (N - 1), b = s < 0.5 ? lerp(root, elbow, s * 2) : lerp(elbow, wrist, (s - 0.5) * 2);
      const th = mix(a - PI / 2 + 0.25 + fold * 1.3, a + bend * 0.6 - 0.15, Math.pow(s, 1.3)) + 0.05 * Math.sin(t * 9 + k);
      const len = Lw * mix(0.34, 0.58, s) * (broken ? (0.4 + 0.6 * hsh(k * 3.3)) : 1) * (1 - 0.25 * fold), wd = Lw * 0.05 + 4, d = dir(th), n = prp(d);
      const tip = add(b, mul(d, len));
      fill(role, [add(b, mul(n, wd)), add(add(b, mul(d, len * 0.55)), mul(n, wd * 1.1)), tip, broken ? add(tip, add(mul(n, -wd), mul(d, -8))) : add(add(b, mul(d, len * 0.55)), mul(n, -wd * 1.1)), add(b, mul(n, -wd))], { lw: 0.6, smooth: !broken });
      line('quill', [b, add(b, mul(d, len * 0.8))], 1.6, { faint: true });
    }
    const cd = dir(a - PI / 2 + 0.3 + fold * 1.2);
    fill(role, [root, elbow, wrist, add(wrist, mul(cd, Lw * 0.1)), add(elbow, mul(cd, Lw * 0.18)), add(root, mul(cd, Lw * 0.16))], { lw: 0.7 });
  };

  // ---- torso
  const drawTorso = () => {
    const bf = A.chibi ? 1.12 : 1;
    const torso = [bp(TL * 0.98, dz * 0.45), bp(TL * 0.82, dz * 0.95 * bf), bp(TL * 0.55, dz * 0.9 * bf), bp(TL * 0.25, dz * 0.82 * bf), bp(TL * 0.02, dz * 0.92 * bf), bp(-TL * 0.1, dz * 0.7),
      bp(-TL * 0.12, -dz * 0.55), bp(TL * 0.02, -dz * 0.95), bp(TL * 0.35, -dz * 0.86), bp(TL * 0.7, -dz * 0.98), bp(TL * 0.95, -dz * 0.55)];
    fill('suit', torso);
    if (form === 1) {          // folds: a paper chest panel and the creases
      fill('paper', [bp(TL * 0.92, dz * 0.4), bp(TL * 0.6, dz * 0.9), bp(TL * 0.3, dz * 0.55), bp(TL * 0.6, dz * 0.05)], { lw: 0.6 });
      line('ink', [bp(TL * 0.98, -dz * 0.1), bp(TL * 0.05, dz * 0.25)], 1.4, { faint: true });
      line('ink', [bp(TL * 0.75, -dz * 0.95), bp(TL * 0.4, dz * 0.1), bp(TL * 0.05, -dz * 0.9)], 1.4, { faint: true });
    }
    if (form === 2) {          // kimono: the red under-collar
      line('trim', [bp(TL * 0.97, -dz * 0.25), bp(TL * 0.92, dz * 0.42), bp(TL * 0.55, dz * 0.82)], 6);
      line('ink', [bp(TL * 0.9, dz * 0.5), bp(TL * 0.3, dz * 0.8)], 2, { faint: true });
    }
    if (form === 3) {          // the feather mantle
      fill('wing', [bp(TL * 1.02, dz * 0.6), bp(TL * 0.86, dz * 1.15), bp(TL * 0.6, dz * 1.0), bp(TL * 0.68, dz * 0.65), bp(TL * 0.52, dz * 0.35), bp(TL * 0.62, 0),
        bp(TL * 0.46, -dz * 0.4), bp(TL * 0.58, -dz * 0.75), bp(TL * 0.4, -dz * 1.2), bp(TL * 0.78, -dz * 1.25), bp(TL * 1.0, -dz * 0.6)], { smooth: false, lw: 0.8 });
    }
    if (form === 4) {          // koi: white belly, scales, a dorsal fin
      fill('white', [bp(TL * 0.78, dz * 0.9), bp(TL * 0.45, dz * 0.92), bp(TL * 0.2, dz * 0.82), bp(TL * 0.3, dz * 0.3), bp(TL * 0.62, dz * 0.35)], { line: false, alpha: 0.9 });
      for (const s of [0.32, 0.5, 0.68, 0.84]) for (const f of [-0.62, -0.22, 0.18]) {
        const c = bp(TL * s, dz * (f + (s * 7 % 1) * 0.1)), r = dz * 0.2;
        line('scale', [add(c, [-r, -r * 0.2]), add(c, [0, r * 0.7]), add(c, [r, -r * 0.2])], 2, { faint: true });
      }
      fill('fin', [bp(TL * 0.82, -dz * 0.92), bp(TL * 0.75, -dz * 1.7), bp(TL * 0.5, -dz * 1.5), bp(TL * 0.36, -dz * 0.95)], { lw: 0.6 });
    }
    // the belt and its tails
    fill('belt', [bp(TL * 0.2, -dz * 0.99), bp(TL * 0.2, dz * 0.86 * bf), bp(TL * 0.06, dz * 0.92 * bf), bp(TL * 0.06, -dz * 0.98)], { smooth: false, lw: 0.7 });
    const kn = bp(TL * 0.13, -dz * 0.98);
    for (const j of [0, 1]) line('belt', [kn, add(kn, [-14 - 4 * j + 4 * flut(j), 12 + 6 * j]), add(kn, [-30 - 6 * j + 7 * flut(j + 2), 26 + 10 * j])], A.chibi ? 5 : 6);
    if (form !== 1 && form !== 2) line('ink', [bp(TL * 0.95, -dz * 0.3), bp(TL * 0.24, dz * 0.65)], 1.8, { faint: true });
  };

  // ---- the scarf round his neck (the tails are drawn behind everything, from the trail)
  const drawWrap = () => {
    fill('scarf', [bp(TL * 0.86, -dz * 0.8), bp(TL * 0.86, dz * 0.72), bp(TL * 1.03, dz * 0.62), bp(TL * 1.04, -dz * 0.72)], { lw: 0.8 });
    const k = bp(TL * 0.93, -dz * 0.78);
    fill('scarf2', ellipse(k[0], k[1], dz * 0.26 + 3, dz * 0.22 + 3, 10), { lw: 0.6 });
  };

  // ---- the head: hood and mask per form, glowing slit eyes
  const Wh = (x, y) => add(hc, rot([x * R, y * R], S.tilt));
  const circ = (sx = 1, sy = 1.02) => Array.from({ length: 30 }, (_, i) => { const a = i / 30 * TAU; return Wh(Math.cos(a) * sx, Math.sin(a) * sy); });
  const P2 = list => list.map(([x, y]) => Wh(x, y));
  const drawHead = () => {
    fill('suit', limb([F.N, lerp(F.N, hc, 0.55)], [dz * 0.32 + 3, dz * 0.3 + 3]), { lw: 0.6 });
    if (form === 0) {          // fox-mask kid: round hood, white fox mask with red markings, pointy ears
      fill('hood', circ());
      for (const j of [0, 1]) { const b = Wh(-0.92, -0.05 + 0.15 * j); line('hood', [b, add(b, [-18 + 5 * flut(j), 6 + 8 * j]), add(b, [-34 + 9 * flut(j + 1), 14 + 14 * j])], 9 - 2 * j, { edge: true }); }
      fill('mask', P2([[0.3, -0.85], [0.62, -0.62], [0.62, -1.3]]), { lw: 0.7 });
      fill('mask2', P2([[0.42, -0.78], [0.56, -0.66], [0.58, -1.08]]), { line: false });
      fill('mask', P2([[-0.15, -0.72], [0.35, -0.9], [0.8, -0.55], [1.0, -0.12], [1.3, 0.12], [1.33, 0.28], [1.1, 0.44], [0.7, 0.64], [0.25, 0.8], [-0.1, 0.64], [-0.3, 0.2]]));
      fill('mask', P2([[-0.38, -0.66], [0.08, -0.88], [-0.3, -1.5]]), { lw: 0.7 });
      fill('mask2', P2([[-0.26, -0.72], [-0.02, -0.84], [-0.26, -1.25]]), { line: false });
      line('mask2', P2([[-0.05, -0.38], [0.22, -0.55], [0.5, -0.45]]), 5);
      line('mask2', P2([[0.66, -0.45], [0.84, -0.52], [0.98, -0.36]]), 4);
      line('mask2', P2([[0.3, 0.4], [0.62, 0.36]]), 4);
      flat('ink', ellipse(...Wh(1.27, 0.2), R * 0.07, R * 0.06, 8));
      line('ink', P2([[0.95, 0.44], [1.12, 0.39]]), 2, { faint: true });
    } else if (form === 1) {   // origami: a folded paper head, a crest fold, a white face plate
      fill('hood', P2([[-0.55, -0.8], [-1.0, -1.45], [-0.05, -1.0]]), { lw: 0.7 });
      fill('hood', P2([[-0.95, 0.05], [-0.75, -0.72], [-0.05, -1.02], [0.7, -0.78], [1.02, -0.12], [0.92, 0.52], [0.3, 0.95], [-0.55, 0.78]]));
      line('ink', P2([[-0.05, -1.02], [0.1, 0.2], [0.3, 0.95]]), 1.4, { faint: true });
      line('ink', P2([[-0.75, -0.72], [0.1, 0.2], [0.92, 0.52]]), 1.4, { faint: true });
      fill('mask', P2([[0.08, -0.45], [0.98, -0.22], [1.06, 0.25], [0.62, 0.62], [0.22, 0.4]]), { lw: 0.7 });
      line('ink', P2([[0.08, -0.45], [0.62, 0.62]]), 1.3, { faint: true });
      line('ink', P2([[-1.25, -0.25], [1.3, -0.42]]), 1, { faint: true });
    } else if (form === 2) {   // ronin: topknot, red oni half-mask with horns and fangs, black cloth below
      fill('hood', circ(1, 1.02));
      const hb = Wh(-0.8, -0.38);
      line('trim', [hb, add(hb, [-22 + 6 * flut(1), 4]), add(hb, [-44 + 10 * flut(2), 12 + 4 * flut(3)])], 7, { edge: true });
      fill('hair', ellipse(...Wh(-0.2, -1.0), R * 0.34, R * 0.2, 12, S.tilt - 0.2), { lw: 0.6 });
      line('hair', P2([[-0.25, -1.05], [0.15, -1.25], [0.42, -1.12]]), R * 0.16, { edge: true });
      fill('horn', P2([[0.05, -0.8], [-0.12, -1.45], [0.32, -0.88]]), { lw: 0.7 });
      fill('horn', P2([[0.55, -0.86], [0.68, -1.32], [0.8, -0.7]]), { lw: 0.7 });
      fill('mask', P2([[-0.15, -0.82], [0.45, -0.94], [0.95, -0.56], [1.12, -0.06], [1.16, 0.2], [0.85, 0.22], [0.55, 0.12], [0.2, 0.2], [-0.12, 0.06]]));
      line('ink', P2([[0.05, -0.34], [0.45, -0.3], [0.98, -0.42]]), 5);
      fill('horn', P2([[0.68, 0.18], [0.75, 0.44], [0.84, 0.18]]), { lw: 0.5 });
      fill('horn', P2([[0.96, 0.18], [1.0, 0.38], [1.07, 0.17]]), { lw: 0.5 });
    } else if (form === 3) {   // crow-tengu: feather crest, little black cap, a long beak
      fill('wing', P2([[-0.6, -0.75], [-1.3, -0.95], [-0.88, -0.55], [-1.4, -0.42], [-0.92, -0.18], [-1.3, 0.08], [-0.82, 0.15]]), { smooth: false, lw: 0.7 });
      fill('hood', circ());
      fill('beak', P2([[0.05, -0.92], [0.25, -1.36], [0.52, -0.9]]), { lw: 0.6, smooth: false });
      fill('mask', P2([[0.08, -0.62], [0.85, -0.58], [1.05, -0.1], [0.96, 0.32], [0.5, 0.42], [0.1, 0.26]]), { lw: 0.7 });
      fill('beak', P2([[0.72, -0.3], [1.4, -0.08], [2.05, 0.26], [1.97, 0.4], [1.4, 0.34], [0.78, 0.4]]), { lw: 0.8 });
      line('ink', P2([[0.86, 0.18], [1.5, 0.2], [1.97, 0.33]]), 1.6, { faint: true });
    } else if (form === 4) {   // koi: red hood with white patches, a fin crest, white face and two barbels
      fill('fin', P2([[-0.6, -0.78], [-0.38, -1.52], [0.02, -1.4], [0.28, -1.16], [0.32, -0.9]]), { lw: 0.6 });
      for (const s of [0.25, 0.5, 0.75]) line('scale', [Wh(mix(-0.55, 0.3, s), mix(-0.82, -0.9, s)), Wh(mix(-0.4, 0.25, s), mix(-1.45, -1.18, s))], 1.4, { faint: true });
      fill('hood', circ());
      fill('white', ellipse(...Wh(-0.42, -0.42), R * 0.34, R * 0.24, 12, S.tilt + 0.4), { line: false, alpha: 0.9 });
      fill('white', ellipse(...Wh(-0.55, 0.3), R * 0.2, R * 0.16, 10, S.tilt), { line: false, alpha: 0.9 });
      fill('mask', P2([[0.12, 0.05], [0.95, -0.06], [1.1, 0.22], [0.9, 0.55], [0.45, 0.72], [0.1, 0.5]]), { lw: 0.7 });
      for (const [x, y, j] of [[1.0, 0.36, 0], [0.86, 0.46, 1]]) line('scale', [Wh(x, y), Wh(x + 0.25, y + 0.22), add(Wh(x + 0.18, y + 0.55), [5 * flut(j + 4), 0])], 2.6);
    } else {                   // red shadow: flame-tipped hood, a dark void face
      fill('hood', P2([[-0.55, -0.72], [-1.0, -1.38], [-0.22, -0.95]]), { lw: 0.7 });
      fill('hood', P2([[0.12, -0.95], [0.2, -1.5], [0.52, -0.86]]), { lw: 0.7 });
      fill('hood', circ());
      fill('mask', P2([[0.05, -0.55], [0.8, -0.6], [1.06, -0.1], [0.98, 0.35], [0.55, 0.5], [0.1, 0.35]]), { lw: 0.7 });
    }
    drawEyes();
  };
  const EYE = [[0.2, -0.1, 0.12], [0.31, -0.1, 0.32], [0.25, -0.12, 0.05], [0.28, -0.14, 0.12], [0.25, -0.18, 0.12], [0.2, -0.12, 0.05]];
  const drawEyes = () => {
    const pk = clamp(P.power ?? 0), [ex, ey] = EYE[form], len = R * (A.chibi ? 0.4 : 0.36) * (1 + 0.22 * pk), th = R * (A.chibi ? 0.1 : 0.085) * (1 + 0.2 * pk), gl = S.glow + 1.3 * pk;
    for (const [x, y, s, side] of [[ex, ey, 1, 1], [ex + 0.5, ey - 0.04, 0.72, -1]]) {
      const c = Wh(x, y), a = S.tilt + side * 0.32, ln = len * s * (S.eyes === 'flare' ? 1.25 : 1);
      const lens = (t0, b0) => Array.from({ length: 14 }, (_, i) => {
        const u = i < 7 ? -1 + i / 3 : 1 - (i - 7) / 3, top = i < 7;
        const yy = top ? -t0 * (1 - u * u) : b0 * (1 - u * u);
        return add(c, rot([u * ln / 2, yy + (S.eyes === 'narrow' ? -t0 * 0.8 * (1 - u * u) * 0 + t0 * 0.6 * u * u : 0)], a));
      });
      if (S.eyes === 'x') { for (const sg of [1, -1]) line('eye', [add(c, rot([-ln * 0.3, -ln * 0.3 * sg], S.tilt)), add(c, rot([ln * 0.3, ln * 0.3 * sg], S.tilt))], 3.4 * s + 0.6); continue; }
      if (S.eyes === 'spiral') { const p = []; for (let i = 0; i <= 16; i++) { const q = i * 0.8 + t * 10, rr = ln * (0.04 + i * 0.022); p.push(add(c, [Math.cos(q) * rr, Math.sin(q) * rr])); } line('eye', p, 2.4); continue; }
      if (S.eyes === 'shut') { line('eye', [add(c, rot([-ln * 0.45, 0], a)), add(c, rot([0, th * 0.5], a)), add(c, rot([ln * 0.45, 0], a))], 3); continue; }
      const gs = Math.min(gl, 2.2);
      flat('glow', ellipse(...c, ln * (0.5 + 0.12 * gs), th * (1.3 + 0.6 * gs), 14, a), { alpha: Math.min(0.6, 0.22 * gl) });
      if (S.eyes === 'wide') { flat('eye', ellipse(...c, th * 1.8 * s, th * 2.0, 12, 0)); continue; }
      if (S.eyes === 'narrow') { flat('eye', lens(th * 0.55, th * 0.3)); continue; }
      flat('eye', lens(th * 1.1, th * 0.45));
      if (S.eyes === 'flare') for (const k of [-1, 1]) line('glow', [add(c, rot([k * ln * 0.55, 0], a)), add(c, rot([k * ln * 1.15, -th * 1.5], a))], 2.4, { alpha: 0.8 });
    }
  };

  // ---- 魔化 (demon) dressing, growing with P.power: 1 = first form, 2 = the giant
  const pw = P.power ?? 0, k1 = clamp(pw), k2 = clamp(pw - 1);
  const spikes = () => {                         // a spiky ridge down his back and on his shoulders
    if (k1 < 0.02) return;
    for (let i = 0; i < 5 + Math.round(2 * k2); i++) {
      const s = TL * (0.28 + 0.7 * i / (4 + 2 * k2)), len = (12 + 10 * hsh(i * 3.1) + 16 * k2) * k1 * (form === 0 ? 0.7 : 1), f = -dz * 0.92;
      fill('spike', [bp(s - 10, f + 2), bp(s + 7 + len * 0.4, f - len), bp(s + 10, f + 2)], { smooth: false, lw: 0.6 });
    }
  };
  const tongue = (P0, d, h, w, wob) => {        // a flame tongue standing on P0, rising along d
    const n = prp(d), Q = (a, b) => add(add(P0, mul(d, a * h)), mul(n, b * w));
    return [Q(0, -1), Q(0.35, -0.75 + wob), Q(0.6, -0.15), Q(1, 0.25 + wob), Q(0.62, 0.35), Q(0.45, 0.9 - wob), Q(0.2, 0.8), Q(0, 1)];
  };
  const markings = () => {                       // black-red flames licking up from the belt and along the forearms
    if (k1 < 0.05) return;
    const up = nrm(sub(bp(1, 0), bp(0, 0)));
    for (const [f, hh] of [[-0.45, 0.55], [0.1, 0.75], [0.6, 0.5]]) {
      const P0 = bp(TL * 0.2, dz * f);
      fill('mark', tongue(P0, up, TL * hh * (0.5 + 0.5 * k1) * (1 + 0.25 * k2), dz * 0.36, 0.15 * Math.sin(t * 9 + f * 5)), { lw: 0.5, alpha: 0.95 * Math.min(1, k1 * 1.5) });
    }
  };
  const armMarks = a => {
    if (k1 < 0.05) return;
    const d = nrm(sub(a.e, a.h)), P0 = lerp(a.h, a.e, 0.12);
    fill('mark', tongue(P0, d, hyp(sub(a.e, a.h)) * 0.75 * k1, dz * 0.2, 0.15 * Math.sin(t * 8)), { lw: 0.5 });
    const out = nrm(sub(a.e, lerp(a.S, a.h, 0.5))), len = (14 + 14 * k2) * k1;   // an elbow spike
    fill('spike', [add(a.e, mul(prp(out), 7)), add(a.e, mul(out, len + 8)), add(a.e, mul(prp(out), -7))], { smooth: false, lw: 0.6 });
  };
  const horns = () => {
    if (k1 < 0.02) return;
    const h = k1 * (1 + 0.45 * k2);
    const horn = (b0, b1, tip, bend) => fill('dhorn', P2([b0, [mix(b0[0], tip[0], 0.5) - bend, mix(b0[1], tip[1], 0.5)], tip, [mix(b1[0], tip[0], 0.55) - bend * 0.6, mix(b1[1], tip[1], 0.55)], b1]), { lw: 0.8 });
    horn([0.3, -0.88], [0.6, -0.72], [0.15 - 0.25 * h, -1.05 - 0.8 * h], -0.12);
    horn([-0.3, -0.85], [0.05, -0.98], [-0.6 - 0.35 * h, -1.15 - 0.85 * h], 0.15);
    if (k2 > 0.02) {                             // the giant: a crown of horns and a third eye
      for (const [bx, by, tx, ty] of [[-0.75, -0.55, -1.35, -0.9], [-0.92, -0.15, -1.55, -0.3], [0.62, -0.6, 0.95, -1.15]]) {
        fill('dhorn', P2([[bx - 0.08, by + 0.06], [mix(bx, tx, k2), mix(by, ty, k2)], [bx + 0.1, by - 0.06]]), { smooth: false, lw: 0.6 });
      }
      const c = Wh(0.5, -0.55), ln = R * 0.44 * k2;
      flat('glow', ellipse(...c, R * 0.22 * k2, ln * 0.85, 12, S.tilt), { alpha: 0.6 });
      flat('eye', Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return add(c, rot([Math.cos(a) * R * 0.085 * k2, Math.sin(a) * ln * 0.5], S.tilt)); }));
    }
  };
  const roar = () => {                           // the mask splits into a jagged roaring maw
    if (!(S.roar > 0.5)) return;
    const m = [[0.55, 0.22], [0.75, 0.15], [1.02, 0.12], [1.08, 0.42], [0.85, 0.62], [0.55, 0.5]];
    fill('maw', P2(m), { lw: 0.7 });
    for (const [x, y, dy] of [[0.68, 0.19, 0.14], [0.84, 0.15, 0.15], [0.97, 0.14, 0.13], [0.7, 0.55, -0.13], [0.88, 0.57, -0.14]]) fill('fang', P2([[x - 0.05, y], [x, y + dy], [x + 0.05, y]]), { smooth: false, lw: 0.4 });
  };
  const blaze = () => {                          // flames streaming back off the eyes
    if (k1 < 0.05 || ['x', 'spiral', 'shut'].includes(S.eyes)) return;
    const [ex, ey] = EYE[form];
    for (const [x, y, s] of [[ex - 0.12, ey - 0.02, 1], [ex + 0.4, ey - 0.08, 0.7]]) {
      const wv = 0.08 * Math.sin(t * 17 + x * 9);
      line('glow', [Wh(x, y), Wh(x - 0.35 * s - 0.2 * k1, y - 0.12 + wv), Wh(x - 0.7 * s - 0.35 * k1, y - 0.3 - wv)], 3.2 * s + 2 * k2, { alpha: 0.85, knock: false });
    }
  };

  // ======================== assemble, back to front ========================
  drawWing(true);
  if (BL && S.blade.back > 0.5) drawBlade();
  if (!BL) {
    const b0 = bp(TL * 0.22, -dz * 0.9), b1 = bp(-TL * 0.25, -dz * 1.5), dd = nrm(sub(b1, b0));
    line('handle', [b0, b1], A.chibi ? 6 : 7, { edge: true });
    const q = add(b1, mul(prp(dd), -A.lb * 0.15));
    fill('blade', [b1, add(b1, mul(prp(dd), -A.lb * 0.6)), add(add(b1, mul(prp(dd), -A.lb * 0.75)), mul(dd, -A.lb * 0.18)), add(q, mul(dd, -4))], { lw: 0.7 });
  }
  if (!(S.farFront > 0.5)) drawArm(aF, 'suit2', false);
  const kB = drawLeg(S.ankB, S.pitchB, 'suit2');
  drawLeg(S.ankF, S.pitchF, 'suit');
  spikes();
  drawTorso();
  markings();
  drawWing(false);
  drawWrap();
  const armBack = (S.armBack ?? 0) > 0.5;          // v5 choke: the holding arm passes behind his head (his face stays seen)
  if (armBack) drawArm(aN, 'suit', true);
  drawHead();
  horns();
  roar();
  blaze();
  if (S.farFront > 0.5) drawArm(aF, 'suit', true);
  if (BL && !(S.blade.back > 0.5)) drawBlade();
  if (!armBack) drawArm(aN, 'suit', true);
  if (S.smear) {
    const m = S.smear;
    flat('smear', crescent(m.c, m.r0 + (m.r1 - m.r0) * 0.35, m.r1, m.a0, m.a1, m.flat), { alpha: 0.4, knock: false });
    for (const [k, w] of [[0.98, 4], [0.86, 3], [0.74, 2.2]]) {
      const r = mix(m.r0, m.r1, k), pts = [], n = 10, a0 = mix(m.a0, m.a1, 1 - k * 0.9);
      for (let j = 0; j <= n; j++) { const a = mix(a0, m.a1, j / n); pts.push(add(m.c, [Math.cos(a) * r, Math.sin(a) * r * m.flat])); }
      line('smear', pts, w, { alpha: 0.85, knock: false });
    }
  }
  if (S.stars > 0.02) {
    for (let k = 0; k < 4; k++) {
      const a = t * 5 + k * PI / 2, c = add(hc, [Math.cos(a) * R * 1.05, -R * 1.2 + Math.sin(a) * R * 0.28]), s = (A.chibi ? 16 : 13) * S.stars * (0.7 + 0.3 * Math.sin(a));
      fill('star', Array.from({ length: 10 }, (_, i) => add(c, mul(dir(i * PI / 5 - PI / 2), i % 2 ? s * 0.45 : s))), { smooth: false, lw: 0.6 });
    }
  }
  void kB;
  return parts;
}

// ---- the scarf tails: a ribbon laid along where the back of his neck has just been (so it streams after every
// dash, flip and tumble), blown back a little, fluttering, always the same length
function resample(pts, Ls, N, fall) {
  const out = [pts[0]], step = Ls / N;
  let i = 0, acc = 0, pos = pts[0], lastD = fall;
  for (let j = 1; j <= N; j++) {
    let need = step;
    while (need > 0) {
      if (i >= pts.length - 1) { pos = add(pos, mul(lastD, need)); need = 0; break; }
      const seg = sub(pts[i + 1], pos), l = hyp(seg);
      if (l >= need) { pos = add(pos, mul(seg, need / l)); lastD = nrm(seg); need = 0; }
      else { need -= l; pos = pts[i + 1]; i++; if (l > 1e-3) lastD = nrm(seg); }
    }
    out.push(pos); acc += step;
  }
  return out;
}
function ribbon(c, wf) {
  const n = c.length, Ls = [], Rs = [];
  for (let j = 0; j < n; j++) {
    const d = nrm(sub(c[Math.min(j + 1, n - 1)], c[Math.max(j - 1, 0)])), q = prp(d), w = wf(j / (n - 1));
    Ls.push(add(c[j], mul(q, w))); Rs.push(sub(c[j], mul(q, w)));
  }
  return [...Ls, ...Rs.reverse()];
}
// torn and flame-like: the ribbon's two edges go ragged independently
const saw = x => { const f = x - Math.floor(x); return f < 0.5 ? f * 2 - 0.5 : 0.5 - (f - 0.5) * 2 * 1.6; };
function ribbon2(c, wl, wr) {
  const n = c.length, Ls = [], Rs = [];
  for (let j = 0; j < n; j++) {
    const d = nrm(sub(c[Math.min(j + 1, n - 1)], c[Math.max(j - 1, 0)])), q = prp(d), u = j / (n - 1);
    Ls.push(add(c[j], mul(q, Math.max(0.5, wl(u))))); Rs.push(sub(c[j], mul(q, Math.max(0.5, wr(u)))));
  }
  return [...Ls, ...Rs.reverse()];
}
function scarfTails(sk, P, src) {
  const { A, form } = sk, K = 7, dt = 0.03, x0 = src.x(P.t), y0 = src.y(P.t), pts = [sk.root];
  if (sk.S.dis > 1.2) return [];
  for (let k = 1; k <= K; k++) {
    const tk = P.t - k * dt, Pk = src.pose(tk), s = skeleton(form, Pk, src);
    const q = [(src.x(tk) + Pk.dir * s.root[0] - x0) * P.dir, src.y(tk) + s.root[1] - y0];
    // the wind blows it back (his own -x) and it floats up a little; the trail does the rest
    pts.push(add(q, [-A.sl * 0.075 * k, -1.2 * k + 3 * Math.sin(P.t * 7 + k)]));
  }
  const out = [], t = P.t, sw = A.sw;
  for (const [j, Ls, ph, droop] of [[0, A.sl, 0, 0], [1, A.sl * 0.58, 1.7, 0.35]]) {
    const base = droop ? pts.map((p, k) => add(p, [0, droop * k * A.sl * 0.04])) : pts;
    const NS = (P.power ?? 0) > 0.02 ? 24 : 12;
    let c = resample(base, Ls, NS, [-1, 0.1]);
    c = c.map((p, i) => {
      if (!i) return p;
      const d = nrm(sub(p, c[i - 1])), q = prp(d), a = (i / NS) ** 1.3 * (A.chibi ? 5 : 7);
      return add(p, mul(q, a * Math.sin(t * 11 - i * 0.6 * 12 / NS + ph)));
    });
    const wf = form === 4 ? u => sw * (0.55 + 0.25 * u + 1.6 * ss(0.72, 1, u) * (1 - (u > 0.97 ? 0.8 : 0))) * (j ? 0.85 : 1)
      : u => sw * (0.6 + 0.4 * Math.min(1, u * 4)) * (1 - 0.3 * u) * (1 - 0.55 * ss(0.8, 1, u)) * (j ? 0.85 : 1);
    const tk = clamp(P.power ?? 0);
    const poly = tk > 0.02 ? ribbon2(c, u => wf(u) * (1 + tk * 0.9 * saw(u * 7 + t * 2 + j * 0.3)), u => wf(u) * (1 + tk * 0.7 * saw(u * 6 + t * 2.4 + 0.5 + j * 0.3))) : ribbon(c, wf);
    out.push({ role: j ? 'scarf2' : 'scarf', kind: 'fill', pts: poly, lw: 0.8, smooth: form !== 1 });
    if (form === 1 && NS === 12) for (let i = 2; i < 12; i += 2) out.push({ role: 'ink', kind: 'stroke', w: 1.3, faint: true, pts: [poly[i], poly[poly.length - 1 - i]] });
    else out.push({ role: 'scarf2', kind: 'stroke', w: 2, faint: true, pts: c.slice(1, 10) });
  }
  return out;
}

// the parts fall away one by one (the leaves are drawn in foe-fx.js where each goes)
function dissolve(parts, d) {
  return parts.map((p, i) => {
    const th = 0.12 + 0.8 * hsh(i * 3.71 + 1.3) + (p.role === 'scarf' || p.role === 'scarf2' ? -0.1 : 0);
    const a = clamp((th - d) / 0.12);
    return a <= 0.03 ? null : a < 1 ? { ...p, alpha: (p.alpha ?? 1) * a } : p;
  }).filter(Boolean);
}

export const SRC = { pose: poseR, x: XR, y: YR, acts: ACTS_R };
// a fixed pose seen as its own past (no trail): for drawing him outside the fight (the clone afterimages)
export const stillSrc = P => ({ pose: t => ({ ...P, t }), x: () => 0, y: () => 0, acts: [[P.t0, P.t1, P.act, {}]] });
// the red one in form `form` (= the sheet he is drawn in), pose P (world.js poseR); src: where his past poses come
// from (the scarf follows them) — the sketch clones pass their own
export function rig(form, P, src = SRC) {
  const sk = skeleton(form, P, src);
  let parts = drawBody(sk, P).map(p => ({ ...p, pts: p.pts.map(sk.X) }));
  parts = [...scarfTails(sk, P, src), ...parts];
  if (sk.S.dis > 0) parts = dissolve(parts, sk.S.dis);
  return parts;
}
// where his body is (world coordinates), for the effects
export function joints(t, form, src = SRC) {
  const P = src.pose(t), sk = skeleton(form, P, src), x0 = src.x(t), y0 = src.y(t);
  const W = p => [x0 + P.dir * p[0], y0 + p[1]];
  return { P, sk, c: W(sk.c), head: W(sk.head), hN: W(sk.hN), hF: W(sk.hF), root: W(sk.root), spin: sk.S.spin * P.dir, lean: sk.S.lean * P.dir, dis: sk.S.dis, A: sk.A };
}
export { BUILD };
// the point between his palms (where his qi comes out: charge, blast, beam, powerup), in his own figure coordinates
// (feet 0,0, facing right); during `throw` it is the throwing hand (where the shuriken leaves from)
export function foeHands(form, P, src = SRC) {
  const sk = skeleton(form, P, src);
  return P.act === 'throw' ? sk.hF : lerp(sk.hN, sk.hF, 0.5);
}
