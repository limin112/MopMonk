// long headless run: node test/watch.mjs '<query>' <seconds> [shotEvery] — logs phase changes, power-ups, beams, errors
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const [query = 'demo=1&speed=3', secs = '60', every = '0'] = process.argv.slice(2);
const srv = await serve(8768);
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
const seen = new Set();
p.on('console', m => { const s = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(s.slice(0, 120))) { seen.add(s.slice(0, 120)); console.log('[page]', s.slice(0, 500)); } });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto(`http://127.0.0.1:8768/index.html?${query}`);
await p.waitForFunction('window.__S && window.__S.match', { timeout: 120000 });
let last = '', k = 0;
const t0 = Date.now();
while (Date.now() - t0 < secs * 1000) {
  await new Promise(r => setTimeout(r, 250));
  const st = await p.evaluate(() => { const m = window.__S.match; const f = s => m.F[s]; return { ph: m.phase, r: m.round, w: `${f('M').wins}-${f('R').wins}`, lv: `${f('M').level}/${f('R').level}`, beam: !!(f('M').beam || f('R').beam), lock: !!m.lock, st: `${f('M').state}/${f('R').state}`, x: Math.round((f('M').x + f('R').x) / 2), hp: `${Math.round(f('M').hp)}/${Math.round(f('R').hp)}`, fr: window.__frames, t: m.t.toFixed(1) }; });
  const key = `${st.ph} r${st.r} ${st.w} lv${st.lv} beam${st.beam} lock${st.lock}`;
  if (key !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1), key, st.st, 'x', st.x, 'hp', st.hp, 'gt', st.t, 'fr', st.fr); last = key; }
  if (+every && (Date.now() - t0) / 1000 > (k + 1) * +every) { k++; await p.screenshot({ path: `test/out/watch_${k}.png` }); }
}
await b.close(); srv.close();
