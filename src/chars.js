// Props and side characters that react to the fight (owned by the scenery work). Version 2: the fight goes both
// ways, so each prop's state is a function of t alone: a thing broken at its beat stays broken whenever the fight
// passes it again. chars(g, sheet, t, C, withMedium, layer): g arrives in screen space; everything here is drawn in
// world coordinates (translate by -C) through withMedium so it wears the sheet's medium. layer 'back' is behind
// the fighters, 'front' in front of them. Beat-bound props are placed from scene-place.js (it reads the tracks).
import { hash, rng, clamp } from '../kit/core.js';
import { gy, XM, XR, AIRM, AIRR, HITS } from './film.js';
import { MEDIA } from './media.js';
import { path, ellipse, rect, blob } from './tex.js';
import { wash } from '../kit/brush.js';
import {
  lerp, smooth, keyed, F, dot, rot, drawWhale, blinkAt, WHOLE, jolt, since, hopOn,
  rabbit, flyer, birdie, mouse, squirrel, owl, monkey, frog, crow, hen, chick, cat,
} from './scene-kit.js';
import { P0, P1, P2, P3, P4, P5, TB, tIn, beamWind, meetAt, POWERS, powerOf, powerGust, windAt, tremble } from './scene-place.js';
import { bookFlat } from './scenes.js';

const MED = ['crayon', 'pencil', 'woodcut', 'charcoal', 'water', 'chalk'];
const ALL = ['clang', 'bonk', 'hit', 'big', 'land', 'bolt', 'whoosh', 'qi', 'qiclash', 'power'];
const BIG = ['big', 'land', 'bolt', 'qi', 'qiclash', 'power'];
const PW = TB.power;
const ss = (a, b, x) => smooth((x - a) / (b - a));
const boil = t => Math.floor(t * 15) % 5 + 1;
const mid = t => (XM(t) + XR(t)) / 2;

// a thrown thing: from (x0, y0) with velocity (vx, vy) under gravity until it meets the ground (gy + off) at x.
function thrown(x0, y0, vx, vy, w, tau, off = 0, G = 2400) {
  let tl = 0.4, xl = x0;
  for (let i = 0; i < 4; i++) { const dy = gy(xl) + off - y0; tl = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * dy))) / G; xl = x0 + vx * tl; }
  if (tau < tl) return { x: x0 + vx * tau, y: y0 + vy * tau + 0.5 * G * tau * tau, a: w * tau, down: false, tau: 0 };
  return { x: xl, y: gy(xl) + off, a: w * tl, down: true, tau: tau - tl };
}
const settle = (a, tau, rest = 0) => { const k = Math.round((a - rest) / Math.PI), tgt = rest + k * Math.PI; return lerp(a, tgt, ss(0, 0.12, tau)) + 0.12 * Math.exp(-tau / 0.1) * Math.sin(tau * 40); };
// something knocked over about its foot: angle from 0 to `to` over d seconds after t0, with a bounce
const topple = (t, t0, to, d = 0.4) => { const u = t - t0; if (u <= 0) return 0; if (u < d) return to * (u / d) ** 2; return to - Math.sign(to) * 0.08 * Math.exp(-(u - d) / 0.1) * Math.abs(Math.sin((u - d) * 30)); };
// skid marks: two smudged lines from xa toward xb, drawn in as the slide happens
function skid(q, M, xa, xb, t0, t1, t, col, w = 3, seed = 0) {
  if (t < t0) return;
  const x = lerp(xa, xb, clamp((t - t0) / (t1 - t0)));
  for (const [d, a] of [[4, 0.8], [14, 0.55]]) M.stroke(q, [[xa, gy(xa) + d], [(xa + x) / 2, gy((xa + x) / 2) + d + 1], [x, gy(x) + d]], col, w, seed + d, a);
}

