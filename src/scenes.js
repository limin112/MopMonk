// The six sheets of the fight map (owned by the scenery work). far(g, R, place) paints the distant layer once (in far
// coordinates; place(t, sx, sy) is the far point that sits at screen sx, sy at time t), near(g, R) the ground and the
// standing props once, in world coordinates. fx(g, t, C, withMedium) draws what moves behind the fighters (world
// coordinates, g already translated by -C), front(g, t, C, withMedium) what passes over them (screen space).
// The reactive props and side characters are lib/chars.js, the ambient movers lib/extras.js.
// Rule of thumb for every sheet: the band where they fight (screen y ≈ 450–950) is kept light and quiet, the rich
// darks go to the sky's top, the deep ground and the edges.
import { hash, rng, clamp, noise1, step } from '../kit/core.js';
import { gy, gyr, T, W, H, B, cam, XM, XR } from './film.js';
import { MEDIA } from './media.js';
import { path, bbox, ellipse, rect, hatch, cut, blob, rgba } from './tex.js';
import { wash } from '../kit/brush.js';
import { span, ground, band, rot, puff, cloud, roof, lerp, smooth, dot, F, jolt } from './scene-kit.js';
import { P0, P1, P2, P3, P4, P5, boltPts, BOLTS, flashAt, powerOf, powerInt } from './scene-place.js';
const TF = 42;                                    // the final frame's time (far things placed for it)

const boilSeed = t => Math.floor(t * 15) % 5 + 1;

// ===============================================================================================================
// 0 · crayon: a sunny meadow at the edge of a village. Cottages on the left, an apple tree, a fence and a haystack,
// the scarecrow (chars) just before the torn edge.
const crayon = {
  medium: 'crayon', px: 0.3, py: 0.3,
  far(g, R, place) {
    const M = MEDIA.crayon;
    M.fill(g, rect(R.x0 - 30, R.y0 - 30, R.x1 + 30, R.y1 + 30), '#a6d3f2', 11, { gap: 5.4, width: 6 });
    // the sun, up right, with a big smile
    const [sx, sy] = place(6, 1660, 140);
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + 0.1, r1 = 128 + 18 * (k % 2);
      M.stroke(g, [[sx + Math.cos(a) * 96, sy + Math.sin(a) * 96], [sx + Math.cos(a) * r1, sy + Math.sin(a) * r1]], '#f7a531', 8, 40 + k);
    }
    M.fill(g, ellipse(sx, sy, 78, 78, 32), '#ffd43e', 12); M.outline(g, ellipse(sx, sy, 78, 78, 32), true, 13, { color: '#ef8a22' });
    M.stroke(g, [[sx - 28, sy - 8], [sx - 18, sy - 18], [sx - 8, sy - 8]], '#3a2d5c', 4, 14); M.stroke(g, [[sx + 8, sy - 8], [sx + 18, sy - 18], [sx + 28, sy - 8]], '#3a2d5c', 4, 15);
    M.stroke(g, [[sx - 26, sy + 14], [sx, sy + 32], [sx + 26, sy + 14]], '#3a2d5c', 4, 16);
    for (const [t0, x, y, w, h] of [[4, 300, 120, 260, 74], [5, 900, 90, 220, 64], [6, 1300, 230, 240, 70], [4.5, 1250, 290, 180, 54], [8, 500, 230, 200, 60], [7, 1900, 160, 260, 70], [9, 1100, 110, 220, 64]]) {
      const [cx, cy] = place(t0, x, y); cloud(g, M, cx, cy, w, h, 4, Math.round(cx), '#fdfbf4');
    }
    // far blue mountains
    const [, my] = place(6, 0, 520);
    const mts = [...span(R.x0 - 60, R.x1 + 60, 40).map(x => [x, my - 110 * Math.abs(Math.sin(x * 0.0023 + 0.6)) - 40 * Math.sin(x * 0.007)]), [R.x1 + 60, R.y1 + 60], [R.x0 - 60, R.y1 + 60]];
    M.fill(g, mts, '#b7c9ec', 20, { gap: 5 }); M.outline(g, mts.slice(0, -2), false, 21, { alpha: 0.45, color: '#6a78b0' });
    // the green hills with the village on them
    const [, hy] = place(6, 0, 650);
    const hl = x => hy - 50 * Math.sin(x * 0.004) - 26 * Math.sin(x * 0.011 + 1);
    const hills = [...span(R.x0 - 40, R.x1 + 40, 30).map(x => [x, hl(x)]), [R.x1 + 40, R.y1 + 40], [R.x0 - 40, R.y1 + 40]];
    M.fill(g, hills, '#bfe3a0', 33); M.outline(g, hills.slice(0, -2), false, 34, { alpha: 0.55, color: '#5a9a4a' });
    const r = rng(7);
    for (let x = R.x0 + 60; x < R.x1; x += 120 + 160 * r()) {
      const b = hl(x) + 8, w = 22 + 8 * r(), c = ['#e0453a', '#f08a2c', '#4a6ad0', '#c04a8a'][Math.floor(r() * 4)];
      if (r() < 0.35) { M.fill(g, ellipse(x, b - 26, 18, 22, 14), '#6fb85a', 35 + x, { alpha: 0.8 }); continue; }
      const wall = rect(x - w, b - 30, x + w, b); M.fill(g, wall, '#fdfbf4', 36 + x); M.outline(g, wall, true, 37 + x, { w: 2.4, alpha: 0.7 });
      const rf = [[x - w - 8, b - 28], [x, b - 58], [x + w + 8, b - 28]]; M.fill(g, rf, c, 38 + x, { alpha: 0.85 }); M.outline(g, rf, true, 39 + x, { w: 2.4, alpha: 0.7 });
    }
    // the windmill on the hill (its sails turn: extras)
    const [wx] = place(P0.MILL_T, P0.MILL_SX, 0), wb = hl(wx) + 6;
    const tw = [[wx - 30, wb], [wx - 18, wb - 150], [wx + 18, wb - 150], [wx + 30, wb]];
    M.fill(g, tw, '#fdfbf4', 50); M.outline(g, tw, true, 51, { w: 3 });
    M.fill(g, [[wx - 26, wb - 146], [wx, wb - 182], [wx + 26, wb - 146]], '#e0453a', 52); M.fill(g, rect(wx - 8, wb - 30, wx + 8, wb), '#9a5a2c', 53);
  },
  near(g, R) {
    const M = MEDIA.crayon, r = rng(5);
    const tree = (x, rr, c, s, h = 160, fruit = true) => {
      const b = gy(x) - 10, tk = [[x - 16, b], [x - 11, b - h], [x + 11, b - h], [x + 16, b]];
      M.fill(g, tk, '#a06a3a', 100 + s); M.outline(g, tk, true, 110 + s, { alpha: 0.8 });
      const crown = ellipse(x, b - h - rr * 0.45, rr, rr * 0.95, 30);
      M.fill(g, crown, c, 120 + s); M.outline(g, crown, true, 130 + s, { alpha: 0.75 });
      if (fruit) for (let k = 0; k < 7; k++) { const a = hash(s * 9 + k) * 6.28, d = rr * 0.6 * hash(k * 3 + s); dot(g, x + Math.cos(a) * d, b - h - rr * 0.45 + Math.sin(a) * d, 9, '#e0453a'); }
    };
    // the village edge: two cottages and a well on the left, an apple tree, the haystack, a fence along the back
    for (const [x, w, c, h] of [[560, 130, '#e0453a', 150], [880, 110, '#4a6ad0', 130]]) {
      const b = gy(x) - 14, wall = rect(x - w, b - h, x + w, b);
      M.fill(g, wall, '#fbf3df', 140 + x); M.outline(g, wall, true, 141 + x);
      const rf = [[x - w - 34, b - h + 6], [x - w * 0.4, b - h - 120], [x + w * 0.4, b - h - 120], [x + w + 34, b - h + 6]];
      M.fill(g, rf, '#e7b65a', 142 + x); M.outline(g, rf, true, 143 + x);
      for (let k = 1; k < 5; k++) M.stroke(g, [[x - w * 0.4 - 10 * k, b - h - 120 + 28 * k], [x + w * 0.4 + 10 * k, b - h - 120 + 28 * k]], '#b9852e', 3, 144 + k + x, 0.7);
      const dr = rect(x - 22, b - 78, x + 22, b); M.fill(g, dr, c, 150 + x); M.outline(g, dr, true, 151 + x, { w: 3 });
      for (const dx of [-w * 0.62, w * 0.62]) { const wn = rect(x + dx - 20, b - h + 30, x + dx + 20, b - h + 70); M.fill(g, wn, '#ffe38a', 152 + x + dx); M.outline(g, wn, true, 153 + x + dx, { w: 3 }); M.stroke(g, [[x + dx, b - h + 30], [x + dx, b - h + 70]], '#3a2d5c', 2.5, 154 + x); }
      const ch = rect(x + w * 0.5, b - h - 110, x + w * 0.5 + 26, b - h - 50); M.fill(g, ch, '#c0563a', 155 + x); M.outline(g, ch, true, 156 + x, { w: 3 });
    }
    { const x = 1080, b = gy(x) - 8, well = rect(x - 44, b - 60, x + 44, b); M.fill(g, well, '#c9c0b0', 160); M.outline(g, well, true, 161);
      for (let k = 0; k < 3; k++) M.stroke(g, [[x - 44, b - 20 * k - 18], [x + 44, b - 20 * k - 18]], '#8a7a6a', 2.5, 162 + k, 0.7);
      M.stroke(g, [[x - 38, b - 60], [x - 38, b - 150]], '#a06a3a', 6, 165); M.stroke(g, [[x + 38, b - 60], [x + 38, b - 150]], '#a06a3a', 6, 166);
      const wr = [[x - 60, b - 140], [x, b - 186], [x + 60, b - 140]]; M.fill(g, wr, '#e0453a', 167); M.outline(g, wr, true, 168); }
    tree(300, 90, '#5fb44a', 1); tree(1640, 84, '#4fa84a', 3); tree(2230, 70, '#6cc04a', 5, 120, false);
    { const x = 1980, b = gy(x) - 4, hs = [[x - 110, b], [x - 96, b - 70], [x - 50, b - 130], [x + 20, b - 140], [x + 80, b - 100], [x + 110, b]];
      M.fill(g, hs, '#f2c94a', 170); M.outline(g, hs, true, 171, { color: '#b9852e' });
      for (let k = 0; k < 12; k++) { const xx = x - 90 + k * 16; M.stroke(g, [[xx, b - 10], [xx + 6, b - 50 - 50 * Math.sin(k / 11 * Math.PI)]], '#c99a2c', 2.5, 172 + k, 0.8); } }
    for (let x = P0.FENCE[0]; x < P0.FENCE[1]; x += 40) {
      if (x > 1860 && x < 2100) continue;
      const b = gy(x) - 16, p = [[x - 9, b], [x - 9, b - 78], [x, b - 92], [x + 9, b - 78], [x + 9, b]];
      M.fill(g, p, '#fdfbf4', 200 + x); M.outline(g, p, true, 201 + x, { w: 2.6, alpha: 0.7 });
    }
    for (const yy of [56, 28]) for (const [a, b] of [[P0.FENCE[0] - 10, 1860], [2100, P0.FENCE[1] - 20]]) M.stroke(g, [[a, gy(a) - 16 - yy], [b, gy(b) - 16 - yy]], '#b9a88a', 4, 210 + yy + a, 0.8);
    // ground: grass, the dirt path they fight along, deeper grass toward us
    const gp = ground(R, 2.5, 1, 4); M.fill(g, gp, '#86cf5e', 300);
    const deep = ground(R, 18, 2, 130); M.fill(g, deep, '#5fae44', 301);
    const deeper = ground(R, 24, 3, 260); M.fill(g, deeper, '#4f9a3c', 302);
    M.outline(g, gp.slice(0, -2), false, 303, { color: '#3f8a3a', alpha: 0.8 });
    const pb = band(R.x0 - 20, R.x1 + 20, -2, 46, 3); M.fill(g, pb, '#e3b77a', 304); M.outline(g, pb.slice(0, pb.length / 2), false, 305, { color: '#a87848', alpha: 0.5 });
    // flowers, tufts, stones (none in the crater: chars draws those flowers)
    const clear = x => x > P0.FURROW[1] - 120 && x < P0.FURROW[0] + 60;
    for (let k = 0; k < 90; k++) {
      const x = R.x0 + r() * (R.x1 - R.x0), y = gy(x) + 70 + r() * 340, c = ['#e0453a', '#ffd43e', '#ef7fb2', '#ffffff', '#f08a2c', '#8a6ae0'][k % 6];
      if (clear(x) && y < gy(x) + 140) continue;
      M.stroke(g, [[x, y + 30], [x + 2, y]], '#2f7a34', 4, 400 + k);
      M.fill(g, ellipse(x + 2, y - 4, 11, 10, 12), c, 500 + k); M.outline(g, ellipse(x + 2, y - 4, 11, 10, 12), true, 600 + k, { w: 2.5 });
    }
    for (let k = 0; k < 60; k++) { const x = R.x0 + r() * (R.x1 - R.x0), y = gy(x) + 60 + r() * 360; for (let j = -1; j <= 1; j++) M.stroke(g, [[x, y], [x + j * 8, y - 18 - 6 * hash(k + j)]], '#2f7a34', 3, 700 + k * 3 + j); }
    for (let k = 0; k < 10; k++) { const x = R.x0 + r() * (R.x1 - R.x0), y = gy(x) + 52 + r() * 20, s = 10 + 8 * r(); if (clear(x)) continue; M.fill(g, ellipse(x, y, s * 1.4, s, 12), '#b8b0a8', 900 + k); M.outline(g, ellipse(x, y, s * 1.4, s, 12), true, 910 + k, { w: 2.5, alpha: 0.7 }); }
    // a little pond in the foreground
    const px = 700, py = gy(px) + 250, pond = ellipse(px, py, 200, 44, 30);
    M.fill(g, pond, '#6ab0ec', 950); M.outline(g, pond, true, 951, { color: '#2f57c8' });
    for (let k = 0; k < 3; k++) M.stroke(g, [[px - 120 + k * 80, py - 8 + k * 9], [px - 80 + k * 80, py - 8 + k * 9]], '#fdfbf4', 3, 952 + k);
    for (const dx of [-220, -190, 200, 228]) { const x = px + dx; M.stroke(g, [[x, py + 20], [x + 4, py - 64]], '#2f7a34', 4, 960 + dx); M.fill(g, ellipse(x + 4, py - 70, 6, 16, 10), '#8b5a2b', 970 + dx); }
  },
};

