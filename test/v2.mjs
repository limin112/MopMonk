// v2 scenes, forced from the page: node test/v2.mjs <scene> [x] — scenes: giant, choke, held, mash, whale, whalechoke
// screenshots to test/out/v2/<scene>_<n>.png with the fight state printed
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const [scene = 'giant', X = '5600'] = process.argv.slice(2);
const srv = await serve(8771);
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
const seen = new Set();
p.on('console', m => { const s = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(s.slice(0, 120))) { seen.add(s.slice(0, 120)); console.log('[page]', s.slice(0, 600)); } });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto(`http://127.0.0.1:8771/index.html?demo=1`);
await p.waitForFunction('window.__S && window.__S.match && window.__S.match.phase === "fight"', { timeout: 120000 });
const W = ms => new Promise(r => setTimeout(r, ms));
const st = () => p.evaluate(() => { const m = window.__S.match, f = k => `${k}:${m.F[k].state}/${m.F[k].a.act} hp${Math.round(m.F[k].hp)} qi${Math.round(m.F[k].qi)} lv${m.F[k].level} g${m.F[k].giant.toFixed(2)} x${Math.round(m.F[k].x)} air${Math.round(m.F[k].air)}`; return `${m.phase} t${m.t.toFixed(2)} z${window.__S.cam.z.toFixed(2)} ${f('M')} ${f('R')} choke:${!!m.choke} whale:${!!m.rescue}`; });
let n = 0;
const shot = async (ms, k = 1) => { for (let i = 0; i < k; i++) { await W(ms); const s = await st(); n++; await p.screenshot({ path: `test/out/v2/${scene}_${n}.png` }); console.log(n, s); } };
if (scene === 'demo') {                      // CPU vs CPU (?diff via X = easy|normal|hard): log what happens
  const diff = isNaN(+X) ? X : 'hard';
  await p.evaluate(d => { const S = window.__S; S.ai.forEach(a => { a.d = { easy: 0, normal: 1, hard: 2 }[d] !== undefined ? a.constructor.name && a.d : a.d; }); }, diff);
  let last = '';
  for (let i = 0; i < 400; i++) {
    await W(500);
    const s = await p.evaluate(() => { const m = window.__S.match; if (!m) return 'none'; const { M, R } = m.F; return `${m.phase} r${m.round} ${Math.ceil(m.timer)}s | M hp${Math.round(M.hp)} lv${M.level} ${M.state}${M.whaleUsed ? ' whaleUsed' : ''} | R hp${Math.round(R.hp)} lv${R.level} ${R.state}${R.giant > 0.5 ? ' GIANT' : ''}${m.choke ? ' CHOKE' : ''}${m.rescue ? ' WHALE' : ''} | wins ${M.wins}-${R.wins}`; });
    const key = s.replace(/hp\d+/g, '').replace(/ \d+s /, ' ');
    if (key !== last) { console.log(s); last = key; }
    if (s.startsWith('end')) { n++; await p.screenshot({ path: `test/out/v2/demo_end.png` }); break; }
  }
  await b.close(); srv.close(); process.exit(0);
}
// a quiet stage: no AI, both standing at X
await p.evaluate((x) => {
  const S = window.__S, m = S.match; S.ai = [];
  for (const f of [m.F.M, m.F.R]) { f.pad.virtual = {}; m.free(f); }
  m.F.M.x = x - 330; m.F.R.x = x + 330; m.F.M.a.dir = 1; m.F.R.a.dir = -1; m.timer = 99;
}, +X);
await W(300);
const giant = () => p.evaluate(() => { const m = window.__S.match, R = m.F.R; R.level = 1; R.qi = 100; m.powerup(R); });
if (scene === 'giant') { await giant(); await shot(250, 8); }
if (['choke', 'held', 'mash', 'whalechoke'].includes(scene)) {
  await giant(); await W(1900);
  await p.evaluate(() => { const m = window.__S.match, R = m.F.R; R.qi = 100; m.F.M.x = R.x - 360; m.attack(R, 'grab'); });
  if (scene === 'choke') await shot(400, 10);
  if (scene === 'held') { await shot(500, 2); await p.evaluate(() => { const m = window.__S.match; m.F.M.qi = 100; m.heldPower(m.F.M); }); await shot(180, 9); }
  if (scene === 'mash') { await shot(500, 1); await p.evaluate(() => { const m = window.__S.match; m.F.M.mash = 99; }); await shot(150, 5); }
  if (scene === 'whalechoke') { await shot(500, 1); await p.evaluate(() => { const m = window.__S.match; m.F.M.hp = 300; }); await shot(220, 10); }
}
if (scene === 'whale') { await p.evaluate(() => { const m = window.__S.match; m.F.M.hp = 300; }); await shot(200, 12); }
await b.close(); srv.close();