// ===============================================================================================================
// 0 · crayon meadow: the monk's qi flight skids in here; the baby charges qi and blasts the red one away
const CRAY = { ink: '#3a2d5c' };
const HENS = [[1270, '#fdfbf4', -1], [1380, '#f2c27a', -1], [1480, '#fdfbf4', 1], [1560, '#f2c27a', 1]];
const AUD0 = [[640, 'chick', 1], [700, 'chick', 1], [1150, 'rabbit', 1], [1720, 'chick', -1], [2050, 'hen', -1], [2150, 'chick', -1]];
const FLOWERS0 = Array.from({ length: 16 }, (_, k) => [1180 + k * 34 + 14 * hash(k), 10 + 40 * hash(k * 3), ['#e0453a', '#ffd43e', '#ef7fb2', '#ffffff', '#8a6ae0'][k % 5]]);
// qi wind on the meadow: the charge pushes outward round the monk, the blast gusts to the right
function wind0(x, t) {
  const [c0, c1] = P0.CHARGE, d = x - 1330;
  let w = 0;
  if (t > c0 && t < P0.BLAST + 0.3) w += 0.6 * ss(c0, c1, t) * Math.sign(d) * Math.exp(-Math.abs(d) / 350) * (1 - ss(P0.BLAST, P0.BLAST + 0.3, t));
  const u = t - P0.BLAST; if (u > 0 && u < 1.2 && d > -50) w += 1.1 * Math.exp(-u / 0.35) * Math.exp(-Math.max(0, d) / 900);
  return w;
}
function back0(q, t) {
  const M = MEDIA.crayon, tt = Math.floor(t * 15) / 15, [f0, f1] = P0.FURROW;
  // the furrow he ploughs skidding in, heels first, and the dirt heaped along it
  if (t > P0.TOUCH) {
    const xe = Math.max(f1, Math.min(f0, XM(t))), b = x => gy(x);
    const band = [[f0, b(f0) + 6], ...[0.25, 0.5, 0.75].map(u => { const x = lerp(f0, xe, u); return [x, b(x) + 2]; }), [xe, b(xe) + 4], [xe - 10, b(xe) + 16], ...[0.75, 0.5, 0.25].map(u => { const x = lerp(f0, xe, u); return [x, b(x) + 26]; }), [f0, b(f0) + 18]];
    M.fill(q, band, '#8b5a2b', 1); M.outline(q, band, true, 2, { color: '#5a3a1c', w: 3 });
    for (let k = 0; k < 9; k++) { const x = lerp(f0, xe, (k + 0.5) / 9); M.fill(q, ellipse(x, b(x) + 30, 18, 8, 10), '#a06a3a', 3 + k); M.fill(q, ellipse(x + 10, b(x) - 4, 14, 7, 10), '#a06a3a', 13 + k); }
  }
  // flowers along the path: they lean in the qi wind, the skid flattens the ones it passes
  FLOWERS0.forEach(([x, d, c], k) => {
    const flatT = x < P0.FURROW[0] && x > P0.FURROW[1] - 20 ? tIn(x, XM, P0.TOUCH - 0.2, 4.5) : 99, flat = ss(flatT, flatT + 0.06, t);
    const lean = clamp(wind0(x, t) + 0.15 * hopOn(t, BIG, 0.4), -1.2, 1.2), a = flat > 0 ? -1.45 * flat : lean + 0.06 * Math.sin(t * 2 + k);
    q.save(); q.translate(x, gy(x) + d); q.rotate(a);
    M.stroke(q, [[0, 0], [1, -46]], '#2f7a34', 4, 30 + k);
    M.fill(q, ellipse(0, -52, 12, 11, 12), c, 40 + k); M.outline(q, ellipse(0, -52, 12, 11, 12), true, 60 + k, { w: 2.5 });
    dot(q, 0, -52, 4, '#f7a531');
    q.restore();
  });
  // the scarecrow: the red one, thrown right by the baby's blast, clips it; the hat flies, it spins on its post
  {
    const x = P0.SCARE, b = gy(x) - 12, us = t - P0.SCARE_T, spin = us > 0 ? Math.cos(Math.min(us, 1.2) * 11 * Math.exp(-us * 0.6)) : 1;
    const wob = us > 0 ? 0.12 * Math.exp(-us / 0.5) * Math.sin(us * 18) : 0.02 * Math.sin(t * 1.7) + 0.1 * wind0(x, t);
    q.save(); q.translate(x, b); q.rotate(wob);
    M.stroke(q, [[0, 0], [0, -300]], '#8b5a2b', 9, 80);
    q.save(); q.scale(spin, 1);
    const coat = [[-34, -110], [-40, -230], [40, -230], [34, -110], [14, -126], [0, -112], [-14, -126]]; M.fill(q, coat, '#4a6ad0', 81); M.outline(q, coat, true, 82);
    M.stroke(q, [[-130, -220], [130, -220]], '#8b5a2b', 8, 83);
    M.fill(q, rect(-120, -236, -40, -206), '#e0453a', 84); M.fill(q, rect(40, -236, 120, -206), '#e0453a', 85);
    M.fill(q, ellipse(0, -268, 34, 36, 18), '#f2c94a', 86); M.outline(q, ellipse(0, -268, 34, 36, 18), true, 87);
    for (const ex of [-9, 9]) { M.stroke(q, [[ex - 3, -276], [ex + 3, -270]], CRAY.ink, 3.5, 88 + ex); M.stroke(q, [[ex + 3, -276], [ex - 3, -270]], CRAY.ink, 3.5, 89 + ex); }
    M.stroke(q, [[-14, -254], [-4, -250], [6, -254], [14, -250]], CRAY.ink, 3, 90);
    q.restore(); q.restore();
    const hat = (hx, hy, a) => { q.save(); q.translate(hx, hy); q.rotate(a); const h = [[-50, 0], [50, 0], [26, -10], [20, -50], [-20, -50], [-26, -10]]; M.fill(q, h, '#c9802c', 91, { smooth: false }); M.outline(q, h, true, 92, { w: 3 }); M.stroke(q, [[-22, -14], [22, -14]], '#e0453a', 6, 93); q.restore(); };
    if (us <= 0) hat(x, b - 296, wob);
    else { const p = thrown(x, b - 296, 560, -640, 9, us, -6); hat(p.x, p.y, p.down ? settle(p.a, p.tau) : p.a); }
  }
  // hens pecking where he comes down: they scatter both ways, then flap at every blast and contact
  HENS.forEach(([x0, col, d], k) => {
    const ts = P0.TOUCH - 0.15 + 0.05 * k, xr = x0 + d * (320 + 60 * k), panic = t > ts && t < ts + 1.1;
    const run2 = 6.85 + 0.05 * k, xf = xr + (d > 0 ? 260 : -160), fenceX = d > 0 ? Math.min(xf, 2240) : xf;
    const x = keyed([[ts, x0], [ts + 0.9, xr], [run2, xr], [run2 + 0.5, fenceX]], t);
    const up = d > 0 ? ss(run2, run2 + 0.5, t) : 0, y = lerp(gy(x) - 4, gy(x) - 16 - 90, up) - 60 * Math.sin(Math.PI * ss(run2, run2 + 0.5, t)) * (d > 0 ? 1 : 0.4) - (panic ? 16 * Math.abs(Math.sin(t * 22 + k)) : 0);
    const flap = panic ? 1 : clamp(hopOn(t, BIG, 0.6) + Math.abs(wind0(x, t)));
    q.save(); q.translate(x, y); q.scale((t > ts ? d : -d) * 1.15, 1.15);
    hen(q, M, { body: col, ink: CRAY.ink, wing: col === '#fdfbf4' ? '#efe4cc' : '#e0a860', tail: '#8a5a3a' }, 100 + k * 13, { peck: t < ts ? Math.max(0, Math.sin(tt * 7 + k * 2)) : 0, flap, f: tt * 30 + k });
    q.restore();
  });
  // the rabbit nibbling by the fence: it bolts when he lands and sits up toward us, watching
  {
    const t0 = P0.LAND, x = keyed([[t0, 1760], [t0 + 0.9, 1180]], t), moving = t > t0 && t < t0 + 0.9;
    const y = lerp(gy(1760) + 30, gy(1180) + 150, ss(t0, t0 + 0.9, t)) - (moving ? 40 * Math.abs(Math.sin((t - t0) * 10)) : 0);
    q.save(); q.translate(x, y); q.scale(moving ? -1.2 : 1.2, 1.2);
    rabbit(q, M, { fur: '#fbf8f0', ink: CRAY.ink, nose: '#ef7fb2' }, 160, { hop: moving ? 0 : hopOn(t, ALL, 0.35) * 0.7, look: t > t0 + 0.9 ? 0.5 : 0 });
    q.restore();
  }
  // sparrows on the fence: off when he lands, off again at the blast
  [[1620, P0.LAND], [1700, P0.LAND + 0.06], [2190, P0.BLAST + 0.1], [2240, P0.BLAST + 0.16]].forEach(([x0, tf], k) => {
    const u = clamp((t - tf) / 1.3), y0 = gy(x0) - 16 - 92;
    q.save(); q.translate(x0 + (k % 2 ? -1 : 1) * 380 * u + 160 * u, y0 - 520 * u * (2 - u));
    if (u <= 0) birdie(q, M, { body: '#5a9cf0', breast: '#ffd43e', ink: CRAY.ink }, 170 + k, { peck: Math.max(0, Math.sin(tt * 6 + k * 2)) * 0.5 });
    else flyer(q, M, CRAY, 180 + k, tt * 24 + k, 1.2);
    q.restore();
  });
  // the audience in the grass toward us: they hop at every contact, ears blown back by the qi
  AUD0.forEach(([x, kind], k) => {
    const y = gy(x) + 148 + 10 * (k % 2), h = clamp(hopOn(t, ALL, 0.32, 0.04 * k) * 0.6 + hopOn(t, BIG, 0.5, 0.04 * k)), d = mid(t) > x ? 1 : -1;
    q.save(); q.translate(x, y); q.scale(d * 1.1, 1.1);
    if (kind === 'chick') chick(q, M, { body: '#ffd43e', ink: CRAY.ink }, 200 + k, { hop: h * 0.8, f: tt * 30 });
    else if (kind === 'rabbit') rabbit(q, M, { fur: k % 2 ? '#d8c0a0' : '#fbf8f0', ink: CRAY.ink, nose: '#ef7fb2' }, 210 + k, { hop: h * 0.8, look: 0.3 + 0.6 * Math.abs(wind0(x, t)) });
    else { q.translate(0, -50 * h); hen(q, M, { body: '#e0a860', ink: CRAY.ink, tail: '#8a5a3a' }, 220 + k, { flap: h }); }
    q.restore();
  });
}
function front0(q, t) {
  const M = MEDIA.crayon, u0 = t - P0.TOUCH;
  if (u0 < 0 || u0 > 2.4) return;
  // clods kicked up along the skid
  for (let k = 0; k < 16; k++) {
    const tk = P0.TOUCH + 0.035 * k, x0 = XM(tk), p = thrown(x0, gy(x0), -(150 + 300 * hash(k)), -(400 + 500 * hash(k * 1.7)), 12 * (hash(k * 2) - 0.5), t - tk, 20 + 30 * hash(k * 5));
    if (t < tk || (p.down && p.tau > 0.5)) continue;
    const s = 7 + 7 * hash(k * 4); q.save(); q.translate(p.x, p.y); q.rotate(p.a); M.fill(q, ellipse(0, 0, s * 1.3, s, 10), k % 3 ? '#8b5a2b' : '#5fae44', 300 + k); q.restore();
  }
  // the dust he raises, rolling along low and fading
  for (let k = 0; k < 10; k++) {
    const tk = P0.TOUCH + 0.05 * k, v = t - tk; if (v < 0) continue;
    const x = XM(Math.min(tk, 4.45)) - 40 * v, y = gy(x) - 10 - 40 * ss(0, 1, v) - 20 * hash(k), r = 30 + 60 * ss(0, 1.2, v), a = (1 - ss(0.3, 1.6, v)) * 0.8;
    if (a <= 0.02) continue;
    M.fill(q, ellipse(x, y, r, r * 0.65, 18), '#e9d6b0', 320 + k, { alpha: a, gap: 5.5 });
  }
}