// ===============================================================================================================
// 1 · pencil: a city of books on a page of a notebook. Ruled lines and a margin in the sky, towers of books on the
// horizon, shelves and stacks along the street; the two stacks that get hit live in chars.
const pencil = {
  medium: 'pencil', px: 0.3, py: 0.3,
  far(g, R, place) {
    const M = MEDIA.pencil;
    g.fillStyle = M.paper; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
    // the notebook page: ruled lines, a red margin, punch holes on the left
    const [, ly0] = place(7, 0, 40);
    g.save(); g.strokeStyle = '#9fb6d8'; g.lineWidth = 2; g.globalAlpha = 0.55;
    for (let y = ly0 - 1200; y < R.y1; y += 64) { g.beginPath(); g.moveTo(R.x0, y); g.lineTo(R.x1, y); g.stroke(); }
    const [mx] = place(8.5, 230, 0); g.strokeStyle = '#d98a8a'; g.lineWidth = 3; g.globalAlpha = 0.6;
    for (const dx of [0, 8]) { g.beginPath(); g.moveTo(mx + dx, R.y0); g.lineTo(mx + dx, R.y1); g.stroke(); }
    g.restore();
    for (let k = 0; k < 4; k++) { const [hx, hy] = place(8.5, 110, 160 + k * 230); M.outline(g, ellipse(hx, hy, 26, 26, 20), true, 5 + k, { w: 2, alpha: 0.6 }); g.fillStyle = '#e6e3da'; g.fill(path(ellipse(hx, hy, 24, 24, 20))); }
    for (const [t0, sx, sy, w, h] of [[5, 700, 170, 260, 70], [6.5, 1500, 120, 300, 80], [8, 1100, 250, 220, 60], [9.5, 1800, 200, 240, 70], [4, 1300, 90, 200, 60]]) {
      const [cx, cy] = place(t0, sx, sy);
      puff(cx, cy, w, h, 4, cx | 0).forEach(p => { g.fillStyle = M.paper; g.fill(path(p)); });
      puff(cx, cy, w, h, 4, cx | 0).forEach((p, i) => M.outline(g, p, true, i + cx, { alpha: 0.5 }));
    }
    // the skyline: towers of books, their spines facing us, with pencil spires; light, so they stay back
    const [, hy] = place(7, 0, 700), r = rng(13);
    for (let x = R.x0 - 40; x < R.x1 + 40; x += 70 + 90 * r()) {
      const w = 50 + 60 * r(), h = 60 + 170 * r(), b = hy - 30 * Math.sin(x * 0.003);
      let y = b;
      while (y > b - h) { const bh = 14 + 16 * r(), bw = w * (0.85 + 0.2 * r()), bk = rect(x - bw / 2, y - bh, x + bw / 2, y); g.fillStyle = M.paper; g.fill(path(bk, true, false)); M.fill(g, bk, '#c4c5cc', 30 + x + y, { gap: 6, base: 0.08, alpha: 0.7 }); M.outline(g, bk, true, 31 + x + y, { w: 1.2, alpha: 0.35 }); y -= bh; }
      if (r() < 0.3) { const sp = [[x - 6, y], [x - 6, y - 44], [x, y - 62], [x + 6, y - 44], [x + 6, y]]; M.fill(g, sp, '#d8c890', 40 + x, { alpha: 0.7 }); M.outline(g, sp, true, 41 + x, { w: 1.2, alpha: 0.4 }); }
    }
    const hills = [...span(R.x0 - 40, R.x1 + 40, 30).map(x => [x, hy + 20 - 20 * Math.sin(x * 0.006)]), [R.x1 + 40, R.y1 + 40], [R.x0 - 40, R.y1 + 40]];
    g.fillStyle = M.paper; g.fill(path(hills)); M.fill(g, hills, '#8e9098', 33, { gap: 6 }); M.outline(g, hills.slice(0, -2), false, 34, { alpha: 0.6 });
  },
  near(g, R) {
    const M = MEDIA.pencil, tints = ['#b5584a', '#5876ad', '#8a8a90', '#78985a', '#a88a4a', '#8a6aa0', '#6a6a70'];
    // tall bookshelves behind the street (spines up), soft so the fight reads over them
    for (const [x0, x1, h] of P1.SHELVES) {
      const b = gy(x0) - 20, sh = rect(x0, b - h, x1, b);
      g.fillStyle = '#f1eee6'; g.fill(path(sh, true, false)); M.fill(g, sh, '#a08a70', 50 + x0, { base: 0.18, gap: 6 }); M.outline(g, sh, true, 51 + x0, { w: 2.4 });
      const r = rng(x0);
      for (let y = b - 12; y > b - h + 30; y -= 120) {
        M.stroke(g, [[x0, y], [x1, y]], '#6a5a48', 4, 52 + y);
        for (let x = x0 + 10; x < x1 - 20;) { const w = 14 + 12 * r(), hh = 80 + 26 * r(), sp = rect(x, y - hh, x + w, y);
          M.fill(g, sp, tints[Math.floor(r() * tints.length)], 53 + x + y, { base: 0.3, gap: 3.5 }); M.outline(g, sp, true, 54 + x + y, { w: 1.2, alpha: 0.6 }); x += w + 2; }
      }
    }
    // a giant pencil stuck upright in the street, a ruler leaning on it
    { const x = P1.PENCIL, b = gy(x) - 14, w = 34, h = 470;
      const body = [[x - w, b], [x - w, b - h], [x + w, b - h], [x + w, b]]; M.fill(g, body, '#e6c060', 60, { base: 0.4 }); M.outline(g, body, true, 61);
      for (const dx of [-w / 3, w / 3]) M.stroke(g, [[x + dx, b], [x + dx, b - h]], '#b8963a', 2, 62 + dx);
      const cone = [[x - w, b - h], [x, b - h - 110], [x + w, b - h]]; M.fill(g, cone, '#f1dfc0', 63); M.outline(g, cone, true, 64);
      M.fill(g, [[x - 11, b - h - 77], [x, b - h - 110], [x + 11, b - h - 77]], '#38383e', 65, { dark: 1 });
      const ferr = rect(x - w - 2, b - 40, x + w + 2, b - 10); M.fill(g, ferr, '#a0a0a8', 66); M.outline(g, ferr, true, 67, { w: 1.8 });
      const ru = [[x + w + 6, b + 2], [x + w + 150, b - 380], [x + w + 186, b - 372], [x + w + 44, b + 6]]; M.fill(g, ru, '#e8e2cc', 68, { base: 0.5 }); M.outline(g, ru, true, 69);
      for (let k = 1; k < 14; k++) { const u = k / 14, px = lerp(x + w + 6, x + w + 150, u), py = lerp(b + 2, b - 380, u); M.stroke(g, [[px, py], [px + (k % 2 ? 10 : 18), py + 3]], '#38383e', 1.4, 70 + k); } }
    // static stacks along the street (the two that get hit are in chars)
    P1.STACKS.forEach(([x0, n], pi) => {
      const r = rng(pi * 31 + 7); let y = gy(x0) - 6;
      for (let k = 0; k < n; k++) { const w = 150 + r() * 80, h = 24 + r() * 16, x = x0 + (r() - 0.5) * 30; bookFlat(M, g, x, y, w, h, (r() - 0.5) * 0.08, tints[(k + pi) % tints.length], pi * 50 + k * 7); y -= h - 1; }
    });
    // ground: the page's grey street, paper road, pages and pencils toward us
    const gp = ground(R, 2.5, 4, 3); g.fillStyle = M.paper; g.fill(path(gp)); M.fill(g, gp, '#77787f', 500, { dark: 0.5, gap: 4.8 });
    const deep = ground(R, 14, 5, 150); M.fill(g, deep, '#55565d', 501, { dark: 0.9, gap: 3.6 });
    M.outline(g, gp.slice(0, -2), false, 502, { w: 2.6 });
    const pb = band(R.x0 - 20, R.x1 + 20, -2, 40, 6); g.fillStyle = '#f4f2eb'; g.fill(path(pb)); M.fill(g, pb, '#b0b0b6', 503, { gap: 7, base: 0.05 });
    M.outline(g, pb.slice(0, pb.length / 2), false, 504);
    const r = rng(11);
    for (let k = 0; k < 30; k++) {
      const x = R.x0 + r() * (R.x1 - R.x0), y = gy(x) + 90 + r() * 300, a = (r() - 0.5) * 1.2, pg = rot(rect(x - 22, y - 28, x + 22, y + 28), x, y, a);
      g.fillStyle = '#f7f6f1'; g.fill(path(pg, true, false)); M.outline(g, pg, true, 600 + k, { w: 1.6 });
      for (let l = 1; l < 4; l++) M.stroke(g, rot([[x - 14, y - 28 + l * 14], [x + 14, y - 28 + l * 14]], x, y, a), '#999', 1, 650 + k * 4 + l);
    }
    for (let k = 0; k < 6; k++) {
      const x = R.x0 + r() * (R.x1 - R.x0), y = gy(x) + 130 + r() * 220, a = (r() - 0.5) * 0.8, p = rot([[x - 80, y - 7], [x + 56, y - 7], [x + 80, y], [x + 56, y + 7], [x - 80, y + 7]], x, y, a);
      M.fill(g, p, '#d9b04a', 760 + k); M.outline(g, p, true, 770 + k, { w: 1.6 });
    }
    { const ix = 3240, iy = gy(ix) + 170, pot = [[ix - 34, iy], [ix - 38, iy - 44], [ix - 18, iy - 60], [ix + 18, iy - 60], [ix + 38, iy - 44], [ix + 34, iy]];
      M.fill(g, pot, '#38383e', 780, { dark: 1 }); M.outline(g, pot, true, 781); M.stroke(g, [[ix + 4, iy - 58], [ix + 44, iy - 160]], '#7d6048', 6, 782); }
  },
};
// a book lying flat: bottom centre at x, y
export function bookFlat(M, g, x, y, w, h, a, c, seed) {
  const b = rot(rect(x - w / 2, y - h, x + w / 2, y), x, y - h / 2, a);
  g.fillStyle = M.paper; g.fill(path(b, true, false));
  M.fill(g, b, c, seed, { dark: 0.5, base: 0.32 }); M.outline(g, b, true, seed + 1, { w: 2.4 });
  const pg = rot([[x + w / 2 - 22, y - h + 5], [x + w / 2 - 4, y - h + 5], [x + w / 2 - 4, y - 5], [x + w / 2 - 22, y - 5]], x, y - h / 2, a);
  g.fillStyle = '#f7f5ef'; g.fill(path(pg, true, false));
  for (let l = 1; l < 4; l++) M.stroke(g, [[pg[0][0], pg[0][1] + l * (h - 10) / 4], [pg[1][0], pg[1][1] + l * (h - 10) / 4]], '#888', 1, seed + l);
  M.stroke(g, rot([[x - w / 2 + 16, y - h], [x - w / 2 + 16, y]], x, y - h / 2, a), '#f3f1ea', 2.5, seed + 5);
}

