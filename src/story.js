// Reading up to a paragraph, so that what's on the page builds on what came before:
// where we are, the time of day, the weather, and who and what is around.
//
//   sceneAt(book, chapter, paragraph, profile) -> scene
//   readPassage(paragraphs, index, profile)     -> scene, for any list of paragraphs (a web page)

import { tokenize } from './text.js';
import { readParagraph, TITLES } from './read.js';
import { KINDS, PHRASES, INDOOR_SETTINGS } from './lexicon.js';
import { normalizeProfile, defaultSetting } from './profile.js';

export const nameOf = t => t.text.replace(/['’]s$/, '');

const NOT_NAMES = new Set(['I', 'God', 'Heaven', 'Providence', 'Nature', 'English', 'England', 'London', 'Monday', 'Tuesday',
  'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December', 'Christmas', 'O', 'Oh', 'Ah', 'Yes', 'No', 'Well', 'Now',
  'Then', 'There', 'Here', 'But', 'And', 'The', 'Mr', 'Mrs', 'Miss', 'Sir', 'Lord', 'Lady', 'Professor', 'Dr', 'Doctor',
  'Captain', 'King', 'Queen', 'Prince', 'Princess', 'Uncle', 'Aunt', 'Master', 'Mistress', 'Madam', 'Chapter', 'Fairy',
  'Land', 'Street', 'Road', 'Hall', 'Club', 'Terrace', 'Wood', 'River', 'Lake', 'Bank', 'Square', 'Lane', 'Avenue',
  'Indian', 'Indians', 'American', 'South', 'North', 'East', 'West', 'Doctor', 'Bother', 'Hang', 'Hooray', 'Poop-poop']);
const PLACE_BEFORE = new Set(['in', 'at', 'to', 'from', 'near', 'towards', 'into', 'through', 'across']);
const PLACE_AFTER = new Set(['Street', 'Road', 'Hall', 'Club', 'Terrace', 'Land', 'Wood', 'River', 'Lake', 'Square', 'Lane',
  'Avenue', 'Park', 'Bridge', 'Station', 'Island', 'Mountains', 'Hill', 'Castle', 'Abbey', 'House', 'Court', 'Gardens']);

// People named in the text so far: name -> man | woman | person.
export function findNames(paragraphs) {
  const seen = new Map();
  for (const text of paragraphs) {
    const { tokens } = tokenize(text);
    tokens.forEach((t, i) => {
      const name = nameOf(t);
      if (!t.cap || t.punct || name.length < 3 || !/^[A-Z][a-z]+(-[A-Za-z][a-z]+)?$/.test(name) || NOT_NAMES.has(name) || NOT_NAMES.has(name.replace(/s$/, ''))) return;
      if (PHRASES.has(t.lemma) || /ly$/.test(name)) return;
      const next = tokens[i + 1];
      if (next && !next.punct && PHRASES.has(next.lemma) && !next.cap) return; // "Assai palm"
      const rec = seen.get(name) || { count: 0, inner: 0, place: 0, he: 0, she: 0, title: null };
      rec.count++;
      if (!t.sentenceStart) rec.inner++;
      const before = tokens[i - 1];
      const after = tokens[i + 1];
      if (before && PLACE_BEFORE.has(before.lower) && !TITLES.has(before.lower)) rec.place++;
      if (after && PLACE_AFTER.has(after.text)) rec.place += 2;
      if (before && TITLES.has(before.lower)) rec.title = TITLES.get(before.lower);
      for (let k = i + 1; k < Math.min(tokens.length, i + 16); k++) {
        const w = tokens[k].lower;
        if (w === 'he' || w === 'his' || w === 'him' || w === 'himself') { rec.he++; break; }
        if (w === 'she' || w === 'her' || w === 'hers' || w === 'herself') { rec.she++; break; }
      }
      seen.set(name, rec);
    });
  }
  const names = new Map();
  for (const [name, r] of seen) {
    if (r.inner < 1 && !r.title) continue;
    if (r.count < 2 && !r.title) continue;
    if (r.place > r.count * 0.5) continue;
    const kind = r.title && r.title !== 'person' ? r.title : r.she > r.he ? 'woman' : r.he > 0 ? 'man' : 'person';
    names.set(name, kind);
  }
  return names;
}

const keyOf = m => m.name || m.kind;

const IMPLIED = { river: 'river', riverbank: 'river', lake: 'lake', sea: 'sea', beach: 'sea', desert: 'sand', swamp: 'pool', cliff: 'cliff', mountain: 'mountain', road: 'road' };

// Moving between these doesn't mean we've left everyone behind.
const NEARBY = {
  river: ['riverbank', 'lake'], riverbank: ['river', 'meadow', 'field'], clearing: ['forest', 'jungle'], forest: ['clearing'],
  jungle: ['clearing', 'river'], meadow: ['field', 'riverbank', 'garden'], field: ['meadow'], room: ['hall'], hall: ['room'],
  street: ['village'], village: ['street'], camp: ['forest', 'jungle', 'clearing'],
};

// Evidence for a street is evidence for a town too.
const FAMILY = { street: ['village'], village: ['street'], room: ['hall'], hall: ['room'], river: ['riverbank'], riverbank: ['river'] };

function best(votes) {
  let top = null;
  for (const [s, v] of Object.entries(votes)) {
    const total = v + 0.5 * (FAMILY[s] || []).reduce((sum, f) => sum + (votes[f] || 0), 0);
    if (v > 0 && (!top || total > top[2])) top = [s, v, total];
  }
  return top;
}

// paragraphs: [{ text, verse? }] up to and including the one stepped into.
// before: paragraphs from the previous chapter, read only as a weak starting point.
export function readPassage(paragraphs, index, profileIn, before = []) {
  const profile = normalizeProfile(profileIn);
  const all = [...before, ...paragraphs.slice(0, index + 1)].filter(p => !p.verse).map(p => p.text);
  const names = findNames(all);
  const state = {
    setting: null, settingFrom: null, settingWords: [], weak: true,
    time: null, timeWords: null, timeWeak: true,
    weather: null, weatherWords: null, weatherAge: 0,
    season: null,
    things: new Map(),
    score: {},
  };

  const steps = [
    ...before.filter(p => !p.verse).map(p => ({ text: p.text, prior: true })),
    ...paragraphs.slice(0, index + 1).map((p, i) => ({ text: p.text, verse: p.verse, here: i === index, i })),
  ];
  let last = null;
  let wasPrior = false;
  steps.forEach(step => {
    if (step.verse) return;
    if (!step.prior && wasPrior) {
      // a new chapter: keep the place and time as a guess, forget who was around
      state.things.clear();
      state.weak = true;
      state.timeWeak = true;
    }
    wasPrior = !!step.prior;
    const recent = [...state.things.values()].sort((x, y) => y.lastSeen - x.lastSeen).map(t => t.kind);
    const a = readParagraph(step.text, { profile, names, recent });
    last = a;

    // where: evidence piles up and fades, so one passing word doesn't move us, but a
    // paragraph or two about somewhere else does.
    for (const k of Object.keys(state.score)) state.score[k] *= 0.45;
    for (const [k, v] of Object.entries(a.votes)) state.score[k] = (state.score[k] || 0) + v;
    const top = best(state.score);
    if (top) {
      const [s, v] = top;
      const current = state.setting ? (state.score[state.setting] || 0) : 0;
      const need = state.weak ? 1.2 : 2;
      if (!state.setting || (s !== state.setting && v >= need && v > current + 0.5)) {
        if (state.setting && s !== state.setting && !(NEARBY[s] || []).includes(state.setting)) state.things.clear();
        state.setting = s;
        state.weak = false;
        state.settingFrom = step.here ? 'here' : 'earlier';
        state.settingWords = wordsFor(a, s);
        state.settingSpans = spansFor(a, s);
      } else if (s === state.setting && step.here && a.votes[s]) {
        state.settingFrom = 'here';
        state.settingWords = wordsFor(a, s);
        state.settingSpans = spansFor(a, s);
      }
    }

    // when
    const strongEnough = a.time && (a.time.weight >= 1.5 || !state.time || (state.timeWeak && a.time.weight >= 1));
    if (a.time && strongEnough && (!a.time.speech || !state.time || state.timeWeak)) {
      state.time = a.time.value;
      state.timeWords = { words: a.time.words, from: step.here ? 'here' : 'earlier', said: a.time.speech };
      state.timeWeak = false;
    }
    if (a.weather) {
      state.weather = a.weather.value;
      state.weatherWords = { words: a.weather.words, from: step.here ? 'here' : 'earlier' };
      state.weatherAge = 0;
    } else if (++state.weatherAge > 10 && ['rain', 'storm', 'fog', 'cloudy'].includes(state.weather)) {
      state.weather = null;
    }
    if (a.season) state.season = a.season;

    // who and what
    const idx = step.prior ? -1 : step.i;
    for (const m of a.mentions) {
      const key = keyOf(m);
      const had = state.things.get(key);
      const thing = had ? { ...had } : { kind: m.kind, name: m.name, count: 0, size: 1, colour: null, relation: null, far: false, guessed: m.guessed };
      thing.count = Math.max(thing.count, m.count);
      thing.size = Math.max(thing.size, m.size);
      thing.colour = m.colour || thing.colour;
      thing.relation = m.relation || thing.relation;
      thing.far = m.far || (had ? had.far : false);
      thing.guessed = thing.guessed && m.guessed;
      thing.lastSeen = idx;
      thing.why = m.sentence;
      thing.words = m.words;
      // where in this paragraph it was named, so the page can mark it
      thing.spans = [...(had && had.lastSeen === idx && had.spans ? had.spans : []), m.span].filter(Boolean);
      state.things.set(key, thing);
    }
    for (const [key, t] of state.things) {
      const age = idx - t.lastSeen;
      const keep = KINDS[t.kind]?.group === 'person' || KINDS[t.kind]?.talk ? 6 : 4;
      if (age > keep) state.things.delete(key);
    }
  });

  const here = steps.length ? steps[steps.length - 1] : null;
  let setting = state.setting || defaultSetting(profile.land);
  // on the water, if we're in a boat
  // on the water only if we're in the boat, not when one is tied up at the bank
  const recent = steps.slice(-3).map(st => st.text).join(' ');
  const afloat = [...state.things.values()].some(t => ['boat', 'canoe'].includes(t.kind))
    && /\b(row(s|ed|ing)?|paddl\w*|scull\w*|punt(ed|ing)|steer\w*|aboard|on board|in the (boat|canoe)|drift(ed|ing)|afloat|current)\b/i.test(recent);
  if (setting === 'riverbank' && afloat) setting = 'river';
  // what the place itself brings: a river bank has a river
  const implied = IMPLIED[setting];
  if (implied && !state.things.has(implied)) state.things.set(implied, { kind: implied, name: null, count: 1, size: 1, colour: null, relation: null, far: false, implied: true, lastSeen: -2, why: null, words: null });
  if (state.weather === 'snow' && !state.things.has('snow') && !INDOOR_SETTINGS.has(setting)) state.things.set('snow', { kind: 'snow', count: 1, size: 1, implied: true, lastSeen: -2 });
  const things = [...state.things.values()].map(t => {
    const now = !!here && t.lastSeen === here.i;
    return { ...t, here: now, spans: now ? t.spans || [] : [] };
  });
  return {
    profile,
    setting,
    indoor: INDOOR_SETTINGS.has(setting),
    time: state.time || 'day',
    weather: state.weather || 'clear',
    season: state.season,
    things,
    why: {
      setting: state.setting ? { words: state.settingWords, from: state.settingFrom, spans: state.settingFrom === 'here' ? state.settingSpans || [] : [] } : { words: [], from: 'guess', spans: [] },
      time: state.timeWords || { words: null, from: 'guess' },
      weather: state.weatherWords || { words: null, from: 'guess' },
    },
    dropped: last ? last.dropped : [],
    text: here ? here.text : '',
    sentences: last ? last.sentences : [],
  };
}

// The words in a paragraph that voted for a setting, strongest first.
function wordsFor(a, setting) {
  const out = [];
  for (const v of [...a.voters].sort((x, y) => y.weight - x.weight)) {
    if (v.setting === setting && !out.includes(v.words)) out.push(v.words);
  }
  return out.slice(0, 4);
}

function spansFor(a, setting) {
  return a.voters.filter(v => v.setting === setting && v.span).map(v => v.span);
}

// A paragraph of a bundled book.
export function sceneAt(book, chapter, paragraph, profile) {
  const ch = book.chapters[chapter];
  const prev = chapter > 0 ? book.chapters[chapter - 1].paragraphs.slice(-8) : [];
  return readPassage(ch.paragraphs, paragraph, profile || book.profile, prev);
}
