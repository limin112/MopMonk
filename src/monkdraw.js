// The monk's palette per medium and how his parts are drawn in a medium (owned by the hero work).
// Whatever the medium, the robe stays orange, the beads red, the broom straw-yellow: the things you follow him by.
import { MEDIA } from './media.js';
import { path, cv } from './tex.js';

const base = {
  page: '#fffbf2', paper: '#fffbf2', white: '#ffffff', breath: '#ffffff', sweat: '#8cc8ee', star: '#f7c948',
};
export const MONK_PAL = {
  crayon: { ...base, robe: '#f28a2a', robe2: '#c8581a', robeFar: '#d8702a', collar: '#7a3e1f', sash: '#7a3e1f', skin: '#f8cba4', skin2: '#e6a982',
    legging: '#f6f0e2', leggingFar: '#ddd3c0', sandal: '#d9a441', wood: '#a0602e', straw: '#eebb4a', strawD: '#b9852e', bead: '#e0302a', cord: '#5a3a2a',
    mouth: '#a8323a', tongue: '#ef7f86', ink: '#3a2d5c', blush: '#f07f8a', beard: '#ffffff', beardDark: '#8a6a58', scar: '#b97a56',
    book1: '#d9443a', book2: '#3f73d6', book3: '#5aa83f', hat: '#e3b24a', cape: '#b9852e',
    band: '#2f78e0', band2: '#1c4a9c', smear: '#f6d77a', gold: '#f5c22a', gold2: '#c8901a', glow: '#fff3a0' },
  pencil: { ...base, robe: '#de8a3c', robe2: '#a85a24', robeFar: '#c27034', collar: '#6d4a35', sash: '#6d4a35', skin: '#f0d0ae', skin2: '#d9ab86',
    legging: '#f4f1e8', leggingFar: '#d8d4ca', sandal: '#c8a55a', wood: '#7d6048', straw: '#d0aa58', strawD: '#94793e', bead: '#cc3a30', cord: '#4a3a30',
    mouth: '#8a3a3a', tongue: '#d98a8a', ink: '#38383e', blush: '#e7a0a0', beard: '#ffffff', beardDark: '#6a5a4a', scar: '#a07a60',
    book1: '#b5584a', book2: '#5876ad', book3: '#78985a', hat: '#c4a45a', cape: '#94793e' ,
    band: '#3f73c8', band2: '#26487e', smear: '#d6c89a', gold: '#d9a92e', gold2: '#9a7420', glow: '#fff6c8' },
  woodcut: { ...base, robe: '#d4661c', robe2: '#9e3417', robeFar: '#a8481a', collar: '#1b130e', sash: '#1b130e', skin: '#f4e3bd', skin2: '#e2c48e',
    legging: '#f4e3bd', leggingFar: '#e2c48e', sandal: '#1b130e', wood: '#1b130e', straw: '#e0a43c', strawD: '#9e3417', bead: '#c0281a', cord: '#1b130e',
    mouth: '#9e3417', tongue: '#e7a07a', ink: '#1b130e', blush: '#e89a72', beard: '#f4e3bd', beardDark: '#1b130e', scar: '#9e3417', white: '#f4e3bd', star: '#c0281a',
    book1: '#1b130e', book2: '#b3311d', book3: '#1b130e', hat: '#e0a43c', cape: '#1b130e', page: '#f4e3bd', paper: '#f4e3bd' ,
    band: '#2a5fa8', band2: '#1b2f5a', smear: '#f0c870', gold: '#e8b030', gold2: '#9e6a12', glow: '#fff0b8' },
  charcoal: { ...base, robe: '#c8742c', robe2: '#7a4424', robeFar: '#8e5430', collar: '#2a2624', sash: '#2a2624', skin: '#ddd8cf', skin2: '#b2aca2',
    legging: '#d6d2ca', leggingFar: '#a9a59e', sandal: '#8a8378', wood: '#4a4540', straw: '#a8a090', strawD: '#5e5a52', bead: '#b8322a', cord: '#1f1f21',
    mouth: '#3a2a2a', tongue: '#9a6a6a', ink: '#1a1a1c', blush: '#c9a9a0', beard: '#eeeeea', beardDark: '#55504a', scar: '#8a8178', white: '#efece6',
    book1: '#555', book2: '#777', book3: '#666', hat: '#a09a8c', cape: '#6a665e', star: '#efece6' ,
    band: '#3f86e0', band2: '#22508e', smear: '#e6e2da', gold: '#f2c440', gold2: '#a88420', glow: '#fffbe0' },
  water: { ...base, robe: '#e8843a', robe2: '#b3562a', robeFar: '#c96a32', collar: '#6b3a24', sash: '#6b3a24', skin: '#f3c8a0', skin2: '#dca27c',
    legging: '#f4eee2', leggingFar: '#dcd2c2', sandal: '#c99c55', wood: '#7a4a2a', straw: '#e0b05c', strawD: '#a87b3a', bead: '#d0343a', cord: '#5a3a28',
    mouth: '#9a3a3a', tongue: '#e88a8a', ink: '#4a3326', blush: '#ec9a92', beard: '#e9e4da', beardDark: '#8a6e5a', scar: '#b9835e',
    book1: '#b5584a', book2: '#5876ad', book3: '#78985a', hat: '#d2a45c', cape: '#a87b3a' ,
    band: '#2f86dc', band2: '#1d5aa6', smear: '#fbe2a8', gold: '#f0b838', gold2: '#c08a20', glow: '#fff2b0' },
  chalk: { ...base, robe: '#f4a052', robe2: '#c4703a', robeFar: '#d08848', collar: '#ecc878', sash: '#ecc878', skin: '#eab892', skin2: '#d0ae90',
    legging: '#e8e6dc', leggingFar: '#b8b6ac', sandal: '#d8b878', wood: '#caa47c', straw: '#f0d27c', strawD: '#c4a85a', bead: '#f25a5a', cord: '#eeede4',
    mouth: '#c85a5a', tongue: '#f0a0a0', ink: '#24322d', blush: '#ee9aa0', beard: '#ffffff', beardDark: '#cfcfcf', scar: '#9a6a52', star: '#f7e58a',
    book1: '#e9a3a8', book2: '#9cc6e0', book3: '#b5d99c', hat: '#ead07c', cape: '#c4a85a' ,
    band: '#8cc8f6', band2: '#5a98d6', smear: '#ffffff', gold: '#ffd84a', gold2: '#e0a830', glow: '#fffad0' },
};
const OUTW = { crayon: 4, pencil: 2.4, woodcut: 3.4, charcoal: 3.4, water: 2, chalk: 3.8 };
const KNOCK = { crayon: 5, pencil: 5, woodcut: 13, charcoal: 5, water: 4, chalk: 5 };

