// MopMonk 对打 — boot, menus, the loop, and the picture of a fight frame.
import { W, H, B, gy } from '../film.js';
import { MEDIA } from '../media.js';
import { drawMonk } from '../monkdraw.js';
import * as MK from '../monk.js';
import * as FO from '../foe.js';
import * as FOEFX from '../foe-fx.js';
import { prepare, drawWorld, finish, withMedium, putFigure, camRange, gdraw, guard, AY, ZMIN, MED, N, leftOf, rightOf, WALL } from './render.js';
import { Match, NAMES, FORM_H } from './fight.js';
import { Pad, KEYMAPS, initKeys, takeKeyEvents, TOUCH } from './input.js';
import { initTouch, touchFrame, touchShown, drawTouch, portraitBlocked } from './touch.js';
import { AI } from './ai.js';
import { whaleFx, rescueActive } from '../whale.js';
import { drawHud, drawTexts, banner, text, inkRect, FONT, TITLE_FONT, SIDE_COL } from './hud.js';

const cv = document.getElementById('game'), g = cv.getContext('2d');
cv.width = W; cv.height = H;
function fit() {
  const k = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = `${W * k}px`; cv.style.height = `${H * k}px`;
}
addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 120)); fit();
const Q = new URLSearchParams(location.search);

// ---- optional modules (built in parallel): effects and sound ----------------------------------------------------
let GFX = null, SND = null;
const gfxReady = import('../gfx.js').then(m => (GFX = m)).catch(e => console.warn('gfx.js not available yet', e.message));
const sndReady = import('../sound.js').then(m => { SND = m.sound; return SND.load('sfx/'); }).catch(e => console.warn('sound not available', e.message));

// ---- state --------------------------------------------------------------------------------------------------
const S = { mode: 'loading', menu: 0, sub: { side: 0, diff: 0 }, match: null, ai: [], tags: { M: '1P', R: 'CPU' }, cam: { x: 5000, y: 640, z: 1 }, paused: false, pmenu: 0, t0: performance.now() / 1000 };
const DIFFS = ['easy', 'normal', 'hard'], DIFF_CN = ['简单', '普通', '困难'];
let gamepads = [];

initKeys(e => { SND?.unlock?.(); onKey(e.code); });
addEventListener('pointerdown', e => { SND?.unlock?.(); onPointer(e); });
// phones / tablets: on-screen stick + buttons (touch.js); the pause button pauses like Esc
initTouch(cv, { state: () => S, unlock: () => SND?.unlock?.(), onPause: () => { if (S.mode === 'fight' && !S.paused) onKey('Escape'); } });

// ---- sound hook ---------------------------------------------------------------------------------------------
function onSound(name, x, o = {}) {
  if (!SND) return null;
  const pan = Math.max(-1, Math.min(1, ((x ?? S.cam.x) - S.cam.x) * S.cam.z / (W / 2))) * 0.7;
  try {
    if (o.loop) return SND.loop(name, { vol: o.vol ?? 0.8, pan });
    if (o.vol !== undefined) return SND.play(name, { vol: o.vol, pan });
    SND.play(name, { vol: o.vol ?? 1, pan });
  } catch (e) { guard('snd', () => { throw e; }); }
  return null;
}

