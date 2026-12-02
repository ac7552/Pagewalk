// The app: a library of books, a reader, and stepping into a paragraph.
// Everything happens in the browser. Your answers and your own texts are kept in this
// browser's storage and nowhere else.
//
// Addresses:  #/                      the library
//             #/read/<book>/<ch>/<p>  reading, at a chapter (and paragraph), counted from 1
//             #/walk/<book>/<ch>/<p>  inside that paragraph

import { Walk } from './view/walk.js';
import { sceneAt } from '../src/story.js';
import { parseBook, guessMeta, countWords } from '../src/book.js';
import { DEFAULT_PROFILE, normalizeProfile } from '../src/profile.js';
import { hashText } from '../src/random.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

// ---------- keeping things in this browser ----------

const memory = new Map(); // used when storage is full or switched off
const store = {
  get(key, fallback) {
    if (memory.has(key)) return memory.get(key);
    try {
      const v = localStorage.getItem('pagewalk:' + key);
      return v ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  },
  set(key, value) {
    try {
      localStorage.setItem('pagewalk:' + key, JSON.stringify(value));
      memory.delete(key);
      return true;
    } catch {
      memory.set(key, value);
      return false;
    }
  },
  remove(key) {
    memory.delete(key);
    try { localStorage.removeItem('pagewalk:' + key); } catch { /* nothing kept */ }
  },
};

// ---------- books ----------

let shelf = [];
const books = new Map();

async function loadShelf() {
  const res = await fetch('books/index.json');
  const bundled = await res.json();
  shelf = [...bundled.map(b => ({ ...b, own: false })), ...store.get('own', []).map(b => ({ ...b, own: true }))];
}

async function getBook(id) {
  if (books.has(id)) return books.get(id);
  const entry = shelf.find(b => b.id === id);
  if (!entry) throw new Error('No book called ' + id);
  let book;
  if (entry.own) {
    book = store.get('book:' + id, null);
    if (!book) throw new Error(`"${entry.title}" is no longer stored in this browser. Add it again from the library.`);
  } else {
    const res = await fetch(`books/${id}.json`);
    if (!res.ok) throw new Error(`Couldn't load ${id} (${res.status})`);
    book = await res.json();
  }
  books.set(id, book);
  return book;
}

function answersFor(entry) {
  const saved = store.get('answers:' + entry.id, null);
  return { profile: normalizeProfile(saved || entry.profile || DEFAULT_PROFILE), asked: !!saved };
}

function answerTags(p) {
  const tags = [];
  if (p.dinosaurs === 'yes') tags.push('dinosaurs');
  if (p.magic === 'yes') tags.push('magic folk');
  if (p.talking === 'yes') tags.push('talking animals');
  tags.push({ old: 'long ago', victorian: '1800s', modern: 'today' }[p.era]);
  tags.push({ jungle: 'jungle', green: 'green land', cold: 'cold land', dry: 'dry land' }[p.land]);
  return tags;
}

// ---------- the library ----------

function showLibrary() {
  $('reader').hidden = true;
  $('library').hidden = false;
  document.title = 'Pagewalk';
  const list = $('books');
  list.replaceChildren();
  for (const b of shelf) {
    const li = el('li', 'book');
    li.style.setProperty('--spine', `hsl(${hashText(b.id) % 360} 38% 42%)`);
    const h = el('h3');
    const a = el('a', null, b.title);
    const place = store.get('place:' + b.id, null);
    a.href = place ? `#/read/${b.id}/${place.chapter + 1}/${place.paragraph + 1}` : `#/read/${b.id}/1`;
    h.append(a);
    li.append(h, el('div', 'by', [b.author, b.year].filter(Boolean).join(', ') || (b.own ? 'Your text' : '')));
    if (b.blurb) li.append(el('p', 'blurb', b.blurb));
    else if (b.own) li.append(el('p', 'blurb', `${b.words.toLocaleString()} words, ${b.chapters} chapter${b.chapters === 1 ? '' : 's'}.`));
    const tags = el('div', 'answers');
    for (const t of answerTags(answersFor(b).profile)) tags.append(el('span', null, t));
    li.append(tags);
    if (b.own) {
      const rm = el('button', 'btn quiet remove', 'Remove');
      rm.addEventListener('click', () => removeOwn(b.id));
      li.append(rm);
    }
    list.append(li);
  }
}

function removeOwn(id) {
  const entry = shelf.find(b => b.id === id);
  if (!entry || !confirm(`Remove "${entry.title}" from this browser?`)) return;
  store.set('own', store.get('own', []).filter(b => b.id !== id));
  store.remove('book:' + id);
  store.remove('answers:' + id);
  store.remove('place:' + id);
  books.delete(id);
  shelf = shelf.filter(b => b.id !== id);
  showLibrary();
}

// ---------- your own text ----------

function wireOwn() {
  const dialog = $('own-dialog');
  const form = $('own-form');
  const note = $('own-note');
  $('add-own').addEventListener('click', () => {
    form.reset();
    note.textContent = '';
    dialog.showModal();
  });
  form.addEventListener('submit', async e => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    const data = new FormData(form);
    const file = data.get('file');
    let raw = String(data.get('text') || '');
    if (file && file.size) {
      if (file.size > 8_000_000) { note.textContent = 'That file is too big (over 8 MB).'; return; }
      raw = await file.text();
    }
    if (!raw.trim()) { note.textContent = 'Paste some text or choose a file first.'; return; }
    const meta = guessMeta(raw);
    const title = String(data.get('title') || '').trim() || meta.title || 'Untitled';
    const author = String(data.get('author') || '').trim() || meta.author || '';
    const id = 'own-' + hashText(raw).toString(36);
    const book = parseBook(raw, { id, title, author, source: 'Added in this browser' });
    const paragraphs = book.chapters.reduce((n, c) => n + c.paragraphs.length, 0);
    if (!paragraphs) { note.textContent = 'No paragraphs found in that text.'; return; }
    book.profile = { ...DEFAULT_PROFILE };
    const kept = store.set('book:' + id, book);
    const entry = { id, title, author, words: countWords(book), chapters: book.chapters.length, profile: book.profile };
    store.set('own', [...store.get('own', []).filter(b => b.id !== id), entry]);
    books.set(id, book);
    shelf = [...shelf.filter(b => b.id !== id), { ...entry, own: true }];
    dialog.close();
    if (!kept) alert('This text is too big to keep in this browser after you close the tab, but you can read it now.');
    location.hash = `#/read/${id}/1`;
  });
}

