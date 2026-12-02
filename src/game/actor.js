// One fighter as the film rigs see him: his act list (world.js ACTS_M / ACTS_R), his pose P each frame, and the
// pose history the rigs look back at. The game moves him (x, air, vx, vy, dir) and starts acts; this file turns
// that into exactly the P the film's rigs expect (see GAME.md "Pose contract").
import { ACTS_M, ACTS_R, record, LIVE } from '../world.js';
import { gy, sheetAt } from '../film.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const OPEN = 1e5;                                     // t1 of an act that lasts until the game ends it

export class Actor {
  constructor(who) {
    this.who = who; this.acts = who === 'M' ? ACTS_M : ACTS_R; this.stride = who === 'M' ? 230 : 250;
    this.x = 0; this.air = 0; this.vx = 0; this.vy = 0; this.dir = who === 'M' ? 1 : -1; this.ph = 0; this.power = 0;
    this.cur = null; this.u = null; this.extra = {};
  }
  get y() { return gy(this.x) - this.air; }
  get act() { return this.cur ? this.cur[2] : 'stance'; }
  get t0() { return this.cur ? this.cur[0] : 0; }
  // start an act at time t. dur = seconds (Infinity = open until the next act). ex: extras; ex.at (contact) and
  // ex.hits are given RELATIVE to the start and stored absolute, as the film's act lists have them.
  start(t, act, dur = Infinity, ex = {}) {
    if (this.cur && this.cur[1] > t) this.cur[1] = t;
    const e = { ...ex };
    if (ex.at !== undefined) e.at = t + ex.at;
    if (ex.hits) e.hits = ex.hits.map(h => t + h);
    this.cur = [t, Number.isFinite(dur) ? t + dur : t + OPEN, act, e];
    this.acts.push(this.cur);
    while (this.acts.length > 16) this.acts.shift();
    this.u = null;
    return this.cur;
  }
  done(t) { return !this.cur || t >= this.cur[1]; }
  // advance the walk phase (only on the ground)
  step(dt) { if (this.air < 8) this.ph += Math.abs(this.vx) / this.stride * Math.PI * 2 * dt; }
  pose(t, opp) {
    const [t0, t1, act, ex] = this.cur ?? [0, OPEN, 'stance', {}];
    const v = this.vx, P = {
      t, act, t0, t1, ...ex, u: this.u ?? clamp((t - t0) / (t1 - t0)), dir: this.dir, v, vf: v * this.dir, air: this.air, vy: this.vy,
      mv: clamp(Math.abs(v) / 140), run: clamp((Math.abs(v) - 380) / 260), ph: this.ph, sheet: sheetAt(this.x),
      push: (act === 'beam' || (act === 'powerup' && ex.beam)) ? (this.who === 'M' ? 1 : -1) * LIVE.beamPush : 0,
      power: this.power,
    };
    P.opp = opp ? [(opp.x - this.x) * this.dir, opp.y - this.y] : [400, 0];
    return P;
  }
  // the pose of this frame goes into the history the rigs read (and LIVE power)
  record(t, opp) {
    const P = this.pose(t, opp);
    record(this.who, { t, x: this.x, air: this.air, v: this.vx, y: this.y, P });
    if (this.who === 'M') LIVE.powerM = this.power; else LIVE.powerR = this.power;
    return P;
  }
}
