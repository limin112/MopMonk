// The fight: two fighters, their moves, contacts, qi balls, beams, power-ups, rounds. Pure simulation — the
// picture (render/main) and the sound read what happens here (fx list, events, LIVE beam values).
import { Actor } from './actor.js';
import { MONK, FOE } from './moves.js';
import { HITS, QI, LIVE, resetWorld } from '../world.js';
import { gy, sheetAt, B } from '../film.js';
import { WALL } from './render.js';
import * as FOEFX from '../foe-fx.js';
import { throatOf } from '../monk.js';
import { startRescue, resetRescue, whaleSnout, RESCUE_HIT, RESCUE_LEN, RESCUE_REACH } from '../whale.js';

// v2 tuning: gentle start (blows hurt less in the first seconds of a round, ramping up), qi comes faster so 变身
// comes often; the giant demon (red level 2, twice his size) and its throat grab (锁喉); the whale's rescue
export const GIANT = 1;                                  // the giant adds ×(1 + GIANT) to the red one's size
export const RAMP = { k0: 0.4, t0: 6, t1: 45 };          // damage ×k0 until t0 s of fight, ×1 from t1 s
export const QI_GAIN = { hit: 0.22, hurt: 0.28, charge: 72, regen: 2.5 };
// no endless J loops: the max-th blow of a combo knocks him down (he gets up with a moment of invulnerability); later blows give less qi
export const COMBO = { max: 5, push: 420, lift: 380, qiFall: 0.6 };
export const LOW_HP = 400;                               // dropping below this: qi meter filled once a round (变身!)
export const WHALE_HP = 380;                             // the monk dropping below this: the whale comes, once a round
// v3 showcase (1P as the monk, round 1): the trailer's moments come early for a first-time player — the red one
// turns demon (~9 s), the monk's meter fills (~13 s), the giant demon (~21 s) reaches for his throat; if he hasn't
// broken free by then, the whale comes. Times are seconds of fight; each beat fires once.
export const SHOW = { r1: 9, mFull: 13, r2: 17, grabAfter: 1.4, grabDist: 560, whaleAfter: 2.3, soft: 0.7 };   // soft: the CPU's blows in that round
export const CHOKE = { dx: 400, squeezeAt: 0.9, every: 0.8, dmg: 42, max: 3.6, throwDmg: 70, mash: 7, qi: 22 };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ssr = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const GRAV = 2600, JUMP = 1150, WALK = 360, BACKW = 270, RUN = 720;
export const FORM_SPEED = [1.22, 1.14, 1.06, 1.0, 0.95, 0.9];
export const FORM_DMG = [0.75, 0.85, 0.95, 1.05, 1.15, 1.3];
export const FORM_H = [300, 310, 336, 362, 372, 372];
export const MAXSEP = 2450;
export const NAMES = { M: '小和尚', R: '红影' };
export const FORMS = {
  M: ['娃娃僧', '小沙弥', '少年僧', '行脚僧', '武僧', '扫地僧'],
  R: ['狐面童', '折纸忍', '浪人', '鸦天狗', '水妖', '炎魔'],
};

export class Fighter {
  constructor(side, pad) {
    this.side = side; this.mv = side === 'M' ? MONK : FOE; this.a = new Actor(side); this.pad = pad;
    this.wins = 0; this.reset(side === 'M' ? 4600 : 5400);
  }
  reset(x) {
    this.a.x = x; this.a.air = 0; this.a.vx = 0; this.a.vy = 0; this.a.power = 0; this.a.cur = null;
    this.hp = 1000; this.shownHp = 1000; this.qi = 0; this.level = 0; this.state = 'intro'; this.move = null; this.name = 'intro';
    this.chain = 0; this.guardT = -9; this.inv = 0; this.airUsed = false; this.combo = 0; this.comboT = -9; this.beam = null;
    this.beamHit = 0; this.ko = false; this.hand = null; this.done = new Set(); this.flash = 0; this.lastHitBy = null; this.dash = false;
    this.tapT = { left: -9, right: -9 };
    this.giant = 0; this.lowBoost = false; this.whaleUsed = false; this.mash = 0;
  }
  get x() { return this.a.x; } set x(v) { this.a.x = v; }
  get air() { return this.a.air; }
  get y() { return this.a.y; }
  get dir() { return this.a.dir; }
  get sheet() { return sheetAt(this.a.x); }
  get h() { return FORM_H[this.sheet] * (1 + 0.08 * this.a.power) * (1 + GIANT * this.giant); }
  get grounded() { return this.a.air <= 0 && this.a.vy <= 0; }
  // drawn scale of the figure (the rigs read the red one's as redScale)
  get k() { return (1 + (this.side === 'M' ? 0.06 : 0.1) * this.a.power) * (1 + GIANT * this.giant); }
  sp() { return FORM_SPEED[this.sheet] * (1 + 0.06 * this.level) * (1 - 0.18 * this.giant); }
  dk() { return FORM_DMG[this.sheet] * (1 + 0.18 * this.level); }   // v2: transforming hits a little less hard than v1 (0.25)
  // the palms in world coords (set by the renderer from the rig; a fallback before the first drawing)
  palms() { return this.hand ?? [this.x + this.dir * 110, this.y - this.h * 0.55]; }
}

export class Match {
  constructor({ padM, padR, onSound = () => {}, round = 1, showcase = false }) {
    this.showcase = showcase;
    resetWorld();
    this.F = { M: new Fighter('M', padM), R: new Fighter('R', padR) };
    this.t = 0; this.real = 0; this.stop = 0; this.slow = null; this.round = round; this.timer = 99;
    this.balls = []; this.stars = []; this.fx = []; this.flashes = []; this.shake = []; this.texts = [];
    this.lock = null; this.onSound = onSound; this.phase = 'intro'; this.phaseT = 0; this.winner = null; this.matchWinner = null;
    this.startRound(5000);
  }
  opp(f) { return f === this.F.M ? this.F.R : this.F.M; }
  sound(name, x, o = {}) { this.onSound(name, x, o); }
  startRound(mid) {
    resetWorld(); FOEFX.resetFoeFx?.();
    const m = clamp(mid, WALL.x0 + 500, WALL.x1 - 500);
    this.F.M.reset(m - 380); this.F.R.reset(m + 380);
    this.F.M.a.dir = 1; this.F.R.a.dir = -1;
    for (const f of [this.F.M, this.F.R]) { this.act(f, 'intro'); f.state = 'intro'; }
    this.balls.length = 0; this.stars.length = 0; this.fx.length = 0; this.lock = null; this.timer = 99;
    this.phase = 'intro'; this.phaseT = this.real; this.winner = null;
    LIVE.beamMeet = 0; LIVE.beamPush = 0; LIVE.redK = 1;
    resetRescue(); this.rescue = null; this.whalePending = false; this.choke = null; this.fightT = 0;
    this.sound('round_bell', m);
  }

  // ---- acts -------------------------------------------------------------------------------------------------
  act(f, name, over = {}) {
    const d = { ...f.mv[name], ...over };
    const ex = { ...(d.ex ?? {}) };
    if (d.at !== undefined) ex.at = d.at;
    if (d.hits) ex.hits = d.hits;
    if (over.level) ex.level = over.level;
    f.a.start(this.t, d.act, d.dur ?? Infinity, ex);
    f.move = d; f.name = name; f.done = new Set(); f.mt0 = this.t;
    return d;
  }
  free(f) {
    f.state = 'free'; f.move = null; f.name = 'stance';
    f.a.start(this.t, 'stance');
  }

