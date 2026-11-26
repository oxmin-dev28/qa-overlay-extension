// Builds the bookmarklet: dist/bookmarklet.txt and the install page index.html (from index.src.html).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const code = readFileSync(new URL('./overlay.js', import.meta.url), 'utf8')
  .replace(/^\s*\/\/.*$/gm, '') // drop full-line comments; inline ones stay (safe inside strings/regex)
  .replace(/^[ \t]+/gm, '') // indentation is never significant here (no <pre>, no indented template text)
  .replace(/\n\s*\n/g, '\n');
const href = 'javascript:' + encodeURIComponent(code);

mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/bookmarklet.txt', import.meta.url), href);
const page = readFileSync(new URL('./index.src.html', import.meta.url), 'utf8')
  .replace('__BOOKMARKLET__', href.replace(/&/g, '&amp;').replace(/"/g, '&quot;'))
  .replace('__OVERLAY_JS__', code.replace(/<\/script/gi, '<\\/script'));
writeFileSync(new URL('./index.html', import.meta.url), page);
console.log(`bookmarklet: ${(href.length / 1024).toFixed(1)} KB`);

// Chrome extension: same overlay.js, readable (the Web Store rejects obfuscated code), plus a zip to share.
copyFileSync(new URL('./overlay.js', import.meta.url), new URL('./extension/overlay.js', import.meta.url));
const zip = new URL('./dist/qa-overlay-extension.zip', import.meta.url).pathname;
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.', '-x', '.*'], { cwd: new URL('./extension/', import.meta.url).pathname }); // ponytail: system zip (macOS/Linux)
console.log('extension: extension/ + dist/qa-overlay-extension.zip');
