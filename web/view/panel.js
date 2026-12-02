// The words around the scene: where and when we are and why, what's here, the paragraph
// with what was used and what was left out, and the questions.
// Text from the page is only ever set as text, never as HTML.

import { QUESTIONS, normalizeProfile } from '../../src/profile.js';
import { KINDS } from '../../src/lexicon.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const PLACE_NAMES = { riverbank: 'river bank', 'tree-fern': 'tree fern', room: 'a room', hall: 'a hall', burrow: 'underground' };
const nice = k => PLACE_NAMES[k] || String(k).replace(/-/g, ' ');
const FROM = { here: 'this paragraph', earlier: 'earlier in the story', guess: '' };

export function chips(box, scene) {
  box.replaceChildren();
  const add = (label, value, why, guess) => {
    const c = el('span', 'chip' + (guess ? ' guess' : ''));
    c.tabIndex = 0;
    c.append(el('span', null, label + ' '), el('b', null, value));
    c.append(el('span', 'why', why));
    box.append(c);
  };
  const s = scene.why.setting;
  add('', nice(scene.setting), s.from === 'guess'
    ? 'A guess: the text hasn\'t said where we are yet, so this comes from your answer about the land.'
    : `From ${FROM[s.from]}: ${s.words.map(w => `"${w}"`).join(', ') || 'the place words'}.`, s.from === 'guess');
  const t = scene.why.time;
  add('', scene.time, t.from === 'guess' ? 'A guess: nothing has said the time of day.' : `From ${FROM[t.from]}: "${t.words}"${t.said ? ' (said by someone)' : ''}.`, t.from === 'guess');
  const w = scene.why.weather;
  if (scene.weather !== 'clear' || w.from !== 'guess') add('', scene.weather, w.from === 'guess' ? 'A guess.' : `From ${FROM[w.from]}: "${w.words}".`, w.from === 'guess');
  if (scene.season) add('', scene.season, 'Named in the story.', false);
}

function describe(t) {
  const name = t.name || nice(t.kind);
  const bits = [];
  if (t.count > 1 && !t.name) bits.push('×' + t.count);
  if (t.relation?.target === 'viewer') bits.push(t.relation.rel === 'behind' ? 'behind you' : 'near you');
  else if (t.relation) bits.push(`${t.relation.rel} the ${nice(t.relation.targetName || t.relation.target)}`);
  if (t.far) bits.push('far off');
  if (t.guessed) bits.push('guessed');
  return { name, meta: bits.join(' · ') };
}