// ===============================================================================================================
// 2 · woodcut under a red sun: a bamboo grove behind a beaten-earth training ground (racks of staffs, a drum).
// The bamboo that gets felled and the dummy that breaks are in chars.
const WD = { bam: '#c99a52', bamD: '#9a6a34', leaf: '#5a3a1c', earth: '#d9a868' };
function bamboo(g, M, x, b, h, w, seed, col = WD.bam, ink = M.ink) {
  const st = [[x - w / 2, b], [x - w / 2 + 2, b - h], [x + w / 2 - 2, b - h], [x + w / 2, b]];
  M.fill(g, st, col, seed, { smooth: false }); M.outline(g, st, true, seed + 1, { w: 2, color: ink });
  for (let y = b - 70 - 40 * hash(seed); y > b - h; y -= 100 + 30 * hash(seed + y)) {
    M.stroke(g, [[x - w / 2 - 2, y], [x + w / 2 + 2, y - 3]], ink, 2.6, seed + y);
    g.fillStyle = M.halo; g.fillRect(x - w / 2 + 3, y - 14, 3, 10);
  }
}
function leafSpray(g, M, x, y, dir, n, seed, col = WD.leaf) {
  for (let k = 0; k < n; k++) {
    const a = dir * (0.3 + 0.9 * hash(seed + k)) + Math.PI / 2 * (dir < 0 ? 2 : 0), L = 40 + 30 * hash(seed + k * 3), x0 = x + 10 * k * dir, y0 = y - 8 * k;
    const tip = [x0 + Math.cos(a) * L * dir, y0 + 20 + Math.sin(a) * 20];
    const lf = [[x0, y0], [(x0 + tip[0]) / 2, y0 - 7], tip, [(x0 + tip[0]) / 2, y0 + 7]];
    M.fill(g, lf, col, seed + k, { smooth: false, cuts: false });
  }
}
const woodcut = {
  medium: 'woodcut', px: 0.3, py: 0.3,
  far(g, R, place) {
    const M = MEDIA.woodcut, r = rng(21);
    g.fillStyle = M.paper; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
    const [sx, sy] = place(12, 1380, 230);
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, a0 = a - 0.045, a1 = a + 0.045, L = 1500;
      g.fillStyle = rgba(M.red, 0.28); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a0) * L, sy + Math.sin(a0) * L); g.lineTo(sx + Math.cos(a1) * L, sy + Math.sin(a1) * L); g.closePath(); g.fill();
    }
    g.fillStyle = M.halo;
    for (let y = R.y0 + 10; y < R.y1; y += 14) {
      let x = R.x0 - 50 + r() * 80;
      while (x < R.x1) {
        const L = 60 + r() * 220, d = Math.hypot(x + L / 2 - sx, y - sy), w = 1.5 + 4 * clamp(1 - d / 900);
        if (r() < 0.3 + 0.4 * clamp(1 - d / 1100)) cut(g, x, y + (r() - 0.5) * 3, x + L, y + (r() - 0.5) * 3, w, r());
        x += L + 20 + r() * 60;
      }
    }
    M.fill(g, ellipse(sx, sy, 150, 150, 44), M.red, 22);
    g.strokeStyle = M.halo; g.lineCap = 'round';
    for (const [rr, w] of [[40, 4], [72, 4], [104, 3.5]]) for (let k = 0; k < 6; k++) { g.lineWidth = w; g.beginPath(); g.arc(sx, sy, rr, k * 1.05 + rr * 0.01, k * 1.05 + 0.7 + rr * 0.01); g.stroke(); }
    M.outline(g, ellipse(sx, sy, 150, 150, 44), true, 23, { w: 4 });
    for (const [t0, x0, y0, w] of [[10, 300, 300, 380], [12, 1000, 120, 300], [14, 600, 200, 260], [13, 1750, 330, 300]]) {
      const [cx, cy] = place(t0, x0, y0); cloud(g, M, cx, cy, w, 56, 4, cx | 0, M.halo, { w: 3.5 });
    }
    // far mountains, carved in red-brown (mid tone)
    const [, py] = place(12, 0, 560);
    const back = [...span(R.x0 - 60, R.x1 + 60, 40).map(x => [x, py - 160 * Math.abs(Math.sin(x * 0.0019 + 1.1)) - 50 * noise1(x * 0.006)]), [R.x1 + 60, R.y1 + 60], [R.x0 - 60, R.y1 + 60]];
    M.fill(g, back, '#c98a55', 24); M.outline(g, back.slice(0, -2), false, 25, { w: 3 });
    g.fillStyle = M.halo; for (let k = 0; k < 60; k++) { const x = R.x0 + r() * (R.x1 - R.x0); cut(g, x, py - 30 + r() * 120, x + 40 + r() * 80, py - 20 + r() * 120, 2.5, r()); }
    // a far grove: thin pale stalks
    const [, hy] = place(12, 0, 720);
    for (let x = R.x0; x < R.x1; x += 18 + 30 * r()) { const h = 300 + 200 * r(); g.fillStyle = rgba('#a8542e', 0.35 + 0.2 * r()); g.fillRect(x, hy - h, 6 + 6 * r(), h + 400); }
    const fh = [...span(R.x0 - 40, R.x1 + 40, 30).map(x => [x, hy + 10 * Math.sin(x * 0.01)]), [R.x1 + 40, R.y1 + 40], [R.x0 - 40, R.y1 + 40]];
    M.fill(g, fh, '#d59a5e', 26);
  },
  near(g, R) {
    const M = MEDIA.woodcut, r = rng(31);
    // the grove: stalks behind the path, thicker toward us, none where the felled one stands or by the dummy
    for (const [row, gap, w0, dy, col] of [[0, 80, 14, -70, '#e2c08c'], [1, 165, 24, -36, '#d6ad72']]) {
      for (let x = R.x0 + 20 * row; x < R.x1; x += gap * (0.6 + 0.8 * hash(x * 1.3 + row))) {
        if (row === 1 && ((x > P2.GROVE[0] - 40 && x < P2.GROVE[1] + 40) || (x > 4180 && x < 4990))) continue;
        bamboo(g, M, x, gy(x) + dy, 1400, w0 * (0.8 + 0.4 * hash(x)), (x | 0) + row * 7, col, row ? '#5a3a1c' : '#9a6a3a');
        if (row === 1) for (let k = 0; k < 2; k++) leafSpray(g, M, x, gy(x) + dy - 600 - 300 * k - 90 * hash(x + k), hash(x + k * 3) > 0.5 ? 1 : -1, 4, (x | 0) + k * 31);
      }
    }
    // ground: beaten earth (light) in the fight band, carved black deeper down
    const gp = ground(R, 2.5, 8, 2); M.fill(g, gp, WD.earth, 50, { cuts: false });
    M.fill(g, ground(R, 10, 9, 70), '#b97a3e', 51, { cuts: false });
    const deep = ground(R, 16, 10, 150); M.fill(g, deep, M.ink, 52, { cuts: false });
    g.fillStyle = M.halo;
    for (let d = 160; d < 700; d += 9 + (d - 150) * 0.05) {
      let x = R.x0 - 40 + r() * 60;
      while (x < R.x1) { const L = 40 + r() * 150, w = Math.max(1.2, 5.5 - (d - 150) * 0.01); if (r() < 0.7) cut(g, x, gy(x) + d, x + L, gy(x + L) + d + (r() - 0.5) * 4, w, r()); x += L + 10 + r() * 50; }
    }
    g.fillStyle = M.ink;
    for (let k = 0; k < 160; k++) { const x = R.x0 + r() * (R.x1 - R.x0), d = 14 + r() * 120; cut(g, x, gy(x) + d, x + 20 + r() * 50, gy(x) + d + (r() - 0.5) * 3, 2, r()); }
    M.outline(g, gp.slice(0, -2), false, 53, { w: 4 });
    for (let k = 0; k < 90; k++) { const x = R.x0 + r() * (R.x1 - R.x0); M.stroke(g, [[x, gy(x) + 1], [x + 5 * (r() - 0.5), gy(x) - 10 - r() * 14]], M.ink, 2.5, 54 + k); }
  },
};

