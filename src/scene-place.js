// Where the scenery's props stand and when they react (owned by the scenery work), shared by scenes.js, chars.js
// and extras.js. Version 2: the fight goes both ways, so every beat-bound prop is placed from the fighters' tracks
// inside a time window (tIn), and a prop broken once stays broken (its state is a function of t only).
import { hash, clamp } from '../kit/core.js';
import { gy, T, XM, XR, YR, AIRM, AIRR, camBase, beamMeet } from './film.js';

const lerp = (a, b, u) => a + (b - a) * u;
// the time in [t0, t1] when track(t) passes x (bisection; the track must be monotone there)
export function tIn(x, track, t0, t1) {
  let a = t0, b = t1;
  const up = track(t1) > track(t0);
  for (let k = 0; k < 50; k++) { const m = (a + b) / 2; ((track(m) < x) === up ? (a = m) : (b = m)); }
  return (a + b) / 2;
}
// beats, guarded (keys come and go between versions). Version 3 = version 2 with four power-ups (变身) cut in.
const PW = T.power ?? {};
export const TB = {
  bolts: T.bolts ?? [17.35, 21.5],
  ballsMeet: T.ballsMeet ?? 12.5,
  whale: T.whale ?? [24.0, 26.0],
  beam: T.beam ?? [30.8, 36.8],
  beamTurn: T.beamTurn ?? 34.6,
  driven: 33.1,                                 // the beam drives him back left until here (then he holds and powers up)
  leaves: T.leaves ?? 37.1,
  title: T.title ?? 39.5,
  end: T.end ?? 44,
  power: { R1: PW.R1 ?? 15.6, M1: PW.M1 ?? 19.8, R2: PW.R2 ?? 30.1, M2: PW.M2 ?? 34.0 },
};
// the four power-ups: [burst time, start of the power-up, world x of the one powering up, who]
export const POWERS = [
  [TB.power.R1, TB.power.R1 - 1.0, XR(TB.power.R1), 'R'],
  [TB.power.M1, TB.power.M1 - 1.0, XM(TB.power.M1), 'M'],
  [TB.power.R2, TB.power.R2 - 1.3, XR(TB.power.R2), 'R'],
  [TB.power.M2, TB.power.M2 - 0.9, XM(TB.power.M2), 'M'],
];
// how much a power-up is going on (0..1): rising through the gathering, 1 at the burst, fading after
export function powerOf(i, t) {
  const [at, t0] = POWERS[i];
  if (t < t0 || t > at + 1.6) return 0;
  return t < at ? ((t - t0) / (at - t0)) ** 2 : Math.exp(-(t - at) / 0.5);
}
// the running integral of powerOf (for things that move faster while it lasts, without jumping)
export function powerInt(i, t) {
  const [at, t0] = POWERS[i], L = at - t0;
  if (t < t0) return 0;
  if (t < at) return (t - t0) ** 3 / (3 * L * L);
  const tt = Math.min(t, at + 1.6);
  return L / 3 + 0.5 * (1 - Math.exp(-(tt - at) / 0.5));
}
// the gust of a power-up at world x (signed, + blows right): a pull while it gathers, a blast outward at the burst
export function powerGust(x, t) {
  let w = 0;
  POWERS.forEach(([at, t0, x0], i) => {
    if (t < t0 || t > at + 2.5) return;
    const d = x - x0, near = Math.exp(-Math.abs(d) / 900), sg = Math.sign(d || 1);
    w += t < at ? 0.35 * ((t - t0) / (at - t0)) * sg * near * (0.7 + 0.3 * Math.sin(t * 19 + i)) : 1.6 * Math.exp(-(t - at) / 0.45) * sg * near;
  });
  return w;
}
// the courtyard trembling while the red one grows into his giant demon form (R2)
export function tremble(t) {
  const [at, t0] = POWERS[2];
  if (t < t0 || t > at + 0.9) return [0, 0];
  const a = t < at ? 2 + 6 * (t - t0) / (at - t0) : 10 * Math.exp(-(t - at) / 0.25);
  return [a * Math.sin(t * 71), a * 0.6 * Math.sin(t * 53 + 1)];
}
export const meetAt = t => (beamMeet ? beamMeet(t) : 9950);

// 0 · crayon meadow: the monk's long qi flight comes down here (skid furrow), the baby's blast throws the red one out
export const P0 = {
  TOUCH: tIn(1600, XM, 3.3, 4.2),             // his heels first touch (≈ 3.9), skidding on to where he stops
  FURROW: [1600, Math.round(XM(4.45))],       // the furrow runs from 1600 back to ≈ 1340
  LAND: 4.1,
  CHARGE: [5.4, 6.4], BLAST: 6.5, THROWN: 6.75,
  SCARE: 2130,                                // the scarecrow: the red one, thrown right, clips it
  SCARE_T: tIn(2130, XR, 6.75, 7.9),
  FENCE: [1560, 2270],
  MILL_T: 5.5, MILL_SX: 260,                  // the far windmill: at screen x 260 at t = 5.5
};

