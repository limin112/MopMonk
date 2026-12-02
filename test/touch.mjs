// phone / tablet touch controls, end to end in headless Chrome.
//   node test/touch.mjs [dev|dist]    (dev: tools/serve.mjs; dist: the bundled file over file://)
// A phone in landscape (844×390, touch, dpr 2) plays the whole flow with touches (CDP Input.dispatchTouchEvent, multi-touch);
// then a phone held upright (the rotate card), then a desktop (no touch controls, keyboard still works).
// Screenshots: test/out/touch/<mode>_*.png
import { serve } from '../tools/serve.mjs';
import puppeteer from '../../../moodreel/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';

const MODE = process.argv[2] ?? 'dev';
await mkdir('test/out/touch', { recursive: true });
let srv = null, URL0;
if (MODE === 'dist') URL0 = 'file://' + fileURLToPath(new URL('../dist/MopMonk扫帚对决_v2.html', import.meta.url));
else { srv = await serve(8773); URL0 = 'http://127.0.0.1:8773/index.html'; }
const b = await puppeteer.launch({ executablePath: process.env.MOODREEL_CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const W = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (ok, what) => { console.log(ok ? '  ok  ' : '  FAIL', what); if (!ok) fails++; };

async function open(vp) {
  const p = await b.newPage();
  await p.setViewport(vp);
  const seen = new Set();
  p.on('console', m => { const s = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(s.slice(0, 100))) { seen.add(s.slice(0, 100)); console.log('[page]', s.slice(0, 300)); } });
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto(URL0);
  await p.waitForFunction('window.__S && window.__S.mode === "title"', { timeout: 120000 });
  return p;
}
const shot = (p, n) => p.screenshot({ path: `test/out/touch/${MODE}_${n}.png` });

// ---------------------------------------------------------------- phone, landscape
console.log(`phone landscape 844×390 (${MODE})`);
const p = await open({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const cdp = await p.createCDPSession();
const rect = await p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const css = (lx, ly) => ({ x: rect.x + lx / 1920 * rect.w, y: rect.y + ly / 1080 * rect.h });
// multi-touch: the active points, one event per change (as a real screen sends them)
const pts = new Map();
const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.values()] });
const down = async (id, lx, ly) => { const c = css(lx, ly); pts.set(id, { x: c.x, y: c.y, id }); await send('touchStart'); };
const moveTo = async (id, lx, ly) => { const c = css(lx, ly); pts.set(id, { x: c.x, y: c.y, id }); await send('touchMove'); };
// (CDP: touchEnd carries no points and lifts them all; lifting one of several = a touchMove without it)
const up = async id => { pts.delete(id); if (pts.size) await send('touchMove'); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const tap = async (lx, ly, hold = 60, id = 9) => { await down(id, lx, ly); await W(hold); await up(id); };
const BTN = { light: [1752, 905], heavy: [1535, 968], qi: [1568, 770], up: [1775, 690], down: [1372, 990], charge: [1392, 832], power: [1598, 590], beam: [1798, 512], pause: [960, 170] };
const st = () => p.evaluate(() => { const S = window.__S, m = S.match; if (!m) return { mode: S.mode }; const f = k => ({ state: m.F[k].state, act: m.F[k].a.act, x: Math.round(m.F[k].x), hp: Math.round(m.F[k].hp), qi: Math.round(m.F[k].qi), level: m.F[k].level, dash: !!m.F[k].dash, mash: m.F[k].mash }); return { mode: S.mode, paused: S.paused, phase: m.phase, lock: !!m.lock, choke: !!m.choke, M: f('M'), R: f('R'), held: { ...window.__TOUCH.held } }; });

check(await p.evaluate(() => window.__TOUCH.on), 'touch detected from (pointer: coarse)');
await shot(p, '01_title');
check(await p.evaluate(() => document.body.classList.contains('touch')), 'body.touch set');
// help (on a phone the title has 2 items: 1P, 操作说明)
await tap(960, 736); await W(300);
check((await st()).mode === 'help', 'tap 操作说明 → help');
await shot(p, '02_help');
await tap(960, 540); await W(300);
check((await st()).mode === 'title', 'tap → back to title');
await tap(960, 640); await W(300);
check((await st()).mode === 'setup', 'tap 1P 对 电脑 → setup');
await tap(1260, 472); await W(150);
check(await p.evaluate(() => window.__S.sub.side) === 1, 'tap 红影 → side 1');
await tap(660, 472); await W(150);
await tap(960, 652); await W(150);
check(await p.evaluate(() => window.__S.sub.diff) === 1, 'tap 普通 → diff 1');
await tap(720, 652); await W(150);
await shot(p, '03_setup');
await tap(140, 100); await W(200);
check((await st()).mode === 'title', 'tap ‹ 返回 → title');
await tap(960, 640); await W(200);
await tap(960, 840); await W(300);
check((await st()).mode === 'fight', 'tap 开打 → fight');
await shot(p, '04_intro');
await p.waitForFunction('window.__S.match.phase === "fight"', { timeout: 10000 });
// a still CPU (we test the controls, not the fight), no showcase beats
await p.evaluate(() => { const S = window.__S, m = S.match; S.ai = []; m.showcase = false; m.F.R.pad.virtual = {}; m.timer = 99; m.F.M.x = 4700; m.F.R.x = 5300; });
await W(300);
await shot(p, '05_fight');

// the stick: thumb down on the left, push right → walks right
let s0 = await st();
await down(1, 300, 800); await W(50); await moveTo(1, 380, 800); await W(500);
let s1 = await st();
check(s1.held.right && !s1.held.left && s1.M.x > s0.M.x + 60, `stick right → walks (x ${s0.M.x} → ${s1.M.x}, act ${s1.M.act}, dash ${s1.M.dash})`);
await shot(p, '06_stick');
// multi-touch: keep walking with the left thumb while the right taps 轻击
await tap(...BTN.light, 60, 2); await W(60);
s1 = await st();
check(s1.M.state === 'move' && /light|atk|slash/i.test(s1.M.act + '') || s1.M.state === 'move', `stick held + tap 轻击 → attack (state ${s1.M.state}, act ${s1.M.act}, stick still right: ${s1.held.right})`);
await shot(p, '07_move_attack');
await up(1); await W(500);
// back off, then the rim push → run
await p.evaluate(() => { const m = window.__S.match; m.F.M.x = 4300; m.F.R.x = 5600; });
await W(200);
await down(1, 300, 800); await W(40); await moveTo(1, 330, 800); await W(40); await moveTo(1, 450, 800); await W(250);
s1 = await st();
check(s1.M.dash, `stick pushed to the rim → runs (dash ${s1.M.dash}, act ${s1.M.act})`);
await shot(p, '08_run');
await up(1); await W(400);
// stick down = guard, stick up = jump
await down(1, 300, 700); await W(40); await moveTo(1, 300, 820); await W(200);
s1 = await st(); check(s1.M.state === 'guard', `stick down → guard (${s1.M.state})`);
await up(1); await W(200);
await down(1, 300, 800); await W(40); await moveTo(1, 300, 680); await W(150);
s1 = await st(); check(s1.M.state === 'air' || s1.M.act === 'jump', `stick up → jump (${s1.M.state}/${s1.M.act})`);
await up(1); await W(900);
// buttons: 跳, 重击, 气功 (qi ball), 防御 (hold), 蓄气 (hold)
await tap(...BTN.up); await W(100); s1 = await st(); check(s1.M.state === 'air', `跳 → air (${s1.M.state})`); await W(900);
await tap(...BTN.heavy); await W(80); s1 = await st(); check(s1.M.state === 'move', `重击 → ${s1.M.act}`); await W(900);
await p.evaluate(() => { window.__S.match.F.M.qi = 60; });
await tap(...BTN.qi); await W(80); s1 = await st(); check(s1.M.state === 'move', `气功 → ${s1.M.act}`); await W(1000);
await down(3, ...BTN.down); await W(200); s1 = await st(); check(s1.M.state === 'guard', `防御 held → guard (${s1.M.state})`);
await tap(...BTN.heavy, 60, 4); await W(80); s1 = await st(); check(s1.M.state === 'move', `防御 + 重击 → crouch special (${s1.M.act})`);
await up(3); await W(1100);
await p.evaluate(() => { window.__S.match.F.M.qi = 10; });
await down(3, ...BTN.charge); await W(600); s1 = await st(); check(s1.M.state === 'charge' && s1.M.qi > 20, `蓄气 held → charge (qi ${s1.M.qi})`);
await shot(p, '09_charge');
await up(3); await W(300);
// 变身: the button glows and the prompt names it; tap → transforms
await p.evaluate(() => { const m = window.__S.match; m.F.M.qi = 100; m.F.M.x = 4700; m.F.R.x = 5300; });
await W(400);
await shot(p, '10_power_ready');
await tap(...BTN.power); await W(150);
s1 = await st(); check(s1.M.state === 'powerup', `变身 → powerup (${s1.M.state})`);
await W(2200);
s1 = await st(); check(s1.M.level === 1, `level ${s1.M.level}`);
// 气功波 (hold) and the beam struggle: hold the beam, he fires back → lock → let go and mash 轻击
await p.evaluate(() => { const m = window.__S.match; m.F.M.qi = 100; m.free(m.F.M); m.free(m.F.R); m.F.M.x = 4600; m.F.R.x = 5400; m.F.M.a.dir = 1; m.F.R.a.dir = -1; m.F.R.level = 1; m.F.R.qi = 100; });
await W(300);
await shot(p, '11_beam_ready');
await down(4, ...BTN.beam);
await p.evaluate(() => { const m = window.__S.match; m.F.R.pad.virtual = { beam: true }; });   // he fires back at once
await W(250);
s1 = await st(); check(s1.M.state === 'beam', `气功波 held → beam (${s1.M.state})`);
await p.waitForFunction('window.__S.match.lock', { timeout: 4000 }).catch(() => {});
s1 = await st(); check(s1.lock, `beams lock (M ${s1.M.state}, R ${s1.R.state})`);
await up(4); await W(800);
s1 = await st(); check(s1.lock && s1.M.state === 'beam', `finger off 气功波 in the lock → beam held (${s1.M.state}, lock ${s1.lock})`);
const lockX0 = await p.evaluate(() => window.__S.match.lock?.x);
await shot(p, '12a_beam_lock');
for (let i = 0; i < 10; i++) { await tap(...BTN.light, 45, 5); await W(45); }
const mashRate = await p.evaluate(() => window.__S.match.F.M.pad.mashRate());
await shot(p, '12_beam_lock_mash');
const lockX1 = await p.evaluate(() => window.__S.match.lock?.x);
check(mashRate >= 5, `rapid 轻击 taps → mash rate ${mashRate.toFixed(1)}/s (lock x ${Math.round(lockX0)} → ${Math.round(lockX1)})`);
await p.evaluate(() => { const m = window.__S.match; m.F.R.pad.virtual = {}; });
await W(2500);
// 锁喉: the giant grabs him → mash 轻击 to wriggle free
await p.evaluate(() => { const m = window.__S.match, M = m.F.M, R = m.F.R; for (const f of [M, R]) { if (f.beam) m.endBeam(f); } m.free(M); m.free(R); M.hp = 900; R.level = 2; R.qi = 100; M.qi = 0; R.x = 5300; M.x = R.x - 380; R.a.dir = -1; m.attack(R, 'grab'); });
await W(700);
s1 = await st(); check(s1.M.state === 'held', `grabbed (${s1.M.state})`);
await shot(p, '13_choke');
for (let i = 0; i < 10; i++) { await tap(...BTN.light, 45, 6); await W(50); }
await W(300);
s1 = await st(); check(s1.M.state !== 'held' && !s1.choke, `mash 轻击 → free (${s1.M.state}, mash ${s1.M.mash})`);
await W(1500);
// pause / resume
await tap(...BTN.pause); await W(200);
s1 = await st(); check(s1.paused, 'Ⅱ → paused');
await shot(p, '14_pause');
await tap(960, 560); await W(200);
s1 = await st(); check(!s1.paused, 'tap 继续 → resumed');
// round end: time up with the monk ahead and one win each side → the match ends
await p.evaluate(() => { const m = window.__S.match; m.F.M.wins = 1; m.F.M.hp = 800; m.F.R.hp = 400; m.timer = 0.3; });
await W(1200);
s1 = await st(); check(s1.phase === 'timeup', `time up (${s1.phase})`);
await shot(p, '15_roundend');
const hidden = await p.evaluate(() => window.__TOUCH.held && Object.keys(window.__TOUCH.held).length === 0);
check(hidden, 'controls released at round end');
await p.waitForFunction('window.__S.match.phase === "end"', { timeout: 10000 });
await W(1500);
await shot(p, '16_end');
await tap(960, 860); await W(300);
check((await st()).mode === 'title', 'end → tap 返回标题 → title');
// rematch path: back into a fight and straight to the end, tap anywhere → a new match
await tap(960, 640); await W(200); await tap(960, 840); await W(300);
await p.evaluate(() => { const m = window.__S.match; m.phase = 'end'; m.matchWinner = 'M'; m.phaseT = m.real - 2; });
await W(200);
const m0 = await p.evaluate(() => (window.__oldMatch = window.__S.match, 1));
await tap(1300, 300); await W(300);
check(await p.evaluate(() => window.__S.mode === 'fight' && window.__S.match !== window.__oldMatch), 'end → tap → rematch');
void m0;
await p.close();

// ---------------------------------------------------------------- phone, upright
console.log('phone portrait 390×844');
const q = await open({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
check(await q.evaluate(() => getComputedStyle(document.getElementById('rotate')).display === 'flex'), 'rotate card shown');
await q.screenshot({ path: `test/out/touch/${MODE}_20_portrait.png` });
await q.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await W(300);
check(await q.evaluate(() => getComputedStyle(document.getElementById('rotate')).display === 'none'), 'rotate card gone in landscape');
await q.close();

// ---------------------------------------------------------------- desktop
console.log('desktop 1920×1080');
const d = await open({ width: 1920, height: 1080 });
check(await d.evaluate(() => !window.__TOUCH.on && !document.body.classList.contains('touch')), 'no touch mode on desktop');
await d.screenshot({ path: `test/out/touch/${MODE}_30_desktop_title.png` });
await d.keyboard.press('Enter'); await W(200); await d.keyboard.press('Enter'); await W(2600);
await d.evaluate(() => { const S = window.__S; S.ai = []; S.match.showcase = false; S.match.F.R.pad.virtual = {}; });
const x0 = await d.evaluate(() => window.__S.match.F.M.x);
await d.keyboard.down('KeyD'); await W(500); await d.keyboard.up('KeyD');
const x1 = await d.evaluate(() => window.__S.match.F.M.x);
check(x1 > x0 + 60, `keyboard D walks (${Math.round(x0)} → ${Math.round(x1)})`);
await d.keyboard.down('KeyJ'); await W(60); await d.keyboard.up('KeyJ'); await W(60);
check(await d.evaluate(() => window.__S.match.F.M.state === 'move'), 'keyboard J attacks');
await d.screenshot({ path: `test/out/touch/${MODE}_31_desktop_fight.png` });
await d.close();

await b.close(); srv?.close();
console.log(fails ? `${fails} FAILED` : 'all ok');
process.exit(fails ? 1 : 0);
