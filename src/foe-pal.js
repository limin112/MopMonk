// The red one's palette per medium (owned by the foe work): drawMonk reads pal[medium][role].
const base = { star: '#f7c948', white: '#fbf6ec', paper: '#f6f3ea' };
export const FOE_PAL = {
  // 0 · the fox-mask kid: indigo ninja suit, white fox mask, red markings
  crayon: { ...base, spike: '#2a2856', mark: '#b8231f', dhorn: '#2a1a1a', maw: '#5a0e0e', fang: '#fbf7ec', limb: '#504d9c', rim: '#3a2d5c', hakama2: '#24213f', quill: '#6a6a72', suit: '#3e3b7c', suit2: '#2a2856', hand: '#504d9c', hand2: '#2a2856', hood: '#3e3b7c', foot: '#24213f', wrap: '#ece4cf',
    belt: '#e0302a', trim: '#e0302a', mask: '#fbf7ec', mask2: '#e0302a', eye: '#fff27a', glow: '#ffc93a', ink: '#3a2d5c',
    blade: '#d4d8e2', edge: '#ffffff', handle: '#9a5a2e', scarf: '#e0302a', scarf2: '#b8231f', smear: '#ffe3b0',
    hakama: '#33305a', wing: '#2a2a2e', wing2: '#1c1c20', fin: '#f08a5a', scale: '#b83a2a', hair: '#24213f', horn: '#fbf7ec', beak: '#24213f' },
  // 1 · origami: red paper folded into a ninja, white paper face plate, graphite creases
  pencil: { ...base, spike: '#a83a30', mark: '#38383e', dhorn: '#38383e', maw: '#38383e', fang: '#f6f3ea', limb: '#d9564a', rim: '#38383e', hakama2: '#a83a30', quill: '#8a8a90', suit: '#cf4a3c', suit2: '#a83a30', hand: '#cf4a3c', hand2: '#a83a30', hood: '#cf4a3c', foot: '#f6f3ea', wrap: '#f6f3ea',
    belt: '#38383e', trim: '#38383e', mask: '#f6f3ea', mask2: '#cf4a3c', eye: '#f2b318', glow: '#ffcf3a', ink: '#38383e',
    blade: '#b9b9c2', edge: '#ffffff', handle: '#6d5a48', scarf: '#d8402f', scarf2: '#b0342a', smear: '#d9d6cc',
    hakama: '#cf4a3c', wing: '#38383e', wing2: '#2a2a2e', fin: '#e08a6a', scale: '#a83a30', hair: '#38383e', horn: '#f6f3ea', beak: '#38383e' },
  // 2 · the ronin: carved black kimono and hakama, red oni half-mask, cream horns and fangs
  woodcut: { ...base, spike: '#1b130e', mark: '#d03a22', dhorn: '#b3311d', maw: '#1b130e', fang: '#f4e3bd', limb: '#1b130e', rim: '#f4e3bd', hakama2: '#8a2414', quill: '#f4e3bd', suit: '#1b130e', suit2: '#1b130e', hand: '#f4e3bd', hand2: '#e2c48e', hood: '#1b130e', foot: '#f4e3bd', wrap: '#f4e3bd',
    belt: '#b3311d', trim: '#b3311d', mask: '#b3311d', mask2: '#1b130e', eye: '#f7d34a', glow: '#f7d34a', ink: '#1b130e',
    blade: '#f4e3bd', edge: '#ffffff', handle: '#b3311d', scarf: '#b3311d', scarf2: '#8a2414', smear: '#f4e3bd',
    hakama: '#b3311d', wing: '#1b130e', wing2: '#1b130e', fin: '#b3311d', scale: '#1b130e', hair: '#1b130e', horn: '#f4e3bd', beak: '#1b130e',
    white: '#f4e3bd', paper: '#f4e3bd', star: '#f4e3bd' },
  // 3 · the crow-tengu: soot-black feathers, slate mask, black beak; the scarf is the only colour in the storm
  charcoal: { ...base, spike: '#1e1e22', mark: '#b0201a', dhorn: '#d6cfc0', maw: '#3a0a0a', fang: '#efece6', limb: '#3a3a40', rim: '#9a958c', hakama2: '#1e1e22', quill: '#8a867e', suit: '#333338', suit2: '#1e1e22', hand: '#2c2c31', hand2: '#1e1e22', hood: '#2c2c31', foot: '#55524c', wrap: '#8f8a80',
    belt: '#c62a22', trim: '#c62a22', mask: '#5b5a5e', mask2: '#1a1a1c', eye: '#fff3b0', glow: '#fff6c8', ink: '#1f1f21',
    blade: '#e8e6e0', edge: '#ffffff', handle: '#6a5a4a', scarf: '#d22e24', scarf2: '#9a1f18', smear: '#efece6',
    hakama: '#2c2c31', wing: '#2b2b30', wing2: '#18181b', fin: '#2c2c31', scale: '#1a1a1c', hair: '#141416', horn: '#efece6', beak: '#141416', star: '#efece6' },
  // 4 · the koi: koi-red suit with scales, white belly and face, fins at the elbows, a fin-tailed scarf
  water: { ...base, spike: '#c04430', mark: '#4a0c0c', dhorn: '#3a1010', maw: '#3a0808', fang: '#fbf4ea', limb: '#ea6446', rim: '#5a3b28', hakama2: '#c04430', quill: '#8a6a58', suit: '#e2553a', suit2: '#c04430', hand: '#e2553a', hand2: '#c04430', hood: '#e2553a', foot: '#fbf4ea', wrap: '#fbf4ea',
    belt: '#2f6a9a', trim: '#2f6a9a', mask: '#fbf4ea', mask2: '#e2553a', eye: '#ffd84a', glow: '#ffe680', ink: '#5a3b28',
    blade: '#8fb8d6', edge: '#ffffff', handle: '#5a3b28', scarf: '#e8402a', scarf2: '#f28a5a', smear: '#bfe0f0',
    hakama: '#e2553a', wing: '#5a3b28', wing2: '#4a3020', fin: '#f59a6a', scale: '#b5382a', white: '#fbf4ea', hair: '#5a3b28', horn: '#fbf4ea', beak: '#5a3b28' },
  // 5 · the red shadow: dark red on the blackboard, drawn in red chalk, eyes burning
  chalk: { ...base, spike: '#451212', mark: '#0e0404', dhorn: '#e8e2d4', maw: '#0e0404', fang: '#f2efe6', limb: '#6a1e1e', rim: '#ff6a52', hakama2: '#451212', quill: '#ff8a6a', suit: '#5a1818', suit2: '#451212', hand: '#5a1818', hand2: '#451212', hood: '#5a1818', foot: '#451212', wrap: '#ff6a52',
    belt: '#ff6a52', trim: '#ff6a52', mask: '#1f0c0c', mask2: '#ff6a52', eye: '#fff27a', glow: '#ffc84a', ink: '#ff8a6a', line: '#ff6a52',
    blade: '#f2efe6', edge: '#ffffff', handle: '#c84a3a', scarf: '#ff4a3a', scarf2: '#d8322a', smear: '#ffd8a0',
    hakama: '#5a1818', wing: '#451212', wing2: '#3a0f0f', fin: '#ff6a52', scale: '#ff6a52', hair: '#451212', horn: '#f2efe6', beak: '#1f0c0c', star: '#f7e58a' },
};

