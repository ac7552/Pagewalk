// Turns a public-domain plain-text book (Project Gutenberg layout) into books/<id>.json,
// and adds it to books/index.json with its answers to the opening questions.
//
//   node tools/import-book.mjs <file.txt> <id> "<title>" "<author>" <year> "<source>" [answers] ["<blurb>"]
//
// answers: dinosaurs,magic,talking,era,land, e.g. "no,yes,no,old,green"

import { readFileSync, writeFileSync } from 'node:fs';
import { parseBook, countWords } from '../src/book.js';
import { QUESTIONS, normalizeProfile } from '../src/profile.js';

const [file, id, title, author, year, source, answers = '', blurb = ''] = process.argv.slice(2);
if (!file || !id) {
  console.error('usage: node tools/import-book.mjs <file.txt> <id> "<title>" "<author>" <year> "<source>" [answers] ["<blurb>"]');
  process.exit(1);
}

const bytes = readFileSync(file);
let raw;
try {
  raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
} catch {
  raw = new TextDecoder('latin1').decode(bytes);
}

const given = answers.split(',');
const profile = normalizeProfile(Object.fromEntries(QUESTIONS.map((q, i) => [q.key, given[i]])));
const parsed = parseBook(raw, { id, title, author, year: Number(year), source });
const book = { id, title, author, year: Number(year), source, profile, blurb, chapters: parsed.chapters };

// one chapter per line keeps diffs readable
const head = JSON.stringify({ ...book, chapters: undefined }).slice(0, -1);
const out = head + ',"chapters":[\n' + book.chapters.map(c => JSON.stringify(c)).join(',\n') + ']}\n';
writeFileSync(new URL(`../books/${id}.json`, import.meta.url), out);

const indexUrl = new URL('../books/index.json', import.meta.url);
const index = JSON.parse(readFileSync(indexUrl, 'utf8')).filter(b => b.id !== id);
index.push({ id, title, author, year: Number(year), blurb, profile });
writeFileSync(indexUrl, '[\n' + index.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n');

const paragraphs = book.chapters.reduce((n, c) => n + c.paragraphs.length, 0);
console.log(`${id}: ${book.chapters.length} chapters, ${paragraphs} paragraphs, ${countWords(book)} words`);