// ===============================================================================================================
// 1 · pencil book city: his flight knocks the top off a tall stack; the red one is thrown into a pile (it bursts)
const PEN = { ink: '#38383e' };
const TINTS = ['#b5584a', '#5876ad', '#8a8a90', '#78985a', '#a88a4a', '#8a6aa0', '#6a6a70', '#c07a50'];
function stackOf(x0, n, seed, wmin, wmax) {
  const r = rng(seed), out = []; let y = gy(x0) - 6;
  for (let k = 0; k < n; k++) { const w = wmin + r() * (wmax - wmin), h = 26 + r() * 14, x = x0 + (r() - 0.5) * 24; out.push({ x, y, w, h, a: (r() - 0.5) * 0.08, c: TINTS[(k + seed) % TINTS.length], s: seed * 10 + k * 7 }); y -= h - 1; }
  return out;
}
const TALL = stackOf(P1.TALL, 13, 203, 120, 160), PILE = stackOf(P1.PILE, 11, 201, 150, 230);
function burstStack(q, M, S, t, t0, keep, vx0, vxr, seed) {
  const u = t - t0;
  S.forEach((b, k) => {
    if (u <= 0 || k < keep) { const sh = u > 0 ? 18 * ss(0, 0.2, u) * Math.sign(vx0 + vxr / 2) : 0; bookFlat(M, q, b.x + sh * (k + 1) * 0.5, b.y, b.w, b.h, b.a, b.c, b.s); return; }
    const p = thrown(b.x, b.y - b.h / 2, vx0 + vxr * hash(k * 1.7 + seed), -(260 + 480 * hash(k * 2.3 + seed) + 15 * k), 14 * (hash(k * 5.1 + seed) - 0.5), u - 0.012 * (k - keep), -b.h / 2 + 2 + 40 * hash(k * 9 + seed));
    q.save(); q.translate(p.x, p.y); q.rotate(p.down ? settle(p.a, p.tau) : p.a);
    bookFlat(M, q, 0, b.h / 2, b.w, b.h, 0, b.c, b.s);
    q.restore();
  });
}
function pages(q, M, t, t0, x0, y0, dir, n, seed) {
  const ua = t - t0;
  for (let k = 0; k < n; k++) {
    const u = ua - 0.04 * k; if (u <= 0) continue;
    const xs = x0 + (hash(k + seed) - 0.5) * 160, ys = y0 - 160 * hash(k * 2 + seed), vx = dir * (120 + 260 * hash(k * 3 + seed));
    let x = xs + vx * (1 - Math.exp(-u * 1.2)) / 1.2 + 40 * Math.sin(u * 5 + k), y = ys - 380 * u * Math.exp(-u * 2.4) + 110 * u;
    const yl = gy(x) + 20 + 120 * hash(k * 7 + seed), down = y >= yl; if (down) y = yl;
    const fl = down ? 1 : Math.cos(u * 6 + k), a = down ? hash(k) * 2 : u * 2 + k, sz = 22;
    const pg = rot([[x - sz * fl, y - sz * 1.25], [x + sz * fl, y - sz * 1.25], [x + sz * fl, y + sz * 1.25], [x - sz * fl, y + sz * 1.25]], x, y, a * 0.5);
    const pts = down ? pg.map(([px, py]) => [px, y + (py - y) * 0.35]) : pg;
    q.fillStyle = '#fbfaf6'; q.fill(path(pts, true, false)); M.outline(q, pts, true, 400 + k + seed, { w: down ? 1.4 : 1.8 });
  }
}
function back1(q, t) {
  const M = MEDIA.pencil, tt = Math.floor(t * 15) / 15;
  // the tall stack: the monk, blasted left through the page, takes its top five books with him
  burstStack(q, M, TALL, t, P1.TALL_T, 8, -650, 380, 3);
  pages(q, M, t, P1.TALL_T, P1.TALL, gy(P1.TALL) - 260, -1, 8, 40);
  // the pile the red one is thrown into: it bursts, the books land all over the street
  burstStack(q, M, PILE, t, P1.PILE_T, 2, -100, 760, 0);
  pages(q, M, t, P1.PILE_T, P1.PILE, gy(P1.PILE) - 120, 1, 14, 0);
  // where he slid out of the page on his heels after the palm
  skid(q, M, P1.SKID[0], P1.SKID[1] + 40, P1.SKID[2], P1.SKID[3], t, '#38383e', 3, 450);
  // a squirrel in reading glasses on its stack: jumps at every contact
  {
    const [x0, n] = P1.STACKS[1], top = gy(x0) - 6 - n * 31, h = clamp(hopOn(t, ALL, 0.3) * 0.6 + hopOn(t, BIG, 0.5));
    q.save(); q.translate(x0 - 30, top - 40 * h); q.scale(-1.35, 1.35);
    squirrel(q, M, { fur: '#a0704a', tail: '#b07a50', belly: '#efe0c8', nut: '#f7f5ef', ink: PEN.ink }, 500, { nib: Math.sin(tt * 4) > 0.6 ? 1 : 0 });
    q.strokeStyle = PEN.ink; q.lineWidth = 1.6; for (const ex of [10, 20]) { q.beginPath(); q.arc(ex, -55, 5, 0, 7); q.stroke(); }
    if (h > 0.3) for (let k = 0; k < 3; k++) M.stroke(q, [[4 + k * 10, -84], [6 + k * 12, -100]], PEN.ink, 1.6, 502 + k);
    q.restore();
  }
  // an owl in glasses on the tall shelf, head turning to follow them
  {
    const [x0, x1, hgt] = P1.SHELVES[1], x = (x0 + x1) / 2, y = gy(x0) - 20 - hgt, h = hopOn(t, BIG, 0.5);
    q.save(); q.translate(x, y - 20 * h); q.scale(1.4, 1.4 * (1 + 0.1 * h));
    owl(q, M, { body: '#9a8a78', belly: '#ece4d4', ink: PEN.ink, beak: '#c8a040' }, 520, { turn: clamp((mid(t) - x) / 500, -1, 1), blink: blinkAt(t, 5) });
    q.restore();
  }
  // mice in the street toward us, each with a book, hopping at the hits
  [[2440, 1], [2600, 1], [2880, -1], [3130, -1], [3360, -1]].forEach(([x, d], k) => {
    const h = clamp(hopOn(t, ALL, 0.3, 0.03 * k) * 0.6 + hopOn(t, BIG, 0.45, 0.03 * k)), y = gy(x) + 150 + 12 * (k % 2) - 36 * h;
    q.save(); q.translate(x, y); q.scale(d * 1.4, 1.4); mouse(q, M, { fur: '#a8a4a0', ink: PEN.ink, ear: '#e8b0b0' }, 540 + k * 9, tt * 4 + k); q.restore();
  });
}

