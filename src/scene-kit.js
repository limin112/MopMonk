// Shared drawing bits for the scenery sheets (owned by the scenery work): geometry helpers, a sprite cache that
// bakes a drawing once in a medium (aged by that medium), the whale, the small side characters (each drawn in local
// coordinates, feet / centre at 0,0, facing right, y down) and the reaction helpers that read the fight's HITS.
import { hash, rng, clamp } from '../kit/core.js';
import { gy, gyr, HITS } from './film.js';
import { MEDIA } from './media.js';
import { path, bbox, ellipse, rect, cv } from './tex.js';

export const span = (a, b, s) => { const o = []; for (let x = a; x <= b + 1e-6; x += s) o.push(x); return o; };
export const ground = (R, amp = 6, seed = 0, off = 0, x0 = R.x0 - 20, x1 = R.x1 + 20) =>
  [...span(x0, x1, 10).map(x => [x, gyr(x, amp, seed) + off]), [x1, R.y1 + 40], [x0, R.y1 + 40]];
export const band = (x0, x1, top, bot, seed = 0) =>
  [...span(x0, x1, 10).map(x => [x, gyr(x, 3, seed) + top]), ...span(x0, x1, 10).reverse().map(x => [x, gy(x) + bot + 4 * (hash(Math.round(x / 10) + seed) - 0.5)])];
export const rot = (pts, cx, cy, a) => pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
export const tr = (pts, dx, dy, s = 1, sy = s) => pts.map(([x, y]) => [dx + x * s, dy + y * sy]);
export const puff = (cx, cy, w, h, n, seed) => {          // a cloud as overlapping ellipses
  const r = rng(seed), out = [];
  for (let k = 0; k < n; k++) {
    const u = n === 1 ? 0.5 : k / (n - 1), rr = h * (0.55 + 0.45 * Math.sin(Math.PI * u)) * (0.85 + 0.3 * r());
    out.push(ellipse(cx - w / 2 + u * w, cy - rr * 0.35, rr * 1.15, rr, 22));
  }
  out.push(ellipse(cx, cy + h * 0.15, w * 0.55, h * 0.45, 26));
  return out;
};
export const cloud = (g, M, cx, cy, w, h, n, seed, fill, o = {}) => {
  const ps = puff(cx, cy, w, h, n, seed);
  ps.forEach((p, i) => M.outline(g, p, true, seed + i, { w: o.w, color: o.line, alpha: o.lineAlpha }));
  ps.forEach((p, i) => M.fill(g, p, fill, seed + i * 3, { alpha: o.alpha }));
};
export const roof = (cx, y, w, h) => [[cx - w / 2 - 30, y + h + 6], [cx - w / 2 + 10, y + h * 0.35], [cx - w * 0.3, y], [cx + w * 0.3, y],
  [cx + w / 2 - 10, y + h * 0.35], [cx + w / 2 + 30, y + h + 6], [cx + w / 2 - 6, y + h - 4], [cx - w / 2 + 6, y + h - 4]];
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = u => { u = clamp(u); return u * u * (3 - 2 * u); };
// keyframed value [[t, v], ...], smoothstep between keys
export const keyed = (K, t) => {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return lerp(K[i - 1][1], K[i][1], smooth((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])));
  return K[K.length - 1][1];
};
// quadratic bezier point
export const qb = (a, c, b, u) => [(1 - u) ** 2 * a[0] + 2 * u * (1 - u) * c[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * u * (1 - u) * c[1] + u * u * b[1]];
// a polyline cut at fraction u of its length
export function partial(pts, u) {
  if (u >= 1) return pts;
  let L = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); L += d; }
  let rem = L * clamp(u); const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (rem >= seg[i - 1]) { out.push(pts[i]); rem -= seg[i - 1]; continue; }
    const v = rem / seg[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], v), lerp(pts[i - 1][1], pts[i][1], v)]); break;
  }
  return out;
}

// ---- sprites: a drawing baked once in a medium, aged by it; drawn later with drawImage (already aged)
const SPR = new Map();
export function sprite(key, w, h, ox, oy, medium, paint, seed = 1) {
  let s = SPR.get(key);
  if (s) return s;
  const c = cv(w, h), q = c.getContext('2d');
  q.translate(ox, oy); paint(q, MEDIA[medium]);
  if (medium) MEDIA[medium].post(q, seed);
  s = { c, ox, oy }; SPR.set(key, s);
  return s;
}
export const put = (g, s, x, y, { r = 0, sx = 1, sy = sx, alpha = 1 } = {}) => {
  g.save(); g.translate(x, y); if (r) g.rotate(r); g.scale(sx, sy); g.globalAlpha *= alpha;
  g.drawImage(s.c, -s.ox, -s.oy); g.restore();
};