// ---------- the reader ----------

const reading = { id: null, chapter: -1 };
const peeks = new Map();

async function showReader(id, chapter, paragraph) {
  const entry = shelf.find(b => b.id === id);
  if (!entry) { location.hash = '#/'; return null; }
  const book = await getBook(id);
  chapter = Math.max(0, Math.min(book.chapters.length - 1, chapter || 0));
  $('library').hidden = true;
  $('reader').hidden = false;
  if (reading.id !== id || reading.chapter !== chapter) {
    reading.id = id;
    reading.chapter = chapter;
    renderChapter(book, entry, chapter);
    window.scrollTo(0, 0);
  }
  document.title = `${book.chapters[chapter].title} · ${book.title}`;
  if (paragraph != null) {
    const p = $('text').querySelector(`p[data-i="${paragraph}"]`);
    if (p) {
      p.scrollIntoView({ block: 'center' });
      p.classList.add('picked');
    }
    return p;
  }
  return null;
}

function renderChapter(book, entry, chapter) {
  $('book-title').textContent = book.title;
  const pick = $('chapter-pick');
  pick.replaceChildren(...book.chapters.map((c, i) => {
    const o = el('option', null, c.title);
    o.value = i;
    return o;
  }));
  pick.value = chapter;
  const text = $('text');
  text.replaceChildren(el('h2', null, book.chapters[chapter].title));
  book.chapters[chapter].paragraphs.forEach((para, i) => {
    const p = el('p', para.verse ? 'verse' : null);
    p.dataset.i = i;
    if (!para.verse) {
      const b = el('button', 'step-in', 'Step in');
      b.type = 'button';
      b.append(el('span', 'peek'));
      p.append(b);
    }
    p.append(para.text);
    text.append(p);
  });
  $('prev-chapter').disabled = chapter === 0;
  $('next-chapter').disabled = chapter === book.chapters.length - 1;
}

function wireReader() {
  const text = $('text');
  let peekTimer = null;
  text.addEventListener('click', e => {
    const p = e.target.closest('p[data-i]');
    if (!p || p.classList.contains('verse')) return;
    if (e.target.closest('.step-in')) return stepIn(Number(p.dataset.i));
    // a tap picks a paragraph, so the button shows on touch screens too
    for (const q of text.querySelectorAll('p.picked')) if (q !== p) q.classList.remove('picked');
    p.classList.toggle('picked');
    if (p.classList.contains('picked')) peek(p);
  });
  text.addEventListener('dblclick', e => {
    const p = e.target.closest('p[data-i]');
    if (p && !p.classList.contains('verse')) {
      window.getSelection()?.removeAllRanges();
      stepIn(Number(p.dataset.i));
    }
  });
  // a hint of where the button leads: "forest · night"
  text.addEventListener('mouseover', e => {
    const p = e.target.closest('p[data-i]');
    clearTimeout(peekTimer);
    if (p) peekTimer = setTimeout(() => peek(p), 140);
  });
  $('chapter-pick').addEventListener('change', e => { location.hash = `#/read/${reading.id}/${Number(e.target.value) + 1}`; });
  $('prev-chapter').addEventListener('click', () => { location.hash = `#/read/${reading.id}/${reading.chapter}`; });
  $('next-chapter').addEventListener('click', () => { location.hash = `#/read/${reading.id}/${reading.chapter + 2}`; });
  $('reader-answers').addEventListener('click', async () => {
    const entry = shelf.find(b => b.id === reading.id);
    const { askQuestions } = await import('./view/panel.js');
    const answers = await askQuestions($('questions'), answersFor(entry).profile, entry.title);
    if (answers) saveAnswers(entry.id, answers);
  });
}

