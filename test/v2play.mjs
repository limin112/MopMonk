// the bundled v2 game with real keys: menus, 1P (monk) vs easy CPU, 变身 prompt + I, held by the giant → mash J
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { fileURLToPath } from 'node:url';
const FILE = fileURLToPath(new URL('../dist/MopMonk扫帚对决_v2.html', import.meta.url));
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
const seen = new Set();
p.on('console', m => { const s = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(s.slice(0, 100))) { seen.add(s.slice(0, 100)); console.log('[page]', s.slice(0, 400)); } });
p.on('pageerror', e => console.log('[pageerror]', e.message));
await p.goto('file://' + FILE);
await p.waitForFunction('window.__S && window.__S.mode === "title"', { timeout: 120000 });
const W = ms => new Promise(r => setTimeout(r, ms));
const st = async lbl => console.log(lbl, await p.evaluate(() => { const S = window.__S, m = S.match; if (!m) return S.mode + ' diff' + S.sub.diff; const f = k => `${k}:${m.F[k].state}/${m.F[k].a.act} hp${Math.round(m.F[k].hp)} qi${Math.round(m.F[k].qi)} lv${m.F[k].level}`; return `${S.mode} ${m.phase} ${f('M')} ${f('R')} choke:${!!m.choke}`; }));
const out = n => p.screenshot({ path: `test/out/v2/play_${n}.png` });
// help screen
await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await W(400); await out('help');
await p.keyboard.press('Escape'); await W(200); await p.keyboard.press('ArrowDown');
await p.keyboard.press('Enter'); await W(300); await st('setup'); await out('setup');
await p.keyboard.press('Enter'); await W(2600); await st('started');
await p.evaluate(() => { window.__S.ai = []; });             // a still CPU: we drive both
const tap = async (k, n = 1, gap = 120) => { for (let i = 0; i < n; i++) { await p.keyboard.down(k); await W(60); await p.keyboard.up(k); await W(gap); } };
await tap('KeyJ', 3, 160); await st('light chain');
// the 变身 prompt
await p.evaluate(() => { window.__S.match.F.M.qi = 100; }); await W(300); await out('prompt'); await st('qi full');
await tap('KeyI'); await W(1800); await st('after I');
// the giant grabs him; mash J
await p.evaluate(() => { const m = window.__S.match, R = m.F.R; R.level = 2; R.qi = 100; m.free(R); m.F.M.x = R.x - 380; m.F.R.a.dir = -1; m.F.M.qi = 0; m.attack(R, 'grab'); });
await W(900); await st('grabbed'); await out('held');
await tap('KeyJ', 8, 70); await W(300); await st('after mash');
await b.close();