  // ---- one tick ---------------------------------------------------------------------------------------------
  update(dtReal, gamepads) {
    this.real += dtReal;
    for (const f of [this.F.M, this.F.R]) f.pad.poll(this.real, gamepads);
    if (this.real < this.stop) { this.decay(dtReal); return; }
    let ts = 1;
    if (this.slow && this.real < this.slow.until) ts = this.slow.k;
    const dt = dtReal * ts;
    this.t += dt;
    const { M, R } = this.F;
    if (this.phase === 'intro' && this.real - this.phaseT > 1.9) {
      this.phase = 'fight';
      for (const f of [M, R]) this.free(f);
      this.sound('fight', (M.x + R.x) / 2);
    }
    if (this.phase === 'fight') {
      this.timer = Math.max(0, this.timer - dt); this.fightT += dt;
      if (this.timer <= 0) this.timeUp();
      for (const f of [M, R]) if (f.state !== 'beam' && f.state !== 'powerup') f.qi = Math.min(100, f.qi + dt * QI_GAIN.regen);
    }
    if (this.showcase && this.round === 1 && this.phase === 'fight') this.direct();
    for (const f of [M, R]) if (this.phase === 'fight') this.think(f, dt);
    for (const f of [M, R]) this.physics(f, dt);
    this.separate();
    this.chokeTick(dt);
    this.rescueTick();
    for (const f of [M, R]) this.contacts(f);
    this.projectiles(dt);
    this.beams(dt);
    for (const f of [M, R]) this.advance(f);
    for (const f of [M, R]) this.powerCurve(f);
    LIVE.redK = R.k;
    for (const f of [M, R]) f.a.record(this.t, this.opp(f));
    for (const f of [M, R]) f.shownHp += (f.hp - f.shownHp) * Math.min(1, dtReal * 3);
    this.decay(dtReal);
    if (this.phase === 'ko' || this.phase === 'timeup') this.endRound();
  }
  decay(dt) {
    this.fx = this.fx.filter(e => this.t - e.t0 < (e.life ?? 1.2));
    this.flashes = this.flashes.filter(e => this.real - e.r0 < (e.d ?? 0.3));
    this.shake = this.shake.filter(s => this.real - s.r0 < s.d * 3);
    this.texts = this.texts.filter(s => this.real - s.r0 < (s.d ?? 0.9));
    if (HITS.length > 40) HITS.splice(0, HITS.length - 40);
    if (QI.length > 20) QI.splice(0, QI.length - 20);
  }
  burst(kind, x, y, o = {}) { this.fx.push({ kind, x, y, t0: this.t, seed: Math.random() * 1000, s: 1, ...o }); }
  addShake(a, d = 0.2) { this.shake.push({ a, d, r0: this.real, seed: Math.random() * 100 }); }
  hitStop(d) { this.stop = Math.max(this.stop, this.real + d); }
  say(text, x, y, o = {}) { this.texts.push({ text, x, y, r0: this.real, ...o }); }

  // ---- input → moves ----------------------------------------------------------------------------------------
  think(f, dt) {
    const p = f.pad, o = this.opp(f), t = this.t;
    const state = f.state;
    if (state === 'free') {
      if (f.grounded && Math.abs(o.x - f.x) > 8) f.a.dir = o.x > f.x ? 1 : -1;
      if (!f.grounded) { f.state = 'air'; return; }
      const dist = Math.abs(o.x - f.x);
      if (p.pressed('power') && f.level < 2) {
        if (f.qi >= 100) return this.powerup(f);
        this.say('气不足', f.x, f.y - f.h - 40, { side: f.side, small: true });
      }
      if (p.pressed('beam')) {
        if (f.level >= 1 && f.qi >= f.mv.beam.cost) return this.startBeam(f);
        this.say(f.level < 1 ? '需先变身' : '气不足', f.x, f.y - f.h - 40, { side: f.side, small: true });
      }
      if (p.held.down && p.pressed('heavy')) return this.attack(f, f.side === 'M' ? 'spin' : 'shuriken');
      if (p.pressed('qi')) {
        const special = this.special(f);
        if (dist < (f.side === 'M' ? 300 : special === 'grab' ? 560 : 420) && f.qi >= f.mv[special].cost) return this.attack(f, special);
        if (f.qi >= f.mv.qi.cost) return this.attack(f, 'qi');
        this.say('气不足', f.x, f.y - f.h - 40, { side: f.side, small: true });
      }
      if (p.pressed('heavy')) return this.attack(f, 'heavy');
      if (p.pressed('light')) { f.chain = 1; return this.attack(f, 'light1'); }
      if (p.pressed('up')) return this.jump(f);
      if (p.held.down) { f.state = 'guard'; f.guardT = t; f.a.vx = 0; this.act(f, 'guard'); return; }
      if (p.held.charge) { f.state = 'charge'; f.a.vx = 0; this.act(f, 'charge'); this.chargeSnd(f, true); return; }
      // walking; double tap forward = run
      for (const k of ['left', 'right']) if (p.pressed(k, 0.05, false) && p.buf[k] >= 0) {
        if (p.buf[k] - f.tapT[k] < 0.28 && (k === 'right') === (f.dir > 0)) f.dash = true;
        f.tapT[k] = p.buf[k]; p.buf[k] = -1;
      }
      const ix = (p.held.right ? 1 : 0) - (p.held.left ? 1 : 0);
      if (!ix) f.dash = false;
      const fwd = ix * f.dir > 0, sp = f.sp() * (fwd ? (f.dash ? RUN : WALK) : BACKW);
      const want = ix * sp;
      f.a.vx += (want - f.a.vx) * Math.min(1, dt * 14);
      if (!ix && Math.abs(f.a.vx) < 20) f.a.vx = 0;
      const moving = Math.abs(f.a.vx) > 25;
      if (moving && f.a.act !== 'run') f.a.start(t, 'run');
      if (!moving && f.a.act !== 'stance') f.a.start(t, 'stance');
      return;
    }
    if (state === 'air') {
      if (!f.airUsed && (p.pressed('light') || p.pressed('heavy'))) {
        f.airUsed = true; f.state = 'move'; this.act(f, 'air');
        f.a.vx = f.dir * 620 * f.sp(); f.a.vy = Math.min(f.a.vy, -700);
        this.sound('whoosh_heavy', f.x);
      } else if (!f.airUsed && p.pressed('qi') && f.qi >= f.mv.qi.cost) {
        f.airUsed = true; this.attack(f, 'qi', { ex: { air: true } }); f.a.vy = Math.max(f.a.vy, 250);
      }
      return;
    }
    if (state === 'guard') {
      if (Math.abs(o.x - f.x) > 8) f.a.dir = o.x > f.x ? 1 : -1;
      if (!p.held.down) return this.free(f);
      if (p.pressed('heavy')) return this.attack(f, f.side === 'M' ? 'spin' : 'shuriken');
      return;
    }
    if (state === 'held') {                                // 锁喉: mash to wriggle free, or 变身 to burst out of the grip
      for (const b of ['light', 'heavy', 'qi', 'up', 'left', 'right', 'beam', 'charge']) if (p.pressed(b)) f.mash++;
      const c = this.choke;
      if (c && p.pressed('power')) {
        if (f.qi >= (f.level < 2 ? 100 : 50)) return this.heldPower(f);
        this.say('气不足', f.x, f.y - f.h - 40, { side: f.side, small: true });
      }
      if (c && f.mash >= CHOKE.mash && t > c.t0 + 0.45) this.releaseChoke('mash');
      return;
    }
    if (state === 'charge') {
      f.qi = Math.min(100, f.qi + dt * QI_GAIN.charge * (1 + 0.2 * f.level));
      f.a.u = f.qi / 100;
      if (!p.held.charge) { this.chargeSnd(f, false); return this.free(f); }
      return;
    }
    if (state === 'beam') {
      if (!this.lock) f.qi = Math.max(0, f.qi - dt * f.mv.beam.drain);
      const minT = t - f.beam.t0 > 0.6;
      if ((minT && !p.held.beam) || f.qi <= 0) return this.endBeam(f);
      return;
    }
    if (state === 'move') {
      // chains: light → light → light3 (cancel after the contact)
      const m = f.move;
      if (f.name === 'light1' || f.name === 'light2') {
        if (t > f.a.cur[3].at + 0.04 && p.peek('light', 0.3)) {
          p.pressed('light');
          f.chain++; return this.attack(f, f.name === 'light1' ? 'light2' : 'light3');
        }
      }
      // cancel a connected light/heavy into the qi special
      if (f.hitLanded && (f.name.startsWith('light') || f.name === 'heavy') && t > (f.a.cur[3].at ?? 0) + 0.05 && p.peek('qi', 0.2)) {
        const special = this.special(f);
        if (f.qi >= f.mv[special].cost) { p.pressed('qi'); return this.attack(f, special); }
      }
      return void m;
    }
  }