const MW = 1240, MH = 1060, OX = 600, OY = 840;          // the monk's own canvas; his feet at OX, OY
const pool = {};
const layer = key => (pool[key] ??= [cv(MW, MH), cv(MW, MH)]);

export const FIG = { W: 1240, H: 1060, OX: 600, OY: 840 };
// draw the monk's parts in a medium; returns [knock, art, ox, oy] to place his feet on screen
// pal: a palette table like MONK_PAL (the red one passes his own); any figure made of parts can be drawn this way
export function drawMonk(medium, parts, seed, key = medium, pal = MONK_PAL) {
  const M = MEDIA[medium], P = pal[medium], [K, A] = layer(key), k = K.getContext('2d'), a = A.getContext('2d');
  for (const c of [k, a]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, MW, MH); c.setTransform(1, 0, 0, 1, OX, OY); }
  // knock-out: the paper (or the knife's halo) kept clear behind him
  const pad = KNOCK[medium];
  k.fillStyle = M.knock; k.strokeStyle = M.knock; k.lineJoin = 'round'; k.lineCap = 'round';
  for (const p of parts) {
    if (p.knock === false || p.faint || p.role === 'blush' || (p.alpha ?? 1) < 0.9) continue;
    if (p.kind === 'stroke') { k.lineWidth = p.w + pad * 2 + (p.edge ? 4 : 0); k.stroke(path(p.pts, false)); }
    else { const q = path(p.pts, true, p.smooth !== false); k.fill(q); k.lineWidth = pad * 2; k.stroke(q); }
  }
  const ow = OUTW[medium];
  parts.forEach((p, i) => {
    const s = seed * 7 + i * 13.1, col = P[p.role] ?? '#f0f', al = p.alpha ?? 1;
    if (p.kind === 'stroke') {
      if (p.edge) M.stroke(a, p.pts, p.edgeRole ? P[p.edgeRole] : M.line, p.w + ow * 1.3, s, al);
      M.stroke(a, p.pts, col, p.w, s + 1, p.faint ? 0.5 * al : al);
      return;
    }
    if (p.kind === 'flat') {
      a.save(); a.globalAlpha = al; a.fillStyle = col; a.fill(path(p.pts, true, p.smooth !== false)); a.restore();
      return;
    }
    const big = p.lw === undefined || p.lw > 0.75;
    if (medium === 'water' && p.line !== false && al >= 0.9) { a.save(); a.fillStyle = M.knock; a.fill(path(p.pts, true, p.smooth !== false)); a.restore(); }   // washes are see-through: paper under each shape
    M.fill(a, p.pts, col, s, { alpha: al, smooth: p.smooth, gap: big ? 4.2 : 3, width: big ? 5 : 3.2, cutGap: 8, cutW: 2.6, base: medium === 'chalk' ? 0.55 : 0.5,
      density: 0.5, len: [12, 40], dark: p.role === 'robe2' || p.role === 'robeFar' || p.role === 'leggingFar' ? 0.7 : 0, strength: 0.85 });
    if (medium === 'pencil' || medium === 'chalk') { a.save(); a.globalAlpha = 0.45 * al; a.fillStyle = col; a.fill(path(p.pts, true, p.smooth !== false)); a.restore(); }
    if (p.line !== false) M.outline(a, p.pts, true, s + 2, { alpha: al, w: ow * (p.lw ?? 1), color: p.edgeRole ? P[p.edgeRole] : undefined });
  });
  M.post(a, seed, medium === 'chalk' ? 0.35 : 0.6);
  return [K, A, OX, OY];
}