// ===============================================================================================================
// 3 · charcoal storm: a bare ridge under rolling cloud. A dead tree with crows, wind-bent grass; the ridge ends and a
// stone causeway carries the path on over the sea of clouds (it continues through sheet 4). Lightning at T.bolts.
const charcoal = {
  medium: 'charcoal', px: 0.3, py: 0.3,
  far(g, R, place) {
    const M = MEDIA.charcoal, r = rng(41);
    const [, hy] = place(18, 0, 700);
    const gr = g.createLinearGradient(0, hy - 900, 0, hy + 100);
    gr.addColorStop(0, '#2a2a2c'); gr.addColorStop(0.3, '#5a5955'); gr.addColorStop(0.6, '#b4b1aa'); gr.addColorStop(1, '#c6c3bc');
    g.fillStyle = gr; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
    for (let k = 0; k < 130; k++) blob(g, R.x0 + r() * (R.x1 - R.x0), hy - 1250 + r() * 560, 120 + r() * 200, '#121214', 0.32);
    for (let k = 0; k < 40; k++) blob(g, R.x0 + r() * (R.x1 - R.x0), hy - 560 + r() * 360, 60 + r() * 120, '#e4e1da', 0.22);
    g.lineCap = 'round';
    for (let k = 0; k < 70; k++) {
      const cx = R.x0 + r() * (R.x1 - R.x0), cy = hy - 1000 + r() * 520, rr = 60 + r() * 180, a0 = r() * 6;
      g.strokeStyle = r() < 0.7 ? 'rgba(14,14,16,0.38)' : 'rgba(230,228,222,0.25)'; g.lineWidth = 4 + r() * 12;
      g.beginPath(); g.ellipse(cx, cy, rr, rr * 0.4, -0.15, a0, a0 + 2 + r() * 2); g.stroke();
    }
    g.save(); g.filter = 'blur(3px)';
    const range = [[R.x0 - 60, hy + 40], ...span(R.x0, R.x1, 60).map(x => [x, hy - 140 - 150 * Math.abs(Math.sin(x * 0.0021)) - 40 * noise1(x * 0.01)]), [R.x1 + 60, hy + 40], [R.x1 + 60, R.y1 + 60], [R.x0 - 60, R.y1 + 60]];
    g.fillStyle = '#a9a69f'; g.fill(path(range)); g.restore();
    const front = [...span(R.x0 - 40, R.x1 + 40, 30).map(x => [x, hy - 20 - 40 * Math.sin(x * 0.004)]), [R.x1 + 40, R.y1 + 40], [R.x0 - 40, R.y1 + 40]];
    M.fill(g, front, '#97948d', 42);
    for (let k = 0; k < 16; k++) { const x = R.x0 + r() * (R.x1 - R.x0), b = hy - 14 - 40 * Math.sin(x * 0.004), h = 40 + r() * 50; M.stroke(g, [[x, b], [x - 8, b - h * 0.6], [x - 26, b - h]], '#3a3a3c', 4, 43 + k); M.stroke(g, [[x - 6, b - h * 0.5], [x - 30, b - h * 0.6]], '#3a3a3c', 2.5, 60 + k); }
    g.strokeStyle = 'rgba(30,30,32,0.2)'; g.lineWidth = 2;
    for (let k = 0; k < 400; k++) { const x = R.x0 + r() * (R.x1 - R.x0), y = R.y0 + r() * (R.y1 - R.y0); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 40, y + 160); g.stroke(); }
  },
  near(g, R) {
    const M = MEDIA.charcoal, r = rng(43);
    const top = x => gyr(x, 2.5, 12) + 2, xe = P3.CAUSE;   // the ridge ends here; the stone causeway carries on
    // the dead tree, bent by the wind (its low branch is live: it snaps when he is thrown through it)
    { const tx = P3.TREE, tb = gy(tx);
      M.stroke(g, [[tx, tb], [tx - 14, tb - 170], [tx - 54, tb - 310], [tx - 130, tb - 420]], '#2a2a2c', 24, 1);
      for (const [a, b] of [[[tx - 44, tb - 290], [tx - 26, tb - 410]], [[tx - 84, tb - 360], [tx - 200, tb - 380]], [[tx - 8, tb - 130], [tx + 80, tb - 190]], [[tx - 110, tb - 400], [tx - 150, tb - 470]]]) M.stroke(g, [a, b], '#2a2a2c', 9, 2);
      M.stroke(g, [[tx - 4, tb - 20], [tx - 12, tb - 150]], '#9a9790', 3, 3, 0.6); }
    // boulders and a cairn on the ridge
    for (const [x, s] of [[5150, 60], [5860, 70], [6250, 46]]) { const b = gy(x) - 2, st = [[x - s, b], [x - s * 0.8, b - s * 0.8], [x - s * 0.1, b - s * 1.1], [x + s * 0.8, b - s * 0.7], [x + s * 1.05, b]]; M.fill(g, st, '#6e6b66', 300 + x); M.outline(g, st, true, 301 + x, { w: 3 }); M.stroke(g, [[x - s * 0.5, b - s * 0.8], [x + s * 0.3, b - s]], '#cfcbc3', 2.5, 302 + x, 0.6); }
    { const x = 5420 - 260; let y = gy(x); for (let k = 0; k < 5; k++) { const w = 46 - k * 7, h = 22 - k * 2, st = ellipse(x + (k % 2) * 4, y - h / 2, w, h / 2, 14); M.fill(g, st, '#5e5c58', 320 + k); M.outline(g, st, true, 330 + k, { w: 2.5 }); y -= h - 2; } }
    // the ridge's rock, falling away under the causeway's first span
    const pts = span(R.x0 - 20, xe, 10).map(x => [x, top(x)]);
    const drop = []; for (let y = top(xe); y < R.y1 + 60; y += 30) drop.push([xe + (y - top(xe)) * 0.55 + 16 * (noise1(y * 0.03) - 0.5), y]);
    M.fill(g, [...pts, ...drop, [R.x0 - 20, R.y1 + 60]], '#65635e', 70);
    M.fill(g, [...span(R.x0 - 20, xe - 60, 20).map(x => [x, top(x) + 150]), ...drop.filter(([, y]) => y > top(xe) + 150).map(([x, y]) => [x - 60, y]), [R.x0 - 20, R.y1 + 60]], '#3a3936', 71);
    for (let k = 0; k < 160; k++) { const x = R.x0 + r() * (xe - 120 - R.x0), d = 60 + r() * 420; M.stroke(g, [[x, gy(x) + d], [x + 60 + r() * 80, gy(x) + d + (r() - 0.5) * 10]], r() < 0.5 ? '#77746e' : '#1a1a1b', 3 + r() * 5, 80 + k, 0.5); }
    for (let k = 0; k < 70; k++) { const x = R.x0 + r() * (xe - 30 - R.x0), b = gy(x) - 1; M.stroke(g, [[x, b], [x - 14, b - 16], [x - 34, b - 20]], '#2a2a2c', 2.5, 400 + k, 0.8); }
    for (let k = 0; k < 6; k++) { const x = R.x0 + r() * (xe - 200 - R.x0), y = gy(x) + 70 + r() * 200, e = ellipse(x, y, 60 + r() * 50, 9, 18); M.fill(g, e, '#9a978f', 500 + k); M.stroke(g, [[x - 30, y - 2], [x + 20, y - 2]], '#e6e3dc', 2, 520 + k, 0.8); }
    M.outline(g, pts, false, 72, { w: 4 });
    M.stroke(g, span(R.x0, xe - 10, 20).map(x => [x, gy(x) - 2]), '#d9d5cc', 2, 73, 0.45);
    // the causeway: piers going down into the clouds, a deck of stone slabs on top at the ground line
    const cx0 = xe - 90, cx1 = R.x1 + 30;
    g.save(); g.filter = 'blur(2px)';
    for (let row = 0; row < 6; row++) for (let x = cx0 + 30 + (row % 2) * 50; x < cx1; x += 90 + 40 * hash(x + row)) {
      const y = gy(x) + 110 + row * 75 + 20 * hash(x * 3 + row), w = 70 + 50 * hash(x * 5 + row);
      g.fillStyle = row ? '#d4d1ca' : '#e3e0da'; g.fill(path(ellipse(x, y, w, w * 0.4, 18)));
    }
    g.restore();
    for (let x = xe + 140; x < cx1; x += P4.PIERS) {
      const b = gy(x) + 40, pier = [[x - 30, b], [x - 34, b + 520], [x + 34, b + 520], [x + 30, b]];
      M.fill(g, pier, '#6e6b66', 600 + x); M.outline(g, pier, true, 601 + x, { w: 3 });
      M.stroke(g, [[x - 18, b + 20], [x - 20, b + 400]], '#9a978f', 2, 602 + x, 0.5);
    }
    const deck = [...span(cx0, cx1, 10).map(x => [x, gy(x) - 2]), ...span(cx0, cx1, 10).reverse().map(x => [x, gy(x) + 44])];
    M.fill(g, deck, '#8a8781', 610); M.outline(g, deck, true, 611, { w: 3.5 });
    M.fill(g, [...span(cx0, cx1, 10).map(x => [x, gy(x) + 22]), ...span(cx0, cx1, 10).reverse().map(x => [x, gy(x) + 44])], '#55534f', 612);
    for (let x = cx0 + 20; x < cx1; x += 64) M.stroke(g, [[x, gy(x) + 2], [x - 4, gy(x) + 22]], '#2a2a2c', 2, 613 + x, 0.7);
    // the far edge: low posts and a sagging rope (behind the fighters' feet)
    for (let x = cx0 + 40; x < cx1; x += 130) { const b = gy(x) - 6, p = rect(x - 7, b - 56, x + 7, b); M.fill(g, p, '#4a4946', 620 + x); M.outline(g, p, true, 621 + x, { w: 2 }); }
    for (let x = cx0 + 40; x < cx1 - 130; x += 130) M.stroke(g, [[x, gy(x) - 52], [x + 65, gy(x + 65) - 38], [x + 130, gy(x + 130) - 52]], '#2a2a2c', 2.5, 630 + x, 0.8);
    // two stone pillars where the causeway starts
    for (const x of [xe - 40, xe + 90]) { const b = gy(x) - 4, p = [[x - 18, b], [x - 16, b - 190], [x - 26, b - 200], [x + 26, b - 200], [x + 16, b - 190], [x + 18, b]]; M.fill(g, p, '#5e5c58', 640 + x); M.outline(g, p, true, 641 + x, { w: 3 }); M.fill(g, rect(x - 30, b - 218, x + 30, b - 200), '#3a3936', 642 + x); }
  },
  fx(g, t, C, withMedium) {
    // the lightning: jagged bolts with branches and a white-hot core; the sky behind lights up
    const fl = flashAt(t);
    if (fl > 0) { g.save(); g.globalAlpha = 0.55 * fl; g.fillStyle = '#f4f2ec'; g.fillRect(C[0] - 20, C[1] - 20, W + 40, H + 40); g.restore(); }
    for (const [tb, , sd, target] of BOLTS) {
      const u = t - tb; if (u < -0.02 || u > 0.34) continue;
      const a = u < 0.06 ? 1 : u < 0.1 ? 0.3 : u < 0.16 ? 0.95 : Math.max(0, 0.95 - (u - 0.16) * 6);
      const [x1, y1] = target(C), pts = boltPts(sd, x1 - 140, C[1] - 60, x1, y1);
      const br = boltPts(sd + 5, pts[4][0], pts[4][1], pts[4][0] - 220, pts[4][1] + 240), br2 = boltPts(sd + 9, pts[7][0], pts[7][1], pts[7][0] + 180, pts[7][1] + 150);
      g.save(); g.globalAlpha = a; g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [p, w] of [[pts, 1], [br, 0.5], [br2, 0.4]]) {
        g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 70 * w; g.stroke(path(p, false, false));
        g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 30 * w; g.stroke(path(p, false, false));
        g.strokeStyle = '#ffffff'; g.shadowColor = '#ffffff'; g.shadowBlur = 30; g.lineWidth = 12 * w; g.stroke(path(p, false, false)); g.shadowBlur = 0;
      }
      g.restore();
    }
  },
  // over them: rain driven by the wind, leaves and twigs
  front(g, t, C) {
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const fl = flashAt(t);
    g.lineCap = 'round';
    const gust = 1 + 2.2 * powerOf(0, t);            // R1: the storm howls round the red one as he turns demon
    for (let k = 0; k < 260; k++) {
      const x = ((hash(k) * 2600 - (t + 2.2 * powerInt(0, t)) * 420) % 2600 + 2600) % 2600 - 300, y = ((hash(k + 0.5) * 1300 + t * 1600) % 1300) - 110;
      g.strokeStyle = k % 3 ? `rgba(236,234,228,${0.3 + 0.4 * fl})` : 'rgba(20,20,22,0.2)'; g.lineWidth = 1.1 + 1.3 * hash(k * 3);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 * gust, y - 66); g.stroke();
    }
    for (let k = 0; k < 18; k++) {
      const sp = 700 + 500 * hash(k * 2.1), x = ((hash(k * 5.7) * 2400 - t * sp) % 2400 + 2400) % 2400 - 240, y = 80 + 820 * hash(k * 1.3) + 80 * Math.sin(t * 3 + k);
      g.save(); g.translate(x, y); g.rotate(t * (4 + 6 * hash(k)) + k); g.scale(1, Math.abs(Math.sin(t * 5 + k)) * 0.8 + 0.2);
      g.fillStyle = k % 4 ? '#2a2a2c' : '#8a8780'; g.beginPath(); g.ellipse(0, 0, 12, 5, 0, 0, 7); g.fill();
      g.restore();
    }
    g.restore();
  },
};

