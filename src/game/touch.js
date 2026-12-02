// Touch controls for phones and tablets. Drawn on the canvas (so they scale and letterbox with it) in the game's
// ink-on-paper look, and fed to the 1P pad through TOUCH (input.js) as if they were held keys: the fight reads them
// exactly like the keyboard.
//   left  — a floating stick: a thumb anywhere on the left half puts it there. ←/→ walk, pushed to the rim = run
//           (a double tap is sent), up = jump, down = guard (down + 重击 = the crouch special).
//   right — big 轻击 重击 气功 跳; small 防御 (hold) 蓄气 (hold) 变身 气功波 (hold); 变身 / 气功波 glow when usable.
//   top   — Ⅱ pause (the timer too).
// Shown only on touch devices ((pointer: coarse), ?touch, or after the first touch) and only while a fight is on
// (not in menus, pause, round end, demo or 2P).
import { W, H } from '../film.js';
import { TOUCH, KEYMAPS, touchReset } from './input.js';
import { text } from './hud.js';

const INK = '#2a2230', RED = '#c8301a', GOLD = '#f5c22a';
// logical (1920×1080) positions; kept below the bars (y > 150) and in the corners, clear of the middle of the fight
export const BUTTONS = [
  { b: 'light', label: '轻击', x: 1752, y: 905, r: 106 },
  { b: 'heavy', label: '重击', x: 1535, y: 968, r: 80 },
  { b: 'qi', label: '气功', x: 1568, y: 770, r: 80 },
  { b: 'up', label: '跳', x: 1775, y: 690, r: 76 },
  { b: 'down', label: '防御', x: 1372, y: 990, r: 60, small: true },
  { b: 'charge', label: '蓄气', x: 1392, y: 832, r: 60, small: true },
  { b: 'power', label: '变身', x: 1598, y: 590, r: 64, small: true },
  { b: 'beam', label: '气功波', x: 1798, y: 512, r: 64, small: true },
];
const STICK = { x: 250, y: 860, R: 140, knob: 62, zone: W * 0.46 };
const PAUSE = { x: W / 2, y: 170, r: 32 };

let cv = null, getS = () => ({}), pause = () => {};
const fingers = new Map();                 // touch id → button name
let stick = null;                          // { id, x0, y0, x, y } logical
const armed = { left: true, right: true };  // the rim → run, once per push