// A sentence with the thing's words in bold. Sentences that already open with speech
// marks aren't wrapped in more.
function quote(sentence, words, span) {
  const q = el('div', 'quote');
  if (!sentence) return q;
  const [open, close] = /^["'“‘]/.test(sentence) ? ['', ''] : ['“', '”'];
  // the word itself, not an earlier one that contains it ("well" in "well-worn")
  const re = words ? new RegExp(`(^|[^A-Za-z])(${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![A-Za-z])`, 'g') : null;
  let i = -1;
  if (re) for (const m of sentence.matchAll(re)) { i = m.index + m[1].length; }
  if (i < 0) { q.textContent = open + sentence + close; return q; }
  q.append(open + sentence.slice(0, i), el('b', null, words), sentence.slice(i + words.length) + close);
  return q;
}

// Things that are drawn as the land itself rather than as a model.
const LAND = new Set(['river', 'lake', 'sea', 'stream', 'pool', 'cliff', 'mountain', 'road', 'path', 'snow', 'sand', 'grass', 'moss', 'ditch', 'smoke']);

export function thingList(list, droppedList, scene, world, on) {
  list.replaceChildren();
  droppedList.replaceChildren();
  const placed = new Set(world.items.filter(i => i.fromText).map(i => i.key));
  const shown = scene.things
    .filter(t => KINDS[t.kind] && !(t.implied && !placed.has(t.kind)))
    .sort((a, b) => (b.here - a.here) || (b.lastSeen - a.lastSeen));
  for (const t of shown) {
    const key = t.name || t.kind;
    const li = el('li', t.here ? 'here' : 'earlier');
    const d = describe(t);
    const head = el('div');
    head.append(el('span', 'name', d.name));
    const sky = KINDS[t.kind].group === 'sky';
    const land = LAND.has(t.kind);
    const drawn = placed.has(key) || sky || land;
    const meta = [d.meta, t.implied ? 'comes with the place' : t.here ? '' : 'from earlier', sky ? 'in the sky' : land ? 'part of the land' : drawn ? '' : 'not drawn'].filter(Boolean).join(' · ');
    if (meta) head.append(el('span', 'meta', meta));
    li.append(head);
    if (t.why) li.append(quote(t.why, t.words));
    li.dataset.key = key;
    if (!drawn || sky || land) li.classList.add('unseen');
    else {
      li.addEventListener('click', () => on.select(key));
      li.addEventListener('dblclick', () => on.go(key));
    }
    list.append(li);
  }
  if (!shown.length) list.append(el('li', 'unseen', 'Nothing named yet: this is the place itself.'));
  for (const d of scene.dropped) {
    const li = el('li');
    li.append(el('q', null, d.words), ' — ' + reason(d.why));
    droppedList.append(li);
  }
  droppedList.parentElement.querySelector('.count').textContent = scene.dropped.length ? `(${scene.dropped.length})` : '';
}

const REASONS = {
  'said aloud': 'only said aloud, by someone talking',
  'names a place': 'part of a place name',
  'describes the next word': 'only describes the next word',
  denied: 'the text says it isn\'t there',
  compared: 'only a comparison',
  'taken back': 'taken back later in the sentence',
  'only possible': 'only might be there',
  'only imagined': 'only imagined',
  'only talked about': 'only talked about',
  'only looked for': 'only looked for, not found',
};
export const reason = r => REASONS[r] || r;

// The paragraph, with the words that went into the scene marked.
export function passage(p, scene, on) {
  p.replaceChildren();
  const text = scene.text || '';
  const marks = [];
  for (const t of scene.things) for (const [a, b] of t.spans || []) marks.push({ a, b, cls: 'kept', key: t.name || t.kind, title: `In the scene: ${t.name || nice(t.kind)}` });
  for (const [a, b] of scene.why.setting.spans || []) marks.push({ a, b, cls: 'place', title: `Sets the place: ${nice(scene.setting)}` });
  for (const d of scene.dropped) if (d.span) marks.push({ a: d.span[0], b: d.span[1], cls: 'dropped', title: `Left out: ${reason(d.why)}` });
  marks.sort((x, y) => x.a - y.a || (y.b - y.a) - (x.b - x.a));
  let at = 0;
  for (const m of marks) {
    if (m.a < at || m.b > text.length || m.b <= m.a) continue;
    p.append(text.slice(at, m.a));
    const mk = el('mark', m.cls, text.slice(m.a, m.b));
    mk.title = m.title;
    if (m.key) {
      mk.dataset.key = m.key;
      mk.addEventListener('click', () => on.select(m.key));
    }
    p.append(mk);
    at = m.b;
  }
  p.append(text.slice(at));
}

// The questions, as one form. Resolves with the answers, or null if cancelled.
export function askQuestions(dialog, profile, title) {
  const answers = normalizeProfile(profile);
  const box = dialog.querySelector('.qs');
  dialog.querySelector('.book-title').textContent = title || 'this book';
  box.replaceChildren();
  for (const q of QUESTIONS) {
    const f = el('fieldset', 'q');
    f.append(el('legend', null, q.ask));
    const opts = el('div', 'opts');
    for (const [value, label] of q.options) {
      const l = el('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = q.key;
      input.value = value;
      input.checked = answers[q.key] === value;
      l.append(input, el('span', null, label));
      opts.append(l);
    }
    f.append(opts, el('div', 'hint', q.hint));
    box.append(f);
  }
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      if (dialog.returnValue !== 'ok') return resolve(null);
      const out = {};
      for (const q of QUESTIONS) out[q.key] = dialog.querySelector(`input[name="${q.key}"]:checked`)?.value;
      resolve(normalizeProfile(out));
    }, { once: true });
    dialog.returnValue = '';
    dialog.showModal();
  });
}

export function tip(box, item, x, y) {
  if (!item) { box.hidden = true; return; }
  box.replaceChildren();
  box.append(el('div', 'name', item.name || nice(item.kind === 'door-marker' ? 'door' : item.kind)));
  if (item.why) box.append(quote(item.why, item.label));
  box.hidden = false;
  const w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = Math.min(window.innerWidth - w - 8, x + 14) + 'px';
  box.style.top = Math.min(window.innerHeight - h - 8, y + 14) + 'px';
}
