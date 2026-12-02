// Breaking a paragraph into sentences and words: where each word is, its base form,
// and whether it sits inside someone's speech.

const ABBREVIATIONS = new Set(['mr', 'mrs', 'dr', 'st', 'prof', 'messrs', 'mt', 'no', 'vol', 'ch', 'capt', 'col', 'gen', 'rev', 'jr', 'sr']);

// For every character of the paragraph: is it inside quoted speech?
// Double quotes toggle. Single quotes open before a word and close after one, so the
// apostrophes in don't, Toad's and o'clock are left alone.
export function speechMask(text) {
  const mask = new Uint8Array(text.length);
  let dbl = false;
  let sgl = false;
  const isLetter = c => /[A-Za-z0-9]/.test(c || '');
  const isSpace = c => c === undefined || /[\s—(\-]/.test(c);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === '“' || c === '”') {
      dbl = c === '“' ? true : c === '”' ? false : !dbl;
      mask[i] = 1;
      continue;
    }
    if (c === "'" || c === '‘' || c === '’') {
      const prev = text[i - 1];
      const next = text[i + 1];
      if (isLetter(prev) && isLetter(next)) { mask[i] = dbl || sgl ? 1 : 0; continue; }
      if (!sgl && isSpace(prev) && (isLetter(next) || next === '—' || next === '.')) { sgl = true; mask[i] = 1; continue; }
      if (sgl && !isSpace(prev) && !isLetter(next)) { mask[i] = 1; sgl = false; continue; }
    }
    mask[i] = dbl || sgl ? 1 : 0;
  }
  return mask;
}

const IRREGULAR = {
  men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth', geese: 'goose',
  mice: 'mouse', oxen: 'ox', leaves: 'leaf', wolves: 'wolf', elves: 'elf', knives: 'knife',
  shelves: 'shelf', calves: 'calf', halves: 'half', lives: 'life', wives: 'wife', thieves: 'thief',
  loaves: 'loaf', hooves: 'hoof', dwarves: 'dwarf', dwarfs: 'dwarf', scarves: 'scarf',
  potatoes: 'potato', heroes: 'hero', tomatoes: 'tomato', echoes: 'echo', cacti: 'cactus',
  fungi: 'fungus', ladies: 'lady', sheep: 'sheep', deer: 'deer', fish: 'fish', grass: 'grass',
  moss: 'moss', glass: 'glass', woods: 'wood', people: 'people', trousers: 'trousers',
  is: 'is', was: 'was', has: 'has', his: 'his', its: 'its', this: 'this', us: 'us', as: 'as',
  yes: 'yes', less: 'less', unless: 'unless', across: 'across', perhaps: 'perhaps',
  always: 'always', sometimes: 'sometimes', thus: 'thus', news: 'news', series: 'series',
  species: 'species', whereas: 'whereas', besides: 'besides', towards: 'towards',
  afterwards: 'afterwards', upwards: 'upwards', downwards: 'downwards', backwards: 'backwards',
  forwards: 'forwards', homewards: 'homewards', canvas: 'canvas', iris: 'iris', bus: 'bus',
  mattress: 'mattress', compass: 'compass', cypress: 'cypress', fortress: 'fortress',
  princess: 'princess', mistress: 'mistress', wilderness: 'wilderness', darkness: 'darkness',
  stillness: 'stillness', always_: 'always',
};

// Base form of a noun: tree-ferns -> tree-fern, bushes -> bush, horses -> horse.
export function lemma(word) {
  let w = word.toLowerCase().replace(/[’']s$/, '').replace(/[’']$/, '');
  if (w.includes('-')) {
    const parts = w.split('-');
    parts[parts.length - 1] = lemma(parts[parts.length - 1]);
    return parts.join('-');
  }
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length <= 3) return w;
  if (/(ness|ss|us|is|ous)$/.test(w)) return w;
  if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
  if (/(sses|xes|zes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
}

// Sentences: [{ start, end, text }]
export function sentences(text) {
  const out = [];
  let start = 0;
  const re = /[.!?]+["'’”)]*(?=\s+["'‘“(]?[A-Z0-9—])/g;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(start, m.index).match(/([A-Za-z]+)$/);
    if (before && ABBREVIATIONS.has(before[1].toLowerCase()) && m[0] === '.') continue;
    if (before && before[1].length === 1 && /[A-Z]/.test(before[1])) continue; // initials
    const end = m.index + m[0].length;
    out.push({ start, end, text: text.slice(start, end) });
    start = end;
    while (start < text.length && /\s/.test(text[start])) start++;
  }
  if (start < text.length) out.push({ start, end: text.length, text: text.slice(start) });
  return out;
}

// Tokens: words and the punctuation that ends a clause.
//   { text, lower, lemma, start, end, speech, cap, punct, sentence, index }
export function tokenize(text) {
  const mask = speechMask(text);
  const sents = sentences(text);
  const tokens = [];
  const re = /[A-Za-z][A-Za-z'’]*(?:-[A-Za-z][A-Za-z'’]*)*|\d+(?:[.,]\d+)?|[.,;:!?—()]/g;
  let m;
  let s = 0;
  let lastSentence = -1;
  while ((m = re.exec(text))) {
    while (s < sents.length - 1 && m.index >= sents[s].end) s++;
    const raw = m[0];
    const punct = /^[.,;:!?—()]$/.test(raw);
    const clean = raw.replace(/[’']+$/, '');
    const sentenceStart = !punct && s !== lastSentence;
    if (!punct) lastSentence = s;
    tokens.push({
      text: clean,
      lower: clean.toLowerCase(),
      lemma: punct ? raw : lemma(clean),
      start: m.index,
      end: m.index + raw.length,
      speech: mask[m.index] === 1,
      cap: !punct && /^[A-Z]/.test(clean),
      sentenceStart,
      punct,
      sentence: s,
      index: tokens.length,
    });
  }
  return { tokens, sentences: sents };
}

export const NUMBERS = {
  a: 1, an: 1, one: 1, single: 1, lone: 1, two: 2, both: 2, pair: 2, couple: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, twenty: 20,
  few: 3, several: 4, some: 3, many: 9, numerous: 9, countless: 14, hundred: 14, hundreds: 14,
  thousand: 16, thousands: 16, score: 14, scores: 14, multitude: 14, crowd: 10, herd: 7, flock: 9,
  swarm: 14, troop: 8, pack: 6, group: 5, colony: 12, rookery: 14, row: 5, rows: 5, line: 5, lines: 5,
  clump: 4, clumps: 6, cluster: 4, bunch: 4, number: 6, mass: 12, heaps: 6, heap: 4,
};
