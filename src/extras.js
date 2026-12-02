// Ambient things that move, a few per sheet (owned by the scenery work). Drawn per frame in world coordinates inside
// each sheet's torn clip, through withMedium so they wear the sheet's medium. Nothing here tells a story: wind,
// smoke, wings, water. Far things (parallax 0.3) are placed with farW: the world point that shows the far point.
import { hash, clamp } from '../kit/core.js';
import { gy, cam, T, XM } from './film.js';
import { MEDIA } from './media.js';
import { ellipse, rect, path } from './tex.js';
import { wash } from '../kit/brush.js';
import { F, dot, butterfly, flyer, crane, crow, smooth } from './scene-kit.js';
import { P0, P5, beamWind, TB, powerOf } from './scene-place.js';

const PX = 0.3;
// the far point placed at screen (sx, sy) at time t0, drawn now in world coordinates (g is translated by -C)
const farW = (t0, sx, sy, C) => { const c0 = cam(t0); return [sx + c0[0] * PX + C[0] * (1 - PX), sy + c0[1] * PX + C[1] * (1 - PX)]; };
const wrap = (v, n) => ((v % n) + n) % n;

// 0 · crayon: windmill sails, chimney smoke, butterflies, bees, dandelion fluff
function crayon(q, t, C) {
  const M = MEDIA.crayon, ink = '#3a2d5c';
  { // the far windmill's sails (its tower is baked in the far layer)
    const wx = P0.MILL_SX + cam(P0.MILL_T)[0] * PX, hy0 = 650 + cam(3)[1] * PX, hl = hy0 - 50 * Math.sin(wx * 0.004) - 26 * Math.sin(wx * 0.011 + 1);
    const hx = wx + C[0] * (1 - PX), hy = hl + 6 - 150 + C[1] * (1 - PX);
    q.save(); q.translate(hx, hy); q.rotate(t * 1.6);
    for (let k = 0; k < 4; k++) { q.rotate(Math.PI / 2); F(q, M, [[4, -6], [96, -12], [96, 12], [4, 6]], '#fdfbf4', 30 + k, { smooth: false, w: 2.4 }); }
    dot(q, 0, 0, 7, ink); q.restore();
  }
  // smoke from the cottage chimneys
  for (const [cx, w, h] of [[560, 130, 150], [880, 110, 130]]) {
    const x0 = cx + w * 0.5 + 13, y0 = gy(cx) - 14 - h - 110;
    for (let k = 0; k < 5; k++) { const p = wrap(t * 0.35 + k / 5, 1), x = x0 + 110 * p + 10 * Math.sin(t * 2 + k), y = y0 - 200 * p, r = 9 + 18 * p;
      q.save(); q.globalAlpha = 0.55 * (1 - p); F(q, M, ellipse(x, y, r, r * 0.75, 14), '#f4f0f8', 40 + k, { w: 2, la: 0.5 }); q.restore(); }
  }
  // butterflies over the meadow, one hanging round the fight
  for (let k = 0; k < 3; k++) {
    const bx = [300, 1250, 1900][k] + 160 * Math.sin(t * (0.7 + 0.2 * k) + k), by = gy(1000) - 260 + 60 * Math.sin(t * (1.9 + 0.3 * k) + k * 2);
    q.save(); q.translate(bx, by); q.rotate(0.3 * Math.sin(t * 3 + k)); q.scale(1.3, 1.3); butterfly(q, M, { w1: ['#ffd43e', '#ef7fb2', '#8a6ae0'][k], w2: ['#f08a2c', '#8a6ae0', '#5aa0e8'][k], ink }, 60 + k, t * 15 + k); q.restore();
  }
  // bees round the foreground flowers
  for (let k = 0; k < 3; k++) {
    const a = t * (2.2 + 0.4 * k) + k * 2.1, x = 1050 + 380 * k + 90 * Math.sin(a), y = gy(1050) + 120 + 40 * Math.sin(2 * a);
    q.save(); q.translate(x, y); q.scale(Math.cos(a) > 0 ? 1.4 : -1.4, 1.4);
    const wf = Math.abs(Math.sin(t * 40 + k)) * 0.8 + 0.2;
    F(q, M, ellipse(-2, -12, 7, 9 * wf, 10), '#ffffff', 70 + k, { w: 2 }); F(q, M, ellipse(0, 0, 13, 9, 14), '#ffd43e', 75 + k, { w: 2.5 });
    M.stroke(q, [[-3, -8], [-3, 8]], ink, 3, 80 + k); M.stroke(q, [[4, -8], [4, 8]], ink, 3, 85 + k); q.restore();
  }
  // dandelion fluff drifting up across the frame
  for (let k = 0; k < 12; k++) {
    const p = wrap(t * 0.14 + hash(k * 3.7), 1), x = C[0] - 100 + 2200 * hash(k * 1.9) + 260 * p + 30 * Math.sin(t * 2 + k), y = C[1] + 1000 - 900 * p + 20 * Math.sin(t * 3 + k * 2);
    q.save(); q.globalAlpha = Math.sin(Math.PI * p) * 0.9; q.strokeStyle = '#ffffff'; q.lineWidth = 2;
    for (let s = 0; s < 8; s++) { const a = s / 8 * Math.PI * 2 + t; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13); q.stroke(); }
    dot(q, x, y, 2.2, '#9a7a5a'); q.restore();
  }
  // birds high up
  for (let k = 0; k < 4; k++) { const x = C[0] + wrap(300 + 260 * k + 70 * t, 2200) - 140, y = C[1] + 80 + 40 * k + 12 * Math.sin(t * 2 + k); q.save(); q.translate(x, y); flyer(q, M, { ink }, 90 + k, Math.floor(t * 15) / 15 * 16 + k * 1.7, 0.9); q.restore(); }
}

