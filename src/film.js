// 红蓝对打 · 第三版 (变身 power-ups, on top of v2: qigong, back and forth): one timeline every file reads (owned by the lead).
// The fight surges left AND right across the six torn sheets. Left is younger, right is older: whoever is driven
// across a torn edge changes form there (the edge cuts him in two). Qi (气功) is the new weapon: charged balls,
// palm strikes, and a final beam struggle that shoves the monk back across a tear (younger) until he pushes through
// (older again) and wins.
//   M = the monk (blue side), always faces right.   R = the red shadow (red side), faces left (towards him).
import { clamp, noise1, hash } from '../kit/core.js';

export const W = 1920, H = 1080, DUR = 44, FPS = 30;
export const HOOK = 0, FILM = DUR;
const PRE = 1.5;

// ---- beats (seconds)
export const T = {
  clash0: 0.4,                                        // woodcut: they collide at once
  ballsMeet: 12.5,                                    // woodcut: two qi balls meet between them and explode
  // 变身 (power-ups): R1 the red one turns demon in the storm (struck by lightning), M1 the monk's golden body (金身)
  // after he is blasted back left, R2 the red one's giant demon form before the beams, M2 the monk's full golden body
  // (halo + thousand golden arms) in the middle of the beam struggle. `at` = the burst; the form changes there.
  power: { R1: 15.6, M1: 19.8, R2: 30.1, M2: 34.0 },
  bolts: [17.35, 21.5],                               // storm lightning (with the red one's air blast, and the monk's point-blank palm)
  whale: [24.0, 26.0],                                // the whale surfaces beside them in the sea of clouds (just company)
  beam: [30.8, 36.8], beamTurn: 34.6,                 // the beam struggle; driven left until 33.1, holds while he powers up, pushes through from 34.6
  leaves: 37.1, title: 39.5, end: 44,
};