// ===============================================================================================================
// 2 · woodcut grove and training yard
const WOODC = '#dcaa62', BAMC = '#d6ad72';
// the live stalks whip away from every blast near them
const GROVE = Array.from({ length: 8 }, (_, k) => P2.GROVE[0] + k * (P2.GROVE[1] - P2.GROVE[0]) / 7 + 30 * (hash(k * 3.3) - 0.5));
const GROVE2 = [4330, 4430, 4515, 4785, 4870];   // round where the monk powers up (M1)
const WHIPS = (() => {
  const ev = [[TB.ballsMeet, P2.MEET, 1.3], [11.2, (XM(11.2) + XR(11.2)) / 2, 0.4], [0.4, (XM(0.4) + XR(0.4)) / 2, 0.35], [13.3, XR(13.3), 0.5], [2.45, XM(2.45), 0.5]];
  return ev;
})();
function whip(x, t) {
  let a = 0.015 * Math.sin(t * 1.3 + x * 0.01);
  for (const [t0, x0, s] of WHIPS) { const u = t - t0; if (u < 0 || u > 3) continue; a += s * 0.45 * Math.sign(x - x0 || 1) * Math.exp(-Math.abs(x - x0) / 380) * Math.exp(-u / 0.55) * Math.cos(u * 9); }
  // he is blasted left through the grove at the start: each stalk bends as he passes
  const tp = x < XM(2.45) && x > XM(2.75) ? tIn(x, XM, 2.45, 2.75) : null;
  if (tp !== null) { const u = t - tp; if (u > 0 && u < 2) a -= 0.35 * Math.exp(-u / 0.4) * Math.cos(u * 10); }
  // the power-ups: pulled in while he gathers, bent flat away at the burst, ringing after
  const pg = powerGust(x, t); a += 0.42 * clamp(pg, -1.6, 1.6);
  const um = t - PW.M1; if (um > 0 && um < 3) a += 0.25 * Math.sign(x - POWERS[1][2] || 1) * Math.exp(-Math.abs(x - POWERS[1][2]) / 500) * Math.exp(-um / 0.7) * Math.sin(um * 9);
  return a;
}
function stalk(q, M, x, t, k) {
  const b = gy(x) - 36, H = 1300, w = 24 + 6 * hash(k), a = whip(x, t), pts = [];
  for (let i = 0; i <= 12; i++) { const f = i / 12; pts.push([x + a * H * f * f * 0.8, b - H * f * (1 - 0.15 * a * a * f)]); }
  const L = pts.map(([px, py]) => [px - w / 2, py]), R = pts.map(([px, py]) => [px + w / 2, py]).reverse();
  M.fill(q, [...L, ...R], BAMC, 600 + k, { smooth: false }); M.outline(q, [...L, ...R], true, 601 + k, { w: 2, color: '#5a3a1c' });
  for (let i = 1; i < 12; i++) { const [px, py] = pts[i]; M.stroke(q, [[px - w / 2 - 2, py], [px + w / 2 + 2, py - 3]], '#5a3a1c', 2.6, 610 + i + k); }
  for (const i of [7, 9, 11]) { const [px, py] = pts[i]; for (let j = 0; j < 3; j++) { const d = (i + j + k) % 2 ? 1 : -1, L2 = 46 + 18 * hash(i + j + k), ang = 0.4 + 1.2 * a * d; const lf = [[px, py], [px + d * L2 * 0.5, py - 6 + ang * 8], [px + d * L2, py + 16 + ang * 20], [px + d * L2 * 0.5, py + 8]]; M.fill(q, lf, '#5a3a1c', 630 + i + j + k, { smooth: false, cuts: false }); } }
}
const DTRUNK = [[-22, 0], [-22, -290], [-17, -312], [-6, -320], [6, -320], [17, -312], [22, -290], [22, 0]];
const arm = (x, y, a, len) => [[0, -6], [-len, -7], [-len - 4, 0], [-len, 7], [0, 6]].map(([px, py]) => [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)]);
const DPIECES = [
  { polys: [[[-22, 60], [-22, -50], [-17, -72], [-6, -80], [6, -80], [17, -72], [22, -50], [22, 56], [10, 64], [0, 50], [-10, 62]], arm(-18, -20, -0.4, 84), arm(-18, 4, -0.26, 88)], c: [0, -240], v: [760, -900], w: 8, rest: Math.PI / 2, h: 22 },
  { polys: [arm(46, 0, 0, 96)], c: [-46, -170], v: [900, -560], w: -12, rest: 0, h: 7 },
  { polys: [[[-22, 46], [-22, -40], [-10, -32], [0, -44], [10, -34], [22, -40], [22, 40], [8, 50], [-6, 40]]], c: [0, -130], v: [560, -420], w: -6, rest: -Math.PI / 2, h: 22 },
  { polys: [[[-30, -20], [-70, 4], [-80, 52], [-66, 54], [-58, 14], [-30, 0]].map(([x, y]) => [x + 50, y])], c: [-50, -64], v: [320, -360], w: 7, rest: 0.3, h: 12 },
];
const DSTUMP = [[-22, 0], [-22, -92], [-10, -84], [0, -98], [12, -82], [22, -94], [22, 0]];
function wood(q, M, pts, seed, col = WOODC) {
  q.save(); q.strokeStyle = M.halo; q.lineWidth = 8; q.lineJoin = 'round'; q.stroke(path(pts, true, false)); q.restore();
  M.fill(q, pts, col, seed, { smooth: false }); M.outline(q, pts, true, seed + 1, { w: 3 });
}
function back2(q, t) {
  const M = MEDIA.woodcut, tt = Math.floor(t * 15) / 15;
  GROVE.forEach((x, k) => stalk(q, M, x, t, k));
  GROVE2.forEach((x, k) => stalk(q, M, x, t, k + 20));
  skid(q, M, P2.SKIDS[0][0], P2.SKIDS[0][1], P2.SKIDS[0][2], P2.SKIDS[0][3], t, M.ink, 3.5, 700);
  skid(q, M, P2.SKIDS[1][0], P2.SKIDS[1][1], P2.SKIDS[1][2], P2.SKIDS[1][3], t, M.ink, 3.5, 710);
  // the practice post behind the meeting point: the two balls' explosion knocks it flat
  {
    const x = P2.POST, b = gy(x) - 30, a = topple(t, TB.ballsMeet + 0.02, 1.5, 0.35);
    q.save(); q.translate(x, b); q.rotate(a);
    wood(q, M, rect(-14, -230, 14, 0), 720, '#c9955a');
    for (const [y, l] of [[-200, 70], [-150, 60], [-90, 74]]) wood(q, M, rect(-14 - l * (y % 100 ? 1 : 0), y - 7, 14 + l * (y % 100 ? 0 : 1), y + 7), 730 + y, '#c9955a');
    q.restore();
  }
  // the training dummy: rocks on near hits; the 13.3 thrust drives him straight through it
  {
    const x = P2.DUMMY, b = gy(x) - 10, ud = t - P2.DUMMY_T;
    if (ud <= 0) {
      const r = 0.05 * jolt(t, ['big', 'hit', 'clang', 'qi', 'qiclash'], 0.15) * Math.sin(t * 40);
      q.save(); q.translate(x, b); q.rotate(r);
      wood(q, M, DTRUNK, 740);
      for (const [ax, ay, a, len] of [[-18, -258, -0.42, 84], [-18, -236, -0.28, 88], [-18, -170, 0, 96]]) wood(q, M, arm(ax, ay, a, len), 750 + ay);
      wood(q, M, [[-18, -82], [-62, -58], [-74, -6], [-60, -4], [-52, -46], [-18, -62]], 760);
      for (let k = 0; k < 6; k++) M.stroke(q, [[-6, -30 - k * 46], [-4, -58 - k * 46]], M.ink, 2, 770 + k);
      q.restore();
    } else {
      q.save(); q.translate(x, b); wood(q, M, DSTUMP, 780); q.restore();
      DPIECES.forEach((P, i) => {
        const p = thrown(x + P.c[0], b + P.c[1], P.v[0], P.v[1], P.w, ud, -P.h);
        q.save(); q.translate(p.x, p.y); q.rotate(p.down ? settle(p.a, p.tau, P.rest) : p.a);
        P.polys.forEach((pl, j) => wood(q, M, pl, 790 + i * 10 + j));
        q.restore();
      });
      for (let k = 0; k < 14; k++) {
        const p = thrown(x, b - 150 - 100 * hash(k), (hash(k * 2) - 0.1) * 1100, -(300 + 700 * hash(k * 3)), 20 * (hash(k) - 0.5), ud, -3);
        if (p.down && p.tau > 1.2) continue;
        const sp = [[-14, -2], [14, -3], [16, 0], [14, 3], [-14, 2]];
        q.save(); q.translate(p.x, p.y); q.rotate(p.down ? settle(p.a, p.tau) : p.a); M.fill(q, sp, WOODC, 830 + k, { smooth: false }); M.outline(q, sp, true, 850 + k, { w: 1.6 }); q.restore();
      }
    }
  }
  // the staff rack: blasted back left, the monk crashes through it; it falls left, the staffs scatter
  {
    const x = P2.RACK, b = gy(x) - 30, ur = t - P2.RACK_T, a = topple(t, P2.RACK_T, -1.45, 0.4);
    q.save(); q.translate(x - 120, b); q.rotate(a); q.translate(120, 0);
    for (const dx of [-110, 110]) F(q, M, rect(dx - 9, -250, dx + 9, 0), M.ink, 870 + dx, { smooth: false, haloW: 6 });
    F(q, M, rect(-130, -236, 130, -220), M.ink, 872, { smooth: false, haloW: 6 });
    F(q, M, rect(-120, -60, 120, -46), M.ink, 873, { smooth: false, haloW: 6 });
    if (ur <= 0) for (let k = 0; k < 6; k++) { const xx = -80 + k * 30; M.stroke(q, [[xx, -50], [xx + 10, -330]], k % 2 ? '#9a6a34' : M.red, 6, 874 + k); }
    q.restore();
    if (ur > 0) for (let k = 0; k < 6; k++) {
      const p = thrown(x - 80 + k * 30, b - 190, -(250 + 400 * hash(k * 1.3)), -(300 + 300 * hash(k * 2.1)), (hash(k * 4) - 0.5) * 14, ur, 10 + 26 * hash(k * 7));
      q.save(); q.translate(p.x, p.y); q.rotate(p.down ? settle(p.a + 1.57, p.tau) : p.a + 1.57); M.stroke(q, [[-140, 0], [140, 0]], k % 2 ? '#9a6a34' : M.red, 6, 880 + k); q.restore();
    }
  }
  // the big drum: the point-blank palm throws the red one over it; it booms and goes over
  {
    const x = P2.DRUM, b = gy(x) - 26, a = topple(t, P2.DRUM_T, 1.35, 0.45), ub = t - P2.DRUM_T;
    q.save(); q.translate(x + 60, b); q.rotate(a); q.translate(-60, 0);
    for (const dx of [-60, 60]) M.stroke(q, [[dx, 0], [dx * 0.6, -120]], M.ink, 8, 890 + dx);
    const shake = ub > 0 && ub < 0.5 ? 6 * Math.sin(ub * 60) * (1 - ub / 0.5) : 0;
    F(q, M, ellipse(shake, -170, 90, 78, 30), M.red, 892, { haloW: 8, line: true });
    M.fill(q, ellipse(-30 + shake, -170, 30, 70, 24), M.halo, 893, { alpha: 0.9 }); M.outline(q, ellipse(-30 + shake, -170, 30, 70, 24), true, 894, { w: 3 });
    for (let k = 0; k < 10; k++) dot(q, -30 + shake + 27 * Math.cos(k / 10 * 6.28), -170 + 63 * Math.sin(k / 10 * 6.28), 3.5, M.ink);
    q.restore();
    if (ub > 0 && ub < 0.9) for (let k = 0; k < 3; k++) { const v = clamp(ub / 0.9 - k * 0.18); if (v <= 0) continue; q.save(); q.globalAlpha = 1 - v; q.strokeStyle = M.ink; q.lineWidth = 4; for (const a0 of [0, Math.PI]) { q.beginPath(); q.arc(x, b - 170, 100 + 160 * v, a0 - 0.5, a0 + 0.5); q.stroke(); } q.restore(); }
  }
  // the monkey: on the rack, claps at the dummy smash; leaps to the drum when the rack goes; down to the ground at the drum
  {
    // the monkey: on the rack (claps at the dummy smash); when the rack goes it leaps onto a bamboo stalk nearby
    // and clings there; it covers its eyes at the monk's golden burst (M1)
    const rackY = gy(P2.RACK) - 30 - 236, sx = GROVE2[0], stalkY = gy(sx) - 330, j1 = [P2.RACK_T - 0.3, P2.RACK_T + 0.15];
    const x = keyed([[j1[0], P2.RACK - 40], [j1[1], sx + 14]], t) + (t > j1[1] ? whip(sx, t) * 66 : 0);
    const y = t < j1[0] ? rackY : lerp(rackY, stalkY, ss(j1[0], j1[1], t)) - 160 * Math.sin(Math.PI * clamp((t - j1[0]) / 0.45));
    const j2 = [99, 99];
    const cover = t > PW.M1 - 0.7 && t < PW.M1 + 1.1, clap = !cover && ((t > P2.DUMMY_T + 0.1 && t < P2.DUMMY_T + 1.8) || t > j2[1] + 0.3), h = hopOn(t, BIG, 0.45) + 0.6 * powerOf(1, t) * Math.abs(Math.sin(t * 30));
    q.save(); q.translate(x, y - 24 * h); q.scale(1.35, 1.35);
    monkey(q, M, { fur: M.ink, face: '#e7a07a', ink: M.ink }, 900, { f: tt * 4, clap, cover });
    q.restore();
  }
  // birds flushed out of the grove at the clash, the explosion and the smash
  for (const [t0, x0, n, s0] of [[0.42, 4250, 5, 0], [TB.ballsMeet + 0.03, P2.MEET, 7, 10], [P2.DUMMY_T + 0.05, P2.DUMMY + 200, 5, 20], [P2.DRUM_T, P2.DRUM, 4, 30], [PW.M1 + 0.02, POWERS[1][2], 9, 40], [PW.M1 - 0.5, POWERS[1][2] + 300, 4, 50]]) {
    for (let k = 0; k < n; k++) {
      const u = (t - t0 - 0.04 * k) / 1.8; if (u <= 0 || u > 1) continue;
      const d = k % 2 ? 1 : -1, x = x0 + d * (80 + 900 * u) * (0.6 + 0.6 * hash(k + s0)), y = gy(x0) - 700 - 200 * hash(k) - 600 * u;
      q.save(); q.translate(x, y); flyer(q, M, { ink: M.ink }, 920 + k + s0, tt * 22 + k, 1.3); q.restore();
    }
  }
  // frogs toward us, jumping at every contact
  [[3650, 1], [4120, 1], [4560, -1], [4860, -1]].forEach(([x], k) => {
    const j = clamp(hopOn(t, ALL, 0.35, 0.03 * k) * 0.6 + hopOn(t, BIG, 0.5));
    q.save(); q.translate(x, gy(x) + 150 + (10 * k) % 20); q.scale((mid(t) > x ? 1 : -1) * 1.5, 1.5);
    frog(q, M, { body: M.ink, throat: M.red, ink: M.halo }, 960 + k, { puff: 0.5 + 0.5 * Math.sin(tt * 6 + k), jump: j * 0.5 });
    q.restore();
  });
}
function front2(q, t) {
  const M = MEDIA.woodcut;
  // bamboo leaves torn off by the explosion (12.5) and by the monk's golden burst (M1), whirling out and drifting down
  for (const [t0, X0, n, sp] of [[TB.ballsMeet, P2.MEET, 22, 1], [PW.M1, POWERS[1][2], 34, 1.5]]) { const u = t - t0;
  if (u > 0 && u < 3.5) for (let k = 0; k < n; k++) {
    const a = -Math.PI * hash(k * 2.7 + X0) * 1.1 + 0.05, v = (500 + 500 * hash(k)) * sp, x = X0 + Math.cos(a) * v * (1 - Math.exp(-u * 2)) / 2 + 30 * Math.sin(u * 4 + k);
    const y = gy(X0) - 300 - 300 * hash(k * 3) + Math.sin(a) * v * (1 - Math.exp(-u * 2)) / 2 + 120 * u;
    if (y > gy(x) + 40) continue;
    q.save(); q.translate(x, y); q.rotate(u * (4 + 4 * hash(k)) + k); q.scale(1.6, 1.6 * (0.4 + 0.6 * Math.abs(Math.sin(u * 5 + k))));
    q.fillStyle = k % 4 ? '#5a3a1c' : M.red; q.strokeStyle = M.halo; q.lineWidth = 3;
    q.beginPath(); q.moveTo(-16, 0); q.lineTo(0, -5); q.lineTo(16, 0); q.lineTo(0, 5); q.closePath(); q.stroke(); q.fill();
    q.restore();
  } }
}

