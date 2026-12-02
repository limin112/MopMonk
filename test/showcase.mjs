// v3 showcase check: node test/showcase.mjs [idle|cpu] — round 1 with the director on; logs the beats with fight time
// idle: the monk only throws a light now and then (a new player); cpu: the monk is an easy CPU
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const [mode = 'idle'] = process.argv.slice(2);
const srv = await serve(8795);
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto('http://127.0.0.1:8795/index.html?demo=1&showcase=1&speed=2');
await p.waitForFunction('window.__S && window.__S.match', { timeout: 120000 });
await p.evaluate(async mode => {
  const S = window.__S, m = S.match, { AI } = await import('/src/game/ai.js');
  S.ai = [new AI(m, 'R', 'easy')];
  if (mode === 'cpu') S.ai.push(new AI(m, 'M', 'easy'));
  else setInterval(() => { const M = m.F.M; M.pad.virtual = Math.random() < 0.25 ? { light: true } : {}; }, 120);
}, mode);
let last = '', n = 0;
for (let i = 0; i < 300; i++) {
  await new Promise(r => setTimeout(r, 200));
  const s = await p.evaluate(() => { const m = window.__S.match, { M, R } = m.F;
    return { t: (m.fightT ?? 0).toFixed(1), r: m.round, k: `M lv${M.level} ${M.state} | R lv${R.level} ${R.state}${m.choke ? ' CHOKE' : ''}${m.rescue ? ' WHALE' : ''} | ${m.phase}`, hp: `${Math.round(M.hp)}/${Math.round(R.hp)}`, qi: Math.round(M.qi) }; });
  if (s.k !== last) { console.log(`t${s.t} r${s.r} ${s.k} hp ${s.hp} Mqi ${s.qi}`); last = s.k; }
  if (['CHOKE', 'WHALE'].some(w => s.k.includes(w)) && n < 6 && i % 3 === 0) { n++; await p.screenshot({ path: `test/out/v2/show_${mode}_${n}.png` }); }
  if (s.r > 1 || +s.t > 45) break;
}
await b.close(); srv.close();