// ---- painting parts: fill + outline in a medium. Woodcut: solid ink with a carved halo around it.
export function F(q, M, pts, color, seed, o = {}) {
  if (M === MEDIA.woodcut) {
    if (o.halo !== false) { q.save(); q.strokeStyle = M.halo; q.lineWidth = o.haloW ?? 7; q.lineJoin = 'round'; q.stroke(path(pts, true, o.smooth !== false)); q.restore(); }
    M.fill(q, pts, color, seed, { cuts: false, ...o });
    if (o.line && color !== M.ink) M.outline(q, pts, true, seed + 1, { w: o.w ?? 2.4 });
    return;
  }
  if (M === MEDIA.crayon && o.under !== false) { q.save(); q.globalAlpha = 0.75; q.fillStyle = color; q.fill(path(pts, true, o.smooth !== false)); q.restore(); }
  M.fill(q, pts, color, seed, M === MEDIA.pencil ? { base: 0.55, dark: 0.3, ...o } : o);
  if (o.line !== false) M.outline(q, pts, true, seed + 1, { w: o.w, color: o.lc, alpha: o.la });
}
export const dot = (q, x, y, r, c) => { q.fillStyle = c; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); };

// ---------------------------------------------------------------------------------------------------------------
// the whale: one character, drawn in each sheet's medium. Local units: length ~ 500, facing right, centre at 0,0.
const WB = [[212, -2], [206, -40], [184, -74], [146, -100], [92, -116], [30, -118], [-30, -108], [-88, -88], [-140, -62], [-182, -40], [-214, -24],
  [-222, -6], [-200, 12], [-150, 34], [-92, 62], [-24, 84], [48, 92], [112, 84], [162, 64], [196, 36]];
