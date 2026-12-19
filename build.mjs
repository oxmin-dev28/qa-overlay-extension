// Builds extension/overlay.js from src/overlay/*.js (concatenated in file-name order, one IIFE),
// then packs extension/ into dist/qa-overlay-extension.zip.
//   node build.mjs          build + zip
//   node build.mjs --check  fail if extension/overlay.js is out of date (CI)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const at = p => new URL(p, import.meta.url).pathname;
const parts = readdirSync(at('./src/overlay/')).filter(f => f.endsWith('.js')).sort();
const out = parts.map(f => readFileSync(at('./src/overlay/' + f), 'utf8')).join('');
const target = at('./extension/overlay.js');

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== out) { console.error('extension/overlay.js is out of date: run node build.mjs'); process.exit(1); }
  console.log('extension/overlay.js is up to date');
  process.exit(0);
}
writeFileSync(target, out);
console.log(`extension/overlay.js ← ${parts.length} files`);

const zip = at('./dist/qa-overlay-extension.zip');
mkdirSync(at('./dist/'), { recursive: true });
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.', '-x', '.*'], { cwd: at('./extension/') }); // system zip (macOS/Linux)
console.log('dist/qa-overlay-extension.zip');