const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
export const portraitBlocked = () => { try { return TOUCH.on && matchMedia('(orientation: portrait)').matches; } catch { return false; } };
export const human = m => (m ? [m.F.M, m.F.R].find(f => f.pad?.map === KEYMAPS.solo) : null);
export function touchShown() {
  const S = getS(), m = S.match;
  return TOUCH.on && S.mode === 'fight' && !S.paused && !!m && (m.phase === 'intro' || m.phase === 'fight') && !!human(m) && !portraitBlocked();
}
function setOn() {
  if (TOUCH.on) return;
  TOUCH.on = true;
  document.body?.classList.add('touch');
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function logical(t) {
  const r = cv.getBoundingClientRect();
  return [(t.clientX - r.left) / r.width * W, (t.clientY - r.top) / r.height * H];
}
function hitButton(x, y) {
  let best = null, bd = 1e9;
  for (const B of BUTTONS) {
    const d = Math.hypot(x - B.x, y - B.y), k = d / (B.r + 26);
    if (k < 1 && k < bd) { bd = k; best = B; }
  }
  return best;
}
const onPause = (x, y) => Math.hypot(x - PAUSE.x, y - PAUSE.y) < 72 || Math.hypot(x - W / 2, y - 74) < 60;

function start(t) {
  const [x, y] = logical(t), cx = clamp(x, 0, W), cy = clamp(y, 0, H);
  if (onPause(cx, cy)) { release(); pause(); return; }
  const B = hitButton(cx, cy);
  if (B) { fingers.set(t.identifier, B.b); TOUCH.latch[B.b] = true; return; }
  if (!stick && x < STICK.zone && y > 150) stick = { id: t.identifier, x0: x, y0: y, x, y };
}
function move(t) {
  if (stick && t.identifier === stick.id) { [stick.x, stick.y] = logical(t); return; }
  const cur = fingers.get(t.identifier);
  if (!cur) return;
  const [x, y] = logical(t), B = hitButton(clamp(x, 0, W), clamp(y, 0, H));
  if (B && B.b !== cur) { fingers.set(t.identifier, B.b); TOUCH.latch[B.b] = true; }   // slid onto another button
}
function end(t) {
  if (stick && t.identifier === stick.id) stick = null;
  fingers.delete(t.identifier);
}
function release() { fingers.clear(); stick = null; touchReset(); }

// fingers → held buttons (on every touch event and every frame)
function stickVec() {
  if (!stick) return [0, 0];
  let dx = (stick.x - stick.x0) / STICK.R, dy = (stick.y - stick.y0) / STICK.R;
  const l = Math.hypot(dx, dy);
  if (l > 1) { dx /= l; dy /= l; }
  return [dx, dy];
}
function sync() {
  const h = {};
  for (const b of fingers.values()) h[b] = true;
  const [dx, dy] = stickVec();
  if (stick) {
    if (dx < -0.3) h.left = true;
    if (dx > 0.3) h.right = true;
    if (dy < -0.6) h.up = true;
    if (dy > 0.6) h.down = true;
    for (const [k, v] of [['left', -dx], ['right', dx]]) {
      if (v > 0.86 && armed[k]) { armed[k] = false; TOUCH.force[k] = [false, true, false]; }   // a double tap: he runs
      else if (v < 0.6) armed[k] = true;
    }
  }
  // the beam struggle: the beam stays up by itself while the thumb mashes 轻击
  const S = getS(), m = S.match, f = human(m);
  if (f && f.state === 'beam' && m.lock) h.beam = true;
  TOUCH.held = h;
}

// once per frame from the loop
export function touchFrame() {
  if (!TOUCH.on) return;
  if (!touchShown()) { if (fingers.size || stick || Object.keys(TOUCH.held).length) release(); return; }
  sync();
}

// first tap: fullscreen + landscape (needs a user activation: touchend / pointerup; iOS phones have no fullscreen)
let fsTried = false;
function goFullscreen() {
  if (fsTried || !TOUCH.on) return;
  fsTried = true;
  try {
    const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!rq || document.fullscreenElement || document.webkitFullscreenElement) return;
    const lock = () => { try { const p = screen.orientation?.lock?.('landscape'); p?.catch?.(() => {}); } catch { /* no lock */ } };
    const p = rq.call(el, { navigationUI: 'hide' });
    if (p?.then) p.then(lock, () => {}); else lock();
  } catch { /* no fullscreen */ }
}

export function initTouch(canvas, { state, onPause, unlock }) {
  cv = canvas; getS = state; pause = onPause;
  window.__TOUCH = TOUCH;                            // (tests)
  if (new URLSearchParams(location.search).has('touch') || coarse()) setOn();
  const opt = { passive: false };
  document.addEventListener('touchstart', e => {
    setOn(); unlock?.();
    e.preventDefault();                              // no double-tap zoom, no emulated mouse, no long-press menu
    if (!touchShown()) return;
    for (const t of e.changedTouches) start(t);
    sync();
  }, opt);
  document.addEventListener('touchmove', e => {
    e.preventDefault();                              // no scroll / pull-to-refresh / pinch
    if (!touchShown()) return;
    for (const t of e.changedTouches) move(t);
    sync();
  }, opt);
  const up = e => {
    unlock?.(); goFullscreen();
    for (const t of e.changedTouches) end(t);
    if (touchShown()) sync();
  };
  document.addEventListener('touchend', up, opt);
  document.addEventListener('touchcancel', up, opt);
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { unlock?.(); goFullscreen(); } });
  for (const ev of ['gesturestart', 'gesturechange', 'contextmenu']) document.addEventListener(ev, e => { if (TOUCH.on) e.preventDefault(); }, opt);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
}

