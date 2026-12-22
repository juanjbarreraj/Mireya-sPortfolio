#!/usr/bin/env node
// =============================================================
//  IMAGE OPTIMIZER  (developer tool — NOT part of the deploy)
//
//  Netlify only runs `node build.mjs`, so the optimized files this
//  script writes are committed to the repo next to the originals.
//  Run it after adding or replacing images in assets-src/img/:
//
//      npm i --no-save sharp
//      node tools/optimize-images.mjs
//
//  What it writes (originals are never modified):
//    work/thumbs/<name>.webp, <name>-480.webp   mosaic thumbnails
//    work/<name>.webp                           only for PNG artwork (viewer)
//    about/<name>.webp                          About photo cycler
//    posters/<name>.webp, <name>-640.webp       video posters
//    tile-*.webp                                project banners
//    brand/name.webp                            hand-written name
//    src/media.json                             width/height of every image
//                                               + letter positions in the name
//
//  build.mjs uses a .webp sibling when it exists and falls back to the
//  original when it does not, so a new image works even before this runs.
// =============================================================
import { createRequire } from 'node:module';
import { readdir, stat, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(path.join(process.cwd(), 'x.js'));
let sharp;
try { sharp = require(process.env.SHARP || 'sharp'); }
catch { console.error('sharp is not installed. Run:  npm i --no-save sharp'); process.exit(1); }

const IMG = path.resolve('assets-src/img');
const FORCE = process.argv.includes('--force');
let made = 0;

const list = async (dir, re) => existsSync(dir) ? (await readdir(dir)).filter((f) => re.test(f) && !f.startsWith('.')).sort() : [];
const fresh = async (src, out) => !FORCE && existsSync(out) && (await stat(out)).mtimeMs >= (await stat(src)).mtimeMs;

async function webp(src, out, { width, quality = 78, alphaQuality = 90, animated = false, effort = 5 } = {}) {
  if (await fresh(src, out)) return;
  await mkdir(path.dirname(out), { recursive: true });
  let im = sharp(src, { animated }).rotate();
  if (width) im = im.resize({ width, withoutEnlargement: true });
  await im.webp({ quality, alphaQuality, effort, smartSubsample: true }).toFile(out);
  const a = (await stat(src)).size, b = (await stat(out)).size;
  made++;
  console.log(`  ${path.relative(IMG, out).padEnd(52)} ${(a / 1024).toFixed(0).padStart(5)} KB → ${(b / 1024).toFixed(0).padStart(4)} KB`);
}

console.log('Optimizing images in assets-src/img …');

// ---- illustrations: thumbnails for the mosaic (+ WebP full view for PNGs)
const work = path.join(IMG, 'work');
for (const f of await list(work, /\.(jpe?g|png)$/i)) {
  const name = f.replace(/\.\w+$/, ''), src = path.join(work, f);
  await webp(src, path.join(work, 'thumbs', `${name}.webp`), { width: 760, quality: 78 });
  await webp(src, path.join(work, 'thumbs', `${name}-480.webp`), { width: 480, quality: 76 });
  if (/\.png$/i.test(f)) await webp(src, path.join(work, `${name}.webp`), { quality: 90, alphaQuality: 95 });
}

// ---- about photos (shown at most ~500 CSS px wide)
const about = path.join(IMG, 'about');
for (const f of await list(about, /\.(jpe?g|png)$/i)) {
  await webp(path.join(about, f), path.join(about, f.replace(/\.\w+$/, '.webp')), { width: 900, quality: 76 });
}

// ---- video posters
const posters = path.join(IMG, 'posters');
for (const f of await list(posters, /\.(jpe?g|png)$/i)) {
  const name = f.replace(/\.\w+$/, '');
  await webp(path.join(posters, f), path.join(posters, `${name}.webp`), { width: 1280, quality: 76 });
  await webp(path.join(posters, f), path.join(posters, `${name}-640.webp`), { width: 640, quality: 74 });
}

// ---- project banners
for (const f of await list(IMG, /^tile-.*\.(jpe?g|png)$/i)) {
  await webp(path.join(IMG, f), path.join(IMG, f.replace(/\.\w+$/, '.webp')), { width: 1600, quality: 78 });
}

// ---- brand: hand-written name (+ where each letter starts and ends, so the
//      intro can "write" it letter by letter)
const brand = path.join(IMG, 'brand');
let nameSlices = null;
if (existsSync(path.join(brand, 'name.PNG'))) {
  const src = path.join(brand, 'name.PNG');
  await webp(src, path.join(brand, 'name.webp'), { width: 960, quality: 84, alphaQuality: 90, effort: 6 });
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, ink = [];
  for (let x = 0; x < W; x++) { let n = 0; for (let y = 0; y < H; y++) if (data[(y * W + x) * 4 + 3] > 40) n++; ink.push(n); }
  let runs = [], start = -1;
  for (let x = 0; x <= W; x++) { const on = x < W && ink[x] > 0; if (on && start < 0) start = x; if (!on && start >= 0) { runs.push([start, x - 1]); start = -1; } }
  const med = runs.map((r) => r[1] - r[0]).sort((a, b) => a - b)[runs.length >> 1];
  runs = runs.flatMap(([a, b]) => {                      // two letters that touch: cut at the thinnest column
    if (b - a < med * 1.6) return [[a, b]];
    let cut = a, best = Infinity;
    for (let x = Math.round(a + (b - a) * 0.3); x < a + (b - a) * 0.7; x++) if (ink[x] < best) { best = ink[x]; cut = x; }
    return [[a, cut], [cut + 1, b]];
  });
  nameSlices = { width: W, height: H, letters: runs };
}

// ---- brand: dashed line as a seamless tile. The drawing starts with a dash and
//      ends with one, so repeating it as-is shows two dashes almost touching at
//      every join. The tile drops the last dash and ends on a normal gap.
//      (styles.css sizes it as 600px × tile width / 800.)
if (existsSync(path.join(brand, 'longline2.PNG'))) {
  const src = path.join(brand, 'longline2.PNG'), out = path.join(brand, 'longline-tile.webp');
  if (!(await fresh(src, out))) {
    const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, on = [];
    for (let x = 0; x < W; x++) { let a = 0; for (let y = 0; y < H; y++) a = Math.max(a, data[(y * W + x) * 4 + 3]); on.push(a > 40); }
    const runs = []; let s = 0;
    for (let x = 1; x <= W; x++) if (x === W || on[x] !== on[s]) { runs.push({ dash: on[s], from: s, len: x - s }); s = x; }
    const gaps = runs.filter((r) => !r.dash && r.from > 0 && r.from + r.len < W).map((r) => r.len).sort((a, b) => a - b);
    const gap = gaps[gaps.length >> 1] || 0;
    const lastDash = runs.filter((r) => r.dash).pop(), lastGap = runs[runs.length - 1].dash ? 0 : runs[runs.length - 1].len;
    let width = W;
    if (on[0] && gap && lastGap < gap * 0.6) {
      const before = runs.filter((r) => !r.dash && r.from < lastDash.from).pop();   // the gap before the last dash
      width = before ? before.from + gap : W;
    }
    await sharp(src).extract({ left: 0, top: 0, width: Math.min(W, width), height: H }).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(out);
    made++;
    console.log(`  ${path.relative(IMG, out).padEnd(52)} ${W} px → ${Math.min(W, width)} px wide (seamless)`);
  }
}

// ---- width/height manifest (lets the build reserve space → no layout shift)
const dims = {};
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { await walk(p); continue; }
    if (!/\.(jpe?g|png|gif|webp)$/i.test(e.name)) continue;
    const m = await sharp(p).metadata();
    const rot = (m.orientation || 1) >= 5;                       // EXIF-rotated portrait
    dims['/assets/img/' + path.relative(IMG, p).split(path.sep).join('/')] = rot ? [m.height, m.width] : [m.width, m.pageHeight || m.height];
  }
}
await walk(IMG);
const sorted = Object.fromEntries(Object.keys(dims).sort().map((k) => [k, dims[k]]));
await writeFile('src/media.json', JSON.stringify({ nameSlices, dims: sorted }).replace(/\],"/g, '],\n"') + '\n');

console.log(`✓ ${made} file(s) written · src/media.json lists ${Object.keys(sorted).length} images`);