  special(f) { return f.side === 'M' ? 'palm' : f.level >= 2 ? 'grab' : 'clone'; }
  jump(f) {
    const p = f.pad, ix = (p.held.right ? 1 : 0) - (p.held.left ? 1 : 0);
    f.state = 'air'; f.airUsed = false;
    f.a.vy = JUMP * (0.92 + 0.08 * FORM_SPEED[f.sheet]); f.a.air = 0.5;
    f.a.vx = ix * f.sp() * (f.dash ? 560 : 380);
    this.act(f, 'jump');
    this.sound('jump', f.x);
  }
  attack(f, name, over = {}) {
    const d = this.act(f, name, over);
    f.state = 'move'; f.hitLanded = false;
    if (!d.air) f.a.vx = 0;
    if (d.lunge) f.a.vx = f.dir * d.lunge * f.sp();
    if (d.hop) { f.a.vx = f.dir * d.hop[0] * f.sp(); f.a.vy = d.hop[1]; f.a.air = 0.5; }
    if (d.cost) f.qi -= d.cost;
    this.sound(name === 'heavy' || name === 'light3' || name === 'clone' || name === 'grab' ? 'whoosh_heavy' : name === 'qi' || name === 'palm' ? 'qi_charge_short' : 'whoosh_light', f.x);
    return d;
  }
  powerup(f) {
    const lv = f.level + 1;
    this.act(f, 'power', { level: lv });
    f.state = 'powerup'; f.a.vx = 0; f.qi = 0; f.target = lv; f.inv = this.t + 1.7;
    f.a.cur[3].level = lv;
    this.sound(f.side === 'M' ? 'powerup_build_M' : 'powerup_build_R', f.x);
    this.say(lv === 1 ? '变身!' : f.side === 'R' ? '巨魔变身!!' : '终极变身!!', f.x, f.y - f.h - 80, { side: f.side, big: true, d: 1.4 });
  }
  // 变身 while held by the throat: the golden burst at `at`, tears loose at brk (the giant is blasted away then)
  heldPower(f) {
    const c = this.choke, t = this.t, lv = f.level < 2 ? f.level + 1 : f.level;
    this.act(f, 'heldpower', { ex: { held: true, grab: c.t0, gx: c.gx } });
    const ex = f.a.cur[3]; ex.brk = ex.at + 0.5; ex.level = lv;
    f.state = 'powerup'; f.target = lv; f.qi = f.level < 2 ? 0 : f.qi - 50; f.inv = t + 1.8;
    c.burst = true; c.breakAt = ex.brk;
    const R = this.opp(f); if (R.a.cur) Object.assign(R.a.cur[3], { strain: t, m1: ex.at });
    this.sound('powerup_build_M', f.x);
    this.say(f.level < 2 ? '变身挣脱!' : '爆气!', f.x, f.y - f.h - 60, { side: f.side, big: true, d: 1.4 });
  }
  startBeam(f) {
    this.act(f, 'beam');
    f.state = 'beam'; f.a.vx = 0; f.qi -= f.mv.beam.cost;
    f.beam = { t0: this.t, len: 0, tip: f.x, hitT: 0 };
    this.sound('beam_start', f.x);
    f.beamSnd = this.onSound('beam_loop', f.x, { loop: true });
  }
  endBeam(f) {
    f.beam = null; f.beamSnd?.stop?.(0.2); f.beamSnd = null;
    if (this.lock) this.unlock();
    if (f.state === 'beam') this.free(f);
  }
  chargeSnd(f, on) {
    if (on) f.chargeSnd = this.onSound('charge_loop', f.x, { loop: true });
    else { f.chargeSnd?.stop?.(0.15); f.chargeSnd = null; }
  }
  // leave whatever held thing he was doing (when hit)
  interrupt(f) {
    if (this.choke && f.side === 'R' && f.state === 'hold') this.releaseChoke('hit');
    if (f.state === 'charge') this.chargeSnd(f, false);
    if (f.beam) { f.beam = null; f.beamSnd?.stop?.(0.15); f.beamSnd = null; if (this.lock) this.unlock(); }
  }

  // ---- physics ----------------------------------------------------------------------------------------------
  physics(f, dt) {
    const a = f.a;
    const airborne = a.air > 0 || a.vy > 0;
    if (airborne) {
      const hang = f.state === 'move' && f.name === 'qi' && a.cur[3].air && this.t < a.t0 + 0.3;
      a.vy -= GRAV * dt * (hang ? 0.25 : 1);
      a.air += a.vy * dt;
      if (a.air <= 0) { a.air = 0; a.vy = 0; this.landed(f); }
    } else {
      // ground friction for pushed/skidding states
      if (f.state !== 'free' && !(f.state === 'move' && f.move?.lunge && this.t < a.t0 + (f.move.at ?? 0.1) + 0.05)) {
        const fr = (f.state === 'blasted' || a.act === 'tumble') ? 1300 : 2600;
        a.vx = Math.sign(a.vx) * Math.max(0, Math.abs(a.vx) - fr * dt);
      }
    }
    a.x += a.vx * dt;
    if (a.x < WALL.x0) { a.x = WALL.x0; if (f.state === 'blasted') { a.vx = -a.vx * 0.3; this.burst('dust', a.x, a.y - 60, { dir: 1 }); } else a.vx = Math.max(0, a.vx); }
    if (a.x > WALL.x1) { a.x = WALL.x1; if (f.state === 'blasted') { a.vx = -a.vx * 0.3; this.burst('dust', a.x, a.y - 60, { dir: -1 }); } else a.vx = Math.min(0, a.vx); }
    const ph0 = a.ph; a.step(dt);
    if (a.air <= 0 && Math.floor(a.ph / Math.PI) !== Math.floor(ph0 / Math.PI) && (a.act === 'run')) this.sound('step' + sheetAt(a.x), a.x, { vol: 0.55 });
    // crossing a torn edge: a little puff (the form changes)
    const s = sheetAt(a.x);
    if (f.lastSheet !== undefined && s !== f.lastSheet) { this.burst('dust', a.x, a.y - 20, { dir: Math.sign(a.vx) || 1, s: 0.6 }); if (this.real - (f.formSaid ?? -9) > 1.5) { f.formSaid = this.real; this.say(FORMS[f.side][s], a.x, a.y - f.h - 30, { side: f.side, small: true, form: true }); } }
    f.lastSheet = s;
  }
  landed(f) {
    const t = this.t;
    if (f.state === 'blasted') {
      this.act(f, 'tumble'); f.state = 'down'; f.a.vx *= 0.6;
      this.burst('land', f.x, f.y, { s: 1 }); this.addShake(10, 0.2); this.sound('fall', f.x);
      HITS.push([t, 'land', 0.8, '-']);
      return;
    }
    if (f.state === 'air' || (f.state === 'move' && (f.move?.air || f.move?.hop))) {
      this.act(f, 'land'); f.state = 'land'; f.a.vx *= 0.3;
      this.burst('land', f.x, f.y, { s: 0.4 }); this.sound('land', f.x);
      return;
    }
  }
  separate() {
    const { M, R } = this.F, dx = R.x - M.x, ad = Math.abs(dx), gap = 170 + 110 * R.giant;   // the giant is wider
    if (this.choke) return;
    if (M.air < 120 && R.air < 120 && ad < gap && M.state !== 'blasted' && R.state !== 'blasted' && !M.ko && !R.ko) {
      const push = (gap - ad) / 2, s = dx === 0 ? (M.dir > 0 ? 1 : -1) : Math.sign(dx);
      M.x -= s * push; R.x += s * push;
      for (const f of [M, R]) f.x = clamp(f.x, WALL.x0, WALL.x1);
    }
    if (ad > MAXSEP) {
      const ex = (ad - MAXSEP) / 2, s = Math.sign(dx);
      M.x += s * ex; R.x -= s * ex;
    }
  }

