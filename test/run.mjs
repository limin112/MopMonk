// headless check: node test/run.mjs <page> [expr-to-wait-for] [shot.png]
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
const [page = 'test/bench.html', expr = 'window.RESULT', shot] = process.argv.slice(2);
const srv = await serve(8766);
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warn' || m.type() === 'log') console.log('[page]', m.text()); });
p.on('response', r => { if (r.status() >= 400) console.log('[404]', r.url()); });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto(`http://127.0.0.1:8766/${page}`);
try { await p.waitForFunction(expr, { timeout: 90000 }); console.log(JSON.stringify(await p.evaluate(expr), null, 1)); } catch (e) { console.log('wait failed', e.message); }
if (shot) { const el = process.env.FULL ? null : await p.$('canvas'); await (el ? el.screenshot({ path: shot }) : p.screenshot({ path: shot })); }
await b.close(); srv.close();