// 1 · pencil: books flapping across the sky like birds, a paper plane, a page blowing along the street
function pencil(q, t, C) {
  const M = MEDIA.pencil, L = M.line, tt = Math.floor(t * 15) / 15;
  for (let k = 0; k < 4; k++) {
    const x = C[0] + wrap(1900 - 120 * t - 520 * k, 2400) - 200, y = C[1] + 130 + 50 * k + 30 * Math.sin(t * 1.6 + k), f = Math.sin(tt * 9 + k * 2);
    q.save(); q.translate(x, y); q.scale(1.1 - 0.15 * (k % 2), 1.1 - 0.15 * (k % 2));
    const c = ['#b5584a', '#5876ad', '#78985a', '#8a6aa0'][k];
    for (const s of [-1, 1]) { const cover = [[0, 0], [s * 46, -26 * f - 6], [s * 50, 10 - 26 * f], [0, 26]]; q.fillStyle = '#f7f5ef'; q.fill(path(cover, true, false)); M.fill(q, cover, c, 100 + k + s, { base: 0.3, dark: 0.4 }); M.outline(q, cover, true, 104 + k + s, { w: 1.8 }); }
    M.stroke(q, [[0, 0], [0, 26]], L, 2.5, 108 + k);
    q.restore();
  }
  { // a paper plane: across the sky with one loop
    const u = wrap((t - 5) / 4.2, 1.6);
    if (u < 1) {
      const lp = clamp((u - 0.45) / 0.22), ang = lp * Math.PI * 2, on = lp > 0 && lp < 1;
      const sx = 1950 - 2100 * u + (on ? -110 * Math.sin(ang) : 0), sy = 260 + 50 * Math.sin(u * 5) - (on ? 110 * (1 - Math.cos(ang)) : 0);
      q.save(); q.translate(C[0] + sx, C[1] + sy); q.rotate(Math.PI + (on ? -ang : 0) + 0.15 * Math.cos(u * 5)); q.scale(1.8, 1.8);
      const pl = [[34, 0], [-26, -18], [-14, 0], [-26, 14]];
      q.fillStyle = '#fbfaf6'; q.fill(path(pl, true, false)); M.outline(q, pl, true, 120, { w: 2 }); M.stroke(q, [[34, 0], [-14, 0]], L, 1.4, 121);
      q.restore();
    }
  }
  // a loose page cartwheeling along the street
  { const p = wrap(t * 0.22, 1), x = 2300 + 1300 * p, y = gy(x) + 40 - 50 * Math.abs(Math.sin(t * 3)), a = t * 5;
    q.save(); q.translate(x, y); q.rotate(a); q.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(t * 4))); q.fillStyle = '#fbfaf6'; q.fill(path(rect(-20, -26, 20, 26), true, false)); M.outline(q, rect(-20, -26, 20, 26), true, 130, { w: 1.6 }); q.restore(); }
}