  // ---- contacts ---------------------------------------------------------------------------------------------
  contacts(f) {
    if (f.state !== 'move' || !f.move) return;
    const m = f.move, t = this.t, ex = f.a.cur[3];
    const times = ex.hits ?? (ex.at !== undefined ? [ex.at] : []);
    times.forEach((ta, k) => {
      if (f.done.has(k)) return;
      if (m.air) {                                         // air attacks stay live from `at` until landing
        if (t < ta) return;
        if (this.inReach(f, this.opp(f), m)) { f.done.add(k); this.strike(f, m, k); }
        return;
      }
      if (t < ta) return;
      f.done.add(k);
      if (f.name === 'qi') return this.fireBall(f);
      if (f.name === 'shuriken') return this.throwStar(f);
      if (f.name === 'clone') return this.cloneDash(f);
      if (f.name === 'grab') return this.tryGrab(f);
      if (m.dmg && this.inReach(f, this.opp(f), m)) this.strike(f, m, k);
      else if (m.dmg) this.sound('whoosh_light', f.x, { vol: 0.5 });
    });
  }
  inReach(f, o, m) {
    const scale = (0.85 + 0.15 * (FORM_H[f.sheet] / 372) + 0.08 * f.level) * (1 + 0.45 * f.giant);
    const dx = (o.x - f.x) * f.dir, r0 = m.reach[0] * scale, r1 = m.reach[1] * scale + 50;   // + his half width
    if (dx < r0 - 50 || dx > r1) return false;
    const top = f.y + m.y[0] * scale, bot = f.y + m.y[1];
    return o.y - o.h < bot && o.y > top;
  }
  vulnerable(o) { return !(this.t < o.inv || o.state === 'blasted' || o.state === 'powerup' || o.state === 'held' || o.ko || o.state === 'intro' || o.state === 'down'); }   // no hitting him while he is down
  // blows hurt less at the start of a round
  ramp() { return RAMP.k0 + (1 - RAMP.k0) * ssr(RAMP.t0, RAMP.t1, this.fightT ?? 0); }
  // a blow lands on (or is blocked by) the other one
  strike(f, m, k = 0) {
    const o = this.opp(f), t = this.t;
    if (!this.vulnerable(o)) return;
    const cx = (f.x + o.x) / 2, cy = Math.min(f.y, o.y) - 0.55 * Math.min(f.h, o.h), dir = Math.sign(o.x - f.x) || f.dir;
    // clash: the other one's blow lands at the same moment
    if (o.state === 'move' && o.move?.dmg && !o.move.air) {
      const oa = o.a.cur[3].at;
      if (oa !== undefined && Math.abs(oa - t) < 0.07 && this.inReach(o, f, o.move)) {
        o.done.add(0);
        for (const g of [f, o]) { this.act(g, 'clash'); g.state = 'stun'; g.a.vx = -(Math.sign(this.opp(g).x - g.x) || 1) * 380; }
        this.burst('clang', cx, cy, { s: 1, dir }); this.hitStop(0.11); this.addShake(14, 0.2);
        this.flashes.push({ r0: this.real, k: 0.25, color: '#fff', d: 0.12 });
        HITS.push([t, 'clang', 1, '-']); this.sound('clash', cx);
        f.qi = Math.min(100, f.qi + 6); o.qi = Math.min(100, o.qi + 6);
        return;
      }
    }
    const facing = Math.sign(f.x - o.x) === o.dir;
    if ((o.state === 'guard') && facing) {
      if (t - o.guardT < 0.16) {                           // parry: the attacker staggers
        this.act(o, 'parry'); o.state = 'stun';
        this.act(f, 'hurt', { dur: 0.5 }); f.state = 'stun'; f.a.vx = -dir * 220;
        this.burst('parry', cx, cy, { dir: -dir }); this.hitStop(0.12); this.sound('parry', cx);
        this.say('弹反!', o.x, o.y - o.h - 50, { side: o.side });
        o.qi = Math.min(100, o.qi + 12);
        HITS.push([t, 'clang', 0.8, o.side]);
        return;
      }
      o.a.start(t, o.mv.guard.act, Infinity, { ...(o.mv.guard.ex ?? {}), at: 0, hit: true });
      o.a.vx = dir * (m.push ?? 100) * 0.7;
      this.burst('clang', cx, cy, { s: 0.6, dir }); this.hitStop(0.05); this.sound(f.side === 'M' ? 'block' : 'clang', cx);
      o.qi = Math.min(100, o.qi + 3);
      HITS.push([t, 'clang', 0.6, o.side]);
      return;
    }
    f.hitLanded = true;
    this.damage(f, o, m.dmg, m, cx, cy, dir);
  }
  // damage + reaction. m: { react, push, lift }
  damage(f, o, base, m, cx, cy, dir, kind) {
    const t = this.t;
    if (t - o.comboT > 1.0) o.combo = 0;
    o.combo++; o.comboT = t;
    const scale = Math.max(0.5, 1 - 0.1 * (o.combo - 1)) * (o.state === 'charge' ? 1.2 : 1);
    const raw = base * this.dk(f) * scale, dmg = Math.max(1, Math.round(raw * this.ramp()));
    o.hp = Math.max(0, o.hp - dmg);
    const qk = 1 / (1 + COMBO.qiFall * (o.combo - 1));    // the 2nd, 3rd … blow of a combo gives less
    f.qi = Math.min(100, f.qi + raw * QI_GAIN.hit * qk); o.qi = Math.min(100, o.qi + raw * QI_GAIN.hurt * qk);   // qi from the unramped blow
    o.flash = this.real; o.lastHitBy = f.side;
    this.interrupt(o);
    this.lowHp(o);
    let react = m.react ?? 'hurt';
    if (o.hp <= 0) react = 'blasted';
    if (!o.grounded && react !== 'blasted') react = 'blasted';
    if (react !== 'blasted' && o.combo >= COMBO.max) { react = 'blasted'; m = { ...m, push: COMBO.push, lift: COMBO.lift }; }
    const big = react === 'blasted';
    const k = kind ?? (big ? 'big' : 'hit');
    this.burst(k, cx, cy, { dir, s: big ? 1 : 0.6, side: f.side });
    this.hitStop(big ? 0.13 : 0.06); this.addShake(big ? 18 : 7, big ? 0.26 : 0.13);
    this.sound(kind === 'qi' ? 'qi_hit' : big ? 'hit_big' : 'hit_light', cx);
    HITS.push([t, kind === 'qi' ? 'qi' : big ? 'big' : 'hit', big ? 1 : 0.6, f.side]);
    if (o.combo >= 2) this.say(`${o.combo} 连击`, f.x, f.y - f.h - 60, { side: f.side, combo: true, d: 0.8 });
    const heavy = 1 - 0.35 * o.giant;                      // the giant is hard to shift
    if (react === 'blasted') {
      this.act(o, 'blasted'); o.state = 'blasted';
      o.a.vx = dir * (m.push ?? 600) * (o.hp <= 0 ? 1.4 : 1) * heavy; o.a.vy = Math.max(o.a.vy, (m.lift ?? 420) * heavy); o.a.air = Math.max(o.a.air, 1);
      if (o.hp <= 0) this.koHit(f, o);
    } else {
      this.act(o, react); o.state = 'stun';
      o.a.vx = dir * (m.push ?? 80);
      o.a.dir = -dir;
    }
  }
  koHit(f, o) {
    o.ko = true; this.phase = 'ko'; this.phaseT = this.real; this.winner = f.side;
    this.slow = { k: 0.3, until: this.real + 1.1 };
    this.flashes.push({ r0: this.real, k: 0.5, color: '#fff', d: 0.25 });
    this.sound('ko', o.x);
    for (const g of [f, o]) this.interrupt(g);
  }

