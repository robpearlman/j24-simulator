// Folds the production build into one self-contained HTML file that opens
// straight from disk: dist/j24-simulator.html. Run by `npm run single`.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const read = (href) => readFileSync(join(dist, href), 'utf8');

let scripts = 0;
let styles = 0;
const html = read('index.html')
  .replace(/<script type="module"[^>]*\ssrc="([^"]+)"[^>]*><\/script>/g, (_, src) => {
    scripts += 1;
    // A closing script tag inside the code would end the element early.
    return `<script type="module">\n${read(src).replace(/<\/script/gi, '<\\/script')}\n</script>`;
  })
  .replace(/<link rel="stylesheet"[^>]*\shref="([^"]+)"[^>]*>/g, (_, href) => {
    styles += 1;
    return `<style>\n${read(href)}\n</style>`;
  });

if (scripts !== 1 || styles !== 1 || /\s(?:src|href)="\/assets\//.test(html)) {
  throw new Error(`Expected one script and one stylesheet to fold in, found ${scripts} and ${styles}.`);
}

// The licences ask that their notices travel with every copy, and the build strips them.
const root = join(dist, '..');
const notice = (path) => readFileSync(join(root, path), 'utf8').trim().replace(/--/g, '- -');
const banner = `<!--
J/24 Sailing Simulator

${notice('LICENSE')}

This file includes three.js (https://threejs.org):

${notice('node_modules/three/LICENSE')}
-->`;

const out = join(dist, 'j24-simulator.html');
writeFileSync(out, html.replace(/<!doctype html>/i, (doctype) => `${doctype}\n${banner}`));
console.log(`Wrote ${out} (${Math.round(html.length / 1024)} kB)`);
