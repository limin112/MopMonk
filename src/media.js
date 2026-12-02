// Six media. Each one knows how to fill a shape, draw its outline, stroke a line and age the finished layer
// (wax skipping the tooth, graphite grain, ink specks, charcoal drag, granulating pigment, broken chalk).
import { hash } from '../kit/core.js';
import { wash } from '../kit/brush.js';
import { erode, overlay, path, bbox, jit, dense, hatch, handLine, cv, cuts } from './tex.js';

const closedPath = (pts, smooth = true) => path(pts, true, smooth);

export const MEDIA = {
  crayon: {
    paper: '#f4eedf', line: '#3a2d5c', knock: '#f7f2e6',
    fill(g, pts, color, seed, o = {}) {
      const a = o.alpha ?? 1, p = closedPath(pts, o.smooth !== false);
      g.save(); g.globalAlpha = 0.3 * a; g.fillStyle = color; g.fill(closedPath(jit(pts, 3, seed), o.smooth !== false)); g.restore();
      hatch(g, p, bbox(pts), { angle: 0.6 + (hash(seed) - 0.5) * 0.5, gap: o.gap ?? 4.6, width: o.width ?? 6.5, color, alpha: 0.92 * a, zig: true, wobble: 1.4, seed });
    },
    outline(g, pts, closed, seed, o = {}) {
      handLine(g, path(dense(pts, 14, closed), closed, true), { color: o.color ?? this.line, width: o.w ?? 4.2, passes: 2, off: 1.6, seed, alpha: o.alpha ?? 1 });
    },
    stroke(g, pts, color, w, seed, alpha = 1) {
      handLine(g, path(pts, false, true), { color, width: w, passes: 2, off: 1.2, seed, alpha });
    },
    post(g, seed = 0, k = 1) { erode(g, 'wax', 0.6 * k, { angle: 28, ox: (seed * 131) % 512, oy: (seed * 71) % 512 }); },
  },

  pencil: {
    paper: '#f3f1ea', line: '#38383e', knock: '#f6f4ee',
    fill(g, pts, color, seed, o = {}) {
      const a = o.alpha ?? 1, p = closedPath(pts, o.smooth !== false), bb = bbox(pts);
      g.save(); g.globalAlpha = (o.base ?? 0.12) * a; g.fillStyle = color; g.fill(p); g.restore();
      hatch(g, p, bb, { angle: 0.85 + (hash(seed) - 0.5) * 0.3, gap: o.gap ?? 4.2, width: 1.4, color, alpha: 0.7 * a, wobble: 0.8, seed, taper: false });
      if (o.dark) hatch(g, p, bb, { angle: -0.5, gap: (o.gap ?? 4.2) * 1.2, width: 1.2, color, alpha: 0.55 * a * o.dark, wobble: 0.8, seed: seed + 3 });
    },
    outline(g, pts, closed, seed, o = {}) {
      handLine(g, path(dense(pts, 16, closed), closed, true), { color: o.color ?? this.line, width: o.w ?? 2.2, passes: 3, off: 2.2, seed, alpha: 0.9 * (o.alpha ?? 1) });
    },
    stroke(g, pts, color, w, seed, alpha = 1) {
      handLine(g, path(pts, false, true), { color, width: w, passes: 2, off: 1.4, seed, alpha: 0.9 * alpha });
    },
    post(g, seed = 0) { erode(g, 'grain', 0.5, { angle: 40, ox: (seed * 97) % 512, oy: (seed * 53) % 512 }); },
  },

  woodcut: {
    paper: '#e6c084', line: '#1b130e', knock: '#f4e3bd', halo: '#f4e3bd', ink: '#1b130e', red: '#b3311d',
    fill(g, pts, color, seed, o = {}) {
      const a = o.alpha ?? 1, p = closedPath(pts, o.smooth !== false), bb = bbox(pts);
      g.save(); g.globalAlpha = a; g.fillStyle = color; g.fill(p); g.restore();
      if (color === this.ink && o.cuts !== false) {          // carved light on the black: cuts across the form
        cuts(g, p, bb, { angle: o.cutAngle ?? 1.1, gap: o.cutGap ?? 9, width: o.cutW ?? 3.2, color: this.halo, alpha: a, seed, density: o.density ?? 0.55, len: o.len ?? [20, 90] });
      }
    },
    outline(g, pts, closed, seed, o = {}) {
      handLine(g, path(dense(pts, 18, closed), closed, true), { color: o.color ?? this.line, width: o.w ?? 3.4, passes: 1, off: 0, seed, alpha: o.alpha ?? 1 });
    },
    stroke(g, pts, color, w, seed, alpha = 1) {
      handLine(g, path(pts, false, true), { color, width: w, passes: 1, off: 0, seed, alpha });
    },
    post(g, seed = 0) { erode(g, 'speck', 0.75, { angle: 0, ox: (seed * 61) % 512, oy: (seed * 29) % 512 }); },
  },

  charcoal: {
    paper: '#b7b4ad', line: '#1f1f21', knock: '#a9a6a0',
    fill(g, pts, color, seed, o = {}) {
      const a = o.alpha ?? 1, p = closedPath(pts, o.smooth !== false), bb = bbox(pts);
      g.save(); g.globalAlpha = 0.85 * a; g.fillStyle = color; g.fill(p); g.restore();
      hatch(g, p, bb, { angle: 1.05, gap: 7, width: 5, color: o.drag ?? '#000000', alpha: 0.12 * a, wobble: 2, seed });
    },
    outline(g, pts, closed, seed, o = {}) {
      handLine(g, path(dense(pts, 14, closed), closed, true), { color: o.color ?? this.line, width: o.w ?? 3.6, passes: 2, off: 1.8, seed, alpha: 0.9 * (o.alpha ?? 1) });
    },
    stroke(g, pts, color, w, seed, alpha = 1) {
      handLine(g, path(pts, false, true), { color, width: w, passes: 2, off: 1.5, seed, alpha });
    },
    post(g, seed = 0) { erode(g, 'char', 0.55, { angle: 62, ox: (seed * 83) % 512, oy: (seed * 47) % 512 }); },
  },

  water: {
    paper: '#f7f0e2', line: '#5a3b28', knock: '#f8f2e6',
    fill(g, pts, color, seed, o = {}) {
      wash(g, dense(pts, 9), { color, alpha: (o.alpha ?? 1) * (o.strength ?? 0.8), passes: 3, jitter: o.jitter ?? 1.8, pool: 1.0, seed: seed + 1 });
    },
    outline(g, pts, closed, seed, o = {}) {
      handLine(g, path(dense(pts, 14, closed), closed, true), { color: o.color ?? this.line, width: o.w ?? 1.8, passes: 1, off: 0, seed, alpha: 0.75 * (o.alpha ?? 1) });
    },
    stroke(g, pts, color, w, seed, alpha = 1) {
      handLine(g, path(pts, false, true), { color, width: w, passes: 2, off: 0.8, seed, alpha: 0.85 * alpha });
    },
    post(g, seed = 0) { overlay(g, 'gran', 0.3, 'source-atop', { ox: (seed * 17) % 512, oy: (seed * 13) % 512 }); },
  },

  chalk: {
    paper: '#1d2925', line: '#eeede4', knock: '#1d2925',
    fill(g, pts, color, seed, o = {}) {
      const a = o.alpha ?? 1, p = closedPath(pts, o.smooth !== false), bb = bbox(pts);
      g.save(); g.globalAlpha = (o.base ?? 0.22) * a; g.fillStyle = color; g.fill(p); g.restore();
      hatch(g, p, bb, { angle: 0.95 + (hash(seed) - 0.5) * 0.4, gap: o.gap ?? 5.5, width: o.width ?? 4, color, alpha: 0.75 * a, zig: true, wobble: 2, seed });
    },
    outline(g, pts, closed, seed, o = {}) {
      handLine(g, path(dense(pts, 14, closed), closed, true), { color: o.color ?? this.line, width: o.w ?? 4.2, passes: 2, off: 1.4, seed, alpha: o.alpha ?? 1 });
    },
    stroke(g, pts, color, w, seed, alpha = 1) {
      handLine(g, path(pts, false, true), { color, width: w, passes: 2, off: 1.2, seed, alpha });
    },
    post(g, seed = 0, k = 1) { erode(g, 'chalk', 0.85 * k, { angle: 18, ox: (seed * 113) % 512, oy: (seed * 37) % 512 }); },
  },
};