// ===============================================================================================================
// 3 · charcoal storm
const CHAR = { body: '#1c1c1e', ink: '#1c1c1e', eye: '#d8d4cb', beak: '#2e2e30' };
const BRANCH_T = tIn(P3.TREE - 40, XR, 21.6, 22.7);     // thrown right through the storm, he snaps the tree's low branch
function back3(q, t) {
  const M = MEDIA.charcoal, tt = Math.floor(t * 15) / 15, tx = P3.TREE, tb = gy(tx);
  // the low branch: on the tree, then snapped off and lying under it
  {
    const ub = t - BRANCH_T, br = [[0, 0], [-56, -30], [-112, -60]];
    if (ub <= 0) { q.save(); q.translate(tx - 18, tb - 200); q.rotate(0.03 * Math.sin(t * 3)); M.stroke(q, br, '#2a2a2c', 9, 1000); q.restore(); }
    else { const p = thrown(tx - 70, tb - 230, 380, -200, 6, ub, -6); q.save(); q.translate(p.x, p.y); q.rotate(p.down ? settle(p.a + 0.49, p.tau) : p.a + 0.49); M.stroke(q, br.map(([a, b]) => [a + 56, b + 30]), '#2a2a2c', 9, 1000); q.restore(); }
  }
  // crows on the dead tree: they cling in the wind; the first bolt throws them off downwind
  [[tx - 196, tb - 378, 1.3, -1], [tx + 76, tb - 188, 1.35, 1], [tx - 146, tb - 466, 1.2, -1]].forEach(([x, y, s, f], k) => {
    const uf = clamp((t - PW.R1 - 0.05 * k) / 1.6);
    q.save();
    if (uf <= 0) { q.translate(x, y); q.scale(s * f, s); crow(q, M, CHAR, 1010 + k * 9, { caw: Math.sin(tt * 3 + k * 2) > 0.6 ? 1 : 0, tilt: 0.06 * Math.sin(t * 3 + k) + 0.2 * hopOn(t, BIG, 0.4) }); }
    else { q.translate(x - 1100 * uf * uf - 200 * uf, y - 300 * uf + 80 * Math.sin(uf * 6 + k)); q.scale(-s, s); crow(q, M, CHAR, 1040 + k, { fly: true, f: tt * 22 + k, caw: 1, tilt: 0.4 * Math.sin(uf * 9 + k) }); }
    q.restore();
  });
  // where the bolts struck: scorch, embers, smoke blown downwind
  BOLTS3.forEach(([tb0, x], j) => {
    const us = t - tb0; if (us <= 0) return;
    const b = gy(x);
    M.fill(q, ellipse(x, b + 10, 110, 16, 22), '#141415', 1060 + j, { alpha: 0.9 }); M.fill(q, ellipse(x, b + 10, 55, 8, 16), '#5a3a2a', 1062 + j);
    for (let k = 0; k < 6; k++) { const a = Math.PI * (k / 5), L = 90 + 50 * hash(k + j); M.stroke(q, [[x + Math.cos(a) * 66, b + 10 + Math.sin(a) * 8], [x + Math.cos(a) * L * 1.5, b + 12 + Math.sin(a) * 14]], '#141415', 3, 1064 + k + j * 7); }
    const fade = 1 - ss(1.5, 3, us);
    if (fade > 0) for (let k = 0; k < 10; k++) { const v = (us * 0.7 + hash(k + j)) % 1; blob(q, x - 260 * v * v - 30 * Math.sin(v * 6 + k), b - 10 - 300 * v, 30 + 60 * v, '#2a2a2c', 0.5 * (1 - v) * fade); }
    if (us < 0.8) for (let k = 0; k < 12; k++) { const p = us / 0.8, ang = -Math.PI * (0.1 + 0.8 * hash(k)), d = 260 * p * (0.5 + 0.5 * hash(k * 3)); dot(q, x + Math.cos(ang) * d, b + Math.sin(ang) * d + 300 * p * p, 4 * (1 - p) + 1, '#f4f2ec'); }
  });
  // a frog under a big leaf toward us, flinching at each bolt and each blast
  {
    const x = 5250, b = gy(x) + 160, h = clamp(hopOn(t, BIG, 0.4) + hopOn(t, ALL, 0.25) * 0.4);
    q.save(); q.translate(x, b); q.scale(1.5, 1.5);
    M.stroke(q, [[34, 0], [30, -60], [16, -96]], '#55534f', 4, 1080);
    const leaf = [[-60, -86], [-10, -116], [60, -110], [90, -84], [20, -90], [-30, -78]]; M.fill(q, leaf, '#6c7d64', 1081); M.outline(q, leaf, true, 1082, { w: 2.5 });
    q.translate(0, -16 * h);
    F(q, M, ellipse(10, -16, 26, 16, 16), '#7d8c70', 1083); F(q, M, ellipse(0, -32, 9, 9, 10), '#7d8c70', 1084); F(q, M, ellipse(20, -32, 9, 9, 10), '#7d8c70', 1085);
    const big = h > 0.3 ? 5.5 : 4; dot(q, 1, -32, big, '#1f1f21'); dot(q, 21, -32, big, '#1f1f21');
    if (h > 0.3) { dot(q, 2, -33, 1.6, '#e6e3dc'); dot(q, 22, -33, 1.6, '#e6e3dc'); }
    q.restore();
  }
}
const BOLTS3 = [[TB.bolts[0], P3.STRIKE[0]], [TB.bolts[1], P3.STRIKE[1]], [PW.R1, POWERS[0][2]]];