// ---- starting a match ---------------------------------------------------------------------------------------
function newMatch(kind) {
  S.kind = kind;
  let padM, padR;
  S.ai = [];
  if (kind === 'demo') {
    padM = new Pad(); padR = new Pad();
    S.tags = { M: 'CPU', R: 'CPU' };
  } else if (kind === '2p') {
    padM = new Pad(KEYMAPS.p1, 0); padR = new Pad(KEYMAPS.p2, 1);
    S.tags = { M: '1P', R: '2P' };
  } else {
    const human = new Pad(KEYMAPS.solo, 0), cpu = new Pad();
    if (S.sub.side === 0) { padM = human; padR = cpu; S.tags = { M: '1P', R: 'CPU' }; } else { padM = cpu; padR = human; S.tags = { M: 'CPU', R: '1P' }; }
  }
  S.match = new Match({ padM, padR, onSound, showcase: kind === '1p' && S.sub.side === 0 || Q.get('showcase') === '1' });
  const diff = DIFFS[S.sub.diff];
  if (kind === 'demo') S.ai = [new AI(S.match, 'M', 'hard'), new AI(S.match, 'R', 'hard')];
  else if (kind === '1p') S.ai = [new AI(S.match, S.sub.side === 0 ? 'R' : 'M', diff)];
  S.mode = 'fight'; S.paused = false;
  S.cam = { x: 5000, y: 640, z: 1 };
}