const WBELLY = [[198, 26], [166, 56], [112, 78], [46, 88], [-24, 80], [-92, 58], [-140, 36], [-80, 42], [0, 50], [74, 46], [140, 34], [184, 16]];
const WFLUKE = [[-196, -34], [-226, -60], [-246, -92], [-232, -132], [-206, -156], [-216, -120], [-232, -98], [-258, -124], [-298, -140], [-282, -104], [-256, -66], [-228, -28], [-204, 2]];
const WFIN = [[24, 66], [-6, 112], [-50, 128], [-40, 100], [-10, 70]];
export const WPIV = [-200, -16];                       // where the tail meets the body
export const WHOLE = [62, -116];                       // blowhole
const WPAL = {
  crayon: { body: '#3f6ee8', belly: '#e4ecff', fin: '#2f57c8', eye: '#2a2050', blush: '#f49ab0' },
  pencil: { body: '#5a78c0', belly: '#f6f5ef', fin: '#4a64a8', eye: '#2a2a30', blush: '#e7a0a0' },
  woodcut: { body: '#2e4f8c', belly: '#f4e3bd', fin: '#1b130e', eye: '#1b130e', blush: '#d9603e' },
  charcoal: { body: '#2a2a2e', belly: '#5c5a58', fin: '#1d1d20', eye: '#cfcbc3', blush: '#5c5a58' },
  water: { body: '#4d6bfe', belly: '#eef1fc', fin: '#3953d6', eye: '#2b2440', blush: '#f29aa6' },
};
function paintWhaleBody(q, M, P, seed) {
  if (M === MEDIA.woodcut) {
    q.save(); q.strokeStyle = M.halo; q.lineWidth = 12; q.lineJoin = 'round'; q.stroke(path(WB)); q.restore();
    M.fill(q, WB, P.body, seed, { cuts: false });
    M.fill(q, WBELLY, P.belly, seed + 1);
    for (let k = 0; k < 6; k++) { q.fillStyle = M.halo; q.globalAlpha = 0.9; q.fillRect(-60 + k * 30, 56 + k * 0.5, 18, 3); }
    q.globalAlpha = 1;
    M.outline(q, WB, true, seed + 2, { w: 4 });
    q.save(); q.strokeStyle = M.halo; q.lineWidth = 8; q.stroke(path(WFIN)); q.restore();
    M.fill(q, WFIN, P.fin, seed + 3, { cuts: false });
    for (let k = 0; k < 7; k++) { q.fillStyle = M.halo; q.globalAlpha = 0.85; q.save(); q.translate(-40 + k * 34, -70 + Math.abs(k - 3) * 6); q.rotate(-0.25); q.fillRect(0, 0, 22, 4); q.restore(); }
    q.globalAlpha = 1;
  } else {
    M.fill(q, WB, P.body, seed, { gap: 4.4 });
    M.fill(q, WBELLY, P.belly, seed + 1, { alpha: 0.95 });
    M.outline(q, WB, true, seed + 2, { w: M === MEDIA.crayon ? 5 : undefined });
    M.outline(q, WBELLY.slice(6), false, seed + 4, { alpha: 0.6 });
    M.fill(q, WFIN, P.fin, seed + 3); M.outline(q, WFIN, true, seed + 5);
  }
  // face: blush, smile (the eye is drawn live so it can blink)
  if (P.blush) { q.save(); q.globalAlpha = 0.7; M.fill(q, ellipse(146, 6, 17, 9, 16), P.blush, seed + 6, { alpha: 0.8 }); q.restore(); }
  M.stroke(q, [[144, 20], [154, 29], [167, 33], [180, 30], [190, 21]], M === MEDIA.woodcut ? M.ink : P.eye, M === MEDIA.woodcut ? 4 : 3.4, seed + 7);
}
function paintWhaleFluke(q, M, P, seed) {
  if (M === MEDIA.woodcut) {
    q.save(); q.strokeStyle = M.halo; q.lineWidth = 12; q.lineJoin = 'round'; q.stroke(path(WFLUKE)); q.restore();
    M.fill(q, WFLUKE, P.body, seed, { cuts: false }); M.outline(q, WFLUKE, true, seed + 1, { w: 4 });
  } else { M.fill(q, WFLUKE, P.body, seed, { gap: 4.4 }); M.outline(q, WFLUKE, true, seed + 1, { w: M === MEDIA.crayon ? 5 : undefined }); }
}
// the whale's parts baked once per medium and size; key on the size so each size is drawn at its own resolution
export function whaleSprites(medium, s) {
  const P = WPAL[medium], k = `whale:${medium}:${s}`;
  const body = sprite(k + ':b', 470 * s, 270 * s, 240 * s, 140 * s, medium, (q, M) => { q.scale(s, s); paintWhaleBody(q, M, P, 11); }, 3);
  const fluke = sprite(k + ':f', 140 * s, 200 * s, 120 * s, 180 * s, medium, (q, M) => { q.scale(s, s); q.translate(-WPIV[0], -WPIV[1]); paintWhaleFluke(q, M, P, 13); }, 4);
  return { body, fluke, P };
}
// draw the whale at (x, y) (its centre), size s, tilt r, tail flap f (radians), facing dir (1 right, -1 left)
export function drawWhale(g, medium, x, y, s, { r = 0, flap = 0, dir = 1, blink = 0, alpha = 1, look = 0 } = {}) {
  const { body, fluke, P } = whaleSprites(medium, s), M = MEDIA[medium];
  g.save(); g.translate(x, y); g.rotate(r); g.scale(dir, 1); g.globalAlpha *= alpha;
  put(g, fluke, WPIV[0] * s, WPIV[1] * s, { r: flap });
  g.drawImage(body.c, -body.ox, -body.oy);
  // the eye: a dot with a glint, or a closed curve
  const ex = (120 + look * 4) * s, ey = -34 * s;
  if (blink > 0.5) { g.strokeStyle = P.eye; g.lineWidth = 3.2 * Math.max(0.7, s); g.lineCap = 'round'; g.beginPath(); g.arc(ex, ey - 2 * s, 10 * s, 0.3, Math.PI - 0.3); g.stroke(); }
  else {
    dot(g, ex, ey, 12 * s, medium === 'woodcut' ? M.ink : P.eye);
    dot(g, ex + 4 * s, ey - 4 * s, 4.2 * s, medium === 'charcoal' ? '#ffffff' : medium === 'woodcut' ? M.halo : '#ffffff');
  }
  g.restore();
}
// blink: closed for 0.12 s every few seconds (deterministic in t)
export const blinkAt = (t, seed = 0) => { const p = (t + hash(seed) * 3) % 3.1; return p < 0.12 ? 1 : 0; };
// the whale's outline points (local), e.g. for a cast shadow
export const WHALE_OUTLINE = WB;

