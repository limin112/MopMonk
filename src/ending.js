// The ending (owned by the lead): the old monk's one sweep blows the red one apart into leaves; the leaves swirl up
// and settle, left to right, into "MopMonk" in chalk; where a leaf lands the chalk letter shows through.
import { hash, clamp } from '../kit/core.js';
import { W, H, T, foeScreen } from './film.js';
import { cv, erode } from './tex.js';

const TITLE = 'MopMonk';
const TX = 1230, TY = 400, TFONT = '172px Chalkduster';            // the word, centred at TX, baseline TY (screen)
const COLS = ['#e0453a', '#f08a2c', '#f2c14e', '#d9342b', '#f5a35c'];
const N = 480, L0 = T.leaves, L1 = T.leaves + 0.7, ARRIVE = T.title;

let leaves = null, word = null, wordBox = null;
const layer = cv(W, H);

function build() {
  word = cv(W, 300); const q = word.getContext('2d');
  q.font = TFONT; q.textAlign = 'center'; q.textBaseline = 'alphabetic'; q.fillStyle = '#f1efe6';
  q.fillText(TITLE, TX, 220); q.fillText(TITLE, TX + 2, 221);
  const m = q.measureText(TITLE);
  wordBox = [TX - m.width / 2, TY - m.actualBoundingBoxAscent, TX + m.width / 2, TY + m.actualBoundingBoxDescent];
  const img = q.getImageData(0, 0, W, 300).data, pts = [];
  for (let y = 0; y < 300; y += 8) for (let x = 0; x < W; x += 8) {
    const jx = Math.round(x + 4 * (hash(x * 1.3 + y) - 0.5)), jy = Math.round(y + 4 * (hash(y * 1.7 + x) - 0.5));
    if (jx >= 0 && jx < W && jy >= 0 && jy < 300 && img[4 * (jy * W + jx) + 3] > 150) pts.push([jx, jy - 220 + TY]);
  }
  pts.sort((a, b) => hash(a[0] * 0.37 + a[1] * 1.91) - hash(b[0] * 0.37 + b[1] * 1.91));
  const chosen = pts.slice(0, N).sort((a, b) => a[0] - b[0]);
  const x0 = chosen[0][0], x1 = chosen[chosen.length - 1][0];
  leaves = chosen.map(([x, y], k) => {
    const h = hash(k * 7.31), u = (x - x0) / (x1 - x0);
    const te = L0 + (L1 - L0) * hash(k * 2.17);                     // when it tears off him
    const land = Math.min(ARRIVE, te + 0.9 + 0.5 * u + 0.15 * h);  // left letters first
    const [fx, fy] = foeScreen(te);
    const s = [fx + 130 * (hash(k * 4.1) - 0.5), fy - 60 - 240 * hash(k * 5.3)];
    return { x, y, te, land, h, s, rot: hash(k * 1.1) * 6.28, col: COLS[k % COLS.length] };
  });
}

const ease = u => 1 - Math.pow(1 - u, 3);
const leafAt = (L, t) => {
  const a = (t - L.te) / (L.land - L.te);
  if (a >= 1) return { x: L.x, y: L.y, r: L.rot + 0.15 * Math.sin(t * 3 + L.h * 9), k: 1 };
  const e = ease(clamp(a)), c = [L.s[0] + 300 + 400 * L.h, Math.min(L.s[1], L.y) - 260 - 200 * L.h];   // swirl up, then settle
  const x = (1 - e) ** 2 * L.s[0] + 2 * e * (1 - e) * c[0] + e * e * L.x, y = (1 - e) ** 2 * L.s[1] + 2 * e * (1 - e) * c[1] + e * e * L.y;
  return { x: x + 30 * Math.sin(t * 7 + L.h * 20) * (1 - e), y, r: L.rot + a * 12 * (L.h - 0.5) * 2, k: a };
};

export function ending(g, t, C, withMedium) {
  if (t < L0) return;
  if (!leaves) build();
  const q = layer.getContext('2d');
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  // chalk letters where leaves have landed
  q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, W, H);
  q.fillStyle = '#fff';
  for (const L of leaves) {
    const a = (t - L.land) / 0.25;
    if (a <= 0) continue;
    q.beginPath(); q.arc(L.x, L.y, 26 * clamp(a), 0, 7); q.fill();
  }
  q.globalCompositeOperation = 'source-in'; q.drawImage(word, 0, TY - 220); q.globalCompositeOperation = 'source-over';
  erode(q, 'chalk', 0.55, { angle: 12, ox: (Math.floor(t * 15) % 4) * 37, oy: 11 });
  g.drawImage(layer, 0, 0);
  // the leaves
  for (const L of leaves) {
    if (t < L.te) continue;
    const p = leafAt(L, t);
    g.save(); g.translate(p.x, p.y); g.rotate(p.r);
    const sz = p.k >= 1 ? 0.8 : 1.15;
    g.fillStyle = L.col; g.globalAlpha = p.k >= 1 ? 0.85 : clamp((t - L.te) / 0.12);
    g.beginPath(); g.ellipse(0, 0, 10 * sz, 4.6 * sz, 0, 0, 7); g.fill();
    g.strokeStyle = '#1d2925'; g.globalAlpha *= 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(-9 * sz, 0); g.lineTo(9 * sz, 0); g.stroke();
    g.restore();
  }
  g.restore();
}

export function endingTexts(t) {
  if (wordBox && t >= ARRIVE + 0.3) return [{ id: 'title', text: TITLE, x0: wordBox[0], y0: wordBox[1], x1: wordBox[2], y1: wordBox[3] }];
  return [];
}