// ---- menus --------------------------------------------------------------------------------------------------
const TITLE_ALL = ['1P 对 电脑', '2P 对战', '操作说明'];
const titleItems = () => (TOUCH.on ? [TITLE_ALL[0], TITLE_ALL[2]] : TITLE_ALL);   // one keyboard for 2P: not on a phone
function onKey(code) {
  const up = ['ArrowUp', 'KeyW'].includes(code), dn = ['ArrowDown', 'KeyS'].includes(code), lf = ['ArrowLeft', 'KeyA'].includes(code), rt = ['ArrowRight', 'KeyD'].includes(code);
  const ok = ['Enter', 'Space', 'KeyJ', 'KeyF', 'NumpadEnter'].includes(code), back = ['Escape', 'Backspace'].includes(code);
  if (S.mode === 'title') {
    const items = titleItems(), n = items.length;
    S.menu = Math.min(S.menu, n - 1);
    if (up) { S.menu = (S.menu + n - 1) % n; onSound('ui_move'); }
    if (dn) { S.menu = (S.menu + 1) % n; onSound('ui_move'); }
    if (ok) { onSound('ui_ok'); const it = items[S.menu]; if (it === TITLE_ALL[0]) S.mode = 'setup'; else if (it === TITLE_ALL[1]) newMatch('2p'); else S.mode = 'help'; }
  } else if (S.mode === 'setup') {
    if (up || dn) { S.setRow = (S.setRow ?? 0) ^ 1; onSound('ui_move'); }
    if (lf || rt) { if ((S.setRow ?? 0) === 0) S.sub.side ^= 1; else S.sub.diff = (S.sub.diff + (rt ? 1 : 2)) % 3; onSound('ui_move'); }
    if (ok) { onSound('ui_ok'); newMatch('1p'); }
    if (back) S.mode = 'title';
  } else if (S.mode === 'help') {
    if (ok || back) { S.mode = 'title'; onSound('ui_ok'); }
  } else if (S.mode === 'fight') {
    const m = S.match;
    if (m.phase === 'end') {
      if (ok) { onSound('ui_ok'); newMatch(S.kind === 'demo' ? 'demo' : S.kind); }
      if (back) { S.mode = 'title'; S.match = null; }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') { S.paused = !S.paused; S.pmenu = 0; onSound('ui_move'); return; }
    if (S.paused) {
      if (up || dn) { S.pmenu ^= 1; onSound('ui_move'); }
      if (ok) { onSound('ui_ok'); if (S.pmenu === 0) S.paused = false; else { S.mode = 'title'; S.match = null; S.paused = false; } }
    }
    if (code === 'KeyM') SND?.toggleMute?.();
  }
}
function onPointer(e) {
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  if (portraitBlocked()) return;                                        // the "turn the phone" card is up
  const tch = TOUCH.on && e.pointerType !== 'mouse', hitY = tch ? 56 : 42; // fingers: bigger targets
  if (S.mode === 'title') {
    titleItems().forEach((_, i) => { if (Math.abs(y - (640 + i * 96)) < hitY && Math.abs(x - W / 2) < (tch ? 340 : 260)) { S.menu = i; onKey('Enter'); } });
  } else if (S.mode === 'setup') {
    if (TOUCH.on && x < 330 && y < 170) { S.mode = 'title'; onSound('ui_move'); }   // ‹ 返回
    else if (Math.abs(y - 470) < 60) { S.setRow = 0; S.sub.side = x < W / 2 ? 0 : 1; }
    else if (Math.abs(y - 650) < 50) { S.setRow = 1; S.sub.diff = Math.max(0, Math.min(2, Math.floor((x - (W / 2 - 360)) / 240))); }
    else if (Math.abs(y - 840) < (tch ? 70 : 50)) onKey('Enter');
  } else if (S.mode === 'help') onKey('Escape');
  else if (S.mode === 'fight' && S.paused) {
    [0, 1].forEach(i => { if (Math.abs(y - (560 + i * 100)) < 48 && Math.abs(x - W / 2) < 300) { S.pmenu = i; onKey('Enter'); } });
  } else if (S.mode === 'fight' && S.match?.phase === 'end') {
    if (tch && S.match.real - S.match.phaseT < 1.2) return;            // a thumb still mashing when it ended
    if (TOUCH.on && Math.abs(y - END_BACK_Y) < 60 && Math.abs(x - W / 2) < 260) onKey('Escape');
    else onKey('Enter');
  }
}
const END_BACK_Y = 860;

// ---- figures (drawn on twos, like the films) -----------------------------------------------------------------
const figs = { M: new Map(), R: new Map() };
let drawTick = -1;
const HALF = 260;                                          // a figure's half width: drawn in every sheet it overlaps
function sheetsOf(x, k = 1) { const s = [], hw = HALF * k; for (let i = 0; i < N; i++) if (x + hw > leftOf(i) && x - hw < rightOf(i)) s.push(i); return s; }
function buildFigures(m) {
  const tick = Math.floor(m.real * 30);
  if (tick === drawTick) return;
  drawTick = tick;
  const boil = Math.floor(m.t * 15) % 6 + 1;
  for (const f of [m.F.M, m.F.R]) {
    const o = m.opp(f), P = f.a.pose(m.t, o), map = figs[f.side];
    map.clear();
    for (const i of sheetsOf(f.x, figScale(f))) {
      const fig = guard(`fig${f.side}${i}`, () => {
        if (f.side === 'M') return drawMonk(MED[i], MK.monk(i, P), boil, `M${i}`);
        const parts = FO.foe(i, { ...P, form: i });
        return parts?.length ? drawMonk(MED[i], parts, boil + 3, `R${i}`, FO.FOE_PAL) : null;
      });
      if (fig) map.set(i, fig);
    }
    // where his palms are (qi comes out there), in world coords
    const st = f.sheet, k = figScale(f);
    const h = guard(`hands${f.side}`, () => (f.side === 'M' ? MK.monkHands(st, P) : FO.foeHands(st, { ...P, form: st })));
    if (h && Number.isFinite(h[0])) f.hand = [f.x + f.dir * h[0] * k, f.y + h[1] * k];
  }
}
const figScale = f => f.k;                                  // v2: × 2 for the giant demon

// ---- fallback effects (until gfx.js exists) -------------------------------------------------------------------
const FB = {
  drawBall(g, med, b) { g.fillStyle = b.side === 'M' ? '#6ab8ff' : '#ff5a3a'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); },
  drawBeam(g, med, bm) { g.fillStyle = bm.side === 'M' ? '#8fd0ff' : '#ff7050'; g.fillRect(Math.min(bm.x0, bm.x1), bm.y0 - bm.w, Math.abs(bm.x1 - bm.x0), bm.w * 2); },
  drawBurst(g, med, e, t) { const a = t - e.t0; if (a > 0.4) return false; g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(e.x, e.y, 30 + a * 400, 0, 7); g.stroke(); return true; },
};
const fx = name => GFX?.[name] ?? FB[name];