  // ---- qi balls, shuriken, clone dash -----------------------------------------------------------------------
  fireBall(f) {
    const [hx, hy] = f.palms(), b = f.mv.qi.ball;
    this.balls.push({ x: hx, y: hy, vx: f.dir * b.speed, r: b.r * (1 + 0.3 * f.level) * (0.8 + 0.2 * FORM_H[f.sheet] / 372), side: f.side, level: f.level,
      dmg: b.dmg, def: b, t0: this.t, x0: hx, seed: Math.random() * 1000, reflected: false, vy: this.aimDown(f, hx, hy, b.speed) });
    QI.push([this.t, this.t + 0.3, f.side, 0.8, 'hit']);
    this.sound('qi_fire', hx);
  }
  // the giant fires from high up: aim down at the other one's chest (level with it once there)
  aimDown(f, hx, hy, speed) {
    if (f.giant < 0.3) return 0;
    const o = this.opp(f), ty = o.y - o.h * 0.55, dx = Math.max(200, Math.abs(o.x - hx));
    return Math.max(0, (ty - hy) / (dx / speed));
  }
  throwStar(f) {
    const [hx, hy] = f.palms(), s = f.mv.shuriken.star;
    this.stars.push({ x: hx, y: hy, vx: f.dir * s.speed, side: f.side, def: s, t0: this.t, x0: hx, ang: 0, vy: this.aimDown(f, hx, hy, s.speed) });
    this.sound('shuriken', hx);
  }
  cloneDash(f) {
    const o = this.opp(f), m = f.move, x0 = f.x, x1 = clamp(f.x + f.dir * m.warp * f.sp(), WALL.x0, WALL.x1);
    const passed = (o.x - x0) * f.dir > -60 && (o.x - x1) * f.dir < 120 && Math.abs(o.y - f.y) < 260;
    f.x = x1;
    this.fx.push({ kind: 'clone', x0, x1, y: f.y, t0: this.t, dir: f.dir, form: f.sheet, life: 0.6, side: f.side });
    this.sound('clone', x1);
    if (passed && this.vulnerable(o)) {
      if (o.state === 'guard' && this.t - o.guardT < 0.16) { this.say('弹反!', o.x, o.y - o.h - 50, { side: o.side }); this.sound('parry', o.x); return; }
      f.hitLanded = true;
      this.damage(f, o, m.dmg, m, o.x, o.y - o.h * 0.55, Math.sign(o.x - x0) || f.dir);
    }
    f.a.dir = -f.a.dir;                                     // now behind him: turn round
  }
  projectiles(dt) {
    const { M, R } = this.F;
    for (const b of this.balls) {
      b.x += b.vx * dt;
      if (b.vy) { b.y += b.vy * dt; const gnd = gy(b.x) - b.r * 0.8; if (b.y > gnd) { b.y = gnd; b.vy = 0; } }
      const o = b.side === 'M' ? R : M, own = this.F[b.side];
      // ball vs ball
      for (const c of this.balls) if (c !== b && c.side !== b.side && !c.dead && !b.dead && Math.abs(c.x - b.x) < b.r + c.r && Math.abs(c.y - b.y) < 90) {
        b.dead = c.dead = true;
        const x = (b.x + c.x) / 2, y = (b.y + c.y) / 2;
        this.burst('qiclash', x, y, { s: 1 }); this.hitStop(0.1); this.addShake(20, 0.3); this.sound('qi_clash', x);
        this.flashes.push({ r0: this.real, k: 0.3, color: '#fff', d: 0.15 });
        HITS.push([this.t, 'qiclash', 1, '-']);
      }
      if (b.dead) continue;
      // ball vs fighter
      const hit = Math.abs(o.x - b.x) < b.r + 60 && b.y > o.y - o.h - b.r && b.y < o.y + b.r;
      if (hit && this.vulnerable(o)) {
        const facing = Math.sign(b.x - o.x) === o.dir || Math.abs(b.x - o.x) < 30;
        if (o.state === 'move' && o.move?.reflect && facing) {
          b.vx = -b.vx * 1.1; b.side = o.side; b.reflected = true; b.dmg *= 1.2; b.level = o.level;
          this.burst('reflect', b.x, b.y, { dir: o.dir }); this.sound('reflect', b.x); this.hitStop(0.06);
          this.say('反弹!', o.x, o.y - o.h - 50, { side: o.side });
          continue;
        }
        b.dead = true;
        if (o.state === 'guard' && facing) {
          const chip = Math.round(b.dmg * 0.15 * own.dk() * this.ramp());
          o.hp = Math.max(1, o.hp - chip); o.a.vx = Math.sign(b.vx) * 420;
          o.a.start(this.t, o.mv.guard.act, Infinity, { ...(o.mv.guard.ex ?? {}), at: 0, hit: true });
          this.burst('qi', b.x, b.y, { s: 0.6, side: b.side, dir: Math.sign(b.vx) }); this.sound('block', b.x); this.hitStop(0.06);
          HITS.push([this.t, 'qi', 0.6, o.side]);
          continue;
        }
        this.damage(own, o, b.dmg, b.def, b.x, b.y, Math.sign(b.vx), 'qi');
        continue;
      }
      // ball vs a beam
      for (const f of [M, R]) if (f.beam && f.side !== b.side) {
        const [hx] = f.palms(), lo = Math.min(hx, f.beam.tip), hi = Math.max(hx, f.beam.tip);
        if (b.x > lo && b.x < hi) { b.dead = true; this.burst('qi', b.x, b.y, { s: 0.5, side: f.side }); this.sound('qi_hit', b.x, { vol: 0.6 }); }
      }
      if (Math.abs(b.x - b.x0) > 2600 || b.x < WALL.x0 - 500 || b.x > WALL.x1 + 500) b.dead = true;
    }
    this.balls = this.balls.filter(b => !b.dead);
    for (const s of this.stars) {
      s.x += s.vx * dt; s.ang += dt * 30;
      if (s.vy) { s.y += s.vy * dt; if (s.y > gy(s.x) - 30) { s.y = gy(s.x) - 30; s.vy = 0; } }
      const o = s.side === 'M' ? R : M, own = this.F[s.side];
      for (const b of this.balls) if (b.side !== s.side && Math.abs(b.x - s.x) < b.r + 20 && Math.abs(b.y - s.y) < 60) { s.dead = true; }
      if (s.dead) continue;
      if (Math.abs(o.x - s.x) < 70 && s.y > o.y - o.h && s.y < o.y + 10 && this.vulnerable(o)) {
        s.dead = true;
        const facing = Math.sign(s.x - o.x) === o.dir;
        if ((o.state === 'guard' && facing) || (o.state === 'move' && o.move?.reflect && facing)) {
          this.burst('clang', s.x, s.y, { s: 0.5, dir: -o.dir }); this.sound('clang', s.x); continue;
        }
        this.damage(own, o, s.def.dmg, s.def, s.x, s.y, Math.sign(s.vx));
      }
      if (Math.abs(s.x - s.x0) > 2400) s.dead = true;
    }
    this.stars = this.stars.filter(s => !s.dead);
  }