// ---- drawing ------------------------------------------------------------------------------------------------
// a hand-inked circle: two slightly wobbly passes
function ring(g, x, y, r, seed, lw, color, alpha) {
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.globalAlpha *= alpha; g.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = i / 28 * Math.PI * 2 + pass * 0.4, j = 1 + 0.018 * Math.sin(a * 3 + seed + pass * 2.1) + 0.012 * Math.sin(a * 7 + seed * 1.7);
      const px = x + Math.cos(a) * r * j, py = y + Math.sin(a) * r * j;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    if (pass) g.globalAlpha *= 0.45;
    g.stroke();
  }
  g.restore();
}
function disc(g, x, y, r, fill) { g.save(); g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore(); }

export function drawTouch(g, m, now) {
  const f = human(m);
  if (!f) return;
  const held = TOUCH.held;
  g.save();
  // the stick (resting dim in the lower left; where the thumb went down while used)
  const bx = stick ? stick.x0 : STICK.x, by = stick ? stick.y0 : STICK.y, [vx, vy] = stickVec();
  g.globalAlpha = stick ? 0.95 : 0.6;
  disc(g, bx, by, STICK.R, 'rgba(251,246,234,0.26)');
  ring(g, bx, by, STICK.R, 3, 4, INK, 0.7);
  const lab = (s, x, y, on) => text(g, s, x, y, { size: 34, color: on ? RED : INK, alpha: on ? 1 : 0.7, sw: 6 });
  lab('◀', bx - STICK.R * 0.72, by, held.left); lab('▶', bx + STICK.R * 0.72, by, held.right);
  lab('跳', bx, by - STICK.R * 0.7, held.up); lab('防', bx, by + STICK.R * 0.7, held.down);
  const kx = bx + vx * STICK.R, ky = by + vy * STICK.R;
  disc(g, kx, ky, STICK.knob, stick ? 'rgba(200,48,26,0.5)' : 'rgba(251,246,234,0.62)');
  ring(g, kx, ky, STICK.knob, 5, 4.5, INK, 0.85);
  g.globalAlpha = 1;
  // the buttons
  const powerOk = f.state === 'held' ? f.qi >= (f.level < 2 ? 100 : 50) : f.qi >= 100 && f.level < 2;
  const beamOk = f.level >= 1 && f.qi >= (f.mv?.beam?.cost ?? 0);
  const mash = !!m.lock || f.state === 'held';
  const pulse = 0.5 + 0.5 * Math.sin(now * 9), touched = new Set(fingers.values());
  for (const B of BUTTONS) {
    const on = touched.has(B.b);
    const ready = (B.b === 'power' && powerOk) || (B.b === 'beam' && beamOk) || (B.b === 'light' && mash);
    const dim = (B.b === 'power' && !powerOk) || (B.b === 'beam' && !beamOk);
    g.save();
    g.globalAlpha = dim ? 0.42 : 0.9;
    if (ready && !on) {                                   // usable: a gold glow that breathes, a ring going out
      disc(g, B.x, B.y, B.r + 10 + 8 * pulse, `rgba(245,194,42,${0.22 + 0.2 * pulse})`);
      const u = (now * 1.2) % 1;
      ring(g, B.x, B.y, B.r * (1 + 0.45 * u), 9, 5, GOLD, 1 - u);
    }
    disc(g, B.x, B.y, B.r, on ? 'rgba(200,48,26,0.62)' : ready ? 'rgba(255,236,150,0.62)' : 'rgba(251,246,234,0.3)');
    ring(g, B.x, B.y, B.r, B.x * 0.01, B.small ? 3.6 : 4.6, ready ? '#8e1a16' : INK, 0.85);
    const size = B.label.length > 2 ? B.r * 0.52 : B.r * (B.small ? 0.58 : 0.5);
    text(g, B.label, B.x, B.y + 2, { size, color: on ? '#fbf6ea' : ready ? '#8e1a16' : INK, stroke: on ? RED : '#fbf6ea', sw: 6 });
    g.restore();
  }
  // pause
  disc(g, PAUSE.x, PAUSE.y, PAUSE.r, 'rgba(251,246,234,0.7)');
  ring(g, PAUSE.x, PAUSE.y, PAUSE.r, 7, 3, INK, 0.8);
  g.fillStyle = INK; g.globalAlpha = 0.85;
  g.fillRect(PAUSE.x - 11, PAUSE.y - 12, 7, 24); g.fillRect(PAUSE.x + 4, PAUSE.y - 12, 7, 24);
  g.restore();
}
