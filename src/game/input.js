// Keyboard + gamepads → per-player button state. Buttons: left right up down light heavy qi charge power beam.
// pressed() is edge-triggered with a short buffer (so a press during a busy move still comes out right after it).
export const BTN = ['left', 'right', 'up', 'down', 'light', 'heavy', 'qi', 'charge', 'power', 'beam', 'start', 'back'];

export const KEYMAPS = {
  // 1P: either hand layout
  solo: {
    KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    KeyJ: 'light', KeyK: 'heavy', KeyL: 'qi', KeyU: 'charge', KeyI: 'power', KeyO: 'beam',
    KeyZ: 'light', KeyX: 'heavy', KeyC: 'qi', KeyV: 'charge', KeyB: 'power', KeyN: 'beam',
    Space: 'up', Enter: 'start', Escape: 'back',
  },
  p1: { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyF: 'light', KeyG: 'heavy', KeyH: 'qi', KeyR: 'charge', KeyT: 'power', KeyY: 'beam', Space: 'up' },
  p2: {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    Comma: 'light', Period: 'heavy', Slash: 'qi', Semicolon: 'charge', Quote: 'power', Backslash: 'beam',
    Numpad1: 'light', Numpad2: 'heavy', Numpad3: 'qi', Numpad4: 'charge', Numpad5: 'power', Numpad6: 'beam',
    Enter: 'start',
  },
};

// Touch (src/game/touch.js) merges into the 1P pad (the one on KEYMAPS.solo) like a held key:
//   held  = buttons a finger is on now; latch = pressed since the last poll (a tap shorter than a frame still counts once);
//   force = per-button queue of forced states for the next polls (the stick pushed to its rim → a double tap → run).
export const TOUCH = { on: false, held: {}, latch: {}, force: {} };
export function touchReset() { TOUCH.held = {}; TOUCH.latch = {}; TOUCH.force = {}; }

const down = new Set();
const events = [];                       // [code, time] key presses since last poll
export function initKeys(onAny) {
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Backslash'].includes(e.code)) e.preventDefault();
    down.add(e.code); events.push(e.code); onAny?.(e);
  });
  addEventListener('keyup', e => down.delete(e.code));
  addEventListener('blur', () => down.clear());
}

// a player's controller: from a keymap and/or a gamepad index; or driven by the AI (setVirtual)
export class Pad {
  constructor(keymap = null, gamepad = null) {
    this.map = keymap; this.gp = gamepad; this.held = {}; this.prev = {}; this.buf = {}; this.virtual = null; this.mash = [];
    for (const b of BTN) { this.held[b] = false; this.prev[b] = false; this.buf[b] = -1; }
  }
  // poll once per game tick; now = real time (s)
  poll(now, gamepads) {
    const h = {};
    for (const b of BTN) h[b] = false;
    if (this.virtual) Object.assign(h, this.virtual);
    else {
      if (this.map) for (const [code, b] of Object.entries(this.map)) if (down.has(code)) h[b] = true;
      if (TOUCH.on && this.map === KEYMAPS.solo) {
        for (const b of BTN) {
          if (TOUCH.held[b] || TOUCH.latch[b]) h[b] = true;
          const q = TOUCH.force[b];
          if (q?.length) h[b] = q.shift();
        }
        TOUCH.latch = {};
      }
      const gp = this.gp !== null ? gamepads?.[this.gp] : null;
      if (gp) {
        const B = i => gp.buttons[i]?.pressed, ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
        if (B(14) || ax < -0.45) h.left = true; if (B(15) || ax > 0.45) h.right = true;
        if (B(12) || ay < -0.6) h.up = true; if (B(13) || ay > 0.6) h.down = true;
        if (B(0)) h.light = true; if (B(1)) h.heavy = true; if (B(2)) h.qi = true; if (B(3)) h.beam = true;
        if (B(4) || B(6)) h.charge = true; if (B(5) || B(7)) h.power = true; if (B(9)) h.start = true; if (B(8)) h.back = true;
      }
    }
    for (const b of BTN) {
      if (h[b] && !this.held[b]) { this.buf[b] = now; if (['light', 'heavy', 'qi', 'beam'].includes(b)) this.mash.push(now); }
      this.prev[b] = this.held[b]; this.held[b] = h[b];
    }
    while (this.mash.length && this.mash[0] < now - 0.6) this.mash.shift();
    this.now = now;
  }
  // was b pressed within the last `win` s (and not consumed)? consume = true clears it
  pressed(b, win = 0.14, consume = true) {
    const ok = this.buf[b] >= 0 && this.now - this.buf[b] <= win;
    if (ok && consume) this.buf[b] = -1;
    return ok;
  }
  peek(b, win = 0.14) { return this.pressed(b, win, false); }
  clear() { for (const b of BTN) this.buf[b] = -1; }
  mashRate() { return this.mash.length / 0.6; }
}

// menu navigation: any keyboard/gamepad edge
export function takeKeyEvents() { const e = events.slice(); events.length = 0; return e; }
export function isDown(code) { return down.has(code); }