  // ---- beams ------------------------------------------------------------------------------------------------
  beams(dt) {
    const { M, R } = this.F;
    for (const f of [M, R]) {
      if (!f.beam) continue;
      const o = this.opp(f), [hx] = f.palms(), b = f.beam;
      if (this.lock) { b.tip = this.lock.x; continue; }
      b.len = Math.min(2600, b.len + dt * 3400);
      b.tip = hx + f.dir * b.len;
      // two beams facing each other meet: the struggle
      if (o.beam && Math.sign(o.x - f.x) === f.dir && Math.sign(f.x - o.x) === o.dir) {
        const [ox] = o.palms();
        if ((b.tip - o.beam.tip) * f.dir >= 0 || (b.tip - ox) * f.dir >= 0) {
          const x = (hx + ox) / 2;
          this.lock = { x, v: 0, t0: this.t };
          b.tip = x; o.beam.tip = x;
          this.burst('qiclash', x, f.palms()[1], { s: 1 }); this.hitStop(0.12); this.addShake(22, 0.3);
          this.sound('qi_clash', x);
          for (const g of [f, o]) { g.beamSnd?.stop?.(0.2); g.beamSnd = null; }
          this.lockSnd = this.onSound('beam_clash_loop', x, { loop: true });
          HITS.push([this.t, 'qiclash', 1, '-']);
          this.say('气功对决! 连打!', x, f.y - 420, { big: true, d: 1.6 });
          continue;
        }
      }
      // the beam reaches him
      const reach = (o.x - hx) * f.dir;
      if (reach > 0 && reach < b.len && this.vulnerable(o) && Math.abs(o.y - f.y) < 300) {
        b.tip = o.x - f.dir * 40;
        const facing = Math.sign(f.x - o.x) === o.dir;
        const dps = f.mv.beam.dps * this.dk(f) * this.ramp();
        if (o.state === 'guard' && facing) {
          o.hp = Math.max(1, o.hp - dps * 0.2 * dt); o.a.vx = f.dir * 320;
          if (this.t - (b.lastFx ?? 0) > 0.12) { b.lastFx = this.t; this.burst('qi', b.tip, f.palms()[1], { s: 0.4, side: f.side }); }
        } else {
          b.hitT += dt;
          o.hp = Math.max(0, o.hp - dps * dt); o.lastHitBy = f.side; this.interrupt(o);
          if (this.t - (b.lastFx ?? 0) > 0.1) { b.lastFx = this.t; this.burst('qi', b.tip, f.palms()[1], { s: 0.6, side: f.side }); this.addShake(6, 0.1); }
          if (o.hp <= 0 || b.hitT > 0.9) {
            b.hitT = 0;
            this.damage(f, o, 40, { react: 'blasted', push: 900, lift: 520 }, b.tip, f.palms()[1], f.dir, 'qi');
          } else if (o.state !== 'stun' || o.a.done(this.t)) { this.act(o, 'hurt'); o.state = 'stun'; o.a.vx = f.dir * 260; }
        }
      }
    }
    // the struggle: mash to push the meeting point
    if (this.lock) {
      if (!M.beam || !R.beam) { this.unlock(); return; }
      const L = this.lock, s = f => 1 + 0.35 * f.level + 0.25 * FORM_DMG[f.sheet] + 0.11 * f.pad.mashRate() + (f.hp < 300 ? 0.15 : 0);
      const toR = Math.sign(R.x - M.x) || 1;               // + = towards the red one
      // a wandering push so even an even struggle breaks one way within a few seconds, growing the longer it lasts
      L.drift = Math.max(-1, Math.min(1, (L.drift ?? 0) + (Math.random() - 0.5) * dt * 6));
      const v = ((s(M) - s(R)) * 330 + L.drift * (90 + 60 * (this.t - L.t0))) * toR;
      L.v += (v - L.v) * Math.min(1, dt * 4);
      L.x += L.v * dt;
      LIVE.beamMeet = L.x; LIVE.beamPush = clamp(L.v * toR / 300, -1, 1);
      M.beam.tip = R.beam.tip = L.x;
      M.qi = Math.max(0, M.qi - dt * 3); R.qi = Math.max(0, R.qi - dt * 3);
      if (this.t - (L.fx ?? 0) > 0.16) { L.fx = this.t; this.addShake(5, 0.12); }
      for (const [loser, winner] of [[M, R], [R, M]]) {
        const [lx] = loser.palms();
        if (Math.abs(L.x - lx) < 70) {
          this.unlock();
          winner.beam && (winner.beam.len = 0);
          this.endBeam(loser);
          this.flashes.push({ r0: this.real, k: 0.6, color: '#fff', d: 0.3 });
          this.damage(winner, loser, 230, { react: 'blasted', push: 1100, lift: 640 }, lx, loser.y - loser.h * 0.55, Math.sign(loser.x - winner.x), 'qi');
          this.burst('qiclash', lx, loser.y - loser.h * 0.55, { s: 1.2 });
          this.sound('beam_win', lx);
          this.endBeam(winner);
          break;
        }
      }
    }
  }
  unlock() { this.lock = null; LIVE.beamPush = 0; this.lockSnd?.stop?.(0.3); this.lockSnd = null; }

