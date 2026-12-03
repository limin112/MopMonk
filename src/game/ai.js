// The CPU player: reads the fight like a player would (with a reaction delay) and drives a Pad's virtual buttons.
const DIFF = {
  easy: { think: 0.34, guard: 0.38, mash: 6.5, aggro: 0.6, special: 0.35, beam: 0.4, grab: 0.32, escape: 5.5 },   // v2.1: stronger (was too soft)
  normal: { think: 0.22, guard: 0.58, mash: 9, aggro: 0.72, special: 0.45, beam: 0.52, grab: 0.4, escape: 7.5 },
  hard: { think: 0.13, guard: 0.78, mash: 11.5, aggro: 0.82, special: 0.55, beam: 0.65, grab: 0.45, escape: 9 },
};
const R = Math.random;

export class AI {
  constructor(match, side, diff = 'normal') {
    this.m = match; this.side = side; this.d = DIFF[diff] ?? DIFF.normal;
    this.q = []; this.hold = {}; this.next = 0; this.mood = 'neutral'; this.moodUntil = 0; this.guardUntil = 0;
  }
  get f() { return this.m.F[this.side]; }
  press(b, delay = 0, dur = 0.05) { this.q.push({ b, at: this.m.real + delay, until: this.m.real + delay + dur }); }
  update() {
    const m = this.m, f = this.f, o = m.opp(f), now = m.real, d = this.d;
    const v = {};
    const toward = Math.sign(o.x - f.x) || 1, fwd = toward > 0 ? 'right' : 'left', back = toward > 0 ? 'left' : 'right';
    const dist = Math.abs(o.x - f.x);
    if (m.phase !== 'fight' || (this.side === 'R' && m.show?.hush)) { f.pad.virtual = v; this.q.length = 0; return; }   // hush: the showcase's grab (fight.js direct)
    // held by the throat: 变身 out of it when the meter allows, else wriggle (mash) at his own pace
    if (f.state === 'held') {
      if (f.qi >= (f.level < 2 ? 100 : 50) && m.t - f.a.t0 > 1.1 + 0.6 * (1 - d.guard) && now - (this.heldT ?? 0) > 0.5) { this.press('power'); this.heldT = now; }
      else if (Math.floor(now * d.escape * 2) % 2 === 0) v.light = true;
      return this.out(v);
    }
    if (f.state === 'hold') return this.out(v);
    // the giant: reach out for his throat
    if (this.side === 'R' && f.level >= 2 && f.state === 'free' && dist < 480 && f.qi >= 25 && now >= this.next && R() < d.grab * 0.5) {
      this.next = now + d.think; this.press('qi'); return this.out(v);
    }
    // ---- the beam struggle: mash
    if (f.beam) {
      v.beam = true;
      if (m.lock) { const per = 1 / d.mash; if (Math.floor(now / per) % 2 === 0) v.light = true; }
      else if (now - f.beam.t0 > 1.1 && !(o.state === 'stun' || o.state === 'blasted')) v.beam = false;
      return this.out(v);
    }
    // incoming qi ball / shuriken / beam: guard, jump or (monk) spin
    const threat = m.balls.find(b => b.side !== this.side && Math.sign(f.x - b.x) === Math.sign(b.vx) && Math.abs(f.x - b.x) < 650)
      || m.stars.find(s => s.side !== this.side && Math.sign(f.x - s.x) === Math.sign(s.vx) && Math.abs(f.x - s.x) < 600)
      || (o.beam && Math.sign(f.x - o.x) === o.dir ? { beam: true } : null);
    if (threat && now > this.guardUntil - 0.3 && f.state !== 'powerup') {
      if (!threat.decided) {
        threat.decided = true;
        const r = R();
        if (threat.beam && f.level >= 1 && f.qi >= 40 && r < d.beam + 0.2) { this.press('beam'); this.guardUntil = now + 0.2; }
        else if (r < d.guard) this.guardUntil = now + 0.5;
        else if (!threat.beam && r < d.guard + 0.2) { if (this.side === 'M' && f.qi >= 0 && R() < 0.5) { v.down = true; this.press('heavy', 0.12); } else this.press('up', 0.05); }
      }
    }
    // the other one is winding up a blow in reach: guard (sometimes)
    if (o.state === 'move' && o.move?.dmg && dist < 420 && now > this.next - 0.05 && !this.react) {
      this.react = true;
      if (R() < d.guard) this.guardUntil = now + d.think * 0.6 + 0.35;
    }
    if (o.state !== 'move') this.react = false;
    if (now < this.guardUntil && (f.state === 'free' || f.state === 'guard')) { v.down = true; return this.out(v); }
    if (f.state === 'charge') {
      if (f.qi < 99 && dist > 520 && !threat && !(o.state === 'move' && dist < 700)) v.charge = true;
      return this.out(v);
    }
    // decisions every `think` seconds
    if (now >= this.next && (f.state === 'free')) {
      this.next = now + d.think * (0.6 + 0.8 * R());
      const r = R();
      if (f.qi >= 100 && f.level < 2 && dist > 380 && r < 0.85) this.press('power');
      else if (f.qi >= 100 && f.level < 2 && dist <= 380) { this.mood = 'retreat'; this.moodUntil = now + 0.5; }
      else if (f.level < 2 && f.qi >= 60 && dist > 600 && r < 0.55) this.hold.charge = now + 0.8 + R();
      else if (f.level >= 1 && f.qi >= 55 && dist > 450 && r < d.beam * 0.5) this.press('beam');
      else if (dist > 900) {
        if (f.qi >= 20 && r < 0.35) this.press('qi');
        else if (f.qi < 100 && r < 0.6 && o.state !== 'move') { this.hold.charge = now + 0.6 + R(); }
        else { this.mood = 'approach'; this.moodUntil = now + 0.8; this.press(fwd, 0, 0.04); this.press(fwd, 0.09, 0.6); }
      } else if (dist > 330) {
        if (r < 0.2 && f.qi >= 20) this.press('qi');
        else if (r < 0.2 + 0.25 * d.aggro) { this.press(fwd, 0, 0.3); this.press('up', 0.05); this.press('heavy', 0.4); }
        else { this.mood = 'approach'; this.moodUntil = now + 0.5; }
      } else {
        if (r < d.aggro) {
          const k = R();
          if (k < 0.45) { this.press('light'); this.press('light', 0.2); if (R() < 0.6) this.press('light', 0.42); if (R() < d.special && f.qi >= 25) this.press('qi', 0.55); }
          else if (k < 0.65) this.press('heavy');
          else if (k < 0.65 + 0.2 * d.special && f.qi >= 25) this.press('qi');
          else if (k < 0.92) { this.hold.down = now + 0.05; this.press('heavy', 0.03); }
          else this.press('up');
        } else if (r < d.aggro + 0.15) { this.mood = 'retreat'; this.moodUntil = now + 0.4; }
        else this.guardUntil = now + 0.3;
      }
    }
    if (this.hold.charge > now && f.state === 'free') v.charge = true;
    if (this.hold.down > now) v.down = true;
    if (f.state === 'free' && !v.charge && !v.down) {
      if (this.mood === 'approach' && now < this.moodUntil && dist > 200) v[fwd] = true;
      if (this.mood === 'retreat' && now < this.moodUntil) v[back] = true;
    }
    if (f.state === 'air' && dist < 380 && !f.airUsed && R() < 0.1) this.press('heavy');
    return this.out(v);
  }
  out(v) {
    const now = this.m.real;
    for (const p of this.q) if (now >= p.at && now < p.until) v[p.b] = true;
    this.q = this.q.filter(p => now < p.until);
    this.f.pad.virtual = v;
  }
}