// 1 · pencil book city
export const P1 = {
  TALL: 2720, TALL_T: tIn(2720, XM, 2.6, 3.4),   // a tall stack: the monk's qi flight knocks its top off
  PILE: 3175, PILE_T: 7.9,                       // the pile the red one is thrown into
  SKID: [Math.round(XR(9.05)), 3500, 9.05, 9.5], // he slides out of the page on his feet
  SHELVES: [[2900, 3090, 540], [3330, 3520, 620]],
  PENCIL: 2480,
  STACKS: [[2380, 6], [3020, 6]],
};

// 2 · woodcut grove and training yard
export const P2 = {
  MEET: Math.round((XM(TB.ballsMeet) + XR(TB.ballsMeet)) / 2),   // the qi balls meet here and blow up (≈ 3820)
  POST: Math.round((XM(TB.ballsMeet) + XR(TB.ballsMeet)) / 2) + 20,   // a practice post right behind it: toppled
  DUMMY: 4210, DUMMY_T: tIn(4210, XR, 13.3, 14.0),                    // the 13.3 thrust smashes him through it
  RACK: 4700, RACK_T: tIn(4700, XM, 17.6, 18.5), // blasted back left, the monk crashes through the rack
  DRUM: 4935, DRUM_T: TB.bolts[1] + 0.06,       // the point-blank palm throws the red one over the drum
  SKIDS: [[3500, Math.round(XR(9.5)), 9.3, 9.5], [Math.round(XM(18.45)), Math.round(XM(18.8)), 18.45, 18.8]],
  GROVE: [3560, 4110],                          // stalks drawn live (they whip in the blasts)
};

// 3 · charcoal storm; its right end becomes the stone causeway over the sea of clouds
export const P3 = { TREE: 6080, STRIKE: [5450, 5380], CAUSE: 6330 };
export const BOLTS = [                          // [time, kind, seed, target(C) in world coords]
  [TB.bolts[0], 0, 3, () => [P3.STRIKE[0], gy(P3.STRIKE[0])]],
  [TB.bolts[1], 1, 8, () => [P3.STRIKE[1], gy(P3.STRIKE[1])]],
  [TB.power.R1, 2, 5, () => [XR(TB.power.R1), YR(TB.power.R1) - 300]],   // R1: the lightning that strikes HIM as he turns demon
];
export const flashAt = t => {
  let f = 0;
  for (const [tb] of BOLTS) { const u = t - tb; if (u >= -0.02 && u < 0.5) f = Math.max(f, u < 0.06 ? 1 : u < 0.1 ? 0.35 : u < 0.15 ? 0.85 : Math.exp(-(u - 0.15) / 0.1) * 0.85); }
  return f;
};
export function boltPts(seed, x0, y0, x1, y1) {
  const pts = [[x0, y0]], n = 11;
  for (let k = 1; k < n; k++) { const u = k / n; pts.push([lerp(x0, x1, u) + (hash(seed * 13 + k) - 0.5) * 140 * (1 - u * 0.5), lerp(y0, y1, u) + (hash(seed * 7 + k) - 0.5) * 30]); }
  pts.push([x1, y1]);
  return pts;
}

// 4 · watercolour: the causeway across the sea of clouds; the whale swims beside it for a while
export const P4 = {
  PIERS: 260,                                  // pier spacing under the deck
  LANTERN: 9180,                               // a stone lantern at the causeway's end (the beam's wind reaches it)
};

// 5 · chalk courtyard, placed for the final frame (camera at rest after ≈ 34 s)
export const CE = camBase(42);
export const E = sx => sx + CE[0];
export const P5 = {
  MOON: [300, 150],                            // screen, at the final frame
  TEMPLE: [E(110), E(450)],
  WALL: [E(560)],
  PINE: E(1975),
  LANTERNS: [E(700), E(1720)],
  LEAVES: 10300, LEAVES_T: 28.2,               // the leaf pile he crash-lands in
  CAT: E(1290),
  ZONE: [820, 1640, 230, 430],                 // the title's screen area at the end: keep it calm
};

// the wind of the beam struggle at world x (signed: + blows right), 0 outside it; also the charge before it
export function windAt(x, t) { return beamWind(x, t) + powerGust(x, t); }
export function beamWind(x, t) {
  const [b0, b1] = TB.beam;
  if (t < b0 - 1.2 || t > b1 + 2.5) return 0;
  const m = meetAt(clamp(t, b0, b1)), d = x - m, near = Math.exp(-Math.abs(d) / 700);
  let s = t < b0 ? 0.25 * clamp((t - b0 + 1.2) / 1.2) : t <= b1 ? 0.7 + 0.15 * Math.sin(t * 23) * Math.sin(t * 7.1) : 0;
  for (const tk of [b0, TB.beamTurn, b1]) { const u = t - tk; if (u > 0 && u < 1.5) s += (tk === b1 ? 1.4 : 0.8) * Math.exp(-u / 0.35); }
  if (t > b1) return s * near * (d > -200 ? 1 : -0.5);   // the last blast blows everything right
  return s * near * Math.sign(d || 1);
}