// ---- one frame of the fight -----------------------------------------------------------------------------------
function camera(m, dt) {
  const { M, R } = m.F, C = S.cam;
  const sep = Math.abs(R.x - M.x), mid = (M.x + R.x) / 2;
  const tall = Math.max(FORM_H[M.sheet] * M.k + (M.state === 'held' ? M.air : 0), FORM_H[R.sheet] * R.k);   // v2: the giant fits under the bars
  const zt = Math.max(ZMIN, Math.min(1, (W - 560) / Math.max(1, sep + 120), (AY * H - 190) / Math.max(1, tall + 40)));
  const air = Math.max(M.state === 'held' ? 0 : M.air, R.air), base = (gy(M.x) + gy(R.x)) / 2;
  const yt = base - 0.06 * H - 0.45 * Math.min(air, 420);
  C.z += (zt - C.z) * Math.min(1, dt * (zt < C.z ? 5 : 2.2));
  C.x += (mid - C.x) * Math.min(1, dt * 6);
  C.y += (yt - C.y) * Math.min(1, dt * 4);
  const [lo, hi] = camRange(C.z);
  C.x = Math.max(lo, Math.min(hi, C.x));
}
function toScreen(x, y) { const C = S.cam; return [W / 2 + (x - C.x) * C.z, AY * H + (y - C.y) * C.z]; }