// 2 · woodcut: bamboo leaves and red maple leaves drifting, a dragonfly, a pennant on the drum stand
function woodcut(q, t, C) {
  const M = MEDIA.woodcut;
  for (let k = 0; k < 18; k++) {
    const p = wrap(t * 0.2 + hash(k * 5.1), 1), x = C[0] + 2100 * hash(k * 2.3) - 300 * p + 40 * Math.sin(t * 2.5 + k), y = C[1] - 40 + 1000 * p;
    q.save(); q.translate(x, y); q.rotate(t * (1 + hash(k)) * 2 + k); q.scale(1.6, 1.6 * (0.4 + 0.6 * Math.abs(Math.sin(t * 3 + k))));
    const leaf = k % 3 ? [[-16, 0], [0, -5], [16, 0], [0, 5]] : [[-12, 0], [0, -9], [12, 0], [0, 9]];
    q.fillStyle = k % 3 ? '#5a3a1c' : M.red; q.strokeStyle = M.halo; q.lineWidth = 3;
    q.beginPath(); leaf.forEach(([a, b], i) => (i ? q.lineTo(a, b) : q.moveTo(a, b))); q.closePath(); q.stroke(); q.fill();
    q.restore();
  }
  // a dragonfly: darts, hovers, darts (around the far end of the yard)
  { const seg = Math.floor(t / 0.7), u = clamp(((t % 0.7) / 0.7) * 3), e = smooth(u);
    const at = s => [4500 + 400 * hash(s * 1.3), gy(4500) - 420 - 160 * hash(s * 2.7)], a = at(seg), b = at(seg + 1);
    const x = a[0] + (b[0] - a[0]) * e, y = a[1] + (b[1] - a[1]) * e + 4 * Math.sin(t * 30);
    q.save(); q.translate(x, y); q.scale(b[0] > a[0] ? 2 : -2, 2);
    const wf = 0.3 + 0.7 * Math.abs(Math.sin(t * 50));
    for (const dx of [-2, 6]) for (const sy of [-1, 1]) { q.fillStyle = M.halo; q.beginPath(); q.ellipse(dx, sy * 12 * wf, 6, 13 * wf, sy * 0.3, 0, 7); q.fill(); }
    q.fillStyle = M.ink; q.beginPath(); q.ellipse(-10, 0, 26, 3.5, 0, 0, 7); q.fill(); dot(q, 18, 0, 6, M.red);
    q.restore(); }
}

