// The picture: the six torn sheets baked once (far + near layers of the film's scenery), then each frame every
// visible sheet is drawn clipped by its torn edge with whatever stands in it, in its own medium.
// Camera: (cx, cy) world point at the screen anchor (W/2, AY·H), zoom z about that anchor.
import { W, H, B, tear, gy, cam as filmCam } from '../film.js';
import { hash } from '../../kit/core.js';
import { tiles, cv, overlay } from '../tex.js';
import { MEDIA } from '../media.js';
import { SCENES } from '../scenes.js';
import { vignette } from '../../kit/texture.js';

export const N = SCENES.length;
export const AY = 0.8;                                    // the feet line on screen
export const ZMIN = 0.68;
export const VIEW = { x0: 330, x1: 11230 };                // world x the scenery covers
export const WALL = { x0: 760, x1: 10800 };                // where fighters can stand
export const MED = SCENES.map(S => S.medium);

const warned = new Set();
export const guard = (key, fn) => { try { return fn(); } catch (e) { if (!warned.has(key)) { warned.add(key); console.error(`[${key}]`, e); } } };
export const gdraw = (g, key, fn) => { g.save(); const r = guard(key, fn); g.restore(); return r; };

export const leftOf = i => (i === 0 ? -1e9 : B[i - 1]);
export const rightOf = i => (i === N - 1 ? 1e9 : B[i]);
export const sheetSpan = i => [leftOf(i), rightOf(i)];

// camera range the game will use (camera.js clamps to it)
export function camRange(z) {
  const hw = W / 2 / z;
  return [VIEW.x0 + hw, VIEW.x1 - hw];
}

const baked = [];
function bake(R, medium, paint, full) {
  const A = cv(R.x1 - R.x0, R.y1 - R.y0), a = A.getContext('2d');
  a.translate(-R.x0, -R.y0);
  paint(a);
  const out = cv(A.width, A.height), o = out.getContext('2d');
  o.fillStyle = MEDIA[medium].paper;
  if (full) o.fillRect(0, 0, out.width, out.height);
  else { o.drawImage(A, 0, 0); o.globalCompositeOperation = 'source-in'; o.fillRect(0, 0, out.width, out.height); o.globalCompositeOperation = 'source-over'; }
  MEDIA[medium].post(a, 3);
  o.drawImage(A, 0, 0);
  return { c: out, ...R };
}

// the camera's vertical range (world y of the anchor): ground ± jumps
const CY0 = 560, CY1 = 760;
// pre-zoom screen coordinates visible at zoom ZMIN
const S0 = W / 2 - W / 2 / ZMIN, S1 = W / 2 + W / 2 / ZMIN, T0 = AY * H - AY * H / ZMIN, T1 = AY * H + (1 - AY) * H / ZMIN;

export function prepare(progress = () => {}) {
  tiles();
  SCENES.forEach((S, i) => {
    const l = Math.max(leftOf(i), VIEW.x0), r = Math.min(rightOf(i), VIEW.x1);
    const RN = { x0: Math.floor(l - 80), x1: Math.ceil(r + 80), y0: Math.floor(CY0 - AY * H + T0 - 40), y1: Math.ceil(CY1 - AY * H + T1 + 40) };
    // far: drawn at far − o·px (o = cx − W/2); the sheet shows for o ∈ [l − S1, r − S0]
    const oLo = Math.max(VIEW.x0, l - S1), oHi = Math.max(oLo, Math.min(VIEW.x1 - W, r - S0));
    const RF = { x0: Math.floor(oLo * S.px + S0 - 60), x1: Math.ceil(oHi * S.px + S1 + 60), y0: Math.floor((CY0 - AY * H) * S.py + T0 - 60), y1: Math.ceil((CY1 - AY * H) * S.py + T1 + 60) };
    const place = (t, sx, sy) => { const [fx, fy] = filmCam(t); return [sx + fx * S.px, sy + fy * S.py]; };
    baked[i] = {
      far: guard(`far${i}`, () => bake(RF, S.medium, g => S.far(g, RF, place), true)) ?? bake(RF, S.medium, () => {}, true),
      near: guard(`near${i}`, () => bake(RN, S.medium, g => S.near(g, RN), false)) ?? bake(RN, S.medium, () => {}, false),
    };
    progress((i + 1) / N);
  });
}