// the height a beam ends at: level with his palms, or (the giant firing down from high up / the struggle's knot) between them
function beamY(m, f) {
  const { M, R } = m.F, [, my] = M.palms(), [, ry] = R.palms();
  if (m.lock) return R.giant > 0.3 ? my - 40 : (my + ry) / 2;
  if (f.giant > 0.3) { const o = m.opp(f); return o.y - o.h * 0.55; }
  return f.palms()[1];
}
const REDTOP = new Set(['move', 'powerup', 'beam', 'hold']);
function drawFight(m) {
  const C = S.cam, [shx, shy] = m.shakeAt();
  buildFigures(m);
  const t = m.t;
  const { M, R } = m.F;
  const redTop = R.state === 'hold' || (REDTOP.has(R.state) && !REDTOP.has(M.state));   // v2: his hand stays on the throat
  const order = redTop ? [M, R] : [R, M];
  drawWorld(g, { x: C.x, y: C.y, z: C.z, sx: shx, sy: shy }, (g, i, ox, oy, L, Rr) => {
    const med = MED[i], inSheet = (x, pad = 300) => x + pad > leftOf(i) && x - pad < rightOf(i);
    const world = paint => { g.save(); g.translate(-ox, -oy); paint(g); g.restore(); };
    const fFx = f => ({ x: f.x, y: f.y, hx: f.palms()[0], hy: f.palms()[1], h: f.h * figScale(f) / (1 + f.giant), side: f.side, level: f.a.power, k: f.state === 'charge' ? f.qi / 100 : 0, dir: f.dir });
    const whale = rescueActive(t), wfx = layer => { if (whale) gdraw(g, 'whale' + layer, () => whaleFx(g, i, t, [ox, oy], withMedium, layer)); };
    // behind the fighters
    const back = [M, R].filter(f => inSheet(f.x, 700) && (f.a.power > 0.3 || f.state === 'powerup'));
    if (back.length) withMedium(g, med, 3 + i, s => {
      s.save(); s.translate(-ox, -oy);
      for (const f of back) {
        if (f.a.power > 0.3 && GFX?.drawPowerAura) gdraw(s, 'auraB', () => GFX.drawPowerAura(s, med, fFx(f), t, 'back'));
        if (f.state === 'powerup' && GFX?.drawPowerup) { const a = f.a.cur; gdraw(s, 'pupB', () => GFX.drawPowerup(s, med, { ...fFx(f), level: f.target }, (t - a[0]) / (a[1] - a[0]), (a[3].at - a[0]) / (a[1] - a[0]), t, 'back')); }
      }
      s.restore();
    });
    for (const f of [M, R]) if (FOEFX.drawFoeExtras && f.side === 'R' && inSheet(f.x)) world(gg => gdraw(gg, 'foeB', () => FOEFX.drawFoeExtras(gg, med, { x: f.x, y: f.y, P: f.a.pose(t, M), form: i }, t, 'back')));
    wfx('back');
    // the fighters
    for (const f of order) {
      const fig = figs[f.side].get(i);
      if (!fig) continue;
      putFigure(g, fig, f.x - ox, f.y - oy, f.dir, figScale(f));
      if (m.real - f.flash < 0.07) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; putFigure(g, fig, f.x - ox, f.y - oy, f.dir, figScale(f)); g.restore(); }
    }
    // in front
    const any = m.balls.length || m.stars.length || m.fx.length || M.beam || R.beam || [M, R].some(f => f.state === 'charge' || f.a.power > 0.3 || f.state === 'powerup');
    if (any) withMedium(g, med, 7 + i, s => {
      s.save(); s.translate(-ox, -oy);
      for (const f of [M, R]) {
        if (!inSheet(f.x, 900)) continue;
        if (f.state === 'charge' && fx('drawCharge')) gdraw(s, 'charge', () => fx('drawCharge')(s, med, fFx(f), t));
        if (f.state === 'powerup' && GFX?.drawPowerup) { const a = f.a.cur; gdraw(s, 'pupF', () => GFX.drawPowerup(s, med, { ...fFx(f), level: f.target }, (t - a[0]) / (a[1] - a[0]), (a[3].at - a[0]) / (a[1] - a[0]), t, 'front')); }
        if (f.a.power > 0.3 && GFX?.drawPowerAura) gdraw(s, 'auraF', () => GFX.drawPowerAura(s, med, fFx(f), t, 'front'));
        if (f.beam) {
          const [hx, hy] = f.palms(), ty = beamY(m, f);
          gdraw(s, 'beam', () => fx('drawBeam')(s, med, { x0: hx, y0: hy, x1: f.beam.tip, y1: ty, side: f.side, level: f.a.power, w: (46 + 20 * f.a.power) * (1 + 0.5 * f.giant), age: t - f.beam.t0 }, t));
        }
      }
      if (m.lock && GFX?.drawBeamKnot) gdraw(s, 'knot', () => GFX.drawBeamKnot(s, med, m.lock.x, beamY(m, M), Math.min(1, 0.5 + Math.abs(m.lock.v) / 400), t, { levelM: M.a.power, levelR: R.a.power }));
      for (const b of m.balls) if (inSheet(b.x, 200)) gdraw(s, 'ball', () => fx('drawBall')(s, med, { ...b, age: t - b.t0 }, t));
      for (const st of m.stars) if (inSheet(st.x, 100)) gdraw(s, 'star', () => (FOEFX.drawShuriken ? FOEFX.drawShuriken(s, med, st.x, st.y, st.vx < 0 ? Math.PI : 0, t) : (s.fillStyle = '#333', s.fillRect(st.x - 12, st.y - 12, 24, 24))));
      for (const e of m.fx) {
        if (e.kind === 'clone') { if (FOEFX.drawCloneTrail) gdraw(s, 'clone', () => FOEFX.drawCloneTrail(s, med, e.x0, e.x1, e.y, t - e.t0, e.dir, i)); continue; }
        if (inSheet(e.x, 300)) gdraw(s, 'burst', () => fx('drawBurst')(s, med, e, t));
      }
      s.restore();
    });
    wfx('front');
    for (const f of [M, R]) if (FOEFX.drawFoeExtras && f.side === 'R' && inSheet(f.x)) world(gg => gdraw(gg, 'foeF', () => FOEFX.drawFoeExtras(gg, med, { x: f.x, y: f.y, P: f.a.pose(t, M), form: i }, t, 'front')));
  });
  // flashes
  for (const fl of m.flashes) {
    const u = (m.real - fl.r0) / (fl.d ?? 0.3);
    g.save(); g.globalAlpha = fl.k * (1 - u); g.fillStyle = fl.color ?? '#fff'; g.fillRect(0, 0, W, H); g.restore();
  }
  finish(g);
  drawTexts(g, m, toScreen);
  drawHud(g, m, S.tags, m.real);
  // banners
  const el = m.real - m.phaseT;
  if (m.phase === 'intro') {
    if (el < 1.3) banner(g, `第 ${'一二三四五六七八九'[m.round - 1] ?? m.round} 回合`, null, el);
    else banner(g, '开打!', null, el - 1.3, { color: '#c8301a', size: 190 });
  } else if (m.phase === 'ko' || m.phase === 'timeup') {
    if (el < 1.6) banner(g, m.phase === 'ko' ? 'K.O.' : '时间到', null, el, { color: '#c8301a', size: 200 });
    else if (el > 2.0) banner(g, m.winner ? `${NAMES[m.winner]} 胜` : '平局', null, el - 2.0, { color: m.winner ? SIDE_COL[m.winner].dark : '#2a2230' });
  } else if (m.phase === 'end') {
    banner(g, `${NAMES[m.matchWinner]} 获胜!`, TOUCH.on ? '点屏幕 再来一局' : 'Enter 再来一局 · Esc 返回标题', el, { color: SIDE_COL[m.matchWinner].dark, size: 160 });
    if (TOUCH.on && el > 1.2) { g.save(); g.fillStyle = 'rgba(251,246,234,0.7)'; g.fillRect(W / 2 - 170, END_BACK_Y - 45, 340, 90); g.restore(); inkRect(g, W / 2 - 170, END_BACK_Y - 45, 340, 90, 41, 3.4); text(g, '返回标题', W / 2, END_BACK_Y, { size: 52 }); }
  }
  const touchUI = touchShown();
  if (m.lock) text(g, touchUI ? '连点 轻击!' : '连打攻击键!', W / 2, touchUI ? 250 : 200, { size: 54, color: '#c8301a', alpha: 0.6 + 0.4 * Math.sin(m.real * 12) });
  if (touchUI) drawTouch(g, m, m.real);
  if (S.paused) {
    g.save(); g.fillStyle = 'rgba(30,25,35,0.45)'; g.fillRect(0, 0, W, H); g.restore();
    text(g, '暂停', W / 2, 380, { size: 120 });
    ['继续', '返回标题'].forEach((s, i) => text(g, (S.pmenu === i ? '▶ ' : '') + s, W / 2, 560 + i * 100, { size: 60, color: S.pmenu === i ? '#c8301a' : '#2a2230' }));
  }
}