async function peek(p) {
  const span = p.querySelector('.peek');
  if (!span || span.textContent) return;
  const book = books.get(reading.id);
  const entry = shelf.find(b => b.id === reading.id);
  if (!book || !entry) return;
  const key = `${reading.id}/${reading.chapter}/${p.dataset.i}/${JSON.stringify(answersFor(entry).profile)}`;
  if (!peeks.has(key)) {
    const s = sceneAt(book, reading.chapter, Number(p.dataset.i), answersFor(entry).profile);
    peeks.set(key, [s.setting === 'riverbank' ? 'river bank' : s.setting, s.time, s.weather !== 'clear' ? s.weather : null].filter(Boolean).join(' · '));
  }
  span.textContent = peeks.get(key);
}

function saveAnswers(id, answers) {
  store.set('answers:' + id, answers);
  peeks.clear();
  for (const s of $('text').querySelectorAll('.peek')) s.textContent = '';
}

// ---------- stepping in ----------

const walk = new Walk($('walk'));
let pushedWalk = false;

function stepIn(paragraph) {
  pushedWalk = true;
  location.hash = `#/walk/${reading.id}/${reading.chapter + 1}/${paragraph + 1}`;
}

async function openWalk(id, chapter, paragraph) {
  const from = await showReader(id, chapter, paragraph);
  const book = books.get(id);
  const entry = shelf.find(b => b.id === id);
  if (!book || !from || from.classList.contains('verse')) { location.replace(`#/read/${id}/${chapter + 1}`); return; }
  const { profile, asked } = answersFor(entry);
  document.body.classList.add('walking');
  const ok = await walk.open({ book, chapter: reading.chapter, paragraph, profile, from, ask: !asked });
  if (!ok) {
    document.body.classList.remove('walking');
    leaveWalk({ chapter: reading.chapter, paragraph });
  }
}

function leaveWalk(at) {
  const read = `#/read/${reading.id}/${at.chapter + 1}/${at.paragraph + 1}`;
  if (pushedWalk) {
    pushedWalk = false;
    history.back();
    // going back lands on the paragraph we left from; move to where we ended up
    setTimeout(() => history.replaceState(null, '', read), 0);
    setTimeout(() => showReader(reading.id, at.chapter, at.paragraph), 10);
  } else location.replace(read);
}

walk.onClose = at => {
  document.body.classList.remove('walking');
  store.set('place:' + reading.id, at);
  for (const q of $('text').querySelectorAll('p.picked')) q.classList.remove('picked');
  leaveWalk(at);
};
walk.onMove = at => {
  history.replaceState(null, '', `#/walk/${reading.id}/${at.chapter + 1}/${at.paragraph + 1}`);
  store.set('place:' + reading.id, at);
};
walk.onAnswers = answers => saveAnswers(reading.id, answers);

// for the browser checks in test/
window.pagewalk = { walk, store };

// ---------- addresses ----------

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  try {
    if (parts[0] === 'walk' && parts.length === 4) {
      if (!walk.running) await openWalk(parts[1], Number(parts[2]) - 1, Number(parts[3]) - 1);
      return;
    }
    if (walk.running) {
      // the browser's back button: the history step has already happened
      pushedWalk = false;
      walk.close();
    }
    if (parts[0] === 'read' && parts[1]) {
      const p = parts[3] ? Number(parts[3]) - 1 : null;
      await showReader(parts[1], Number(parts[2] || 1) - 1, p);
      if (p != null) store.set('place:' + parts[1], { chapter: reading.chapter, paragraph: p });
      return;
    }
    showLibrary();
  } catch (err) {
    console.error(err);
    alert(err.message);
    location.hash = '#/';
  }
}

async function start() {
  try {
    await loadShelf();
  } catch (err) {
    document.body.replaceChildren(el('p', 'noscript', 'Pagewalk couldn\'t load its books. It needs to be served over http (for example with "npm run serve"), not opened as a file.'));
    return;
  }
  wireOwn();
  wireReader();
  window.addEventListener('hashchange', route);
  route();
}

start();