// ---- tracks ----------------------------------------------------------------------------------------------------
function pchip(K) {
  const n = K.length, ts = K.map(k => k[0]), vs = K.map(k => k[1]), d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / Math.max(1e-6, ts[i + 1] - ts[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else { const w1 = 2 * (ts[i + 1] - ts[i]) + (ts[i] - ts[i - 1]), w2 = (ts[i + 1] - ts[i]) + 2 * (ts[i] - ts[i - 1]); m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  }
  return t => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0; while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

// the monk
const MXK = [
  [-PRE, 3950], [0, 4000], [0.35, 4140], [0.6, 4090], [0.75, 4110], [0.95, 4080], [1.15, 4150], [1.4, 4130], [2.1, 4120], [2.45, 4110], [2.75, 3640], [3.3, 2500], [3.9, 1600], [4.15, 1420], [4.4, 1340], [5.4, 1330], [6.4, 1330], [6.7, 1310], [6.8, 1320], [7.6, 2300], [8.4, 2960], [8.75, 3000], [9.05, 3060], [9.9, 3500], [10, 3560], [10.15, 3600], [10.4, 3580], [10.65, 3640], [10.9, 3620], [11.2, 3700], [11.5, 3640], [12.2, 3650], [12.5, 3640], [12.7, 3620], [13.3, 3880], [13.4, 3900], [14.5, 5000], [14.8, 5250], [16.3, 5250], [17.55, 5300], [17.8, 5000], [18.5, 4620], [18.8, 4590], [20.3, 4590], [20.7, 4660], [21.3, 4660], [21.5, 4790], [21.9, 5060], [23.35, 6650], [23.5, 6760], [23.6, 6800], [24, 6830], [24.3, 6950], [24.6, 7000], [25.6, 8250], [26.3, 8420], [26.8, 8460], [27, 8510], [27.1, 8530], [27.9, 9300], [28.2, 9550], [28.4, 9780], [29, 9850], [30.8, 9850], [32.2, 9400], [33.1, 9200], [34.6, 9200], [35.1, 9220], [35.6, 9420], [36.7, 9800], [36.9, 9820], [43.3, 9820],
];
const MAK = [
  [-PRE, 0], [2.45, 0], [2.9, 160], [3.4, 220], [4.1, 0], [6.9, 0], [7.6, 0], [13.2, 0], [13.3, 40], [13.4, 0], [17.55, 0], [17.9, 140], [18.5, 0], [43.3, 0],
];
// the red one
const RXK = [
  [-PRE, 4550], [0, 4500], [0.35, 4360], [0.6, 4400], [0.75, 4380], [0.95, 4330], [1.15, 4380], [1.4, 4560], [2.1, 4540], [2.5, 4530], [3, 4520], [3.8, 3500], [4.7, 2300], [5, 1950], [5.8, 1900], [6.75, 1900], [7, 2300], [7.9, 3150], [8.2, 3250], [8.5, 3260], [8.75, 3240], [9.05, 3260], [9.3, 3500], [9.5, 3650], [9.9, 3800], [10.15, 3830], [10.4, 3810], [10.65, 3870], [10.9, 3850], [11.2, 3920], [11.5, 4000], [12.2, 3990], [12.5, 4000], [12.7, 4050], [13.3, 4120], [14, 5000], [14.6, 5600], [16.1, 5600], [16.6, 5620], [17.3, 5600], [17.8, 5350], [18.5, 4950], [18.9, 4870], [19.75, 4870], [20.2, 4965], [20.4, 4960], [20.7, 4830], [20.95, 4960], [21.4, 4950], [21.55, 5000], [22.6, 6650], [22.8, 6900], [23.2, 7000], [23.6, 7010], [23.85, 7300], [24, 7290], [24.3, 7280], [24.6, 7500], [25.6, 8700], [26, 8720], [26.8, 8700], [27, 8720], [27.4, 9400], [28.2, 10300], [28.8, 10320], [30.8, 10300], [32.2, 10000], [33.1, 9850], [34.6, 9850], [35.1, 9860], [35.6, 10000], [36.7, 10420], [36.9, 10500], [37.5, 11000], [43.3, 11000],
];
const RAK = [
  [-PRE, 0], [1.4, 0], [1.5, 90], [1.65, 0], [6.75, 0], [7.2, 230], [7.9, 0], [13.3, 0], [13.6, 220], [14.6, 0], [16.1, 0], [16.6, 300], [17.1, 330], [17.3, 320], [17.8, 260], [18.5, 120], [18.9, 0], [20.4, 0], [21.5, 0], [21.9, 200], [22.8, 0], [27, 0], [27.4, 200], [28.2, 0], [36.7, 0], [37.1, 200], [37.7, 380], [43.3, 380],
];
const MDK = [[-PRE, 1], [44, 1]];
const RDK = [[-PRE, -1], [44, -1]];
const facing = K => t => { let d = K[0][1]; for (const [tk, dk] of K) if (t >= tk) d = dk; return d; };

// acts. New qi acts: charge (gathering qi between the palms, aura growing; u = how full), blast (both palms thrust,
// the ball leaves at `at`), palm (one-palm qi strike at close range, contact at `at`), beam (both palms pushing a
// beam; extra/derived `push`: -1 = being driven back … +1 = driving forward, see beamPush(t)), blasted (thrown a long
// way by qi, back first, tumbling at the end), slide (driven back on his feet, skidding), down/getup as before.
export const ACTS_M = [
  [-PRE, 0.35, 'run'], [0.35, 0.6, 'clash', { at: 0.4 }], [0.6, 0.85, 'strike', { at: 0.75 }], [0.85, 1.05, 'block', { at: 0.95 }],
  [1.05, 1.4, 'strike', { at: 1.15 }], [1.4, 2.35, 'stance'], [2.35, 2.5, 'block', { at: 2.45 }], [2.5, 4.1, 'blasted', { at: 2.45 }],
  [4.1, 4.45, 'tumble'], [4.45, 4.9, 'down'], [4.9, 5.55, 'getup'], [5.55, 6.4, 'charge'], [6.4, 6.8, 'blast', { at: 6.5 }], [6.8, 8.4, 'run'],
  [8.4, 8.85, 'block', { at: 8.75 }], [8.85, 9.2, 'palm', { at: 9.05 }], [9.2, 9.95, 'run'],
  [9.95, 10.25, 'strike', { at: 10.15 }], [10.25, 10.5, 'block', { at: 10.4 }], [10.5, 10.75, 'strike', { at: 10.65 }], [10.75, 11, 'block', { at: 10.9 }],
  [11, 11.5, 'clash', { at: 11.2 }], [11.5, 12.15, 'charge'], [12.15, 12.7, 'blast', { at: 12.3 }], [12.7, 13.2, 'run'], [13.2, 13.5, 'thrust', { at: 13.3 }],
  [13.5, 14.8, 'run'], [14.8, 16.3, 'brace'], [16.3, 17.45, 'stance', { look: 'up' }], [17.45, 17.6, 'block', { at: 17.55 }], [17.6, 18.5, 'blasted', { at: 17.55 }], [18.5, 18.8, 'slide'],
  [18.8, 20.3, 'powerup', { at: 19.8, level: 1 }], [20.3, 20.8, 'parry', { at: 20.7 }], [20.8, 21.35, 'charge'], [21.35, 21.7, 'palm', { at: 21.5 }], [21.7, 23.45, 'run'],
  [23.45, 23.75, 'palm', { at: 23.6 }], [23.75, 24.15, 'block', { at: 24 }], [24.15, 24.45, 'strike', { at: 24.3 }], [24.45, 25.6, 'run'],
  [25.6, 26.4, 'stance'], [26.4, 26.85, 'spin', { hits: [26.5, 26.62, 26.74] }], [26.85, 27.1, 'thrust', { at: 27 }], [27.1, 28.5, 'run'],
  [28.5, 29.3, 'stance'], [29.3, 30.8, 'charge'], [30.8, 33.1, 'beam'], [33.1, 34.6, 'powerup', { at: 34.0, level: 2, beam: true }], [34.6, 36.8, 'beam'], [36.8, 37.3, 'stance'], [37.3, 44.5, 'sweep'],
];
export const ACTS_R = [
  [-PRE, 0.35, 'run'], [0.35, 0.6, 'clash', { at: 0.4 }], [0.6, 0.85, 'block', { at: 0.75 }], [0.85, 1.05, 'slash', { at: 0.95 }],
  [1.05, 1.4, 'hurt', { at: 1.15 }], [1.4, 1.7, 'flip'], [1.7, 2.1, 'charge'], [2.1, 2.5, 'blast', { at: 2.2 }], [2.5, 3, 'stance', { taunt: true }],
  [3, 5, 'run'], [5, 6.7, 'stance', { taunt: true }], [6.7, 7.9, 'blasted', { at: 6.75 }], [7.9, 8.2, 'tumble'], [8.2, 8.5, 'getup'],
  [8.5, 8.9, 'slash', { at: 8.75, dash: true }], [8.9, 9.5, 'slide', { at: 9.05 }], [9.5, 9.95, 'stance'],
  [9.95, 10.25, 'block', { at: 10.15 }], [10.25, 10.5, 'slash', { at: 10.4 }], [10.5, 10.75, 'block', { at: 10.65 }], [10.75, 11, 'slash', { at: 10.9 }],
  [11, 11.5, 'clash', { at: 11.2 }], [11.5, 12.15, 'charge'], [12.15, 12.7, 'blast', { at: 12.3 }], [12.7, 13.2, 'stance'], [13.2, 14.6, 'blasted', { at: 13.3 }],
  [14.6, 16.1, 'powerup', { at: 15.6, level: 1 }], [16.1, 16.6, 'takeoff'], [16.6, 17, 'charge', { air: true }], [17, 17.5, 'blast', { at: 17.3, air: true }], [17.5, 18.9, 'dive'],
  [18.9, 19.75, 'stance', { look: 'up' }], [19.75, 20.4, 'slide', { at: 19.8 }], [20.4, 20.7, 'slash', { at: 20.7, dash: true }], [20.7, 21.4, 'hurt', { at: 20.7 }], [21.4, 22.8, 'blasted', { at: 21.5 }], [22.8, 23.2, 'tumble'],
  [23.2, 23.45, 'getup'], [23.45, 23.85, 'slide', { at: 23.6 }], [23.85, 24.15, 'slash', { at: 24 }], [24.15, 24.5, 'hurt', { at: 24.3 }],
  [24.5, 25.6, 'run'], [25.6, 26.25, 'charge'], [26.25, 26.85, 'blast', { at: 26.35, n: 3 }], [26.85, 27, 'stance'], [27, 28.2, 'blasted', { at: 27 }],
  [28.2, 28.5, 'tumble'], [28.5, 28.8, 'getup'], [28.8, 30.8, 'powerup', { at: 30.1, level: 2, big: true }], [30.8, 36.8, 'beam'], [36.8, 44.5, 'blown', { at: 36.8 }],
];

// qi balls: [fire time, arrive time, from 'M'|'R', size 0..1, outcome] — outcome: 'hit' (bursts on the other),
// 'block' (bursts on his guard and blasts him away), 'meet' (meets the other ball half way and explodes),
// 'deflect' (batted away into the sky by the spin)
export const QI = [
  [2.2, 2.45, 'R', 0.8, 'block'], [6.5, 6.75, 'M', 0.9, 'hit'], [9, 9.05, 'M', 0.4, 'hit'],
  [12.3, 12.5, 'M', 0.8, 'meet'], [12.3, 12.5, 'R', 0.8, 'meet'], [17.3, 17.55, 'R', 0.9, 'block'], [21.45, 21.5, 'M', 0.6, 'hit'],
  [23.55, 23.6, 'M', 0.4, 'hit'], [26.35, 26.5, 'R', 0.45, 'deflect'], [26.45, 26.62, 'R', 0.45, 'deflect'], [26.55, 26.74, 'R', 0.45, 'deflect'],
];
// power level (0 normal, 1 first form, 2 full form), continuous: it builds through the powerup act and snaps up at `at`
const ssr = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
export const powerM = t => ssr(T.power.M1 - 0.5, T.power.M1, t) + ssr(T.power.M2 - 0.5, T.power.M2, t);
export const powerR = t => ssr(T.power.R1 - 0.5, T.power.R1, t) + ssr(T.power.R2 - 0.5, T.power.R2, t);
// the beam struggle: where the two beams meet (world x), and who is winning
const BK = pchip([[30.8, 9950], [31.1, 9930], [32.2, 9560], [33.1, 9370], [34.6, 9370], [35.1, 9400], [35.6, 9620], [36.7, 10300], [36.8, 10440]]);
export const beamMeet = t => BK(clamp(t, T.beam[0], T.beam[1]));
// -1 = the monk is being driven back … +1 = he drives forward (smoothed)
export function beamPush(t) {
  if (t < T.beam[0] || t > T.beam[1]) return 0;
  const v = (beamMeet(t + 0.05) - beamMeet(t - 0.05)) / 0.1;
  return clamp(v / 400, -1, 1);
}

export const HITS = [
  [0.4, 'clang', 1, '-'], [0.75, 'clang', 0.6, 'M'], [0.95, 'clang', 0.6, 'R'], [1.15, 'hit', 0.6, 'M'], [1.65, 'land', 0.4, '-'],
  [2.45, 'qi', 0.9, 'R'], [4.1, 'land', 0.8, '-'], [6.75, 'qi', 1, 'M'], [7.9, 'land', 0.7, '-'], [8.75, 'clang', 0.6, 'R'], [9.05, 'qi', 0.5, 'M'],
  [10.15, 'clang', 0.6, 'M'], [10.4, 'clang', 0.6, 'R'], [10.65, 'clang', 0.6, 'M'], [10.9, 'clang', 0.6, 'R'], [11.2, 'clang', 1, '-'],
  [12.5, 'qiclash', 1, '-'], [13.3, 'big', 0.9, 'M'], [14.6, 'land', 0.5, '-'], [17.35, 'bolt', 1, '-'], [17.55, 'qi', 1, 'R'], [18.5, 'land', 0.6, '-'],
  [20.7, 'clang', 1, 'M'], [21.5, 'bolt', 1, '-'], [21.5, 'qi', 0.9, 'M'], [22.8, 'land', 0.6, '-'], [23.6, 'qi', 0.5, 'M'], [24, 'clang', 0.6, 'R'],
  [24.3, 'hit', 0.6, 'M'], [26.5, 'clang', 0.4, 'M'], [26.62, 'clang', 0.4, 'M'], [26.74, 'clang', 0.4, 'M'], [27, 'big', 1, 'M'], [28.2, 'land', 0.7, '-'],
  [30.8, 'qiclash', 1, '-'], [34.6, 'qiclash', 0.6, '-'], [36.8, 'qiclash', 1, 'M'],
  [15.6, 'power', 1, 'R'], [15.6, 'bolt', 1, '-'], [19.8, 'power', 1, 'M'], [30.1, 'power', 1, 'R'], [34.0, 'power', 1, 'M'],
];

// ---- ground: level with gentle rolls (no cliff in this version: the fight has to be able to go back left)
export const CLIFF = 1e9, DROP = 0;
const ROLL = [[0, 0], [2400, -30], [3600, 0], [5200, -50], [6600, -30], [8000, 0], [9400, 0]];
const roll = pchip(ROLL);
export const gy = x => 700 + roll(x);
export const gyr = (x, amp = 6, seed = 0) => gy(x) + amp * (noise1(x * 0.013 + seed) - 0.5) * 2;
export const slopeAt = x => -Math.atan((gy(x + 4) - gy(x - 4)) / 8);

// ---- the tracks, sampled at 600 Hz (x, air, speed, walk phase)
const DT = 1 / 600, NS = Math.ceil((DUR + 1 + PRE) / DT) + 2;
function bakeTrack(XK, AK, stride) {
  const fx = pchip(XK), fa = pchip(AK), XS = new Float64Array(NS), AS = new Float64Array(NS), VS = new Float64Array(NS), PS = new Float64Array(NS);
  let ph = 0;
  for (let k = 0; k < NS; k++) {
    const t = k * DT - PRE, x = fx(t), v = (fx(t + DT) - fx(t - DT)) / (2 * DT), a = Math.max(0, fa(t));
    XS[k] = x; AS[k] = a; VS[k] = v; PS[k] = ph;
    if (a < 8) ph += Math.abs(v) / stride * Math.PI * 2 * DT;
  }
  return { XS, AS, VS, PS };
}
const sample = (A, t) => { const f = clamp((t + PRE) / DT, 0, NS - 1.001), k = Math.floor(f), u = f - k; return A[k] * (1 - u) + A[k + 1] * u; };
const TM = bakeTrack(MXK, MAK, 230), TR = bakeTrack(RXK, RAK, 250);
export const XM = t => sample(TM.XS, t), XR = t => sample(TR.XS, t);
export const AIRM = t => sample(TM.AS, t), AIRR = t => sample(TR.AS, t);
export const VM = t => sample(TM.VS, t), VR = t => sample(TR.VS, t);
export const DIRM = facing(MDK), DIRR = facing(RDK);
export const YM = t => gy(XM(t)) - AIRM(t), YR = t => gy(XR(t)) - AIRR(t);   // world y of the feet
export const X = XM;                                 // v2 name: the monk's x
export const VEL = VM;
export function invX(x, track = XM) { let a = -PRE, b = DUR; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; (track(m) < x ? (a = m) : (b = m)); } return b; }

// the torn edges stand still in the world; B[j] is where sheet j+1 begins
export const B = [2300, 3500, 5000, 6650, 9400];
export const SEAMS = [];   // the torn edges are crossed many times in this version: see B
export const SLOPE = [0, 0, 0, 0, 0, 0];
export const seamX = (j, t) => B[j];
export const sheetAt = x => { let i = 0; while (i < B.length && x >= B[i]) i++; return i; };
export const sheetAtT = (x, t) => sheetAt(x);
export function tear(j, y, t) {
  return seamX(j, t) + 16 * (noise1(y * 0.018 + j * 31.7) - 0.5) * 2 + 6 * (noise1(y * 0.09 + j * 7.3) - 0.5) * 2
    + 2.5 * (noise1(y * 0.45 + j * 3.1) - 0.5) * 2;
}

// ---- camera: a spring that frames both fighters (looks at their midpoint), shakes on every contact
export const SX = 0.5, SY = 0.8;
const CW = 3.6, CZ = 0.62, CWY = 4.4, CZY = 0.8;
const CS = new Float64Array(NS * 2);
function camTarget(t) {
  const xm = XM(t), xr = XR(t);
  let wr = clamp((1150 - Math.abs(xr - xm)) / 450) * (1 - clamp((t - 36.9) / 1.2));   // a fighter thrown far away: follow the other one
  let x = (xm + wr * xr) / (1 + wr), y = (gy(xm) - 0.6 * AIRM(t) + wr * (gy(xr) - 0.35 * AIRR(t))) / (1 + wr);
  if (t > 36.9) x += 460 * clamp((t - 36.9) / 1.4);                  // make room for the title on the right
  return [x - SX * W, y - SY * H];
}
{
  let [cx, cy] = camTarget(-PRE), vx = 0, vy = 0;
  for (let k = 0; k < NS; k++) {
    const t = k * DT - PRE, [tx, ty] = camTarget(t);
    const tv = Math.abs(camTarget(t + 0.02)[0] - camTarget(t - 0.02)[0]) / 0.04, cw = CW + 4.5 * clamp(tv / 1400);   // stiffer when someone is thrown
    vx += (cw * cw * (tx - cx) - 2 * CZ * cw * vx) * DT; cx += vx * DT;
    vy += (CWY * CWY * (ty - cy) - 2 * CZY * CWY * vy) * DT; cy += vy * DT;
    CS[2 * k] = cx; CS[2 * k + 1] = cy;
  }
}
const SHAKE = { power: [26, 0.4], land: [10, 0.2], clang: [6, 0.12], bonk: [5, 0.12], hit: [8, 0.14], big: [18, 0.26], whoosh: [4, 0.2], bolt: [12, 0.3], qi: [16, 0.24], qiclash: [22, 0.32] };
function shake(t) {
  let sx = 0, sy = 0;
  for (const [t0, kind, s] of HITS) {
    const u = t - t0, [a, d] = SHAKE[kind];
    if (u < 0 || u > d * 3) continue;
    const e = a * s * Math.exp(-u / d);
    sx += e * (noise1(u * 40 + t0) - 0.5) * 2; sy += e * (noise1(u * 40 + t0 + 9) - 0.5) * 2;
  }
  return [sx, sy];
}
export function camBase(t) {
  const f = clamp((t + PRE) / DT, 0, NS - 1.001), k = Math.floor(f), u = f - k;
  return [CS[2 * k] * (1 - u) + CS[2 * k + 2] * u, CS[2 * k + 1] * (1 - u) + CS[2 * k + 3] * u];
}
export function cam(t) { const [x, y] = camBase(t), [a, b] = shake(t); return [x + a, y + b]; }
export const monkScreen = t => { const [cx, cy] = cam(t); return [XM(t) - cx, YM(t) - cy]; };
export const foeScreen = t => { const [cx, cy] = cam(t); return [XR(t) - cx, YR(t) - cy]; };

// hit-stop: the picture holds for two frames on the big contacts
const HOLDS = HITS.filter(h => h[1] === 'big' || (h[1] === 'qi' && h[2] >= 0.9) || (h[1] === 'qiclash' && h[2] >= 1) || h[1] === 'power' || (h[1] === 'clang' && h[2] >= 1)).map(h => h[0]);
export const held = t => { for (const h of HOLDS) if (t >= h && t < h + 2 / FPS) return h; return t; };

// ---- what each fighter is doing. The rigs read: t, act, u, at (contact time), dir, air, v (signed world px/s),
// mv (0..1 moving), run (0..1 running), ph (walk phase), vy (air speed, + = rising), sheet (which world he is in)
function poseOf(ACTS, track, fx, fa, fv, fd, t) {
  let a = ACTS[ACTS.length - 1];
  for (const A of ACTS) if (t >= A[0] && t < A[1]) { a = A; break; }
  const [t0, t1, act, extra = {}] = a, v = fv(t), dir = fd(t);
  const air = fa(t), vy = (fa(t + 0.01) - fa(t - 0.01)) / 0.02;
  return { t, act, u: clamp((t - t0) / (t1 - t0)), t0, t1, ...extra, dir, v, vf: v * dir, air, vy,
    mv: clamp(Math.abs(v) / 140), run: clamp((Math.abs(v) - 380) / 260), ph: sample(track.PS, t), sheet: sheetAt(fx(t)),
    push: act === 'beam' || (act === 'powerup' && extra.beam) ? (ACTS === ACTS_M ? 1 : -1) * beamPush(t) : 0,
    power: ACTS === ACTS_M ? powerM(t) : powerR(t) };
}
// opp: where the other fighter's feet are, in this fighter's own frame (x forward along his facing, y up negative)
const withOpp = (P, sx, sy, ox, oy) => ({ ...P, opp: [(ox - sx) * P.dir, oy - sy] });
export const poseM = t => withOpp(poseOf(ACTS_M, TM, XM, AIRM, VM, DIRM, t), XM(t), YM(t), XR(t), YR(t));
export const poseR = t => withOpp(poseOf(ACTS_R, TR, XR, AIRR, VR, DIRR, t), XR(t), YR(t), XM(t), YM(t));
export const pose = poseM;

// where the two meet at a contact (world): between them, at chest height
export const contactAt = t => [(XM(t) + XR(t)) / 2, (YM(t) + YR(t)) / 2 - 190];

export const MON_X = SX * W;
export const feetY = () => SY * H;
export const VW = 0;
