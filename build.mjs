// Builds the bookmarklet: dist/bookmarklet.txt and the install page index.html (from index.src.html).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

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
