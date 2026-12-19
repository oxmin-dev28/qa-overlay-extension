// Checks the panel's colour tokens (src/overlay/07-ui.js :host blocks) against WCAG 2.2 AA, light and dark:
// text pairs need 4.5:1 (1.4.3), control borders, focus ring and severity icons need 3:1 against the panel (1.4.11).
//   node test/tokens.mjs
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/overlay/07-ui.js', import.meta.url), 'utf8');
const block = re => Object.fromEntries([...(css.match(re) || [''])[0].matchAll(/--([\w-]+):([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
const light = block(/:host\{all:initial;[\s\S]*?\}\n/);
const dark = { ...light, ...block(/prefers-color-scheme:dark\)\{:host\{[\s\S]*?\}\}/) };
const hex = (t, v, d = 0) => { const m = /^var\(--([\w-]+)\)$/.exec(v); if (m && d < 5) return hex(t, t[m[1]], d + 1); if (/^#[0-9a-f]{3}$/i.test(v || '')) v = '#' + [...v.slice(1)].map(c => c + c).join(''); if (!/^#[0-9a-f]{6}$/i.test(v || '')) throw new Error('not a hex colour: ' + v); return v; };
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const TEXT = [['tx', 'bg'], ['tx', 'bg2'], ['tx', 'hv'], ['tx2', 'bg'], ['tx2', 'bg2'], ['tx2', 'hv'], ['mu', 'bg'], ['mu', 'bg2'], ['mu', 'hv'], ['mu2', 'bg'], ['mu2', 'bg2'], ['mu2', 'hv'],
  ['ac', 'bg'], ['ac', 'bg2'], ['ac', 'ac-bg'], ['ac', 'ac-bg2'], ['er', 'bg'], ['er', 'er-bg'], ['wa', 'bg'], ['wa', 'wa-bg'], ['po', 'bg'], ['po', 'po-bg'], ['ok', 'bg'], ['ok', 'ok-bg'], ['tx', 'ac-bg'], ['tx2', 'ok-bg'], ['on-ac', 'ac-s'], ['bg', 'tx']];
const UI = [['ctl', 'bg'], ['ring', 'bg'], ['ring', 'hv'], ['er-s', 'bg'], ['wa-s', 'bg'], ['po', 'bg'], ['ac-s', 'bg'], ['ctl', 'bg2']];
let bad = 0;
for (const [name, t] of [['light', light], ['dark', dark]]) {
  for (const [list, min] of [[TEXT, 4.5], [UI, 3]]) for (const [f, b] of list) {
    const r = ratio(hex(t, t[f]), hex(t, t[b]));
    if (r < min) { bad++; console.error(`✗ ${name}: --${f} on --${b} = ${r.toFixed(2)}:1, needs ${min}:1`); }
  }
}
console.log(bad ? `${bad} colour pairs below AA` : `colour tokens: ${2 * (TEXT.length + UI.length)} pairs pass WCAG AA (light and dark)`);
process.exit(bad ? 1 : 0);