// ===============================================================================================================
// 4 · watercolour dawn over the sea of clouds. They fight along a stone causeway whose deck is the ground line (gy);
// peaks stand out of the clouds, the sun comes up behind them. The whale (beside the causeway) is in chars.
const water = {
  medium: 'water', px: 0.3, py: 0.3,
  far(g, R, place) {
    const r = rng(51);
    g.fillStyle = MEDIA.water.paper; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
    const [, hy] = place(25, 0, 760);
    const bands = [['#8f87c2', -1300], ['#a993c4', -780], ['#d39ab4', -560], ['#ec9f8e', -380], ['#f4ba80', -240], ['#f7d58c', -120]];
    bands.forEach(([c, y], i) => {
      const y0 = hy + y, y1 = i < bands.length - 1 ? hy + bands[i + 1][1] + 40 : hy + 80;
      const poly = [...span(R.x0 - 60, R.x1 + 60, 60).map(x => [x, (i ? y0 : R.y0 - 60) + 14 * Math.sin(x * 0.004 + i)]), ...span(R.x0 - 60, R.x1 + 60, 60).reverse().map(x => [x, y1 + 14 * Math.sin(x * 0.005 + i + 1)])];
      wash(g, poly, { color: c, alpha: 0.6, passes: 3, jitter: 6, pool: 0.5, seed: 60 + i });
    });
    const [sx, sy] = place(25, 1450, 560);
    blob(g, sx, sy, 460, '#fff3c4', 0.85);
    wash(g, ellipse(sx, sy, 90, 90, 40), { color: '#f9d96a', alpha: 0.9, passes: 3, jitter: 2, pool: 0.8, seed: 70 });
    for (let k = 0; k < 16; k++) { const a = -Math.PI * (0.05 + 0.9 * k / 15), L = 340 + 160 * hash(k); g.save(); g.globalAlpha = 0.16; g.strokeStyle = '#fff6d0'; g.lineWidth = 18; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx + Math.cos(a) * 130, sy + Math.sin(a) * 130); g.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L); g.stroke(); g.restore(); }
    for (const [o, h, w, c] of [[-1700, 300, 380, '#9294bb'], [-1100, 380, 420, '#8d8fb6'], [-500, 260, 360, '#9a9cc0'], [400, 330, 400, '#8a8cb4'], [1000, 250, 360, '#9294bb'], [1600, 360, 420, '#8d8fb6'], [2300, 280, 380, '#9a9cc0']]) {
      const x = sx + o, pk = [[x - w, hy + 60], [x - w * 0.3, hy - h * 0.6], [x - w * 0.05, hy - h], [x + w * 0.25, hy - h * 0.72], [x + w, hy + 60]];
      wash(g, pk, { color: c, alpha: 0.6, passes: 3, jitter: 3, pool: 0.9, seed: 80 + o });
      wash(g, [[x - w * 0.05, hy - h], [x + w * 0.25, hy - h * 0.72], [x + w * 0.5, hy - h * 0.3], [x + w * 0.1, hy - h * 0.55]], { color: '#f6d6b0', alpha: 0.4, passes: 2, jitter: 2, pool: 0.6, seed: 81 + o });
    }
    // far rows of cloud
    for (let row = 0; row < 5; row++) {
      const y = hy + 10 + row * 70;
      for (let x = R.x0 - 100 + (row % 2) * 120; x < R.x1 + 100; x += 220 + r() * 90) {
        const w = 220 + r() * 160 + row * 30, h = 60 + r() * 40;
        wash(g, ellipse(x, y + 26, w * 0.6, h * 0.5, 30), { color: '#c4b4d4', alpha: 0.45, passes: 3, jitter: 4, pool: 0.8, seed: x | 0 });
        puff(x, y, w, h, 3, x | 0).forEach((p, i) => wash(g, p, { color: row < 2 ? '#fff1e2' : '#fbf1ea', alpha: 0.9, passes: 2, jitter: 3, pool: 0.4, seed: i + (x | 0) }));
        if (row === 0) wash(g, ellipse(x - w * 0.1, y - h * 0.4, w * 0.3, h * 0.2, 20), { color: '#f7c98c', alpha: 0.35, passes: 2, jitter: 2, pool: 0.3, seed: (x | 0) + 3 });
      }
    }
    g.fillStyle = '#fbf1ea'; g.globalAlpha = 0.9; g.fillRect(R.x0, hy + 400, R.x1 - R.x0, R.y1 - hy - 400); g.globalAlpha = 1;
  },
  near(g, R) {
    const M = MEDIA.water, r = rng(53);
    // the sea of clouds below the causeway: piled puffs, violet shade under each, deeper rows toward us
    const sea = [...span(R.x0 - 20, R.x1 + 20, 10).map(x => [x, gy(x) + 70 + 6 * Math.sin(x * 0.02)]), [R.x1 + 20, R.y1 + 40], [R.x0 - 20, R.y1 + 40]];
    M.fill(g, sea, '#f6eef0', 400, { strength: 0.9, jitter: 3 });
    const puffRow = (row, d) => {
      for (let x = R.x0 - 60 + (row % 2) * 90; x < R.x1 + 60; x += 150 + 80 * r()) {
        const w = 120 + 70 * r() + row * 20, h = 34 + 16 * r() + row * 6, y = gy(x) + d;
        wash(g, ellipse(x, y + h * 0.45, w * 0.55, h * 0.4, 24), { color: '#b9a8d0', alpha: 0.35 + row * 0.04, passes: 2, jitter: 3, pool: 0.7, seed: (x | 0) + row });
        puff(x, y, w, h, 3, (x | 0) + row).forEach((p, i) => wash(g, p, { color: row ? '#fdf6f0' : '#fffaf3', alpha: 0.85, passes: 2, jitter: 2.5, pool: 0.45, seed: i + (x | 0) + row * 3 }));
        if (row < 2) wash(g, ellipse(x - w * 0.12, y - h * 0.35, w * 0.3, h * 0.18, 18), { color: '#f7c98c', alpha: 0.3, passes: 2, jitter: 2, pool: 0.3, seed: (x | 0) + 9 });
      }
    };
    puffRow(0, 90); puffRow(1, 150);
    // the causeway: stone piers into the clouds, arches between them, a deck of slabs on top at the ground line
    const x0 = R.x0 - 30, x1 = R.x1 + 30, ph = P4.PIERS;
    for (let x = Math.ceil((x0 - 6470) / ph) * ph + 6470; x < x1; x += ph) {
      const b = gy(x) + 44, pier = [[x - 32, b], [x - 38, b + 480], [x + 38, b + 480], [x + 32, b]];
      M.fill(g, pier, '#a8979a', 500 + x, { strength: 0.85 }); M.fill(g, [[x + 6, b], [x + 32, b], [x + 38, b + 480], [x + 10, b + 480]], '#7f7090', 501 + x, { strength: 0.45 }); M.outline(g, pier, true, 502 + x);
    }
    for (let x = Math.ceil((x0 - 6470) / ph) * ph + 6470 - ph; x < x1; x += ph) {
      const b = gy(x) + 44, arch = [[x + 32, b], ...span(0, 1, 0.1).map(u => [x + 32 + (ph - 64) * u, b + 30 + 70 * Math.sin(Math.PI * u)]), [x + ph - 32, b]];
      M.fill(g, arch, '#b8a7a4', 520 + x, { strength: 0.8 }); M.outline(g, arch.slice(1, -1), false, 521 + x, { alpha: 0.7 });
    }
    puffRow(2, 230); puffRow(3, 310); puffRow(4, 380);
    const deck = [...span(x0, x1, 10).map(x => [x, gy(x) - 2]), ...span(x0, x1, 10).reverse().map(x => [x, gy(x) + 46])];
    M.fill(g, deck, '#d8c8b4', 540, { strength: 0.9 }); M.fill(g, [...span(x0, x1, 10).map(x => [x, gy(x) + 24]), ...span(x0, x1, 10).reverse().map(x => [x, gy(x) + 46])], '#a8979a', 541, { strength: 0.75 });
    M.outline(g, deck.slice(0, deck.length / 2), false, 542, { w: 2.2 });
    for (let x = Math.floor(x0 / 70) * 70; x < x1; x += 70) M.stroke(g, [[x, gy(x) + 1], [x - 5, gy(x) + 23]], '#7a5a44', 1.6, 543 + x, 0.7);
    // the far edge: low stone posts and a rope, behind their feet
    for (let x = Math.floor(x0 / 130) * 130; x < x1; x += 130) { const b = gy(x) - 6, p = rect(x - 7, b - 54, x + 7, b); M.fill(g, p, '#9b8c86', 560 + x, { strength: 0.85 }); M.outline(g, p, true, 561 + x, { alpha: 0.7 }); }
    for (let x = Math.floor(x0 / 130) * 130; x < x1; x += 130) M.stroke(g, [[x, gy(x) - 50], [x + 65, gy(x + 65) - 36], [x + 130, gy(x + 130) - 50]], '#7a5a44', 2, 580 + x, 0.7);
    puffRow(5, 450);
  },
};