// ===============================================================================================================
// 4 · watercolour: the whale beside the causeway, the stone lantern at its end, skid marks of the beam struggle
const WS = 1.45, WH0 = TB.whale[0], WH1 = TB.whale[1];
function whale4(t) {
  const up = ss(WH0, WH0 + 0.6, t), dn = ss(WH1, WH1 + 0.7, t);
  const x = mid(Math.min(t, WH1 + 0.7)) + lerp(-420, 520, ss(WH0, WH1, t)) + 300 * dn;
  const y = gy(x) - 40 + 300 * (1 - up) + 300 * dn + 8 * Math.sin(t * 3);
  return [x, y, -0.04 + 0.03 * Math.sin(t * 2.6) + 0.35 * dn, 0.25 * Math.sin(t * 3.2) - 0.4 * dn];
}
function goldWash(q, t, x0, k = 1) {
  const p = powerOf(3, t) * k; if (p <= 0.01) return;
  const y0 = gy(x0) - 260, r = 500 + 900 * p;
  q.save(); q.globalCompositeOperation = 'lighter';
  const gr = q.createRadialGradient(x0, y0, 30, x0, y0, r);
  gr.addColorStop(0, `rgba(255,214,110,${0.55 * p})`); gr.addColorStop(0.4, `rgba(255,190,90,${0.3 * p})`); gr.addColorStop(1, 'rgba(255,190,90,0)');
  q.fillStyle = gr; q.fillRect(x0 - r, y0 - r, 2 * r, 2 * r);
  // rays across the clouds
  q.globalAlpha = 0.22 * p; q.fillStyle = '#ffe7a0';
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + t * 0.3, a0 = a - 0.04, a1 = a + 0.04, L = r * 1.4; q.beginPath(); q.moveTo(x0, y0); q.lineTo(x0 + Math.cos(a0) * L, y0 + Math.sin(a0) * L); q.lineTo(x0 + Math.cos(a1) * L, y0 + Math.sin(a1) * L); q.closePath(); q.fill(); }
  q.restore();
}
// M2: the whale breaches out of the gold-lit cloud sea behind him, a full leap
const BREACH = [TB.power.M2 - 0.45, TB.power.M2 + 0.75];
function breach(t) {
  const u = (t - BREACH[0]) / (BREACH[1] - BREACH[0]);
  if (u < 0 || u > 1) return null;
  const x0 = POWERS[3][2] - 420, x = x0 + 520 * u, y = gy(x0) - 30 + 300 - 1300 * u * (1 - u) * 2.1;
  return [x, y, -1.0 + 2.0 * u, 0.4 * Math.sin(t * 9)];
}
function back4(q, t, C, withMedium) {
  const M = MEDIA.water;
  goldWash(q, t, POWERS[3][2]);
  { const B4 = breach(t);
    if (B4) { const [wx, wy, wr, flap] = B4, surf = x => gy(x) - 34;
      q.save(); q.beginPath(); q.moveTo(wx - 1400, surf(wx - 1400)); q.lineTo(wx + 1400, surf(wx + 1400)); q.lineTo(wx + 1400, wy - 3000); q.lineTo(wx - 1400, wy - 3000); q.closePath(); q.clip();
      drawWhale(q, 'water', wx, wy, 1.6, { r: wr, flap, blink: 0 }); q.restore();
      withMedium(q, 'water', boil(t) + 45, s => {
        for (const [tk, xk] of [[BREACH[0] + 0.12, POWERS[3][2] - 380], [BREACH[1] - 0.15, POWERS[3][2] + 60]]) { const v = (t - tk) / 0.9; if (v <= 0 || v >= 1) continue;
          for (let k = 0; k < 18; k++) { const a = -Math.PI * (0.1 + 0.8 * hash(k)), d = 60 + 380 * v * (0.6 + 0.4 * hash(k + 2)), x = xk + Math.cos(a) * d, y = gy(xk) - 40 + Math.sin(a) * d * (1 - v) * 1.4 + 260 * v * v;
            wash(s, ellipse(x, y, 20 * (1 - v) + 6, 14 * (1 - v) + 4, 12), { color: '#fff6dc', alpha: 0.9, passes: 2, jitter: 1.5, pool: 0.5, seed: k }); } }
      }); } }
  if (t > WH0 - 0.1 && t < WH1 + 1.0) {
    const W4 = whale4(t), [wx, wy, wr, flap] = W4, surf = x => gy(x) - 34 + 5 * Math.sin(x * 0.02 + t * 3);
    q.save(); q.beginPath(); q.moveTo(wx - 900, surf(wx - 900));
    for (let x = -900; x <= 900; x += 40) q.lineTo(wx + x, surf(wx + x));
    q.lineTo(wx + 900, wy - 2000); q.lineTo(wx - 900, wy - 2000); q.closePath(); q.clip();
    q.globalAlpha = 0.92;
    drawWhale(q, 'water', wx, wy, WS, { r: wr, flap, blink: blinkAt(t, 4) || (hopOn(t, BIG, 0.5) > 0.2 ? 1 : 0) });
    q.restore();
    withMedium(q, 'water', boil(t) + 40, s => {
      for (let k = 0; k < 10; k++) { const x = wx - 420 + k * 95 + 16 * Math.sin(t * 2 + k), y = surf(x) - 4, r0 = 60 + 24 * hash(k);
        wash(s, ellipse(x, y, r0, r0 * 0.38, 20), { color: '#fdf6f0', alpha: 0.9, passes: 2, jitter: 3, pool: 0.4, seed: k + 3 }); }
      const up = (t - WH0 - 0.1) / 0.8, dn = (t - WH1 - 0.1) / 0.9;
      for (const [v, x0] of [[up, wx], [dn, wx - 200]]) if (v > 0 && v < 1) for (let k = 0; k < 14; k++) {
        const a = -Math.PI * (0.12 + 0.76 * hash(k)), d = 50 + 260 * v * (0.6 + 0.4 * hash(k + 2)), x = x0 + Math.cos(a) * d, y = gy(x0) - 40 + Math.sin(a) * d * (1 - v) * 1.2 + 200 * v * v;
        wash(s, ellipse(x, y, 16 * (1 - v) + 5, 12 * (1 - v) + 4, 12), { color: '#ffffff', alpha: 0.9, passes: 2, jitter: 1.5, pool: 0.5, seed: k });
      }
      // a happy spout while it swims along
      const us = (t - (WH0 + 1.1)) / 1.0;
      if (us > 0 && us < 1) {
        const c = Math.cos(wr), sn = Math.sin(wr), bx = wx + WS * (WHOLE[0] * c - WHOLE[1] * sn), by = wy + WS * (WHOLE[0] * sn + WHOLE[1] * c), h = 230 * Math.sin(Math.PI * us) ** 0.6;
        const col = [[bx - 12, by + 6], [bx - 8, by - h * 0.7], [bx - 54, by - h * 0.95], [bx, by - h * 0.85], [bx + 54, by - h * 0.95], [bx + 8, by - h * 0.7], [bx + 12, by + 6]];
        M.fill(s, col, '#a8c4ff', 1200, { strength: 0.7 }); M.outline(s, col, true, 1201, { alpha: 0.7 });
      }
    });
  }
  withMedium(q, 'water', boil(t) + 30, s => {
    // the stone lantern at the causeway's end; its flame bows to the beam's wind
    const x = P4.LANTERN, b = gy(x) - 8, w = windAt(x, t);
    const lan = [rect(x - 10, b - 90, x + 10, b), rect(x - 26, b - 140, x + 26, b - 90), [[x - 40, b - 140], [x, b - 172], [x + 40, b - 140]]];
    lan.forEach((p, i) => { M.fill(s, p, '#a8979a', 1300 + i, { strength: 0.85 }); M.outline(s, p, true, 1305 + i); });
    const lean = clamp(w, -1.3, 1.3), fl = 0.8 + 0.2 * Math.sin(t * 17), fx = x + 22 * lean, fy = b - 115;
    blob(s, x, b - 115, 60, '#f7c46a', 0.4 * (1 - 0.5 * Math.abs(lean)));
    M.fill(s, [[x - 9, b - 100], [fx, fy - 22 * fl], [x + 9, b - 100]], '#f29a3a', 1310, { strength: 0.95 });
    // skid marks of the beam struggle where he was driven back over the edge
    skid(s, M, 9850, 9200, TB.beam[0], TB.driven, t, '#7a5a44', 2.5, 1320);
  });
}