// ---------------------------------------------------------------------------------------------------------------
// side characters. Each draws at the origin (feet on y = 0, facing right) in medium M with palette c.
// rabbit: hop u (0..1 through a hop), ears up/back
export function rabbit(q, M, c, seed, { hop = 0, look = 0 } = {}) {
  const h = Math.sin(Math.PI * clamp(hop)), st = 1 + 0.12 * h;
  q.save(); q.translate(0, -34 * h); q.scale(1 / st, st);
  const ear = (dx, a) => ellipse(20 + dx, -78 + look * 4, 6.5, 22, 14, a - 0.25 * h - 0.45 * look);
  F(q, M, ear(-6, -0.25), c.fur, seed);
  F(q, M, ellipse(-6, -22, 28, 20, 18), c.fur, seed + 2);
  F(q, M, ellipse(-12, -6, 14, 8, 12), c.fur, seed + 3);
  F(q, M, ellipse(22, -46, 17, 15, 16), c.fur, seed + 4);
  F(q, M, ear(6, 0.12), c.fur, seed + 6);
  F(q, M, ellipse(26, -76 + look * 4, 2.5, 13, 10, 0.12 - 0.25 * h - 0.45 * look), c.inner ?? '#f4b0c0', seed + 7, { line: false });
  F(q, M, ellipse(-34, -26, 9, 9, 10), c.tail ?? '#ffffff', seed + 8);
  dot(q, 30, -50, 3.2, c.ink); dot(q, 38, -42, 2.8, c.nose ?? '#f08aa0');
  F(q, M, ellipse(16, -4, 11, 5, 10), c.fur, seed + 9);
  q.restore();
}
// a bird in flight, a hand-drawn "m"; f: flap phase
export function flyer(q, M, c, seed, f, s = 1) {
  const a = 12 * Math.sin(f) * s, w = 18 * s;
  M.stroke(q, [[-w, -a], [-w * 0.45, -a * 0.2 - 4 * s], [0, 2 * s], [w * 0.45, -a * 0.2 - 4 * s], [w, -a]], c.ink, 3 * Math.max(0.8, s), seed);
}
// a round little bird, perched (feet at 0,0); peck 0..1, open beak 0..1
export function birdie(q, M, c, seed, { peck = 0, sing = 0 } = {}) {
  q.save(); q.rotate(0.5 * peck);
  F(q, M, [[-16, -16], [-34, -10], [-30, -20], [-14, -24]], c.wing ?? c.body, seed);
  F(q, M, ellipse(0, -16, 16, 13, 16), c.body, seed + 1);
  F(q, M, ellipse(12, -28, 10, 9, 14), c.head ?? c.body, seed + 2);
  F(q, M, [[20, -30], [30, -28 - 4 * sing], [21, -25]], c.beak ?? '#f2a03a', seed + 3, { smooth: false, line: false });
  if (sing) F(q, M, [[20, -26], [30, -22 + 4 * sing], [21, -24]], c.beak ?? '#f2a03a', seed + 4, { smooth: false, line: false });
  if (c.breast) F(q, M, ellipse(6, -12, 8, 7, 12), c.breast, seed + 5, { line: false });
  dot(q, 15, -31, 2.4, c.ink);
  q.restore();
  M.stroke(q, [[-2, -4], [-4, 2]], c.ink, 2, seed + 6); M.stroke(q, [[4, -4], [5, 2]], c.ink, 2, seed + 7);
}
// butterfly: f flap phase
export function butterfly(q, M, c, seed, f) {
  const k = 0.25 + 0.75 * Math.abs(Math.cos(f));
  for (const [x, y, rx, ry, col] of [[-1, -10, 14, 11, c.w1], [-1, 8, 10, 8, c.w2 ?? c.w1]]) {
    F(q, M, ellipse(x * 12 * k, y, rx * k, ry, 14), col, seed + y, { w: 2 });
  }
  M.stroke(q, [[0, -14], [0, 12]], c.ink, 3, seed + 3);
  M.stroke(q, [[0, -14], [-5, -24]], c.ink, 1.6, seed + 4); M.stroke(q, [[0, -14], [5, -24]], c.ink, 1.6, seed + 5);
}
// a sitting dog; wag phase, head tilt
export function dog(q, M, c, seed, { wag = 0, tilt = 0, bark = 0 } = {}) {
  const tw = Math.sin(wag) * 0.6;
  M.stroke(q, [[-30, -20], [-46 - 8 * Math.sin(tw), -40], [-50 - 14 * Math.sin(tw), -62 - 4 * Math.cos(tw)]], c.ink, 6, seed);
  F(q, M, [[-34, 0], [-38, -32], [-20, -52], [8, -56], [22, -36], [24, 0]], c.fur, seed + 1);
  F(q, M, ellipse(-12, -26, 12, 10, 12), c.spot ?? c.fur, seed + 2, { line: false });
  F(q, M, ellipse(10, -4, 12, 6, 10), c.fur, seed + 3); F(q, M, ellipse(-22, -4, 14, 6, 10), c.fur, seed + 4);
  q.save(); q.translate(10, -62); q.rotate(-0.3 * tilt);
  F(q, M, ellipse(0, 0, 22, 19, 16), c.fur, seed + 5);
  F(q, M, ellipse(20, 6, 14, 9, 12), c.snout ?? c.fur, seed + 6);
  dot(q, 32, 2, 4, c.ink); dot(q, 6, -6, 3.2, c.ink);
  if (bark) F(q, M, [[16, 12], [30, 14 + 6 * bark], [14, 16]], '#e25a5a', seed + 9, { smooth: false, line: false });
  F(q, M, [[-10, -14], [-22, 4], [-12, 18], [-4, 0]], c.ear ?? c.ink, seed + 7);
  q.restore();
}
// snail, crawling right; s: stretch phase
export function snail(q, M, c, seed, f = 0) {
  const st = 1 + 0.12 * Math.sin(f);
  F(q, M, [[-22, 0], [-18, -8], [16 * st, -8], [26 * st, -16], [30 * st, -6], [28 * st, 0]], c.body, seed);
  M.stroke(q, [[24 * st, -14], [22 * st, -28]], c.ink, 2, seed + 1); M.stroke(q, [[28 * st, -14], [32 * st, -27]], c.ink, 2, seed + 2);
  dot(q, 22 * st, -29, 2.6, c.ink); dot(q, 32 * st, -28, 2.6, c.ink);
  F(q, M, ellipse(-2, -20, 19, 18, 18), c.shell, seed + 3);
  const sp = []; for (let a = 0; a < 12; a += 0.4) sp.push([-2 + Math.cos(a) * a * 1.4, -20 + Math.sin(a) * a * 1.4]);
  M.stroke(q, sp, c.ink, 2, seed + 4);
}
// squirrel, sitting up holding a nut; hop 0..1
export function squirrel(q, M, c, seed, { hop = 0, nib = 0 } = {}) {
  const h = Math.sin(Math.PI * clamp(hop));
  q.save(); q.translate(0, -30 * h);
  const tl = [[-10, -6], [-34, -10], [-50, -36], [-46, -70], [-28, -88], [-12, -80], [-24, -64], [-30, -42], [-14, -24]];
  F(q, M, tl, c.tail ?? c.fur, seed);
  F(q, M, ellipse(0, -24, 16, 24, 16), c.fur, seed + 1);
  F(q, M, ellipse(8, -52 + nib * 2, 13, 12, 14), c.fur, seed + 2);
  F(q, M, [[0, -60], [2, -74], [8, -62]], c.fur, seed + 3, { smooth: false });
  F(q, M, ellipse(8, -14, 9, 11, 10), c.belly ?? '#f0d8b0', seed + 4, { line: false });
  F(q, M, ellipse(18, -34 + nib * 2, 7, 8, 10), c.nut ?? '#8a5a2a', seed + 5);
  dot(q, 13, -55 + nib * 2, 2.6, c.ink);
  F(q, M, ellipse(6, -2, 10, 4, 8), c.fur, seed + 6);
  q.restore();
}
// owl with round glasses, reading; turn -1..1 (head)
export function owl(q, M, c, seed, { turn = 0, blink = 0 } = {}) {
  F(q, M, [[-24, 0], [-30, -40], [-22, -70], [0, -78], [22, -70], [30, -40], [24, 0]], c.body, seed);
  F(q, M, ellipse(0, -30, 16, 24, 16), c.belly, seed + 1, { line: false });
  q.save(); q.translate(4 * turn, 0);
  F(q, M, [[-22, -70], [-26, -88], [-12, -76]], c.body, seed + 2, { smooth: false }); F(q, M, [[22, -70], [26, -88], [12, -76]], c.body, seed + 3, { smooth: false });
  for (const s of [-1, 1]) {
    F(q, M, ellipse(s * 11, -60, 10, 10, 14), '#ffffff', seed + 4 + s, { w: 2 });
    if (blink) M.stroke(q, [[s * 11 - 7, -60], [s * 11 + 7, -60]], c.ink, 2, seed + 6 + s);
    else dot(q, s * 11 + 3 * turn, -59, 3.6, c.ink);
    q.save(); q.strokeStyle = c.ink; q.lineWidth = 2; q.beginPath(); q.arc(s * 11, -60, 13, 0, 7); q.stroke(); q.restore();
  }
  F(q, M, [[-4, -52], [4, -52], [0, -44]], c.beak ?? '#e0a040', seed + 9, { smooth: false });
  q.restore();
  // the open book in its wings
  const L = [[-30, -22], [0, -16], [0, -2], [-30, -8]], Rr = [[0, -16], [30, -22], [30, -8], [0, -2]];
  for (const p of [L, Rr]) F(q, M, p, c.page ?? '#fbfaf6', seed + 10, { smooth: false, w: 1.6 });
}
// a mouse reading (sitting); twitch phase
export function mouse(q, M, c, seed, f = 0) {
  M.stroke(q, [[-14, -4], [-30, -2], [-38, -12 + 3 * Math.sin(f)], [-46, -8]], c.ink, 2, seed);
  F(q, M, ellipse(0, -12, 15, 12, 14), c.fur, seed + 1);
  F(q, M, ellipse(14, -22, 9, 8, 12), c.fur, seed + 2);
  F(q, M, ellipse(8, -32, 7, 7, 10), c.ear ?? '#f0b0b0', seed + 3);
  dot(q, 18, -24, 1.8, c.ink); dot(q, 23, -20 + 0.6 * Math.sin(f * 3), 2, '#e08090');
  F(q, M, [[16, -14], [34, -20], [34, -6], [18, -2]], c.page ?? '#fbfaf6', seed + 4, { smooth: false, w: 1.4 });
}
// monkey sitting on a branch (seat at 0,0); scratch phase, tail sway
export function monkey(q, M, c, seed, { f = 0, clap = 0, cover = 0 } = {}) {
  const sw = Math.sin(f * 0.7);
  M.stroke(q, [[-10, 0], [-14, 30], [-6 + 10 * sw, 58], [-18 + 14 * sw, 70]], c.fur, 6, seed);
  F(q, M, ellipse(0, -22, 18, 24, 16), c.fur, seed + 1);
  F(q, M, ellipse(4, -58, 18, 17, 16), c.fur, seed + 2);
  F(q, M, ellipse(-14, -58, 7, 8, 10), c.face, seed + 3); F(q, M, ellipse(20, -58, 7, 8, 10), c.face, seed + 4);
  F(q, M, ellipse(8, -54, 12, 11, 14), c.face, seed + 5, { line: false });
  dot(q, 4, -58, 2.6, c.ink); dot(q, 12, -58, 2.6, c.ink);
  M.stroke(q, [[4, -48], [12, -47]], c.ink, 2, seed + 6);
  const a = clap ? Math.abs(Math.sin(f * 6)) * 0.5 : 0;
  if (cover) {                                  // hands over its eyes
    M.stroke(q, [[10, -32], [26, -40], [12, -58]], c.fur, 6, seed + 7); M.stroke(q, [[-8, -32], [-16, -48], [2, -58]], c.fur, 6, seed + 8);
    F(q, M, ellipse(6, -58, 14, 6, 10), c.face, seed + 10);
  } else {
    M.stroke(q, [[10, -32], [26, -24], [30 - 8 * a, -40 + 6 * a]], c.fur, 6, seed + 7);
    M.stroke(q, [[-8, -32], [-22, -20], [-16 + 10 * a, -36 + 4 * a]], c.fur, 6, seed + 8);
  }
  M.stroke(q, [[-6, 0], [6, 10], [14, 6]], c.fur, 6, seed + 9);
}
// frog sitting; puff 0..1 (throat), jump 0..1
export function frog(q, M, c, seed, { puff: p = 0, jump = 0 } = {}) {
  const h = Math.sin(Math.PI * clamp(jump));
  q.save(); q.translate(0, -50 * h);
  if (p > 0) F(q, M, ellipse(12, -10, 10 + 6 * p, 7 + 6 * p, 14), c.throat ?? '#f2e6b0', seed + 9);
  F(q, M, [[-24, 0], [-26, -16], [-12, -30], [10, -30], [24, -18], [22, 0]], c.body, seed);
  for (const s of [-1, 1]) { F(q, M, ellipse(s * 9 + 2, -30, 8, 8, 12), c.body, seed + 2 + s); dot(q, s * 9 + 4, -31, 3, c.ink); }
  M.stroke(q, [[6, -16], [18, -14]], c.ink, 2, seed + 5);
  F(q, M, ellipse(-18, -4, 12, 6, 10), c.body, seed + 6);
  q.restore();
}
// crow: perched (feet at 0,0) or flying (wings by phase); caw 0..1
export function crow(q, M, c, seed, { fly = false, f = 0, caw = 0, tilt = 0 } = {}) {
  q.save(); q.rotate(tilt);
  if (fly) {
    const a = Math.sin(f);
    F(q, M, [[-4, 0], [-20, -30 * a - 6], [-46, -48 * a - 4], [-30, -20 * a], [-8, 6]], c.body, seed + 1, { smooth: false });
    F(q, M, ellipse(0, 0, 24, 9, 14), c.body, seed);
    F(q, M, [[-22, -2], [-42, -8], [-40, 6], [-22, 4]], c.body, seed + 2, { smooth: false });
    F(q, M, ellipse(22, -4, 9, 8, 12), c.body, seed + 3);
    F(q, M, [[28, -7], [44, -2 - 4 * caw], [28, -1]], c.beak ?? '#3a3a3a', seed + 4, { smooth: false, line: false });
    F(q, M, [[-4, 0], [-18, 26 * a + 6], [-40, 44 * a + 2], [-28, 16 * a], [-8, 6]], c.body, seed + 5, { smooth: false });
    dot(q, 24, -6, 2, c.eye ?? '#e8e4da');
  } else {
    F(q, M, [[-14, -18], [-40, -6], [-36, -14], [-12, -26]], c.body, seed + 1, { smooth: false });
    F(q, M, ellipse(0, -22, 18, 14, 16), c.body, seed);
    F(q, M, ellipse(14, -38, 11, 10, 14), c.body, seed + 2);
    F(q, M, [[22, -42], [40, -38 - 6 * caw], [22, -35]], c.beak ?? '#3a3a3a', seed + 3, { smooth: false, line: false });
    if (caw) F(q, M, [[22, -36], [38, -30 + 6 * caw], [22, -33]], c.beak ?? '#3a3a3a', seed + 4, { smooth: false, line: false });
    dot(q, 17, -41, 2.4, c.eye ?? '#e8e4da');
    M.stroke(q, [[-2, -8], [-4, 0]], c.body, 3, seed + 5); M.stroke(q, [[6, -8], [7, 0]], c.body, 3, seed + 6);
  }
  q.restore();
}
// red-crowned crane in flight, facing right; f flap phase
export function crane(q, M, c, seed, f) {
  const a = Math.sin(f);
  const wing = s => [[-10, 0], [-26, -50 * a * s - 8 * s], [-70, -86 * a * s - 10 * s], [-96, -80 * a * s - 6 * s], [-60, -30 * a * s], [-20, 4]];
  F(q, M, wing(1), c.body, seed, { line: false });
  F(q, M, wing(1).slice(2, 4).concat([[-74, -60 * a - 6]]), c.tip, seed + 1, { line: false });
  M.stroke(q, [[-30, 2], [-110, 16], [-118, 20]], c.ink, 2.4, seed + 2);
  M.stroke(q, [[-30, 4], [-112, 22]], c.ink, 2.4, seed + 3);
  F(q, M, ellipse(-10, 0, 34, 11, 16), c.body, seed + 4, { line: false });
  F(q, M, [[-40, -4], [-56, -10], [-54, 6], [-40, 6]], c.tip, seed + 5, { line: false });
  M.stroke(q, [[18, -2], [44, -8], [64, -10]], c.tip, 5, seed + 6);
  F(q, M, ellipse(68, -11, 7, 6, 12), c.body, seed + 7, { line: false });
  dot(q, 69, -15, 3.6, c.crown);
  M.stroke(q, [[73, -11], [92, -8]], c.beak, 3, seed + 8);
  M.outline(q, ellipse(-10, 0, 34, 11, 16), true, seed + 9, { w: 1.6 });
}
// mountain goat standing on a rock, facing left or right
export function goat(q, M, c, seed, { chew = 0, tail = 0 } = {}) {
  for (const [x, d] of [[-20, -3], [-8, 3], [16, -2], [28, 3]]) M.stroke(q, [[x, -30], [x + d, -14], [x + d * 0.5, 0]], c.ink, 5, seed + x);
  M.stroke(q, [[-30, -48], [-38, -58 - 5 * Math.sin(tail)]], c.fur, 6, seed + 1);
  F(q, M, [[-34, -50], [-26, -64], [10, -66], [32, -58], [36, -36], [20, -26], [-26, -26], [-36, -36]], c.fur, seed);
  F(q, M, [[24, -58], [34, -86], [46, -92], [60, -84], [58, -70], [46, -62], [36, -48]], c.fur, seed + 2);
  M.stroke(q, [[40, -90], [30, -110], [16, -114], [10, -104]], c.horn ?? c.ink, 4, seed + 3);
  M.stroke(q, [[46, -92], [40, -110], [28, -116]], c.horn ?? c.ink, 3, seed + 6);
  F(q, M, [[52, -66], [56, -48 + 3 * chew], [46, -60]], c.beard ?? c.fur, seed + 4, { smooth: false });
  F(q, M, [[34, -84], [24, -82], [32, -76]], c.fur, seed + 5, { smooth: false });
  dot(q, 48, -80, 2.8, c.ink);
}