// scratch layer for things painted in a medium (its texture laid over them): same transform as g
let scratch = null;
export function withMedium(g, medium, seed, paint) {
  scratch ??= cv(W, H);
  const s = scratch.getContext('2d');
  s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, W, H);
  s.setTransform(g.getTransform());
  paint(s);
  MEDIA[medium].post(s, seed);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(scratch, 0, 0); g.restore();
}

// torn edge j as points in pre-zoom screen coords
function tearPts(j, ox, oy) {
  const pts = [];
  for (let y = Math.floor(T0) - 40; y <= T1 + 40; y += 6) pts.push([tear(j, y + oy, 0) - ox, y]);
  return pts;
}

// a fighter's drawn figure on screen: feet at (sx, sy) (pre-zoom screen coords), mirrored when he faces left
export function putFigure(g, [K, A, ox, oy], sx, sy, dir, k = 1) {
  g.save(); g.translate(sx, sy); g.scale(dir < 0 ? -k : k, k);
  g.drawImage(K, -ox, -oy); g.drawImage(A, -ox, -oy);
  g.restore();
}

// draw the world. C = { x, y, z, sx, sy (shake) }. perSheet(g, i, ox, oy, L, R) paints this sheet's contents
// (fighters, effects) in pre-zoom screen coordinates (world − (ox, oy)); L/R = the sheet's visible screen bounds.
export function drawWorld(g, C, perSheet) {
  const z = C.z, ox = C.x - W / 2 + C.sx, oy = C.y - AY * H + C.sy;
  g.save();
  g.translate(W / 2, AY * H); g.scale(z, z); g.translate(-W / 2, -AY * H);
  const v0 = W / 2 - W / 2 / z - 40, v1 = W / 2 + W / 2 / z + 40;
  for (let i = 0; i < N; i++) {
    const L = leftOf(i) - ox, Rr = rightOf(i) - ox;
    if (Rr < v0 - 40 || L > v1 + 40) continue;
    const S = SCENES[i], bk = baked[i];
    g.save();
    if (i > 0) {
      const p = new Path2D(), pts = tearPts(i - 1, ox, oy);
      pts.forEach(([a, b], k) => (k ? p.lineTo(a, b) : p.moveTo(a, b)));
      p.lineTo(v1 + 200, T1 + 60); p.lineTo(v1 + 200, T0 - 60); p.closePath();
      g.clip(p);
    }
    g.drawImage(bk.far.c, bk.far.x0 - ox * S.px, bk.far.y0 - oy * S.py);
    g.drawImage(bk.near.c, bk.near.x0 - ox, bk.near.y0 - oy);
    gdraw(g, `sheet${i}`, () => perSheet(g, i, ox, oy, L, Rr));
    g.restore();
    if (i > 0) {
      const pts = tearPts(i - 1, ox, oy), wy = y => 7 + 6 * hash(Math.floor((y + oy) / 6) * 1.37 + i);
      const fr = new Path2D();
      pts.forEach(([a, b], k) => (k ? fr.lineTo(a - wy(b), b) : fr.moveTo(a - wy(b), b)));
      for (let k = pts.length - 1; k >= 0; k--) fr.lineTo(pts[k][0] + 1, pts[k][1]);
      fr.closePath();
      g.save(); g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 14; g.shadowOffsetX = -5; g.fillStyle = '#f6f1e4'; g.fill(fr); g.restore();
      g.save(); g.fillStyle = '#fbf8f0'; g.fill(fr); g.globalAlpha = 0.35; g.strokeStyle = '#d6cdb8'; g.lineWidth = 1; g.stroke(fr); g.restore();
    }
  }
  g.restore();
}

export function finish(g) {
  overlay(g, 'fibre', 0.9, 'multiply');
  vignette(g, W, H, 0.12);
}
export { W, H, B, gy };
