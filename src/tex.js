// Media textures and drawing helpers shared by every sheet. Deterministic: tiles are seeded, drawn once, cached.
import { hash, rng, clamp } from '../kit/core.js';

export const cv = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};
export const sstep = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// periodic value noise (lattice wraps at px, py) so tiles repeat without seams
const lat = (ix, iy, px, py, s) => {
  ix = ((ix % px) + px) % px; iy = ((iy % py) + py) % py;
  return hash(ix * 374.13 + iy * 91.71 + s * 13.37);
};
export function pnoise(x, y, px, py, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (lat(ix, iy, px, py, s) * (1 - u) + lat(ix + 1, iy, px, py, s) * u) * (1 - v)
    + (lat(ix, iy + 1, px, py, s) * (1 - u) + lat(ix + 1, iy + 1, px, py, s) * u) * v;
}
// plain (non periodic) 2D value noise
export const vn = (x, y, s = 0) => pnoise(x, y, 1e6, 1e6, s);

const TS = 512;
// a tile whose alpha is f(x, y) in 0..1 (black)
function tile(f, color = [0, 0, 0]) {
  const c = cv(TS, TS), q = c.getContext('2d'), img = q.createImageData(TS, TS);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const i = 4 * (y * TS + x);
    img.data[i] = color[0]; img.data[i + 1] = color[1]; img.data[i + 2] = color[2];
    img.data[i + 3] = Math.round(255 * clamp(f(x, y)));
  }
  q.putImageData(img, 0, 0);
  return c;
}

const N = (x, y, cx, cy, s) => pnoise(x / cx, y / cy, TS / cx, TS / cy, s);
let TILES = null;
export function tiles() {
  if (TILES) return TILES;
  TILES = {
    // wax on paper tooth: long streaks along x (rotated per use) broken by fine tooth, pressure blotches
    wax: tile((x, y) => {
      const n = 0.3 * N(x, y, 16, 2, 1) + 0.45 * N(x, y, 2, 2, 2) + 0.25 * N(x, y, 64, 64, 3);
      return sstep(0.55, 0.72, n);
    }),
    // graphite grain: fine and even
    grain: tile((x, y) => sstep(0.55, 0.8, 0.6 * N(x, y, 2, 2, 4) + 0.4 * N(x, y, 8, 1, 5))),
    // chalk: coarse breaks along the stroke plus big dry patches
    chalk: tile((x, y) => {
      const n = 0.45 * N(x, y, 2, 2, 6) + 0.35 * N(x, y, 16, 2, 7) + 0.2 * N(x, y, 32, 32, 8);
      return sstep(0.42, 0.62, n);
    }),
    // relief print: sparse specks where ink didn't take and fine wood-grain streaks
    speck: tile((x, y) => Math.max(sstep(0.8, 0.88, N(x, y, 4, 4, 9)),
      0.7 * sstep(0.7, 0.85, N(x, y, 128, 2, 10) * 0.6 + N(x, y, 8, 8, 11) * 0.4))),
    // charcoal: tooth caught in diagonal drags
    char: tile((x, y) => sstep(0.5, 0.75, 0.5 * N(x, y, 2, 2, 12) + 0.5 * N(x, y, 32, 4, 13))),
    // watercolour granulation: pigment settling in pits (used as multiply, dark)
    gran: tile((x, y) => 0.5 * Math.pow(N(x, y, 4, 4, 14), 3) + 0.25 * Math.pow(N(x, y, 32, 32, 15), 2), [70, 50, 40]),
    // paper fibre overlay for the whole frame
    fibre: tile((x, y) => 0.06 * N(x, y, 2, 2, 16) + 0.08 * Math.pow(N(x, y, 64, 64, 17), 2) + 0.05 * sstep(0.7, 0.9, N(x, y, 32, 1, 18)), [60, 45, 30]),
  };
  return TILES;
}

// knock holes into what is already on the layer (wax skipping the tooth, chalk breaking, specks in a print)
export function erode(g, name, strength = 1, { ox = 0, oy = 0, angle = 0, scale = 1 } = {}) {
  const T = tiles()[name], p = g.createPattern(T, 'repeat');
  p.setTransform(new DOMMatrix().translate(ox, oy).rotate(angle).scale(scale));
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = strength;
  g.fillStyle = p;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}
// lay a tile over what is on the layer (only where something is), e.g. granulation or paper
export function overlay(g, name, strength = 1, op = 'multiply', { ox = 0, oy = 0, angle = 0, scale = 1 } = {}) {
  const T = tiles()[name], p = g.createPattern(T, 'repeat');
  p.setTransform(new DOMMatrix().translate(ox, oy).rotate(angle).scale(scale));
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = op;
  g.globalAlpha = strength;
  g.fillStyle = p;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.restore();
}

// a path through points; smooth = quadratic through midpoints
export function path(pts, closed = true, smooth = true) {
  const p = new Path2D();
  if (!pts.length) return p;
  if (!smooth || pts.length < 5) {
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  } else if (closed) {
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m0 = mid(pts[n - 1], pts[0]);
    p.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) { const m = mid(pts[i], pts[(i + 1) % n]); p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
  } else {
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    p.lineTo(...pts[pts.length - 1]);
  }
  if (closed) p.closePath();
  return p;
}
export const bbox = pts => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
export const ellipse = (cx, cy, rx, ry, n = 28, rot = 0) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
  return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
});
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
// jitter a polygon's vertices (hand wobble), seeded
export const jit = (pts, a, seed) => pts.map(([x, y], i) => [x + a * (2 * hash(seed + i * 1.7) - 1), y + a * (2 * hash(seed * 3.1 + i * 2.3) - 1)]);
// resample a polygon so wobble has vertices to work with
export function dense(pts, stepLen = 12, closed = true) {
  const out = [], n = pts.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / stepLen));
    for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