// ===============================================================================================================
// 5 · chalk night: a temple courtyard under the full moon. Placed for the final frame (camera at rest after ≈ 34 s):
// temple on the left, the monk sweeping in front of it, the title's sky (P5.ZONE) left empty, the old pine at the
// right edge. The cat, the bell, the paper lanterns, the leaf pile and the lantern flames are live (chars).
const CH = { white: '#eeede4', yellow: '#f2d76b', orange: '#e9a36a', pink: '#e58a7a', blue: '#9cc6e0', green: '#9fc89a', stone: '#8d9b97' };
const chalk = {
  medium: 'chalk', px: 0.3, py: 0.3,
  far(g, R, place) {
    const M = MEDIA.chalk, r = rng(61);
    g.fillStyle = M.paper; g.fillRect(R.x0, R.y0, R.x1 - R.x0, R.y1 - R.y0);
    for (let k = 0; k < 60; k++) blob(g, R.x0 + r() * (R.x1 - R.x0), R.y0 + r() * (R.y1 - R.y0), 80 + r() * 200, '#2c3c36', 0.35);
    // stars, few and faint where the title will sit
    const [zx0, zy0] = place(TF, P5.ZONE[0] - 60, P5.ZONE[2] - 40), [zx1, zy1] = place(TF, P5.ZONE[1] + 60, P5.ZONE[3] + 40);
    g.fillStyle = CH.white;
    for (let k = 0; k < 300; k++) {
      const x = R.x0 + r() * (R.x1 - R.x0), y = R.y0 + r() * (R.y1 - R.y0) * 0.8, s = r(), inZ = x > zx0 && x < zx1 && y > zy0 && y < zy1;
      if (inZ && s < 0.8) continue;
      g.globalAlpha = (inZ ? 0.25 : 0.35 + 0.6 * r()); g.beginPath(); g.arc(x, y, 0.8 + s * (inZ ? 1 : 2.2), 0, 7); g.fill();
      if (s > 0.95 && !inZ) { g.fillRect(x - 9, y - 1, 18, 2); g.fillRect(x - 1, y - 9, 2, 18); }
    }
    g.globalAlpha = 1;
    // the full moon, above the temple
    const [mx0, my0] = place(TF, P5.MOON[0], P5.MOON[1]);
    blob(g, mx0, my0, 260, '#f2e6a8', 0.22); blob(g, mx0, my0, 160, '#f7efc6', 0.3);
    M.fill(g, ellipse(mx0, my0, 96, 96, 48), '#f6eab0', 1, { gap: 4, width: 4.5, base: 0.75 });
    for (const [dx, dy, rr] of [[-32, -24, 18], [24, 16, 24], [-8, 40, 11], [42, -36, 10], [-48, 24, 8]]) M.fill(g, ellipse(mx0 + dx, my0 + dy, rr, rr * 0.9, 18), '#d9cf98', 2 + dx, { gap: 4, width: 3, base: 0.5 });
    M.outline(g, ellipse(mx0, my0, 96, 96, 48), true, 3, { color: '#fff6d0', w: 3.5 });
    // far mountains, low
    const [, hy] = place(TF, 0, 800);
    for (const [o, c, f, amp] of [[0, CH.blue, '#2a3c37', 170], [70, '#b5d0c8', '#31443e', 100]]) {
      const pk = x => { const u = (x * 0.0016 + o * 0.01) % 1, v = Math.abs(u < 0 ? u + 1 : u); return 1 - Math.abs(2 * v - 1); };
      const ridge = [...span(R.x0 - 40, R.x1 + 40, 24).map(x => [x, hy + o - amp * Math.pow(pk(x), 1.6) - 18 * noise1(x * 0.02 + o)]), [R.x1 + 40, R.y1 + 40], [R.x0 - 40, R.y1 + 40]];
      g.fillStyle = f; g.fill(path(ridge, true, false));
      hatch(g, path(ridge, true, false), bbox(ridge), { angle: -0.9, gap: 14, width: 2, color: c, alpha: 0.16, seed: 5 + o });
      M.outline(g, ridge.slice(0, -2), false, 3 + o, { color: c, alpha: 0.6, w: 3 });
    }
  },
  near(g, R) {
    const M = MEDIA.chalk, r = rng(63);
    // the courtyard wall along the back, low, with a tiled top
    { const x0 = P5.WALL[0], x1 = R.x1 + 20, h = 120;
      const wl = [...span(x0, x1, 20).map(x => [x, gy(x) - 30 - h]), ...span(x0, x1, 20).reverse().map(x => [x, gy(x) - 28])];
      M.fill(g, wl, '#5f6e69', 10, { base: 0.5, gap: 7 }); M.outline(g, wl, true, 11, { w: 3, alpha: 0.7 });
      const tl = [...span(x0 - 10, x1, 20).map(x => [x, gy(x) - 30 - h - 22]), ...span(x0 - 10, x1, 20).reverse().map(x => [x, gy(x) - 30 - h + 4])];
      M.fill(g, tl, '#6f8f9a', 12); M.outline(g, tl, true, 13, { w: 3 });
      for (let x = x0; x < x1; x += 34) M.stroke(g, [[x, gy(x) - 30 - h - 20], [x - 4, gy(x) - 30 - h + 2]], CH.white, 1.6, 14 + x, 0.5); }
    // the old pine at the right edge of the final frame, leaning in above the wall
    { const tx = P5.PINE, tb = gy(tx) - 30;
      M.stroke(g, [[tx, tb], [tx + 10, tb - 160], [tx - 30, tb - 320], [tx - 10, tb - 480], [tx - 70, tb - 640]], '#caa47c', 22, 1);
      for (const [cx, cy, w] of [[tx - 110, tb - 470, 110], [tx + 40, tb - 560, 100], [tx - 60, tb - 690, 110], [tx + 60, tb - 360, 90], [tx - 150, tb - 640, 80]]) {
        M.stroke(g, [[tx + (cx - tx) * 0.3, cy + 24], [cx, cy]], '#caa47c', 7, cx);
        M.fill(g, ellipse(cx, cy, w, 28, 22), CH.green, cx + 1); M.outline(g, ellipse(cx, cy, w, 28, 22), true, cx + 2, { color: '#cfe8c8', w: 3 });
        for (let k = 0; k < 6; k++) M.stroke(g, [[cx - w * 0.7 + k * w * 0.28, cy + 6], [cx - w * 0.7 + k * w * 0.28 + 8, cy - 14]], '#cfe8c8', 2, cx + 3 + k, 0.6);
      } }
    // the temple on the left: platform, pillars, a lit door, a great curved roof
    const T0 = P5.TEMPLE[0], T1 = P5.TEMPLE[1], tbase = gy(T0) - 20, TW = T1 - T0, PLAT = 50, top = tbase - PLAT;
    { const plat = rect(T0 - 40, top, T1 + 40, tbase + 4); M.fill(g, plat, CH.stone, 60, { smooth: false }); M.outline(g, plat, true, 61);
      for (let k = 0; k < 3; k++) { const st = rect(T1 + 40, tbase - 16 * (k + 1) + 4, T1 + 40 + 30 * (3 - k), tbase - 16 * k + 4); M.fill(g, st, CH.stone, 62 + k, { smooth: false }); M.outline(g, st, true, 65 + k, { w: 2.5 }); }
      const np = 5;
      for (let k = 0; k < np; k++) { const x = T0 + 20 + k * (TW - 40) / (np - 1), p = rect(x - 13, top - 300, x + 13, top); M.fill(g, p, CH.pink, 70 + k, { smooth: false }); M.outline(g, p, true, 75 + k, { w: 3 }); }
      const dx0 = T0 + 20 + (TW - 40) / (np - 1), dx1 = T0 + 20 + 3 * (TW - 40) / (np - 1), door = rect(dx0 + 26, top - 240, dx1 - 26, top);
      blob(g, (dx0 + dx1) / 2, top - 120, 200, CH.yellow, 0.3);
      M.fill(g, door, CH.yellow, 80, { smooth: false }); M.outline(g, door, true, 81);
      for (let k = 1; k < 4; k++) M.stroke(g, [[door[0][0] + k * (door[1][0] - door[0][0]) / 4, top - 240], [door[0][0] + k * (door[1][0] - door[0][0]) / 4, top]], '#24322d', 2.5, 82 + k);
      const beam = rect(T0 - 20, top - 320, T1 + 20, top - 296); M.fill(g, beam, CH.pink, 90, { smooth: false }); M.outline(g, beam, true, 91, { w: 3 });
      const rf = roof((T0 + T1) / 2, top - 450, TW + 120, 140); M.fill(g, rf, '#6f8f9a', 92); M.outline(g, rf, true, 93);
      M.stroke(g, [[T0 - 70, top - 452], [T1 + 70, top - 452]], CH.white, 6, 94);
      for (let k = 0; k < 14; k++) { const x = T0 - 40 + k * (TW + 80) / 13; M.stroke(g, [[x, top - 446], [x - 14, top - 322]], CH.white, 2, 95 + k, 0.5); }
      M.stroke(g, [[(T0 + T1) / 2 - 60, top - 456], [(T0 + T1) / 2 + 60, top - 456]], CH.yellow, 8, 110); }
    // stone lanterns in the courtyard (low: under the title)
    for (const [k, lx] of P5.LANTERNS.entries()) {
      const lb = gy(lx) - 12, s = k ? 0.85 : 1;
      const lan = [rect(lx - 12 * s, lb - 100 * s, lx + 12 * s, lb), rect(lx - 30 * s, lb - 156 * s, lx + 30 * s, lb - 100 * s), [[lx - 46 * s, lb - 156 * s], [lx, lb - 192 * s], [lx + 46 * s, lb - 156 * s]], rect(lx - 26 * s, lb - 8, lx + 26 * s, lb + 4)];
      lan.forEach((p, i) => { M.fill(g, p, CH.stone, 20 + i + k * 9, { smooth: false }); M.outline(g, p, true, 30 + i + k * 9); });
      blob(g, lx, lb - 128 * s, 70, CH.yellow, 0.5); M.fill(g, rect(lx - 14 * s, lb - 144 * s, lx + 14 * s, lb - 112 * s), CH.yellow, 40 + k, { smooth: false });
    }
    // the paving
    const gp = ground(R, 2, 21, 2); M.fill(g, gp, '#3e504a', 300, { gap: 7, alpha: 0.9 }); g.fillStyle = M.paper; g.globalAlpha = 0.45; g.fill(path(gp)); g.globalAlpha = 1;
    M.outline(g, gp.slice(0, -2), false, 301, { w: 5 });
    for (const [d, s] of [[36, 120], [90, 150], [170, 190]]) {
      M.stroke(g, span(R.x0, R.x1, 30).map(x => [x, gy(x) + d]), CH.white, 2.2, 302 + d, 0.45);
      for (let x = Math.floor(R.x0 / s) * s + d; x < R.x1; x += s) M.stroke(g, [[x, gy(x) + d - (d === 36 ? 34 : d === 90 ? 52 : 78)], [x - 8 - d * 0.1, gy(x) + d]], CH.white, 2, x + d, 0.4);
    }
    for (let k = 0; k < 40; k++) { const x = R.x0 + r() * (R.x1 - R.x0), y = gy(x) + 10 + r() * 200; g.fillStyle = [CH.yellow, CH.orange, CH.pink][k % 3]; g.globalAlpha = 0.8; g.save(); g.translate(x, y); g.rotate(r() * 3); g.beginPath(); g.ellipse(0, 0, 8, 4, 0, 0, 7); g.fill(); g.restore(); }
    g.globalAlpha = 1;
  },
  front(g, t, C) {
    // the moon's light, per frame (the chalk wears the baked disc); a few twinkles, none in the title's sky
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const CE = cam(TF), msx = P5.MOON[0] + (CE[0] - C[0]) * 0.3, msy = P5.MOON[1] + (CE[1] - C[1]) * 0.3;
    g.globalAlpha = 0.45; g.fillStyle = '#f7eec4'; g.beginPath(); g.arc(msx, msy, 88, 0, 7); g.fill();
    for (let k = 0; k < 14; k++) {
      const x = 60 + hash(k * 3.3) * 1800, y = 30 + hash(k * 5.1) * 360, s = 0.5 + 0.5 * Math.sin(t * (2 + hash(k) * 3) + k * 2);
      if (Math.hypot(x - msx, y - msy) < 140 || (x > P5.ZONE[0] - 60 && x < P5.ZONE[1] + 80 && y > P5.ZONE[2] - 50)) continue;
      g.globalAlpha = 0.2 + 0.7 * s; g.fillStyle = '#ffffff';
      g.fillRect(x - 6 * s - 1, y - 1, 12 * s + 2, 2); g.fillRect(x - 1, y - 6 * s - 1, 2, 12 * s + 2);
    }
    g.restore();
  },
};

export const SCENES = [crayon, pencil, woodcut, charcoal, water, chalk];
