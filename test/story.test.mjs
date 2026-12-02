// Whole passages: the same passage and answers always give the same scene, and the score on
// the hand-labeled passages doesn't slip.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sceneAt, readPassage } from '../src/story.js';
import { scoreAll, pct } from '../src/evaluate.js';

const root = new URL('..', import.meta.url);
const book = id => JSON.parse(readFileSync(new URL(`books/${id}.json`, root)));
const books = { lostworld: book('lostworld'), phantastes: book('phantastes'), willows: book('willows') };

test('same passage, same answers: same scene', () => {
  const a = sceneAt(books.willows, 3, 8, books.willows.profile);
  const b = sceneAt(books.willows, 3, 8, books.willows.profile);
  assert.deepEqual(a, b);
});

test('different answers: a different scene', () => {
  const yes = sceneAt(books.lostworld, 9, 32, { ...books.lostworld.profile, dinosaurs: 'yes' });
  const no = sceneAt(books.lostworld, 9, 32, { ...books.lostworld.profile, dinosaurs: 'no' });
  assert.ok(yes.things.some(t => t.kind === 'dinosaur'));
  assert.ok(!no.things.some(t => t.kind === 'dinosaur'));
});

test('a scene says why: words for the place, the time and each thing', () => {
  const s = sceneAt(books.willows, 3, 8, books.willows.profile);
  assert.equal(s.setting, 'room');
  assert.ok(s.why.setting.words.length > 0);
  for (const t of s.things.filter(t => t.here)) {
    assert.ok(t.why, `${t.kind} has its sentence`);
    for (const [a, b] of t.spans) assert.ok(s.text.slice(a, b).length > 0);
  }
});

test('pasted text works the same way as a book', () => {
  const s = readPassage([{ text: 'We walked down to the river. A boat was tied to the bank, and two swans floated by.' }], 0, {});
  assert.equal(s.setting, 'riverbank');
  assert.ok(s.things.some(t => t.kind === 'boat'));
  assert.ok(s.things.some(t => t.kind === 'swan' && t.count === 2));
});

const run = file => scoreAll(books, JSON.parse(readFileSync(new URL(file, root))).passages);

test('tuned passages: the score stays where it is', () => {
  const s = run('data/labeled.json');
  assert.ok(pct(s.setting) >= 95, `setting ${pct(s.setting)}`);
  assert.ok(pct(s.time) >= 95, `time ${pct(s.time)}`);
  assert.ok(pct(s.present) >= 98, `found ${pct(s.present)}`);
  assert.ok(pct(s.absent) >= 95, `left out ${pct(s.absent)}`);
  assert.ok(pct(s.perfect) >= 90, `perfect ${pct(s.perfect)}`);
});

test('held-out passages: never tuned on, so only a floor against getting worse', () => {
  const s = run('data/heldout.json');
  assert.ok(pct(s.setting) >= 70, `setting ${pct(s.setting)}`);
  assert.ok(pct(s.present) >= 85, `found ${pct(s.present)}`);
  assert.ok(pct(s.perfect) >= 45, `perfect ${pct(s.perfect)}`);
});

test('reading is quick: under 100 ms a passage', () => {
  const t0 = performance.now();
  let n = 0;
  for (let p = 0; p < 30; p++, n++) sceneAt(books.phantastes, 2, p, books.phantastes.profile);
  assert.ok((performance.now() - t0) / n < 100);
});