// parallel strokes inside a clip (hatching, crayon zig-zag, chalk scribble, carved cuts)
export function hatch(g, clipPath, box, { angle = 0.6, gap = 6, width = 2, color = '#000', alpha = 1, wobble = 0, seed = 1,
  zig = false, taper = false, cap = 'round', skip = 0 } = {}) {
  const [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 4;
  const ca = Math.cos(angle), sa = Math.sin(angle), r = rng(seed);
  g.save();
  if (clipPath) g.clip(clipPath);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineCap = cap;
  g.lineJoin = 'round';
  g.globalAlpha = alpha;
  g.lineWidth = width;
  if (zig) {
    g.beginPath();
    let first = true;
    for (let d = -R; d <= R; d += gap) {
      const w = wobble * (r() - 0.5) * 2, s = (Math.round((d + R) / gap) % 2) ? 1 : -1;
      const ax = cx + ca * (-R * s) - sa * (d + w), ay = cy + sa * (-R * s) + ca * (d + w);
      first ? g.moveTo(ax, ay) : g.lineTo(ax, ay);
      first = false;
      g.lineTo(cx + ca * (R * s) - sa * (d + gap * 0.5 + w), cy + sa * (R * s) + ca * (d + gap * 0.5 + w));
    }
    g.stroke();
  } else {
    for (let d = -R; d <= R; d += gap * (0.8 + 0.4 * r())) {
      if (skip && r() < skip) continue;
      const w = wobble * (r() - 0.5) * 2, l0 = -R + (taper ? r() * R * 0.6 : 0), l1 = R - (taper ? r() * R * 0.6 : 0);
      const ax = cx + ca * l0 - sa * (d + w), ay = cy + sa * l0 + ca * (d + w);
      const bx = cx + ca * l1 - sa * (d - w), by = cy + sa * l1 + ca * (d - w);
      if (taper) { cut(g, ax, ay, bx, by, width, r()); continue; }
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    }
  }
  g.restore();
}

// a carved cut: blunt entry, tapered exit
export function cut(g, ax, ay, bx, by, w, v = 0.5) {
  const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, h = w / 2 * (0.8 + 0.4 * v);
  g.beginPath();
  g.moveTo(ax + nx * h, ay + ny * h);
  g.quadraticCurveTo(ax + dx * 0.5 + nx * h * 1.1, ay + dy * 0.5 + ny * h * 1.1, bx, by);
  g.quadraticCurveTo(ax + dx * 0.5 - nx * h * 1.1, ay + dy * 0.5 - ny * h * 1.1, ax - nx * h, ay - ny * h);
  g.closePath();
  g.fill();
}

// a hand line: the path stroked a few times, each slightly off (a sketchy, living line)
export function handLine(g, p, { color = '#222', width = 3, alpha = 1, passes = 2, off = 1.5, seed = 1, dash = null } = {}) {
  g.save();
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (dash) g.setLineDash(dash);
  for (let k = 0; k < passes; k++) {
    g.save();
    g.translate(off * (2 * hash(seed + k * 7.7) - 1), off * (2 * hash(seed + k * 3.9 + 1) - 1));
    g.globalAlpha = alpha * (k ? 0.65 : 1);
    g.lineWidth = width * (k ? 0.7 : 1);
    g.stroke(p);
    g.restore();
  }
  g.restore();
}

// soft blob (smudge, glow, cloud puff)
export function blob(g, x, y, r, color, alpha = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.restore();
}

export const rgba = (hex, a) => {
  const c = hex.match(/\w\w/g).map(h => parseInt(h, 16));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
};

// relief cuts inside a clip: rows at an angle, each row a run of separate cuts with gaps
export function cuts(g, clipPath, box, { angle = 0, gap = 9, width = 3, color = '#fff', alpha = 1, seed = 1, density = 0.6, len = [24, 110] } = {}) {
  const [x0, y0, x1, y1] = box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 4;
  const ca = Math.cos(angle), sa = Math.sin(angle), r = rng(seed);
  g.save();
  if (clipPath) g.clip(clipPath);
  g.fillStyle = color;
  g.globalAlpha = alpha;
  for (let d = -R; d <= R; d += gap * (0.85 + 0.3 * r())) {
    let s = -R + r() * 40;
    while (s < R) {
      const L = len[0] + r() * (len[1] - len[0]);
      if (r() < density) {
        const w = width * (0.5 + 0.7 * r()), dd = d + (r() - 0.5) * gap * 0.3;
        cut(g, cx + ca * s - sa * dd, cy + sa * s + ca * dd, cx + ca * (s + L) - sa * (dd + (r() - 0.5) * 3), cy + sa * (s + L) + ca * (dd + (r() - 0.5) * 3), w, r());
      }
      s += L + 6 + r() * 26;
    }
  }
  g.restore();
}