  // ---- act endings ------------------------------------------------------------------------------------------
  advance(f) {
    const t = this.t, a = f.a;
    // power-up burst
    if (f.state === 'powerup' && !f.done.has('burst') && t >= a.cur[3].at) {
      f.done.add('burst'); f.level = f.target;
      const o = this.opp(f), w = f.mv.power.wave;
      this.flashes.push({ r0: this.real, k: 0.45, color: f.side === 'M' ? '#fff3c0' : '#ffd0c0', d: 0.2 });
      this.hitStop(0.15); this.addShake(26, 0.4);
      this.sound(f.side === 'M' ? 'powerup_burst_M' : 'powerup_burst_R', f.x);
      if (f.side === 'R' && f.level >= 2) this.sound('roar', f.x);   // the giant demon
      HITS.push([t, 'power', 1, f.side]);
      if (a.cur[3].held) { /* the grip is torn open at brk (chokeTick) */ }
      else if (Math.abs(o.x - f.x) < w.r && this.vulnerable(o)) {
        this.interrupt(o);
        this.damage(f, o, w.dmg, w, o.x, o.y - o.h * 0.5, Math.sign(o.x - f.x) || f.dir);
      }
    }
    if (!a.done(t)) return;
    switch (f.state) {
      case 'move':
        if (f.move?.air || f.move?.hop) { if (!f.grounded) { f.state = 'air'; f.airUsed = true; return; } }
        return this.free(f);
      case 'stun': case 'land': case 'powerup': return this.free(f);
      case 'down':
        if (a.act === 'tumble') {
          if (f.ko) { this.act(f, 'ko'); return; }
          return void this.act(f, 'down');
        }
        if (a.act === 'down' && !f.ko) { this.act(f, 'getup'); f.inv = t + 0.6; return; }
        if (a.act === 'getup') return this.free(f);
        return;
    }
  }
  powerCurve(f) {
    const a = f.a;
    if (f.state === 'powerup') {
      const at = a.cur[3].at, lv = f.target;
      a.power = (lv - 1) + ssr(at - 0.5, at, this.t);
      if (f.side === 'R' && lv >= 2) f.giant = ssr(at - 0.5, at, this.t);
    } else { a.power = f.level; f.giant = f.side === 'R' && f.level >= 2 ? 1 : 0; }
  }

  // ---- low life: the meter fills once a round (so 变身 is always on hand when it's needed) ----------------------
  lowHp(o) {
    if (o.lowBoost || o.hp <= 0 || o.hp >= LOW_HP || o.level >= 2 || this.phase !== 'fight') return;
    o.lowBoost = true; o.qi = 100;
    this.say('气满! 快变身!', o.x, o.y - o.h - 110, { side: o.side, d: 1.5 });
  }

  dk(f) { return f.dk() * (this.showcase && this.round === 1 && f.side === 'R' ? SHOW.soft : 1); }
  // ---- v3: the first round's showcase (see SHOW) ------------------------------------------------------------------
  direct() {
    const { M, R } = this.F, T = this.fightT, d = (this.show ??= {});
    if (!d.r1 && T >= SHOW.r1 && R.level === 0 && R.state === 'free') { d.r1 = true; R.qi = 100; }   // the CPU 变身s soon after
    if (!d.mFull && T >= SHOW.mFull && M.level === 0 && M.state !== 'powerup' && M.state !== 'held') {
      d.mFull = true;
      if (M.qi < 100) { M.qi = 100; this.say('气满! 快变身!', M.x, M.y - M.h - 110, { side: 'M', d: 1.5 }); }
    }
    if (!d.r2 && T >= SHOW.r2 && R.level === 1 && R.state === 'free') { d.r2 = true; R.qi = 100; }
    if (R.level >= 2 && R.state !== 'powerup') d.giantT ??= T;
    const wait = !d.grab && d.giantT !== undefined && T >= d.giantT + SHOW.grabAfter && !this.choke && !this.rescue;
    d.hush = wait && Math.abs(M.x - R.x) < SHOW.grabDist;   // the CPU starts nothing new in reach (ai.js): the grab comes as soon as he can be caught
    if (wait && ['free', 'guard', 'stun'].includes(R.state) && R.grounded && Math.abs(M.x - R.x) < SHOW.grabDist && this.vulnerable(M) && M.air < 120) {
      d.grab = true; R.a.dir = Math.sign(M.x - R.x) || R.a.dir; R.qi = Math.max(R.qi, 25); this.attack(R, 'grab');
    }
    // his first choke: the meter fills fast (so 变身挣脱 is offered); still held after a while → the whale
    const c = this.choke;
    if (c && !d.choke1) { d.choke1 = true; M.qi = Math.max(M.qi, 72); c.show = true; }
    if (c?.show && !c.burst && !M.whaleUsed && this.t > c.t0 + SHOW.whaleAfter) this.whalePending = true;
  }

  // ---- 锁喉: the giant's grab -----------------------------------------------------------------------------------
  tryGrab(f) {
    const o = this.opp(f), t = this.t, dx = (o.x - f.x) * f.dir;
    const ok = dx > -60 && dx < 330 + 220 * f.giant && o.air < 160 && this.vulnerable(o) && !this.rescue && !this.choke && this.phase === 'fight';
    if (!ok) { this.sound('whoosh_light', f.x, { vol: 0.6 }); return; }
    f.hitLanded = true; this.interrupt(o);
    const sq = [];
    this.act(f, 'choke'); f.state = 'hold'; f.a.vx = 0;
    Object.assign(f.a.cur[3], { at: t, squeeze: sq, peak: t + 2.05 });
    this.act(o, 'choked'); o.state = 'held'; o.mash = 0; o.a.vx = 0; o.a.vy = 0; o.combo = 0;
    Object.assign(o.a.cur[3], { at: t, squeeze: sq, grab: t, gx: o.x });
    this.choke = { t0: t, gx: o.x, next: t + CHOKE.squeezeAt, peak: t + 2.05 };
    const cx = o.x, cy = o.y - o.h * 0.8;
    this.burst('big', cx, cy, { dir: f.dir, s: 0.8, side: f.side }); this.hitStop(0.12); this.addShake(16, 0.25);
    this.sound('hit_big', cx); HITS.push([t, 'hit', 0.9, f.side]);
    this.say('锁喉!', o.x, o.y - o.h - 120, { side: f.side, big: true, d: 1.2 });
  }
  // while held: the monk hangs at the giant's arm's length (his throat where the hand is), squeezes hurt him
  chokeTick(dt) {
    const c = this.choke;
    if (!c) return;
    const { M, R } = this.F, t = this.t;
    const kk = R.k / 2.6 * FORM_H[R.sheet] / 362;           // the film's giant (2.6×, charcoal form) → this one
    if (!c.th || t - c.thT > 1 / 30) {                       // his throat height (form-dependent), refreshed on twos
      const P = M.a.pose(t, R);
      c.th = -throatOf(P)[1]; c.th3 = -throatOf({ ...P, sheet: 3 }, 3)[1]; c.thT = t;
    }
    const lift = Math.max(0, (390 + c.th3) * kk - c.th), u = ssr(c.t0, c.t0 + 0.35, t);
    M.a.dir = -R.dir;
    M.x = c.gx + (R.x + R.dir * CHOKE.dx * kk - c.gx) * ssr(c.t0, c.t0 + 0.25, t);
    M.a.air = lift * u; M.a.vx = 0; M.a.vy = 0; R.a.vx = 0;
    if (c.burst) { if (t >= c.breakAt) this.releaseChoke('burst'); return; }
    M.qi = Math.min(100, M.qi + dt * CHOKE.qi);
    if (!c.peakDone && t >= c.peak) { c.peakDone = true; this.addShake(14, 0.4); this.sound('roar', R.x); HITS.push([t, 'bolt', 1, '-']); }
    if (t >= c.next) {
      c.next += CHOKE.every;
      R.a.cur[3].squeeze.push(t);
      const dmg = Math.max(1, Math.round(CHOKE.dmg * FORM_DMG[R.sheet] * this.ramp()));
      M.hp = Math.max(0, M.hp - dmg); M.flash = this.real; M.lastHitBy = 'R';
      this.burst('hit', M.x, M.y - M.h * 0.85, { dir: R.dir, s: 0.5, side: 'R' }); this.hitStop(0.05); this.addShake(8, 0.15);
      this.sound('hit_light', M.x); HITS.push([t, 'hit', 0.5, 'R']);
      this.lowHp(M);
      if (M.hp <= 0) return this.releaseChoke('throw');
    }
    if (t > c.t0 + CHOKE.max) this.releaseChoke('throw');
  }
  releaseChoke(why) {
    const c = this.choke;
    if (!c) return;
    this.choke = null;
    const { M, R } = this.F, t = this.t, away = Math.sign(M.x - R.x) || -R.dir;
    const drop = () => {                                     // let go: he drops, hopping clear
      if (M.state !== 'held') return;
      this.act(M, 'jump'); M.state = 'air'; M.airUsed = true; M.a.vy = 150; M.a.vx = away * 380; M.inv = t + 0.35;
    };
    if (why === 'burst') {                                   // his 变身 tears the grip open: the giant is blasted away
      M.a.vy = -1500;
      R.inv = 0; R.state = R.state === 'hold' ? 'stun' : R.state;
      this.damage(M, R, 90, { react: 'blasted', push: 1200, lift: 720 }, R.x, R.y - R.h * 0.6, -away);
      this.burst('qiclash', M.x, M.y - M.h * 0.6, { s: 1 }); this.flashes.push({ r0: this.real, k: 0.5, color: '#fff3c0', d: 0.25 });
      this.say('挣脱!', M.x, M.y - M.h - 60, { side: 'M', big: true, d: 1.1 });
      return;
    }
    if (why === 'mash') {
      drop();
      if (R.state === 'hold') { this.act(R, 'hurt', { dur: 0.5 }); R.state = 'stun'; R.a.vx = -away * 240; }
      this.burst('clang', M.x, M.y - M.h * 0.8, { s: 0.7, dir: away }); this.sound('parry', M.x);
      this.say('挣脱!', M.x, M.y - M.h - 60, { side: 'M', d: 1 });
      return;
    }
    if (why === 'throw') {                                   // he's had enough: flung away
      if (M.state === 'held') M.state = 'stun';
      if (R.state === 'hold') this.free(R);
      this.damage(R, M, M.hp <= 0 ? 1 : CHOKE.throwDmg, { react: 'blasted', push: 950, lift: 560 }, M.x, M.y - M.h * 0.7, away);
      return;
    }
    drop();                                                  // 'hit' (the giant was struck), round over
  }

