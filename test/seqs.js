// Scripted sequences for test/gallery.html: [act, duration, extras (at/hits relative to the act start), motion]
// motion: { v: forward speed px/s, jump: upward speed px/s, power: set power, u: 'fill' (u runs 0→1), opp: px to the other }
export const SEQS = {
  basic: [['stance', 0.4], ['run', 0.5, {}, { v: 300 }], ['strike', 0.25, { at: 0.1 }], ['strike', 0.25, { at: 0.1 }], ['thrust', 0.35, { at: 0.15 }], ['block', 0.3, { at: 0.05 }]],
  qi: [['charge', 0.8, {}, { u: 'fill' }], ['blast', 0.4, { at: 0.12 }], ['palm', 0.35, { at: 0.15 }], ['beam', 0.8]],
  hurt: [['hurt', 0.35, { at: 0 }], ['blasted', 0.7, { at: 0 }, { v: -900, jump: 700 }], ['tumble', 0.35, {}, { v: -300 }], ['down', 0.4], ['getup', 0.5]],
  air: [['jump', 0.7, {}, { jump: 1100, v: 200 }], ['dive', 0.4, { at: 0.15 }, { v: 300 }], ['land', 0.2]],
  power: [['powerup', 1.5, { at: 1.0, level: 1 }, { power: 0 }], ['stance', 0.4, {}, { power: 1 }], ['strike', 0.25, { at: 0.1 }, { power: 1 }], ['powerup', 1.5, { at: 1.0, level: 2 }, { power: 1 }], ['stance', 0.4, {}, { power: 2 }]],
  foe: [['stance', 0.4], ['run', 0.5, {}, { v: 300 }], ['slash', 0.25, { at: 0.1 }], ['slash', 0.35, { at: 0.15, dash: true }, { v: 500 }], ['block', 0.3, { at: 0.05 }], ['hurt', 0.35, { at: 0 }]],
};

// hero: the game's held acts (motion.open: started open-ended, as the game does), cuts, back-steps (test/out/hero/gal.html)
Object.assign(SEQS, {
  hero_hurt: [['stance', 0.2], ['hurt', 0.32, { at: 0 }], ['stance', 0.2], ['hurt', 0.12, { at: 0 }], ['hurt', 0.32, { at: 0 }]],
  hero_jump: [['stance', 0.12], ['jump', 0.88, {}, { open: true, jump: 1150, v: 220 }], ['land', 0.16], ['stance', 0.2]],
  hero_dive: [['stance', 0.1], ['jump', 0.3, {}, { open: true, jump: 1150, v: 250 }], ['dive', 0.58, { at: 0.1 }, { open: true, v: 420 }], ['land', 0.16]],
  hero_blast: [['stance', 0.12], ['blasted', 0.55, { at: 0 }, { open: true, v: -700, jump: 700 }], ['tumble', 0.35, {}, { v: -200 }], ['down', 0.45], ['getup', 0.5]],
  hero_ko: [['strike', 0.08, { at: 0.1 }], ['blasted', 0.55, { at: 0 }, { open: true, v: -700, jump: 700 }], ['tumble', 0.35, {}, { v: -200 }], ['down', 1.0, { ko: true }, { open: true }]],
  hero_block: [['stance', 0.15], ['block', 0.45, { at: 0.05 }, { open: true }], ['block', 0.35, { at: 0, hit: true }, { open: true }], ['stance', 0.25]],
  hero_beam: [['beam', 0.6, {}, { open: true, push: [0, -0.8] }], ['beam', 0.0001], ['beam', 1.4, {}, { open: true, push: [-0.8, 0.8] }]],
  hero_beam2: [['beam', 2.0, {}, { open: true, push: [0, -0.9] }]],
  hero_charge: [['stance', 0.1], ['charge', 1.0, {}, { open: true, u: 'fill' }], ['blast', 0.42, { at: 0.12 }]],
  hero_back: [['stance', 0.1], ['run', 0.6, {}, { open: true, v: -300 }], ['run', 0.6, {}, { open: true, v: 300 }]],
  hero_win: [['sweep', 1.4, {}, { open: true }]],
  hero_combo: [['strike', 0.28, { at: 0.1, back: false }], ['strike', 0.28, { at: 0.1, back: true }], ['bonk', 0.38, { at: 0.15 }], ['thrust', 0.44, { at: 0.17 }], ['spin', 0.52, { hits: [0.12, 0.24, 0.36] }], ['palm', 0.4, { at: 0.15 }]],
  hero_misc: [['parry', 0.32, { at: 0.06 }], ['clash', 0.32, { at: 0.08 }], ['slide', 0.36, { at: 0 }], ['stance', 0.2]],
  hero_cut: [['strike', 0.05, { at: 0.1 }], ['hurt', 0.32, { at: 0 }], ['thrust', 0.12, { at: 0.17 }], ['blasted', 0.3, { at: 0 }, { open: true, v: -600, jump: 600 }], ['hurt', 0.2, { at: 0 }], ['charge', 0.3, {}, { open: true, u: 'fill' }], ['beam', 0.2, {}, { open: true, push: 0 }], ['blasted', 0.3, { at: 0 }, { open: true, v: -600, jump: 400 }]],
  hero_power: [['stance', 0.2], ['powerup', 1.6, { at: 1.0, level: 1 }, { power: 0 }], ['strike', 0.28, { at: 0.1 }, { power: 1 }], ['charge', 0.4, {}, { open: true, u: 0.5, power: 1 }], ['beam', 0.4, {}, { open: true, power: 2 }]],
});

