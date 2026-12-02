// play the game headless and take screenshots: node test/shot.mjs '<query>' <out-prefix> <seconds,...>
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const [query = 'demo=1', prefix = 'test/out/game', times = '3,6,9'] = process.argv.slice(2);
const srv = await serve(8767);
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
const seen = new Set();
p.on('console', m => { const s = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(s)) { seen.add(s); console.log('[page]', s.slice(0, 400)); } });
p.on('pageerror', e => console.log('[pageerror]', e.message));
p.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) console.log('[http]', r.status(), r.url()); });
await p.goto(process.env.FILE ? `file://${process.env.FILE}?${query}` : `http://127.0.0.1:8767/index.html?${query}`);
await p.waitForFunction('window.__S && window.__S.mode !== "loading"', { timeout: 120000 });
const t0 = Date.now();
for (const t of times.split(',').map(Number)) {
  const wait = t * 1000 - (Date.now() - t0);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  await p.screenshot({ path: `${prefix}_${t}.png` });
  const st = await p.evaluate(() => { const m = window.__S.match; if (!m) return window.__S.mode; const f = k => `${k}:${m.F[k].state}/${m.F[k].a.act} hp${Math.round(m.F[k].hp)} qi${Math.round(m.F[k].qi)} lv${m.F[k].level} x${Math.round(m.F[k].x)}`; return `${m.phase} r${m.round} t${m.t.toFixed(1)} ${f('M')} ${f('R')} frames${window.__frames}`; });
  console.log(t, st);
}
await b.close(); srv.close();