// ===============================================================================================================
// 5 · chalk courtyard: the leaf pile, the bell, paper lanterns, stone-lantern flames, the cat on the wall
const CHK = { white: '#eeede4', yellow: '#f2d76b', orange: '#e9a36a', pink: '#e58a7a', stone: '#8d9b97' };
const LEAFC = ['#f2d76b', '#e9a36a', '#e8c26a', '#d9b45a', '#f0c070'];
function chalkLeaf(q, x, y, a, s, c) {
  q.save(); q.translate(x, y); q.rotate(a); q.scale(s, s);
  q.fillStyle = c; q.beginPath(); q.moveTo(-14, 0); q.quadraticCurveTo(0, -10, 14, 0); q.quadraticCurveTo(0, 10, -14, 0); q.fill();
  q.strokeStyle = '#24322d'; q.lineWidth = 1.4; q.beginPath(); q.moveTo(-12, 0); q.lineTo(14, 0); q.stroke();
  q.restore();
}
// the pile's leaves, simulated once (deterministic) and sampled: at rest in the pile, burst up when he lands in it,
// fluttering down, then pushed along the paving by the beams' wind (low: never up into the title's sky)
const LEAF_N = 64, LDT = 1 / 60, LT0 = P5.LEAVES_T, LT1 = TB.end;
const LEAVES = (() => {
  const r = rng(1400), out = [];
  for (let k = 0; k < LEAF_N; k++) {
    const px = P5.LEAVES + (r() - 0.5) * 300 * Math.sqrt(r()), ph = r(), hgt = Math.max(0, 70 * (1 - ((px - P5.LEAVES) / 160) ** 2)) * ph;
    const L = { rest: [px, gy(px) + 4 - hgt], a0: r() * 6, s: 0.9 + 0.6 * r(), c: LEAFC[k % LEAFC.length], depth: 8 + 60 * r(), xs: [], ys: [], as: [] };
    let x = px, y = L.rest[1], vx = (px - P5.LEAVES) * 3 + (r() - 0.5) * 400, vy = -(500 + 500 * ph), a = L.a0, spin = 3 + 3 * r();
    const burst = k % 5 !== 0;
    if (!burst) { vx = 0; vy = 0; }
    for (let t = LT0; t <= LT1 + LDT; t += LDT) {
      const fy = gy(x) + L.depth, onGround = y >= fy - 0.5, w = windAt(x, t);
      if (burst || t > POWERS[2][1]) {
        vx += (w * 900 * (0.6 + 0.4 * hash(k)) - vx * (onGround ? 6 : 2.2)) * LDT;
        vy += ((onGround ? 0 : 900) - vy * 3.2 - (Math.abs(w) > 0.5 ? 1400 * (Math.abs(w) - 0.5) : 0)) * LDT;
        x += vx * LDT; y += vy * LDT;
        if (t > TB.beam[1] - 0.5 && y < gy(x) - 160) { y = gy(x) - 160; vy = Math.max(0, vy); }
        if (y >= fy) { y = fy; vy = Math.min(0, vy) * -0.1; }
        a += (onGround ? vx * 0.004 : spin) * LDT;
      }
      L.xs.push(x); L.ys.push(y); L.as.push(a);
    }
    out.push(L);
  }
  return out;
})();
function swingOf(t, kinds, amp, per = 0.6) {
  let a = 0;
  for (const [t0, kind, s] of HITS) { if (!kinds.includes(kind)) continue; const u = t - t0; if (u > 0 && u < 6) a += amp * s * Math.exp(-u / 1.2) * Math.sin(u * Math.PI * 2 / per); }
  return a;
}
function back5(q, t) {
  const M = MEDIA.chalk, T0 = P5.TEMPLE[0], T1 = P5.TEMPLE[1], top = gy(T0) - 70, beam = top - 296;
  const [jx, jy] = tremble(t), wild = powerOf(2, t);       // R2: the courtyard trembles, everything hung up swings wildly
  goldWash(q, t, POWERS[3][2], 0.8);                       // M2's golden light spills over the tear
  q.save(); q.translate(jx, jy);
  // the bell under the eave and two paper lanterns: they swing at the blows and stream in the beams' wind
  {
    const bx = T1 - 40, a = swingOf(t, ['land', 'big', 'qiclash', 'power'], 0.3, 1.1) + 0.03 * Math.sin(t * 1.3) + 0.5 * clamp(windAt(bx, t), -1, 1) * (0.8 + 0.2 * Math.sin(t * 13)) + 0.7 * wild * Math.sin(t * 8.5);
    q.save(); q.translate(bx, beam); q.rotate(-a);
    M.stroke(q, [[0, 0], [0, 40]], CHK.white, 2.5, 1300);
    const bell = [[-26, 110], [-22, 66], [-12, 44], [0, 40], [12, 44], [22, 66], [26, 110]]; M.fill(q, bell, CHK.yellow, 1301, { base: 0.5 }); M.outline(q, bell, true, 1302, { w: 3 });
    M.stroke(q, [[-26, 104], [26, 104]], CHK.white, 3, 1303); dot(q, 0, 116, 6, CHK.white);
    q.restore();
    const ring = since(t, ['land', 'qiclash', 'power'], 27.0);
    if (ring < 1.2) for (let k = 0; k < 3; k++) { const v = clamp(ring / 1.2 - k * 0.15); if (v <= 0) continue; q.save(); q.globalAlpha = 0.6 * (1 - v); q.strokeStyle = CHK.yellow; q.lineWidth = 2.5;
      for (const a0 of [0, Math.PI]) { q.beginPath(); q.arc(bx, beam + 80, 40 + 120 * v, a0 - 0.6, a0 + 0.6); q.stroke(); } q.restore(); }
    for (const [k, lx] of [[0, T0 + 30], [1, (T0 + T1) / 2 - 10]]) {
      const la = swingOf(t, ['land', 'big', 'qiclash', 'power'], 0.25, 0.9) * (k ? -1 : 1) + 0.05 * Math.sin(t * 1.7 + k) + 0.7 * clamp(windAt(lx, t), -1, 1) * (0.8 + 0.2 * Math.sin(t * 11 + k)) + 1.0 * wild * Math.sin(t * (9 + 2 * k) + k);
      q.save(); q.translate(lx, beam); q.rotate(-la);
      M.stroke(q, [[0, 0], [0, 30]], CHK.white, 2, 1310 + k);
      blob(q, 0, 72, 70, '#e86a4a', 0.35);
      const ln = ellipse(0, 72, 26, 40, 20); M.fill(q, ln, '#e86a4a', 1312 + k, { base: 0.7 }); M.outline(q, ln, true, 1314 + k, { w: 2.5 });
      for (const dy of [-20, 0, 20]) M.stroke(q, [[-24, 72 + dy], [24, 72 + dy]], CHK.yellow, 1.6, 1316 + dy, 0.6);
      M.fill(q, rect(-12, 28, 12, 36), '#24322d', 1320 + k); M.fill(q, rect(-10, 108, 10, 116), '#24322d', 1322 + k);
      q.restore();
    }
  }
  // the stone lanterns' flames: they flicker, then bow away from the beams (nearly out at the last blast)
  P5.LANTERNS.forEach((lx, k) => {
    const s = k ? 0.85 : 1, lb = gy(lx) - 12, w = clamp(windAt(lx, t), -1.4, 1.4), fl = 0.8 + 0.2 * Math.sin(t * 17 + k * 3), dim = 1 - 0.6 * clamp(Math.abs(w) - 0.6);
    const fx = lx + 16 * w * s, fy = lb - 128 * s - 16 * fl * dim;
    q.save(); q.globalAlpha = dim; M.fill(q, [[lx - 7 * s, lb - 116 * s], [fx, fy], [lx + 7 * s, lb - 116 * s]], '#f7c46a', 1330 + k, { base: 0.9 }); q.restore();
  });
  // where the monk's feet were driven back over the paving by the red beam
  skid(q, M, 9850, 9200, TB.beam[0], TB.driven, t, CHK.white, 2.4, 1340);
  // the cat on the wall: watches them; bristles at the crash; bolts off along the wall when the red one turns giant
  // demon (R2) and comes back to its place once the title has settled; flattened in the beams' wind meanwhile
  {
    const tRun = POWERS[2][1] + 0.35, tBack = [TB.leaves + 1.2, TB.leaves + 2.3], away = 11600;
    const x = keyed([[tRun, P5.CAT], [tRun + 0.7, away], [tBack[0], away], [tBack[1], P5.CAT]], t), y = gy(x) - 172;
    const running = (t > tRun && t < tRun + 0.7) || (t > tBack[0] && t < tBack[1]);
    if (running) {
      const dir = t < tBack[0] ? 1 : -1, ph = t * 22, c = '#8d9b97';
      q.save(); q.translate(x, y - 6 * Math.abs(Math.sin(ph))); q.scale(dir * 1.3, 1.3);
      for (const [lx, o] of [[-18, 0], [14, Math.PI]]) M.stroke(q, [[lx, -16], [lx + 12 * Math.sin(ph + o), 0]], c, 5, 1360 + lx);
      F(q, M, ellipse(0, -24, 30, 12, 16), c, 1362, { base: 0.6 });
      F(q, M, ellipse(32, -34, 13, 11, 14), c, 1363, { base: 0.6 });
      F(q, M, [[24, -42], [28, -56], [34, -44]], c, 1364, { smooth: false }); F(q, M, [[34, -44], [40, -56], [42, -42]], c, 1365, { smooth: false });
      dot(q, 37, -36, 2.4, CHK.yellow);
      M.stroke(q, [[-28, -26], [-50, -36], [-64, -34]], c, 6, 1366);
      q.restore();
    } else if (x < away - 10) {
      const w = windAt(x, t), st = clamp(hopOn(t, ['land', 'big', 'qiclash', 'power'], 0.9) * 1.1 + Math.abs(w) * 0.8);
      const look = ss(TB.leaves + 0.2, TB.leaves + 1.2, t) * (t < tBack[0] ? 1 : 0), faceR = t < TB.leaves ? mid(t) > x : false;
      q.save(); q.translate(x - 10 * clamp(-w, 0, 1) + 10 * clamp(w, 0, 1), y - 14 * hopOn(t, BIG, 0.6)); q.scale((faceR ? 1 : -1) * 1.3, 1.3 * (1 - 0.18 * clamp(Math.abs(w))));
      cat(q, M, { body: '#8d9b97', eye: CHK.yellow, pupil: '#1d2925', ink: '#1d2925', whisker: CHK.white }, 1350, { look, tw: Math.sin(t * 2.4) * 0.6 + 1.5 * w, startle: st, blink: (t % 3.1) < 0.12 });
      q.restore();
    }
  }
  // the leaf pile
  if (t < LT0) LEAVES.forEach(L => chalkLeaf(q, L.rest[0], L.rest[1], L.a0, L.s, L.c));
  else { const f = clamp((t - LT0) / LDT, 0, LEAVES[0].xs.length - 1.001), i = Math.floor(f), u = f - i;
    LEAVES.forEach(L => chalkLeaf(q, lerp(L.xs[i], L.xs[i + 1], u), lerp(L.ys[i], L.ys[i + 1], u), lerp(L.as[i], L.as[i + 1], u), L.s, L.c)); }
  q.restore();
}