// foe: open acts (motion.open / land: test/foe-fx.html holds them open like the game; land = until he lands), specials
// (star: a shuriken leaves at `at`; warp: the clone dash moves him at `at`), reactions, KO, cuts at odd moments
Object.assign(SEQS, {
  foe_air: [['stance', 0.15], ['jump', 0.9, {}, { open: true, land: true, jump: 1150, v: 260 }], ['land', 0.16], ['jump', 0.9, {}, { open: true, land: true, jump: 1100, v: -260 }], ['land', 0.16], ['jump', 0.3, {}, { open: true, jump: 1150, v: 200 }], ['divekick', 0.7, { at: 0.1 }, { land: true, v: 600 }], ['land', 0.16]],
  foe_heavy: [['stance', 0.2], ['divekick', 0.48, { at: 0.30 }, { jump: 700, v: 520 }], ['land', 0.16], ['stance', 0.2], ['divekick', 0.48, { at: 0.30 }, { jump: 700, v: 520, opp: 120 }], ['land', 0.16]],
  foe_hit: [['hurt', 0.32, { at: 0 }], ['blasted', 1.2, { at: 0 }, { open: true, land: true, v: -900, jump: 750 }], ['tumble', 0.35, {}, { v: -300 }], ['down', 0.45], ['getup', 0.5], ['stance', 0.2]],
  foe_spec: [['stance', 0.15], ['throw', 0.40, { at: 0.14 }, { star: 1900 }], ['stance', 0.15], ['clone', 0.46, { at: 0.20 }, { warp: 520, opp: 260 }], ['stance', 0.3]],
  foe_qi: [['charge', 0.8, {}, { open: true, u: 'fill' }], ['blast', 0.42, { at: 0.12 }], ['beam', 1.0, {}, { open: true, push: 'sweep' }], ['block', 0.5, { at: 0.05 }, { open: true }], ['block', 0.32, { at: 0.06, parry: true }], ['powerup', 1.6, { at: 1.0, beam: true }, { push: 0.3 }]],
  foe_ko: [['blasted', 0.9, { at: 0 }, { open: true, land: true, v: -700, jump: 600 }], ['tumble', 0.35, {}, { v: -250 }], ['blown', 2.7, { at: 0, ko: true }, { open: true }]],
  foe_win: [['stance', 1.0, { taunt: true }, { open: true }], ['run', 0.6, {}, { open: true, v: -180 }], ['run', 0.4, {}, { open: true, v: 520 }], ['stance', 0.3, {}, { open: true }]],
  foe_guard: [['block', 0.6, { at: 0.05 }, { open: true, hit: 0.25 }], ['block', 0.32, { at: 0.06, parry: true }], ['slash', 0.4, { at: 0.1 }, { hit: 0.1 }], ['hurt', 0.4, { at: 0 }, { hit: 0, kind: 'bonk' }], ['powerup', 1.6, { at: 1.0 }, { power: 1 }]],
  foe_cut: [['slash', 0.08, { at: 0.1 }], ['hurt', 0.1, { at: 0 }], ['charge', 0.15, {}, { open: true, u: 'fill' }], ['blast', 0.1, { at: 0.12 }], ['jump', 0.14, {}, { open: true, jump: 1000, v: 250 }], ['blasted', 0.15, { at: 0 }, { open: true, v: -500 }], ['getup', 0.1], ['clone', 0.12, { at: 0.2 }], ['throw', 0.09, { at: 0.14 }], ['divekick', 0.1, { at: 0.3 }, { jump: 500 }], ['beam', 0.1, {}, { open: true }], ['down', 0.1], ['powerup', 0.2, { at: 1.0 }], ['block', 0.1, { at: 0.05 }, { open: true }], ['stance', 0.2]],
});
