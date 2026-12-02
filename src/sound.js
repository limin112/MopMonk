// Sound for the game (no dependencies): WebAudio one-shots, held loops and the six ambience beds.
// The audio is made by tools/sfx_game.py → sfx/*.wav + sfx/manifest.json { name: { files, dur, loop, gain } }.
// A single-file build may set window.__SFX = { manifest, files: { 'name_1.wav': base64 } } before load().
//
//   await sound.load();                       // fetch + decode (no AudioContext needed yet, nothing audible)
//   addEventListener('keydown', () => sound.unlock());   // first user gesture creates / resumes the AudioContext
//   sound.play('hit_light', { vol: 1, pan: -0.3, rate: 1 })          → handle { stop(fade) }
//   const h = sound.loop('charge_loop', { vol: 0.8 }); h.set({ rate: 1.1 }); h.stop(0.2);
//   sound.ambience([0, 0, 0.7, 0.3, 0, 0]);   // how much of each sheet is on screen (0..1)
//
// Everything before load / unlock (or if WebAudio is missing) is silently ignored and returns a no-op handle.
const VOICES = 4;          // per name: mashing never stacks more than this many copies
const JITTER = 0.04;       // ± playback-rate jitter per one-shot
const MIN_GAP = 0.025;     // the same name twice within 25 ms (same frame) plays once
const AMB_TC = 0.4;        // ambience crossfade time constant (s)
const NOOP = Object.freeze({ set() {}, stop() {} });

let ctx = null, master = null, man = {}, loading = null;
const buf = {};            // name → [AudioBuffer]
const live = {};           // name → [voice]
const lastIdx = {}, lastT = {};
let vol = 0.8, muted = false, unlocked = false;
let ambW = null, beds = null;

const clamp = (x, a, b) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : a));
const running = () => !!ctx && ctx.state === 'running';

function b64(s) {
  s = String(s).replace(/^data:[^,]*,/, '');
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}
function decode(dc, ab) {
  return new Promise((res, rej) => { const p = dc.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
}
function decoder() {        // decode without a live context (no autoplay warning); buffers work in any context
  if (ctx) return ctx;
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return O ? new O(1, 1, 24000) : null;
}

async function doLoad(base) {
  const failed = [];
  try {
    const B = typeof window !== 'undefined' ? window.__SFX : null;
    if (B && B.manifest) man = B.manifest;
    else { const r = await fetch(base + 'manifest.json'); if (!r.ok) throw new Error('manifest ' + r.status); man = await r.json(); }
    const dc = decoder(); if (!dc) return { names: 0, failed: ['no WebAudio'] };
    await Promise.all(Object.entries(man).map(async ([name, m]) => {
      const list = [];
      for (const f of m.files || []) {
        try {
          let ab;
          if (B && B.files) { if (!B.files[f]) throw new Error('missing'); ab = b64(B.files[f]); }
          else { const r = await fetch(base + f); if (!r.ok) throw new Error(r.status); ab = await r.arrayBuffer(); }
          list.push(await decode(dc, ab));
        } catch (e) { failed.push(f); }
      }
      if (list.length) buf[name] = list;
    }));
  } catch (e) { failed.push(String(e && e.message || e)); }
  applyAmbience();
  return { names: Object.keys(buf).length, failed };
}

function makeContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  const comp = ctx.createDynamicsCompressor();      // gentle limiter: only the pile-ups get squeezed
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = muted ? 0 : vol;
  master.connect(comp); comp.connect(ctx.destination);
  ctx.onstatechange = () => applyAmbience();
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !unlocked) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });
}

// one playing buffer: src → gain → (panner) → master
function voice(b, { vol: v = 1, pan = 0, rate = 1, loop = false, fadeIn = 0, offset = 0, delay = 0 }) {
  const t = ctx.currentTime + Math.max(0, delay);
  const src = ctx.createBufferSource(); src.buffer = b; src.loop = loop;
  src.playbackRate.value = clamp(rate, 0.25, 4);
  const g = ctx.createGain();
  if (fadeIn > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(Math.max(0, v), t + fadeIn); } else g.gain.value = Math.max(0, v);
  let p = null;
  if (ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); src.connect(g); g.connect(p); p.connect(master); }
  else { src.connect(g); g.connect(master); }
  src.start(t, offset % b.duration);
  return { src, g, p, dead: false };
}
function kill(v, fade = 0.03) {
  if (!v || v.dead) return; v.dead = true;
  try {
    const t = ctx.currentTime, f = Math.max(0.005, fade);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + f);
    v.src.stop(t + f + 0.02);
  } catch (e) {}
}
function track(name, v) {
  const vs = live[name] || (live[name] = []);
  vs.push(v);
  v.src.onended = () => { const k = vs.indexOf(v); if (k >= 0) vs.splice(k, 1); try { v.src.disconnect(); v.g.disconnect(); v.p && v.p.disconnect(); } catch (e) {} };
}
function room(name) {      // voice cap: fade out the oldest
  const vs = live[name] || (live[name] = []);
  const alive = vs.filter(v => !v.dead);
  while (alive.length >= VOICES) kill(alive.shift(), 0.03);
}
function handle(v, gain) {
  return {
    set({ vol: nv, pan, rate } = {}) {
      if (v.dead) return;
      try {
        const t = ctx.currentTime;
        if (nv !== undefined) v.g.gain.setTargetAtTime(Math.max(0, nv) * gain, t, 0.03);
        if (pan !== undefined && v.p) v.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.03);
        if (rate !== undefined) v.src.playbackRate.setTargetAtTime(clamp(rate, 0.25, 4), t, 0.03);
      } catch (e) {}
    },
    stop(fade = 0.1) { kill(v, fade); },
  };
}