// ---------------------------------------------------------------------------------------------------------------
const BACK = [back0, back1, back2, back3, back4, back5];
function front3(q, t) {
  const M = MEDIA.charcoal, p = powerOf(0, t), [at, t0, x0] = POWERS[0];
  if (p <= 0.02) return;
  // R1: the storm gathers round him and is flung outward when the lightning strikes him
  for (let k = 0; k < 40; k++) {
    const ang = hash(k * 1.9) * Math.PI * 2, base = 140 + 520 * hash(k * 3.7), sp = t < at ? 1 - (t - t0) / (at - t0) * 0.6 : 0.4 + 2.2 * (t - at);
    const r0 = base * sp, a = ang + (t < at ? t * 3 : at * 3), x = x0 + Math.cos(a) * r0, y = gy(x0) - 260 + Math.sin(a) * r0 * 0.6;
    q.save(); q.globalAlpha = Math.min(1, p * 1.2); q.translate(x, y); q.rotate(a + t * 6); q.scale(1, 0.4 + 0.6 * Math.abs(Math.sin(t * 7 + k)));
    q.fillStyle = k % 3 ? '#2a2a2c' : '#8a8780'; q.beginPath(); q.ellipse(0, 0, 11, 4.5, 0, 0, 7); q.fill(); q.restore();
  }
}
const FRONT = [front0, null, front2, front3, null, null];
export function chars(g, sheet, t, C, withMedium, layer) {
  const f = (layer === 'front' ? FRONT : BACK)[sheet];
  if (!f) return;
  g.save(); g.translate(-C[0], -C[1]);
  if (sheet === 4) f(g, t, C, withMedium);
  else withMedium(g, MED[sheet], boil(t) + (layer === 'front' ? 11 : 7), q => f(q, t, C));
  g.restore();
}