  // ---- the whale comes to the rescue (once a round, when the monk is low) --------------------------------------
  rescueTick() {
    const { M, R } = this.F, t = this.t;
    if (this.phase === 'fight' && !this.rescue && !M.whaleUsed && M.hp > 0 && M.hp <= WHALE_HP) this.whalePending = true;
    if (this.whalePending && !this.rescue && this.phase === 'fight') {
      const can = !R.ko && R.air < 30 && !['blasted', 'down', 'powerup', 'intro'].includes(R.state) && Math.abs(R.x - M.x) < 1500;
      if (can) this.startWhale();
    }
    const r = this.rescue;
    if (!r) return;
    if (!r.hitDone && t >= r.hit) {
      r.hitDone = true;
      const [sx, sy] = whaleSnout(t), aim = r.hole + r.dir * RESCUE_REACH;
      this.flashes.push({ r0: this.real, k: 0.4, color: '#fff', d: 0.2 }); this.hitStop(0.16); this.addShake(26, 0.4);
      this.sound('qi_clash', sx); this.sound('splash', sx); HITS.push([t, 'big', 1, 'M']);
      if (!R.ko && Math.abs(R.x - aim) < 330 + 120 * R.giant && R.air < 320) {
        R.inv = 0; if (R.state === 'powerup' || R.state === 'hold') R.state = 'stun';
        this.damage(M, R, 200, { react: 'blasted', push: 1150, lift: 900 }, sx, sy, r.dir, 'big');
      }
      M.qi = Math.min(100, M.qi + 60);
      this.say('气 +60', M.x, M.y - M.h - 70, { side: 'M', small: true, d: 1.2 });
    }
    if (t > r.t0 + RESCUE_LEN) this.rescue = null;
  }
  startWhale() {
    const { M, R } = this.F, t = this.t;
    this.whalePending = false; M.whaleUsed = true; this.texts = this.texts.filter(s => s.text !== '锁喉!');
    const dir = Math.sign(R.x - M.x) || -R.dir;
    const hole = clamp(R.x - dir * (RESCUE_REACH + 50 * R.giant), WALL.x0 + 120, WALL.x1 - 120);
    if (this.choke) this.releaseChoke('hit');
    this.interrupt(R);
    this.act(R, 'hurt', { dur: RESCUE_HIT + 0.08 }); R.state = 'stun'; R.a.vx = 0; R.a.dir = -dir;
    // the monk clears the splash
    if ((M.x - hole) * dir > -300 && (M.state === 'free' || M.state === 'guard' || M.state === 'charge')) {
      if (M.state === 'charge') this.chargeSnd(M, false);
      this.act(M, 'jump'); M.state = 'air'; M.airUsed = false; M.a.vy = 700; M.a.air = 0.5; M.a.vx = -dir * 520;
    }
    M.inv = t + RESCUE_HIT + 0.6;
    startRescue(t, hole, dir);
    this.rescue = { t0: t, hit: t + RESCUE_HIT, hole, dir, hitDone: false };
    this.say('救兵来了!', hole, gy(hole) - 640, { big: true, d: 1.7 });
    this.sound('whale_call', hole); this.addShake(12, 0.5);
  }

  // ---- rounds -----------------------------------------------------------------------------------------------
  timeUp() {
    if (this.phase !== 'fight') return;
    const { M, R } = this.F;
    this.phase = 'timeup'; this.phaseT = this.real;
    this.winner = M.hp === R.hp ? null : M.hp > R.hp ? 'M' : 'R';
    this.sound('timeout', (M.x + R.x) / 2);
    for (const f of [M, R]) { this.interrupt(f); }
  }
  endRound() {
    const { M, R } = this.F, el = this.real - this.phaseT;
    // the winner strikes his pose once he's free
    const w = this.winner ? this.F[this.winner] : null;
    if (w && !w.posed && (w.state === 'free' || w.state === 'guard' || w.state === 'charge' || w.state === 'beam') && el > 0.6) {
      this.interrupt(w); w.posed = true; this.act(w, 'win'); w.state = 'win'; w.a.vx = 0;
      if (this.phase === 'ko') this.sound('win_chime', w.x);
    }
    if (this.phase === 'timeup') for (const f of [M, R]) if (f.state === 'free' || f.state === 'charge' || f.state === 'guard') { f.a.vx = 0; if (f.a.act !== 'stance') this.free(f); }
    if (el > 4.2 && !this.roundOver) {
      this.roundOver = true;
      if (w) w.wins++;
      if (M.wins >= 2 || R.wins >= 2) { this.matchWinner = M.wins >= 2 ? 'M' : 'R'; this.phase = 'end'; this.phaseT = this.real; return; }
      this.round++;
      const mid = (M.x + R.x) / 2;
      M.posed = R.posed = false; this.roundOver = false;
      this.startRound(mid);
    }
  }
  // camera shake offset now
  shakeAt() {
    let x = 0, y = 0;
    for (const s of this.shake) {
      const u = this.real - s.r0, e = s.a * Math.exp(-u / s.d);
      x += e * Math.sin(u * 63 + s.seed); y += e * Math.cos(u * 57 + s.seed * 1.7);
    }
    return [x, y];
  }
}
export { B };