// ---- title / setup / help ---------------------------------------------------------------------------------
function drawBackdrop(tr) {
  const x = 3000 + 2600 * Math.sin(tr * 0.05);
  drawWorld(g, { x, y: 640, z: 0.9, sx: 0, sy: 0 }, () => {});
  finish(g);
  g.save(); g.fillStyle = 'rgba(251,246,234,0.35)'; g.fillRect(0, 0, W, H); g.restore();
}
function drawTitle(tr) {
  drawBackdrop(tr);
  text(g, 'MopMonk', W / 2, 300, { size: 190, font: TITLE_FONT, color: '#2a2230', sw: 12 });
  text(g, '扫 帚 对 决', W / 2, 450, { size: 76, color: '#c8501a', sw: 10 });
  titleItems().forEach((s, i) => text(g, (S.menu === i ? '▶ ' : '') + s, W / 2, 640 + i * 96, { size: 62, color: S.menu === i ? '#c8301a' : '#2a2230', sw: 9 }));
  text(g, TOUCH.on ? '点一下选择 · 横屏玩' : '↑↓ 选择 · Enter 确定', W / 2, H - 60, { size: TOUCH.on ? 38 : 30, alpha: 0.7 });
}
function drawSetup(tr) {
  drawBackdrop(tr);
  text(g, '1P 对 电脑', W / 2, 200, { size: 96, color: '#2a2230' });
  const row = S.setRow ?? 0;
  text(g, '你要扮演', W / 2, 360, { size: 44, color: row === 0 ? '#c8301a' : '#2a2230' });
  [['小和尚', 'M'], ['红影', 'R']].forEach(([n, sd], i) => {
    const sel = S.sub.side === i, x = W / 2 + (i ? 300 : -300);
    if (sel) inkRect(g, x - 190, 425, 380, 95, 9 + i, 4, SIDE_COL[sd].dark);
    text(g, n, x, 472, { size: 70, color: sel ? SIDE_COL[sd].dark : '#7a7070' });
  });
  text(g, '电脑难度', W / 2, 580, { size: 44, color: row === 1 ? '#c8301a' : '#2a2230' });
  DIFF_CN.forEach((n, i) => {
    const sel = S.sub.diff === i, x = W / 2 - 240 + i * 240;
    if (sel) inkRect(g, x - 95, 612, 190, 80, 30 + i, 3.4);
    text(g, n, x, 652, { size: 54, color: sel ? '#c8301a' : '#7a7070' });
  });
  text(g, '▶ 开 打', W / 2, 840, { size: 80, color: '#c8301a' });
  if (TOUCH.on) {
    text(g, '‹ 返回', 150, 100, { size: 50, color: '#2a2230' });
    text(g, '点选角色和难度 · 点 开打', W / 2, H - 60, { size: 38, alpha: 0.7 });
  } else text(g, '↑↓ 切换 · ←→ 选择 · Enter 开打 · Esc 返回', W / 2, H - 60, { size: 30, alpha: 0.7 });
}
const HELP = [
  ['', '1P', '2P 左', '2P 右'],
  ['移动', 'A D / ← →', 'A D', '← →'],
  ['跳', 'W / ↑ / 空格', 'W', '↑'],
  ['防御 (按住) · 刚好防住=弹反', 'S / ↓', 'S', '↓'],
  ['轻击 (连按三段)', 'J', 'F', ', / 小键盘1'],
  ['重击 (空中=下劈)', 'K', 'G', '. / 2'],
  ['气功弹 (贴身=必杀)', 'L', 'H', '/ / 3'],
  ['蓄气 (按住)', 'U', 'R', '; / 4'],
  ['变身 (气满)', 'I', 'T', "' / 5"],
  ['气功波 (变身后)', 'O', 'Y', '\\ / 6'],
];
const HELP_TOUCH = [
  ['左手 摇杆', '左右=走 · 推到底=跑 · 上推=跳 · 下拉=防御'],
  ['轻击', '连点三段 · 对波/被锁喉时 狂点!'],
  ['重击', '空中=下劈 · 摇杆下拉+重击=必杀'],
  ['气功', '气功弹 (贴身=必杀)'],
  ['跳 · 防御', '点 跳 起跳 · 按住 防御 (刚好防住=弹反)'],
  ['蓄气', '按住攒气'],
  ['变身', '气满时发光，点一下变身'],
  ['气功波', '变身后按住发波 · 顶上 Ⅱ 暂停'],
];
function drawHelp(tr) {
  drawBackdrop(tr);
  g.save(); g.fillStyle = 'rgba(251,246,234,0.82)'; g.fillRect(160, 90, W - 320, H - 180); g.restore();
  inkRect(g, 160, 90, W - 320, H - 180, 4, 4);
  text(g, '操作说明', W / 2, 160, { size: 80 });
  if (TOUCH.on) {                                    // a phone: the on-screen controls, not the key table
    HELP_TOUCH.forEach(([a, b], i) => {
      const y = 260 + i * 62;
      text(g, a, 600, y, { size: 40, align: 'right', color: '#c8301a' });
      text(g, b, 650, y, { size: 38, align: 'left', color: '#2a2230' });
    });
    text(g, '红影二段变身=巨魔，贴身会锁喉：连点 轻击 挣脱，或气满点 变身 挣脱。小和尚血少时，鲸鱼会来救场！', W / 2, 905, { size: 30, color: '#c8301a' });
    text(g, '越往左越年轻(快但弱)，越往右越老(慢但狠)。点屏幕返回', W / 2, 955, { size: 30, color: '#5a3a2a' });
    return;
  }
  HELP.forEach((r, i) => {
    const y = 250 + i * 58;
    text(g, r[0], 640, y, { size: 36, align: 'right', color: '#5a3a2a' });
    r.slice(1).forEach((c, k) => text(g, c, 820 + k * 330, y, { size: 36, color: i ? '#2a2230' : '#c8301a' }));
  });
  text(g, '下+重击：小和尚=扫帚旋风 (可打回气功弹) · 红影=飞镖     手柄：A轻 B重 X气 Y波 LB蓄 RB变身', W / 2, 850, { size: 30, color: '#5a3a2a' });
  text(g, '红影二段变身=巨魔(体型翻倍)，贴身按气功弹=锁喉：连打挣脱，或气满按变身挣脱。小和尚血少时，鲸鱼会来救场！', W / 2, 905, { size: 29, color: '#c8301a' });
  text(g, '越往左越年轻(快但弱)，越往右越老(慢但狠)。开局伤害较轻，气涨得快，血少时气会自动补满。', W / 2, 955, { size: 30, color: '#5a3a2a' });
}

