// mash J (light) against a still CPU for 20 s (walking in when out of reach): the longest combo, how often he is ever free, the qi both gain
// node test/mash.mjs [hz=10] [port=8796]
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const hz = +(process.argv[2] ?? 10), port = +(process.argv[3] ?? 8796);
const srv = await serve(port);
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto(`http://127.0.0.1:${port}/index.html?demo=1`);
await p.waitForFunction('window.__S && window.__S.match && window.__S.match.phase === "fight"', { timeout: 120000 });
const r = await p.evaluate(hz => new Promise(done => {
  const S = window.__S, m = S.match, { M, R } = m.F; S.ai = [];
  for (const f of [M, R]) { f.pad.virtual = {}; m.free(f); f.qi = 0; f.hp = 1000; }
  M.x = 5000; R.x = 5250; M.a.dir = 1; R.a.dir = -1; m.timer = 99;
  const t0 = performance.now(); let full = 0, maxC = 0, freeT = 0, last = t0, downs = 0, wasDown = false;
  const tick = () => {
    const now = performance.now(), el = now - t0;
    const far = Math.abs(R.x - M.x) > 230;   // a player walks in and keeps mashing
    M.pad.virtual = { light: !far && (el % (1000 / hz)) < 500 / hz, [R.x > M.x ? 'right' : 'left']: far };
    if (M.qi >= 100 && !full) full = (el / 1000).toFixed(1);
    maxC = Math.max(maxC, R.combo);
    if (R.state === 'free' || R.state === 'guard') freeT += now - last;
    const dn = R.state === 'blasted' || R.state === 'down'; if (dn && !wasDown) downs++; wasDown = dn; last = now;
    if (el < 20000 && m.phase === 'fight') requestAnimationFrame(tick);
    else done({ maxC, freeMs: Math.round(freeT), downs, qiM: Math.round(M.qi), qiR: Math.round(R.qi), hpR: Math.round(R.hp), qiFullAt: full, lvM: M.level, s: (el / 1000).toFixed(1) });
  };
  requestAnimationFrame(tick);
}), hz);
console.log(`mash ${hz}Hz`, JSON.stringify(r));
await b.close(); srv.close();
