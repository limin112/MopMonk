// Game-side stand-in for the film's world.js. The film modules (monk.js, foe-rig.js) read the fight from here:
// act lists, poses, positions and hits are LIVE — the game appends to them as the fight happens — while
// everything static about the world (ground, torn edges, sheets) comes from the film (film.js).
export * from './film.js';
import { T as FT, gy, sheetAt } from './film.js';

// beats the rigs look up: the film's timed beats are pushed out of reach so nothing fires on film time
export const T = { ...FT, power: undefined, beamTurn: -1e9, beam: [-1e9, -1e9], bolts: [], whale: [-1e9, -1e9] };

// [t0, t1, act, extras] per fighter, in game seconds; the current act has t1 = Infinity until it ends
export const ACTS_M = [], ACTS_R = [];
// [t, kind, strength, who] contacts, and [fire t, arrive t, 'M'|'R', size, outcome] qi balls (recent ones only)
export const HITS = [], QI = [];

// pose history (the rigs look back a few frames for trails and smears)
const HIST = { M: [], R: [] };
const DEF = { t: 0, x: 0, air: 0, v: 0, y: gy(0), P: { t: 0, act: 'stance', u: 0, t0: 0, t1: 1, dir: 1, v: 0, vf: 0, air: 0, vy: 0, mv: 0, run: 0, ph: 0, sheet: 0, opp: [400, 0], push: 0, power: 0 } };
export function record(who, s) {
  const h = HIST[who];
  h.push(s);
  while (h.length > 2 && h[1].t < s.t - 1.2) h.shift();
}
export function resetWorld() {
  HIST.M.length = 0; HIST.R.length = 0; ACTS_M.length = 0; ACTS_R.length = 0; HITS.length = 0; QI.length = 0;
}
function snap(who, t) {
  const h = HIST[who];
  if (!h.length) return DEF;
  for (let i = h.length - 1; i >= 0; i--) if (h[i].t <= t + 1e-6) return h[i];
  return h[0];
}
export const XM = t => snap('M', t).x, XR = t => snap('R', t).x;
export const AIRM = t => snap('M', t).air, AIRR = t => snap('R', t).air;
export const VM = t => snap('M', t).v, VR = t => snap('R', t).v;
export const YM = t => snap('M', t).y, YR = t => snap('R', t).y;
export const X = XM, VEL = VM;
export const poseM = t => ({ ...snap('M', t).P, t });
export const poseR = t => ({ ...snap('R', t).P, t });
export const pose = poseM;
export const DIRM = t => snap('M', t).P.dir, DIRR = t => snap('R', t).P.dir;

// power and the beam struggle, set by the game
export const LIVE = { powerM: 0, powerR: 0, beamMeet: 0, beamPush: 0, redK: 1 };
// v2: the red one's drawn scale (1 + 0.1·power, ×2 as the giant demon); the rigs divide world targets by it
export const redScale = () => LIVE.redK;
export const powerM = () => LIVE.powerM, powerR = () => LIVE.powerR;
export const beamMeet = () => LIVE.beamMeet, beamPush = () => LIVE.beamPush;
export const contactAt = t => [(XM(t) + XR(t)) / 2, (YM(t) + YR(t)) / 2 - 190];
export { sheetAt };