// ---------------------------------------------------------------------------------------------------------------
// reactions to the fight. jolt: how hard the world was just shaken (0..1, decays); since: time since the last
// contact of those kinds (Infinity before the first); hitsIn: the contacts in a time window
const BIG = ['big', 'land', 'bolt'];
export function jolt(t, kinds = BIG, tau = 0.3, x0 = -1e9, x1 = 1e9, at = null) {
  let j = 0;
  for (const [t0, kind, s] of HITS) {
    if (!kinds.includes(kind)) continue;
    const u = t - t0; if (u < 0 || u > tau * 6) continue;
    if (at && (at(t0) < x0 || at(t0) > x1)) continue;
    j = Math.max(j, s * Math.exp(-u / tau));
  }
  return j;
}
export function since(t, kinds = BIG, t0min = -1e9, t0max = 1e9) {
  let best = Infinity;
  for (const [t0, kind] of HITS) if (kinds.includes(kind) && t0 <= t && t0 >= t0min && t0 <= t0max) best = Math.min(best, t - t0);
  return best;
}
// a hop that fires on every hit of these kinds: 0..1..0 over d seconds after each
export function hopOn(t, kinds = BIG, d = 0.4, delay = 0) {
  const u = since(t - delay, kinds);
  return u < d ? Math.sin(Math.PI * u / d) : 0;
}

