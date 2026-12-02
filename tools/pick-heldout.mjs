// Draws the held-out passages (data/heldout.json) and prints them with the two paragraphs
// before each, for labeling by hand. The draw is fixed, so anyone can check which passages
// were picked and that they weren't chosen to suit the reader.
//
//   node tools/pick-heldout.mjs

import { readFileSync } from 'node:fs';
import { stream } from '../src/random.js';

const root = new URL('..', import.meta.url);
const labeled = JSON.parse(readFileSync(new URL('data/labeled.json', root))).passages.map(l => l.book + ':' + l.at.join('.'));
const out = [];
for (const id of ['lostworld', 'phantastes', 'willows']) {
  const b = JSON.parse(readFileSync(new URL(`books/${id}.json`, root)));
  const rng = stream(20261202 + id.length);
  const picked = [];
  while (picked.length < 5) {
    const c = rng.int(0, b.chapters.length - 1);
    const ps = b.chapters[c].paragraphs;
    const p = rng.int(0, ps.length - 1);
    const para = ps[p];
    if (para.verse || para.text.length < 350 || labeled.includes(`${id}:${c}.${p}`) || picked.some(x => x[0] === c)) continue;
    // must describe somewhere: skip mostly-dialogue paragraphs
    if ((para.text.match(/["“]/g) || []).length > 4) continue;
    picked.push([c, p]);
  }
  for (const [c, p] of picked) out.push({ id, c, p, prev: b.chapters[c].paragraphs.slice(Math.max(0, p - 2), p).map(x => x.text.slice(0, 400)), text: b.chapters[c].paragraphs[p].text });
}
for (const o of out) console.log(`\n=== ${o.id} ${o.c}.${o.p}\n[before] ${o.prev.join('\n[before] ')}\n[TEXT] ${o.text}`);