// 3 · charcoal: crows thrown across the sky by the wind, rain rings in the puddles
function charcoal(q, t, C) {
  const M = MEDIA.charcoal, tt = Math.floor(t * 15) / 15;
  for (let k = 0; k < 4; k++) {
    const per = 2.8, ph = wrap(t - 14 + k * 0.73 * per, per) / per;
    const x = C[0] + 2100 - 2500 * ph, y = C[1] + 110 + 60 * k + 60 * Math.sin(ph * 7 + k);
    q.save(); q.translate(x, y); q.scale(-1.1, 1.1); crow(q, M, { body: '#1c1c1e', ink: '#1c1c1e', eye: '#d8d4cb' }, 150 + k, { fly: true, f: tt * 18 + k, tilt: 0.4 * Math.sin(ph * 9 + k) }); q.restore();
  }
  for (let k = 0; k < 6; k++) {
    const x = 5100 + k * 230 + 60 * hash(k), y = gy(x) + 80 + 50 * hash(k * 3);
    q.save(); q.strokeStyle = '#e9e6df'; q.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) { const v = wrap(t * 1.6 + hash(k * 3 + r), 1); q.globalAlpha = 0.7 * (1 - v); q.beginPath(); q.ellipse(x - 30 + 60 * hash(k + r * 7), y, 4 + 20 * v, 1.5 + 4 * v, 0, 0, 7); q.stroke(); }
    q.restore();
  }
}

// 4 · watercolour: cranes flying with them, small birds, petals in the wind, a far sail
function water(q, t, C) {
  const M = MEDIA.water, ink = '#4a3326', tt = Math.floor(t * 15) / 15;
  for (let k = 0; k < 3; k++) {
    const scare = t > 26.4 && t < 28.2 ? smooth((t - 26.4) / 1.2) : 0;
    let x = C[0] + [300, 680, 1580][k] + 40 * Math.sin(t * 0.9 + k * 2) + 600 * scare * (k === 2 ? 1 : -1), y = C[1] + [210, 130, 170][k] + 18 * Math.sin(t * 1.4 + k) - 200 * scare;
    // M2: the cranes wheel round the monk in his golden light
    const m2 = TB.power.M2, e = smooth((t - m2 + 1.0) / 0.6) * (1 - smooth((t - m2 - 1.6) / 0.8)), ang = (t - m2) * 2.6 + k * 2.1, mx = XM(t);
    let dir = 1;
    if (e > 0) { const ox = mx + 430 * Math.cos(ang), oy = gy(mx) - 500 + 170 * Math.sin(ang); x = x + (ox - x) * e; y = y + (oy - y) * e; if (e > 0.5) dir = -Math.sin(ang) >= 0 ? 1 : -1; }
    q.save(); q.translate(x, y); q.rotate(-0.12 + 0.04 * Math.sin(t + k)); const s = k === 1 ? 0.95 : 1.1; q.scale(s * dir, s);
    crane(q, M, { body: '#fbf8f2', tip: '#2e2a30', crown: '#d8362a', beak: '#7a6a50', ink }, 200 + k * 11, tt * 7 + k * 1.9);
    q.restore();
  }
  for (let k = 0; k < 4; k++) { const x = C[0] + wrap(1700 - 110 * t - 420 * k, 2200) - 140, y = C[1] + 330 + 40 * k + 14 * Math.sin(t * 2 + k); q.save(); q.translate(x, y); flyer(q, M, { ink }, 240 + k, tt * 16 + k, 0.8); q.restore(); }
  { const [x, y] = farW(24, 1700 - (t - 24) * 30, 700, C), r = 0.05 * Math.sin(t * 2.4);
    q.save(); q.translate(x, y + 5 * Math.sin(t * 2.4)); q.rotate(r); q.scale(0.9, 0.9);
    M.fill(q, [[-50, 0], [50, 0], [36, 18], [-36, 18]], '#a0583a', 250, { strength: 0.9 }); M.stroke(q, [[0, 0], [0, -90]], '#5a3b28', 3, 251);
    M.fill(q, [[4, -86], [46, -10], [4, -10]], '#fff6ea', 252, { strength: 1 }); M.outline(q, [[4, -86], [46, -10], [4, -10]], true, 253);
    M.fill(q, [[-4, -74], [-36, -12], [-4, -12]], '#e7a5a0', 254, { strength: 0.9 }); q.restore(); }
  for (let k = 0; k < 16; k++) {
    const p = wrap(t * 0.5 + hash(k * 4.1), 1), x = C[0] + 2050 - 2300 * p, y = C[1] + 140 + 700 * hash(k * 1.7) + 40 * Math.sin(t * 4 + k);
    q.save(); q.translate(x, y); q.rotate(t * 5 + k); q.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(t * 6 + k)));
    q.globalAlpha = 0.85; q.fillStyle = k % 2 ? '#f3b6c6' : '#fbe0e6'; q.beginPath(); q.ellipse(0, 0, 12, 6, 0, 0, 7); q.fill(); q.restore();
  }
}

