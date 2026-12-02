// Turning plain text into chapters and paragraphs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBook, guessMeta } from '../src/book.js';

test('pasted paragraphs with no headings: one chapter', () => {
  const b = parseBook('The river ran fast.\n\nA heron stood in the reeds.\n\nNight came on.', { title: 'Mine' });
  assert.equal(b.chapters.length, 1);
  assert.equal(b.chapters[0].title, 'Mine');
  assert.equal(b.chapters[0].paragraphs.length, 3);
});

test('one paragraph per line, no blank lines', () => {
  const b = parseBook('First line here.\nSecond line here.\nThird line here.\nFourth line here.');
  assert.equal(b.chapters[0].paragraphs.length, 4);
});

test('chapter headings in their usual forms', () => {
  const text = 'CHAPTER I.\n\nIt began.\n\nChapter 2: The Wood\n\nTrees.\n\nCHAPTER THREE\n\nThe end of it.\n\nIV. THE WILD WOOD\n\nSnow.';
  const b = parseBook(text);
  assert.deepEqual(b.chapters.map(c => c.title), ['Chapter I', 'Chapter 2: The Wood', 'Chapter Three', 'Chapter IV: The Wild Wood']);
});

test('a Gutenberg licence is cut off, and its title and author read', () => {
  const raw = 'Title: A Book\nAuthor: Someone\n\n*** START OF THE PROJECT GUTENBERG EBOOK A BOOK ***\n\nCHAPTER I.\n\nIt began.\n\n*** END OF THE PROJECT GUTENBERG EBOOK A BOOK ***\n\nLicence text.';
  const b = parseBook(raw);
  assert.equal(b.chapters.length, 1);
  assert.deepEqual(b.chapters[0].paragraphs, [{ text: 'It began.' }]);
  assert.deepEqual(guessMeta(raw), { title: 'A Book', author: 'Someone' });
});

test('a contents page does not make empty chapters', () => {
  const b = parseBook('CHAPTER I.\nCHAPTER II.\n\nCHAPTER I.\n\nOne.\n\nCHAPTER II.\n\nTwo.');
  assert.equal(b.chapters.length, 2);
});
