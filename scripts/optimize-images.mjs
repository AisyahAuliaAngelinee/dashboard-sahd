#!/usr/bin/env node
// Shrinks public images for the website: lossy WebP at a size that matches how big they are shown.
//   node scripts/optimize-images.mjs          optimize in place, print a report
//   node scripts/optimize-images.mjs --dry    report only
// WebP files are re-encoded only when that saves at least 15%, so running it again is safe.
// PNG/JPG files become .webp next to the original, which is removed; the report lists every
// renamed path so references in app/ can be updated. Uses sharp (installed with Next.js).
import sharp from 'sharp';
import {readdirSync, readFileSync, statSync, writeFileSync, unlinkSync} from 'node:fs';
import {join, relative, extname} from 'node:path';

// Read inputs as buffers and keep no file cache: on Windows sharp's open handles block overwriting.
sharp.cache(false);

const root = 'public';
const dry = process.argv.includes('--dry');
// Never touched: the 3D atlas build, PWA/notification icons (must stay PNG), gallery thumbnails.
const skip = [/^human-atlas\//, /^push-icon-/, /-thumb\.webp$/];
// Longest side in px, from the largest rendered size (desktop @2x, phone @3x). First match wins.
const caps = [
  [/^sahd-logo\.webp$/, 512], // shown at ~77px; 512px keeps the consent PDF logo sharp
  [/^racing\/.*-hd\.png$/, 1402], // portraits, shown up to ~1050px wide
  [/^outfits\//, 1280],
  [/^facilities\//, 1200],
  [/\.(webp|png|jpe?g)$/i, 1920],
];
const quality = file => (/map\./.test(file) ? 85 : 80); // keep street labels on maps crisp

const walk = dir => readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? walk(path) : [path];
});

let before = 0, after = 0;
const renamed = [];
for (const path of walk(root)) {
  const file = relative(root, path).replaceAll('\\', '/');
  const ext = extname(file).toLowerCase();
  if (!['.webp', '.png', '.jpg', '.jpeg'].includes(ext) || skip.some(rule => rule.test(file))) continue;
  const cap = caps.find(([rule]) => rule.test(file))[1];
  const size = statSync(path).size;
  const output = await sharp(readFileSync(path))
    .rotate()
    .resize({width: cap, height: cap, fit: 'inside', withoutEnlargement: true})
    .webp({quality: quality(file), alphaQuality: 90, effort: 6, smartSubsample: true})
    .toBuffer();
  const convert = ext !== '.webp';
  if (!convert && output.length > size * 0.85) continue; // already optimized
  const target = convert ? path.slice(0, -ext.length) + '.webp' : path;
  before += size;
  after += output.length;
  console.log(`${file.padEnd(36)} ${(size / 1024 | 0).toString().padStart(6)}K -> ${(output.length / 1024 | 0).toString().padStart(5)}K${convert ? `  (now ${relative(root, target).replaceAll('\\', '/')})` : ''}`);
  if (convert) renamed.push(['/' + file, '/' + relative(root, target).replaceAll('\\', '/')]);
  if (dry) continue;
  writeFileSync(target, output);
  if (convert) unlinkSync(path);
}
console.log(`\n${dry ? '[dry run] ' : ''}${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
if (renamed.length) console.log('\nUpdate these references:\n' + renamed.map(([from, to]) => `  ${from} -> ${to}`).join('\n'));