// 5 · chalk: fireflies low in the courtyard, incense smoke by the temple, a shooting star before the sweep
function chalk(q, t, C) {
  const M = MEDIA.chalk, Y = '#f2d76b', Wc = '#eeede4';
  for (let k = 0; k < 16; k++) {
    const x0 = 9500 + 1800 * hash(k * 2.1), x = x0 + 60 * Math.sin(t * 0.7 + k * 1.3) + 160 * beamWind(x0, t), y = gy(x) - 60 - 200 * hash(k * 3.3) + 30 * Math.sin(t * 0.9 + k);
    const gl = 0.5 + 0.5 * Math.sin(t * (2 + hash(k) * 2) + k * 3);
    q.save(); q.globalAlpha = 0.25 * gl; q.fillStyle = Y; q.beginPath(); q.arc(x, y, 14, 0, 7); q.fill(); q.globalAlpha = 0.4 + 0.6 * gl; q.beginPath(); q.arc(x, y, 3.2, 0, 7); q.fill(); q.restore();
  }
  { // incense burner before the temple steps, smoke curling up the temple front (left of the title)
    const x = P5.TEMPLE[0] + 70, b = gy(x), wl = beamWind(x, t);
    q.save(); q.translate(x, b); q.scale(1.2, 1.2);
    F(q, M, [[-30, -4], [-34, -36], [34, -36], [30, -4]], '#8d9b97', 300, { smooth: false }); F(q, M, rect(-40, -44, 40, -34), '#8d9b97', 301, { smooth: false });
    for (const dx of [-10, 0, 10]) { M.stroke(q, [[dx, -44], [dx, -74]], '#e58a7a', 2, 302 + dx); dot(q, dx, -75, 2.4, '#ffb070'); }
    q.restore();
    for (let s = 0; s < 3; s++) {
      const pts = []; for (let i = 0; i < 26; i++) { const v = i / 25; pts.push([x - 10 + s * 10 + 24 * v * Math.sin(v * 7 - t * 2.2 + s * 2) - 60 * v + 260 * wl * v * v, b - 100 - 220 * v * (1 - 0.6 * Math.min(1, Math.abs(wl)))]); }
      q.save(); q.globalAlpha = 0.45; q.strokeStyle = Wc; q.lineWidth = 2.4; q.lineCap = 'round'; q.beginPath(); pts.forEach(([a, c], i) => (i ? q.lineTo(a, c) : q.moveTo(a, c))); q.stroke(); q.restore();
    }
  }
  { const u = clamp((t - 27.9) / 0.6);
    if (u > 0 && u < 1) { const x = C[0] + 760 - 420 * u, y = C[1] + 60 + 120 * u, gr = q.createLinearGradient(x, y, x + 200, y - 60); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      q.save(); q.globalAlpha = Math.sin(Math.PI * u); q.strokeStyle = gr; q.lineWidth = 4; q.lineCap = 'round'; q.beginPath(); q.moveTo(x, y); q.lineTo(x + 200, y - 60); q.stroke(); q.restore(); } }
}

const SHEETS = [['crayon', crayon], ['pencil', pencil], ['woodcut', woodcut], ['charcoal', charcoal], ['water', water], ['chalk', chalk]];
export function extras(g, i, t, C, withMedium) {
  const [m, f] = SHEETS[i];
  withMedium(g, m, Math.floor(t * 15) % 5 + 21, q => f(q, t, C));
}
