// The reader on single sentences: what counts as there, and what is only said, compared,
// denied, imagined or looked for.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readParagraph } from '../src/read.js';
import { normalizeProfile } from '../src/profile.js';

const read = (text, answers = {}) => readParagraph(text, { profile: normalizeProfile(answers) });
const kept = r => r.mentions.map(m => m.kind);
const why = (r, kind) => r.dropped.find(d => d.kind === kind)?.why;
const leader = r => Object.entries(r.votes).sort((a, b) => b[1] - a[1])[0]?.[0];

test('a thing that is there is kept', () => {
  assert.deepEqual(kept(read('A canoe lay among the reeds.')).sort(), ['canoe', 'reeds']);
});

test('denied: "there was no boat"', () => {
  const r = read('There was no boat on the river.');
  assert.ok(!kept(r).includes('boat'));
  assert.equal(why(r, 'boat'), 'denied');
  assert.ok(kept(r).includes('river'));
});

test('compared: "the colour of a glacier lake", "as strong as a horse"', () => {
  assert.equal(why(read('Her eyes were the colour of a glacier lake.'), 'lake'), 'compared');
  assert.equal(why(read('He was as strong as a horse.'), 'horse'), 'compared');
});

test('said aloud: speech is not scenery', () => {
  const r = read('"There is a dragon in the wood," he said.', { magic: 'yes' });
  assert.equal(why(r, 'dragon'), 'said aloud');
  assert.ok(!kept(r).includes('dragon'));
});

test('only possible, imagined, or looked for', () => {
  assert.equal(why(read('A tiger might be hiding in the grass.'), 'puma'), 'only possible');
  assert.equal(why(read('I dreamed of a castle on a hill.'), 'castle'), 'imagined');
  assert.equal(why(read('We looked everywhere for a boat, but found none.'), 'boat'), 'only looked for');
});

test('corrected: "it was no sea, but a low bog" is a swamp', () => {
  const r = read('It was no sea, but a low, flat bog.');
  assert.equal(why(r, 'sea'), 'denied');
  assert.equal(leader(r), 'swamp');
});

test('a word that only describes the next one: "stone wall"', () => {
  const r = read('The stone wall ran down to the road.');
  assert.ok(kept(r).includes('wall'));
  assert.ok(!kept(r).includes('rock'));
});

test('counts: "five ducks"', () => {
  const r = read('Five ducks swam past the reeds.');
  assert.equal(r.mentions.find(m => m.kind === 'duck').count, 5);
});

test('the answers decide what a vague word becomes', () => {
  assert.ok(kept(read('A great beast came crashing through the trees.', { dinosaurs: 'yes' })).includes('dinosaur'));
  assert.ok(!kept(read('A great beast came crashing through the trees.', { dinosaurs: 'no' })).includes('dinosaur'));
  assert.ok(kept(read('Tiny forms danced among the flowers.', { magic: 'yes' })).includes('fairy'));
  assert.ok(!kept(read('Tiny forms danced among the flowers.', { magic: 'no' })).includes('fairy'));
});

test('nothing too new for the book: no motor-car long ago', () => {
  assert.equal(why(read('A motor-car came down the road.', { era: 'old' }), 'car'), 'too new for this book');
  assert.ok(kept(read('A motor-car came down the road.', { era: 'modern' })).includes('car'));
});

test('"well" only as a noun: not in "well out of any draught"', () => {
  assert.ok(!kept(read('Two chimney-corners were tucked away in the wall, well out of any draught.')).includes('well'));
  assert.ok(kept(read('They drew water from the old well.')).includes('well'));
});

test('time and weather', () => {
  const r = read('The night was dark and the rain fell steadily.');
  assert.equal(r.time.value, 'night');
  assert.equal(r.weather.value, 'rain');
});

test('where each word is, so the page can mark it', () => {
  const text = 'A canoe lay among the reeds.';
  const m = read(text).mentions.find(x => x.kind === 'canoe');
  assert.equal(text.slice(...m.span), 'canoe');
});
