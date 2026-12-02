// How well the reader does on the hand-labeled passages, field by field, and where it goes wrong.
//
//   node tools/eval.mjs              summary and every miss, on the passages the reader was tuned on
//   node tools/eval.mjs --heldout    the same, on passages never used for tuning (the honest number)
//   node tools/eval.mjs --all        every passage, not just the misses

import { readFileSync } from 'node:fs';
import { scoreAll, pct } from '../src/evaluate.js';

const root = new URL('..', import.meta.url);
const file = process.argv.includes('--heldout') ? 'data/heldout.json' : 'data/labeled.json';
const labels = JSON.parse(readFileSync(new URL(file, root))).passages;
console.log(file + '\n');
const books = {};
for (const id of new Set(labels.map(l => l.book))) books[id] = JSON.parse(readFileSync(new URL(`books/${id}.json`, root)));

const t0 = performance.now();
const s = scoreAll(books, labels);
const ms = performance.now() - t0;
const all = process.argv.includes('--all');

for (const r of s.results) {
  if (r.perfect && !all) continue;
  const bits = [];
  if (r.setting === false) bits.push(`setting ${r.scene.setting}`);
  if (r.time === false) bits.push(`time ${r.scene.time}`);
  if (r.weather === false) bits.push(`weather ${r.scene.weather}`);
  if (r.missed.length) bits.push(`missed ${r.missed.join(', ')}`);
  if (r.wrong.length) bits.push(`shouldn't have ${r.wrong.join(', ')}`);
  console.log(`${r.perfect ? '  ok ' : 'MISS '} ${r.id.padEnd(16)} ${bits.join(' | ') || ''}`);
  if (all) console.log(`       ${r.scene.setting}, ${r.scene.time}, ${r.scene.weather}: ${r.scene.things.map(t => `${t.count > 1 ? t.count + ' ' : ''}${t.name || t.kind}`).join(', ')}`);
}

const row = (name, x) => console.log(`${name.padEnd(28)} ${String(x.right).padStart(3)} of ${String(x.of).padEnd(3)} ${pct(x).toFixed(0).padStart(4)} %`);
console.log('');
row('setting right', s.setting);
row('time of day right', s.time);
row('weather right', s.weather);
row('things that are there, found', s.present);
row('things that aren\'t, left out', s.absent);
row('passages with nothing wrong', s.perfect);
console.log(`\n${labels.length} passages read in ${ms.toFixed(0)} ms`);
