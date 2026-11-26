// Packs the extension folder into dist/qa-overlay-extension.zip for sharing (Load unpacked works from extension/ directly).
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const zip = new URL('./dist/qa-overlay-extension.zip', import.meta.url).pathname;
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
rmSync(zip, { force: true });
execFileSync('zip', ['-qr', zip, '.', '-x', '.*'], { cwd: new URL('./extension/', import.meta.url).pathname }); // ponytail: system zip (macOS/Linux)
console.log('dist/qa-overlay-extension.zip');