function applyAmbience() {
  if (!ambW || !running()) return;
  try {
    if (!beds) {
      beds = [];
      for (let s = 0; s < 6; s++) {
        const list = buf['ambience_' + s];
        if (!list) { beds.push(null); continue; }
        const b = list[0];
        beds.push(voice(b, { vol: 0, loop: true, offset: Math.random() * b.duration }));
      }
      if (!beds.some(Boolean)) { beds = null; return; }
    }
    const t = ctx.currentTime;
    beds.forEach((v, s) => {
      if (!v) return;
      const g = (man['ambience_' + s] && man['ambience_' + s].gain) || 1;
      v.g.gain.setTargetAtTime(Math.sqrt(clamp(ambW[s] || 0, 0, 1)) * g, t, AMB_TC);   // equal-power across the sheets
    });
  } catch (e) {}
}

export const sound = {
  // fetch + decode everything (or decode window.__SFX). Resolves { names, failed } — never rejects.
  load(base = 'sfx/') { return loading || (loading = doLoad(base)); },
  // call from every keydown / pointerdown / gamepad press; cheap after the first time
  unlock() {
    try {
      if (!ctx) makeContext();
      if (!ctx) return;
      unlocked = true;
      if (ctx.state !== 'running') ctx.resume().then(applyAmbience, () => {});
      else applyAmbience();
    } catch (e) {}
  },
  // one-shot: random variant, ±4 % rate jitter, ≤ 4 voices per name. Returns { stop(fade) } (no-op if silent).
  play(name, { vol: v = 1, pan = 0, rate = 1, delay = 0 } = {}) {
    try {
      const list = buf[name];
      if (!list || !running()) return NOOP;
      const now = ctx.currentTime + Math.max(0, delay);
      if (Math.abs(now - (lastT[name] ?? -1)) < MIN_GAP) return NOOP;
      lastT[name] = now;
      room(name);
      let i = Math.floor(Math.random() * list.length);
      if (list.length > 1 && i === lastIdx[name]) i = (i + 1) % list.length;
      lastIdx[name] = i;
      const gain = (man[name] && man[name].gain) || 1;
      const vx = voice(list[i], { vol: v * gain, pan, rate: rate * (1 + (Math.random() * 2 - 1) * JITTER), delay });
      track(name, vx);
      return handle(vx, gain);
    } catch (e) { return NOOP; }
  },
  // held loop (charge_loop, beam_loop, beam_clash_loop …): → { set({ vol, pan, rate }), stop(fade = 0.1) }
  loop(name, { vol: v = 1, pan = 0, rate = 1 } = {}) {
    try {
      const list = buf[name];
      if (!list || !running()) return NOOP;
      room(name);
      const gain = (man[name] && man[name].gain) || 1;
      const vx = voice(list[Math.floor(Math.random() * list.length)], { vol: v * gain, pan, rate, loop: true, fadeIn: 0.05 });
      track(name, vx);
      return handle(vx, gain);
    } catch (e) { return NOOP; }
  },
  // weights: 6 numbers 0..1 (share of the screen each sheet covers). Remembered until audio can play.
  ambience(weights) {
    if (!weights || typeof weights.length !== 'number') return;
    ambW = Array.from({ length: 6 }, (_, s) => +weights[s] || 0);
    applyAmbience();
  },
  // fade out every one-shot and loop (not the ambience) — e.g. on round reset / pause
  stopAll(fade = 0.1) { for (const n in live) for (const v of live[n]) kill(v, fade); },
  setMaster(v) {
    vol = clamp(v, 0, 1);
    try { if (master) master.gain.setTargetAtTime(muted ? 0 : vol, ctx.currentTime, 0.02); } catch (e) {}
  },
  toggleMute() {
    muted = !muted;
    try { if (master) master.gain.setTargetAtTime(muted ? 0 : vol, ctx.currentTime, 0.02); } catch (e) {}
    return muted;
  },
  get muted() { return muted; },
  get ready() { return running() && Object.keys(buf).length > 0; },
  has(name) { return !!buf[name]; },
  // { name: { n, dur: [s…], loop, gain } } of what decoded — for tests / debug
  info() {
    const o = {};
    for (const n in buf) o[n] = { n: buf[n].length, dur: buf[n].map(b => +b.duration.toFixed(3)), loop: !!(man[n] && man[n].loop), gain: (man[n] && man[n].gain) || 1 };
    return o;
  },
};
export default sound;