// ---- loop -------------------------------------------------------------------------------------------------
let last = performance.now() / 1000, acc = 0;
const STEP = 1 / 120;
function frame() {
  const now = performance.now() / 1000;
  let dt = Math.min(0.1, now - last); last = now;
  gamepads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  const tr = now - S.t0;
  try {
    if (S.mode === 'loading') {
      g.fillStyle = '#f3ecdc'; g.fillRect(0, 0, W, H);
      text(g, '研墨中…', W / 2, H / 2, { size: 80, stroke: null });
      if ((S.loadFrames = (S.loadFrames ?? 0) + 1) === 3) {
        prepare();
        S.mode = Q.get('demo') ? 'demo-start' : 'title';
      }
    } else if (S.mode === 'demo-start') newMatch('demo');
    else if (S.mode === 'title') drawTitle(tr);
    else if (S.mode === 'setup') drawSetup(tr);
    else if (S.mode === 'help') drawHelp(tr);
    else if (S.mode === 'fight') {
      const m = S.match;
      if (!S.paused && S.kind !== 'demo' && portraitBlocked()) { S.paused = true; S.pmenu = 0; }   // a phone turned upright: wait
      touchFrame();
      if (!S.paused) {
        acc += dt * (+(Q.get('speed') ?? 1));
        let n = 0;
        while (acc >= STEP && n++ < 24) { for (const a of S.ai) a.update(); m.update(STEP, gamepads); camera(m, STEP); acc -= STEP; }
        if (acc > STEP) acc = 0;
      }
      drawFight(m);
      if (S.kind === 'demo' && m.phase === 'end' && m.real - m.phaseT > 5) newMatch('demo');
      if (SND?.ambience) {
        const w = new Array(N).fill(0), C = S.cam, x0 = C.x - W / 2 / C.z, x1 = C.x + W / 2 / C.z;
        for (let i = 0; i < N; i++) w[i] = Math.max(0, Math.min(x1, rightOf(i)) - Math.max(x0, leftOf(i))) / (x1 - x0);
        guard('amb', () => SND.ambience(w));
      }
    }
  } catch (e) { guard('frame', () => { throw e; }); }
  window.__frames = (window.__frames ?? 0) + 1;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__S = S;