// a hen (feet at 0,0, facing right); peck 0..1, flap 0..1 (wings up, panicking)
export function hen(q, M, c, seed, { peck = 0, flap = 0, f = 0 } = {}) {
  q.save(); q.rotate(0.35 * peck);
  F(q, M, [[-30, -30], [-46, -50], [-40, -24], [-50, -34], [-38, -16]], c.tail ?? c.body, seed, { smooth: false });
  F(q, M, ellipse(-4, -26, 28, 20, 18), c.body, seed + 1);
  F(q, M, ellipse(20, -48, 12, 12, 14), c.body, seed + 2);
  F(q, M, [[16, -60], [20, -70], [24, -62], [28, -68], [30, -58]], c.comb ?? '#e0453a', seed + 3, { smooth: false, line: false });
  F(q, M, [[30, -50], [42, -46], [30, -42]], c.beak ?? '#f2a03a', seed + 4, { smooth: false, line: false });
  F(q, M, ellipse(29, -38, 4, 6, 8), c.comb ?? '#e0453a', seed + 5, { line: false });
  dot(q, 23, -51, 2.6, c.ink);
  const a = flap ? -1.2 * Math.abs(Math.sin(f)) * flap : 0;
  q.save(); q.translate(-6, -30); q.rotate(a);
  F(q, M, [[0, 0], [-26, -4], [-22, 10], [0, 12]], c.wing ?? c.body, seed + 6);
  q.restore();
  q.restore();
  M.stroke(q, [[-6, -8], [-8, 0]], c.leg ?? '#f2a03a', 3, seed + 7); M.stroke(q, [[4, -8], [6, 0]], c.leg ?? '#f2a03a', 3, seed + 8);
}
// a sitting cat (feet at 0,0, facing right); look -1..1 (up), tail phase, startle 0..1 (fur up, arched)
export function cat(q, M, c, seed, { look = 0, tw = 0, startle = 0, blink = 0 } = {}) {
  const arch = startle;
  q.save(); q.translate(0, -10 * arch);
  const tail = [[-22, -8], [-42, -6 - 10 * arch], [-52 + 8 * Math.cos(tw), -26 - 10 * Math.sin(tw) - 20 * arch], [-46 + 14 * Math.cos(tw + 0.8), -50 - 8 * Math.sin(tw) - 30 * arch]];
  M.stroke(q, tail, c.body, 7 + 3 * arch, seed);
  const body = [[-26, 0], [-30, -30 - 10 * arch], [-16, -58 - 6 * arch], [8, -62], [24, -40], [26, 0]];
  F(q, M, body, c.body, seed + 1);
  q.save(); q.translate(12 + 2 * look, -70 - 4 * look); q.rotate(-0.3 * look);
  const head = [[-20, 4], [-22, -14], [-18, -32 - 4 * arch], [-10, -20], [0, -22], [10, -20], [18, -32 - 4 * arch], [22, -14], [20, 4], [0, 10]];
  F(q, M, head, c.body, seed + 2, { smooth: false });
  const open = blink ? 0.15 : 1 + 0.4 * arch;
  for (const ex of [-8, 8]) { q.fillStyle = c.eye; q.beginPath(); q.ellipse(ex, -8, 4.2 * (1 + 0.3 * arch), 4.6 * open, 0, 0, 7); q.fill();
    q.fillStyle = c.pupil ?? c.ink; q.beginPath(); q.ellipse(ex + 1, -8 - 1.5 * look, 1.4 + 1.6 * arch, 3 * open, 0, 0, 7); q.fill(); }
  q.strokeStyle = c.whisker ?? c.ink; q.lineWidth = 1.2;
  for (const sd of [-1, 1]) for (const k of [0, 1]) { q.beginPath(); q.moveTo(sd * 8, 2); q.lineTo(sd * 26, -2 + k * 6); q.stroke(); }
  q.restore();
  q.restore();
}
// a little round chick (feet at 0,0); hop 0..1
export function chick(q, M, c, seed, { hop = 0, f = 0 } = {}) {
  const h = Math.sin(Math.PI * clamp(hop));
  q.save(); q.translate(0, -26 * h);
  F(q, M, ellipse(0, -14, 14, 13, 14), c.body, seed);
  F(q, M, [[12, -18], [22, -15], [12, -12]], c.beak ?? '#f2a03a', seed + 1, { smooth: false, line: false });
  dot(q, 7, -19, 2, c.ink);
  if (h > 0.2) { M.stroke(q, [[-6, -16], [-18, -26 - 6 * Math.sin(f)]], c.body, 5, seed + 2); }
  q.restore();
}
