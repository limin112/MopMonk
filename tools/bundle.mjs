// One-file build: dist/MopMonk扫帚对决.html opens by double-click (file://), no server.
// Every ES module reachable from src/game/main.js (static + dynamic imports) becomes a data: URL in an import map,
// its relative specifiers rewritten to bare ids ("mm/src/…"), so the browser's own module loader runs it unchanged.
// The sound files go in as base64 (window.__SFX, read by src/sound.js).   node tools/bundle.mjs
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, relative, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENTRY = 'src/game/main.js';
const SPEC = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bexport\s*\*\s*from\s*)(['"])(\.{1,2}\/[^'"\n]+?)\2/g;
const mods = new Map();

async function visit(id) {
  if (mods.has(id)) return;
  mods.set(id, null);
  let src = await readFile(join(ROOT, id), 'utf8');
  const deps = [];
  src = src.replace(SPEC, (m, pre, q, spec) => {
    const dep = normalize(join(dirname(id), spec)).replaceAll('\\', '/');
    deps.push(dep);
    return `${pre}${q}mm/${dep}${q}`;
  });
  mods.set(id, src);
  for (const d of deps) {
    try { await visit(d); } catch (e) { console.warn(`skip ${d} (from ${id}): ${e.code ?? e.message}`); mods.delete(d); }
  }
}
await visit(ENTRY);

const imports = {};
let jsBytes = 0;
for (const [id, src] of mods) {
  if (src == null) continue;
  jsBytes += src.length;
  imports[`mm/${id}`] = `data:text/javascript;base64,${Buffer.from(src).toString('base64')}`;
}

// sound
const sfxDir = join(ROOT, 'sfx'), files = {};
let manifest = null;
try {
  manifest = JSON.parse(await readFile(join(sfxDir, 'manifest.json'), 'utf8'));
  for (const f of await readdir(sfxDir)) if (f.endsWith('.wav')) files[f] = (await readFile(join(sfxDir, f))).toString('base64');
} catch (e) { console.warn('no sound bundled:', e.message); }

const html = (await readFile(join(ROOT, 'index.html'), 'utf8'))
  .replace('<script type="module" src="src/game/main.js"></script>',
    `<script type="importmap">${JSON.stringify({ imports })}</script>\n` +
    (manifest ? `<script>window.__SFX = ${JSON.stringify({ manifest, files })};</script>\n` : '') +
    `<script type="module">import 'mm/${ENTRY}';</script>`);
await mkdir(join(ROOT, 'dist'), { recursive: true });
const out = join(ROOT, 'dist', 'MopMonk扫帚对决_v2.html');   // v2 (giant · 锁喉 · whale); v1 stays as dist/MopMonk扫帚对决.html
await writeFile(out, html);
console.log(`${mods.size} modules (${(jsBytes / 1024).toFixed(0)} KB js), ${Object.keys(files).length} sounds → ${relative(process.cwd(), out)} (${(html.length / 1048576).toFixed(1)} MB)`);
