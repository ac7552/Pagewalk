// Reading one paragraph: what is really there, and what is only talked about, compared to,
// remembered, denied or imagined.
//
//   readParagraph(text, { profile, names }) -> {
//     mentions: things that are really there, with count, size, colour, where they are,
//     votes:    how strongly each kind of place is suggested,
//     time, weather, season: the strongest clue in the paragraph, with the words that gave it,
//     dropped:  things that were mentioned but are not there, and why (for the "why" panel and tests)
//   }

import { tokenize, NUMBERS } from './text.js';
import { PHRASES, KINDS, GUARDED, LONGEST_PHRASE, GENERIC_BEASTS, SIZE_WORDS, COLOUR_WORDS, DESCRIBING_ENDINGS } from './lexicon.js';
import { has } from './profile.js';

const DETERMINERS = new Set(['a', 'an', 'the', 'this', 'that', 'these', 'those', 'some', 'any', 'his', 'her', 'its', 'their',
  'our', 'my', 'your', 'every', 'each', 'no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'several', 'few', 'many', 'other', 'such', 'own', 'all', 'both', 'more', 'most', 'very', 'and', 'or', 'quite', 'rather']);

// Common describing words, so the reader can step over them to the noun they describe.
const ADJECTIVES = new Set(['old', 'new', 'young', 'living', 'dead', 'wild', 'single', 'strange', 'extraordinary', 'great', 'little',
  'small', 'large', 'huge', 'long', 'thick', 'thin', 'tall', 'broad', 'narrow', 'deep', 'shallow', 'wide', 'high', 'low', 'dark',
  'light', 'bright', 'pale', 'green', 'red', 'white', 'black', 'blue', 'brown', 'grey', 'gray', 'golden', 'yellow', 'silver',
  'clear', 'still', 'cold', 'warm', 'hot', 'dry', 'wet', 'fresh', 'gentle', 'quiet', 'beautiful', 'lovely', 'horrible', 'hideous',
  'terrible', 'dreadful', 'monstrous', 'enormous', 'gigantic', 'immense', 'vast', 'mighty', 'weird', 'filthy', 'leafy',
  'stagnant', 'placid', 'fallen', 'tiny', 'wee', 'sleepy', 'tired', 'weary', 'stately', 'stout', 'fat', 'lean', 'ancient',
  'empty', 'heavy', 'rough', 'smooth', 'solid', 'stone', 'wooden', 'iron', 'brass', 'marble', 'crowded', 'dense', 'open',
  'faint', 'dim', 'sudden', 'distant', 'far', 'near', 'nearest', 'next', 'last', 'first', 'second', 'third', 'whole',
  'half', 'full', 'common', 'curious', 'queer', 'odd', 'friendly', 'kindly', 'dear', 'poor', 'good', 'bad', 'fine',
  'magnificent', 'splendid', 'grand', 'noble', 'shining', 'gleaming', 'glittering', 'blazing', 'burning', 'roaring',
  'smouldering', 'flickering', 'cosy', 'snug', 'comfortable', 'pretty', 'ugly', 'grim', 'gloomy', 'shadowy', 'sunny',
  'misty', 'snowy', 'frozen', 'icy', 'muddy', 'sandy', 'rocky', 'grassy', 'mossy', 'wooded', 'tropical', 'native',
  'enormous', 'colossal', 'massive', 'towering', 'gaunt', 'slender', 'graceful', 'clumsy', 'ferocious', 'fierce', 'savage',
  'dull', 'heavy', 'loathsome', 'obscene', 'reptilian', 'prehistoric', 'scaly', 'leathery', 'winged', 'flying', 'tame',
  'fearsome', 'frightful', 'awful', 'gay', 'merry', 'happy', 'sad', 'lonely', 'solitary', 'twin', 'other']);

const BIG_CUES = new Set(['huge', 'enormous', 'gigantic', 'giant', 'great', 'immense', 'monstrous', 'colossal', 'extraordinary',
  'strange', 'weird', 'terrible', 'horrible', 'hideous', 'dreadful', 'fearsome', 'ferocious', 'prehistoric', 'mighty',
  'massive', 'frightful', 'awful', 'loathsome', 'unwieldy', 'flesh-eating', 'carnivorous']);

const SMALL_CUES = new Set(['tiny', 'little', 'small', 'wee', 'minute', 'gaily', 'decorated', 'glittering', 'winged']);

export const TITLES = new Map([['mr', 'man'], ['mrs', 'woman'], ['miss', 'woman'], ['lord', 'man'], ['lady', 'woman'], ['sir', 'man'],
  ['professor', 'man'], ['prof', 'man'], ['dr', 'person'], ['doctor', 'person'], ['captain', 'man'], ['king', 'man'], ['queen', 'woman'],
  ['prince', 'man'], ['princess', 'woman'], ['uncle', 'man'], ['aunt', 'woman'], ['master', 'man'], ['mistress', 'woman'], ['madam', 'woman']]);

const NEGATORS = new Set(['no', 'not', 'never', 'nor', 'neither', 'without', 'none', 'nothing', 'nobody', 'nowhere']);
const NEGATION_SKIP = new Set(['sign', 'trace', 'mark', 'glimpse', 'sight', 'of', 'any', 'living', 'kind', 'sort', 'single']);

// Words after which what follows is only remembered, imagined or shown in a picture, to the end of the sentence.
const MENTAL = new Set(['think', 'thought', 'thinking', 'remember', 'remembered', 'remembering', 'recall', 'recalled', 'recollect',
  'recollected', 'imagine', 'imagined', 'imagining', 'dream', 'dreamed', 'dreamt', 'dreaming', 'hope', 'hoped', 'hoping',
  'wish', 'wished', 'suppose', 'supposed', 'supposing', 'pretend', 'pretended', 'conceive', 'conceived']);
// "<word> of": stories, pictures and talk about something.
const ABOUT = new Set(['picture', 'photograph', 'sketch', 'drawing', 'painting', 'illustration', 'story', 'stories', 'tale', 'tales',
  'legend', 'legends', 'news', 'account', 'memory', 'memories', 'spoke', 'speak', 'talked', 'talk', 'told', 'heard', 'read',
  'reminded', 'reminds', 'portrait', 'model', 'skeleton', 'image', 'description', 'thought', 'idea', 'fear', 'dread', 'smell']);
const MODALS = new Set(['would', 'might', 'could', 'should', 'may', 'must', 'shall', 'will', 'if', 'unless', 'perhaps', "would've", "could've", "wouldn't", "couldn't", "shouldn't"]);
const PERCEIVE = new Set(['see', 'saw', 'seen', 'hear', 'heard', 'read', 'make', 'perceive', 'discern', 'observe', 'watch', 'smell', 'feel', 'distinguish']);
const SIMILE_STRONG = [['as', 'if'], ['as', 'though'], ['as', 'one'], ['as', 'when'], ['as', 'it', 'were']];
const SIMILE_WEAK = new Set(['like', 'resembling', 'resembled', 'resemble', 'resembles', 'than', 'unlike']);
const SIMILE_PHRASES = [['the', 'size', 'of'], ['the', 'shape', 'of'], ['the', 'colour', 'of'], ['the', 'color', 'of'], ['kind', 'of', 'a'], ['in', 'the', 'shape', 'of']];

// Fixed phrases that mention a thing without meaning it.
const IDIOMS = ['hopelessly at sea', 'all at sea', 'quite at sea', 'utterly at sea', 'completely at sea', 'out of the wood',
  'out of the woods', 'under the weather', 'a fish out of water', 'like a fish out of water', 'rain or shine', 'in the dark',
  'the lion\'s share', 'a red herring', 'cat and dog', 'cats and dogs', 'a dog\'s life', 'by the way', 'on the way',
  'a stone\'s throw', 'over the moon', 'once in a blue moon', 'to the bone', 'a wild goose', 'wild-goose chase']
  .map(s => s.split(' '));
const SEEKING = new Set(['looking', 'looked', 'look', 'hunting', 'hunted', 'hunt', 'searching', 'searched', 'search', 'seeking', 'sought', 'seek', 'wanting', 'longing', 'longed', 'waiting', 'waited', 'asking', 'asked']);
const OUTDOOR = new Set(['outside', 'outdoors', 'out-of-doors', 'open-air']);
const INDOOR = new Set(['indoors', 'inside', 'within-doors']);

const PREPOSITIONS = {
  on: 'on', upon: 'on', onto: 'on', atop: 'on', beside: 'near', by: 'near', near: 'near', at: 'near', alongside: 'near',
  against: 'near', under: 'under', beneath: 'under', underneath: 'under', below: 'under', over: 'above', above: 'above',
  behind: 'behind', before: 'front', across: 'across', along: 'along', round: 'around', around: 'around', among: 'among',
  amongst: 'among', amid: 'among', amidst: 'among', between: 'among', in: 'in', inside: 'in', within: 'in', into: 'in',
};
const LEAVING = new Set(['left', 'leaving', 'leave', 'quitted', 'quit', 'abandoned', 'behind']);
const ARRIVING = new Set(['reached', 'entered', 'into', 'emerged', 'arrived', 'came', 'found', 'stood', 'lay']);
const FAR_WORDS = new Set(['far', 'distant', 'horizon', 'afar', 'yonder', 'remote']);
const STRONG_BOUNDARY = new Set([';', ':', '.', '!', '?']);
const BOUNDARY = new Set([',', ';', ':', '.', '!', '?', '(', ')']);

const TIME_CUES = [
  ['dawn', 3, 'dawn|daybreak|day-break|sunrise|sun-rise|first light|break of day|early morning|early next morning|approach of the sun|sun rose|sun was rising|rising sun|sun had just risen|peep of day|grey of the morning|cock-crow|cockcrow'],
  ['evening', 3, 'evening|dusk|sunset|sun-set|nightfall|night-fall|gloaming|eventide|setting sun|sun set|sun was setting|sun had set|sun went down|sun sank|sun was sinking|sun was getting low|sun getting low|sun hung red and low|low on the horizon|close of day|close of the day|light began to fail|light was failing|growing dark|grew dark|getting dark'],
  ['evening', 0.8, 'twilight'],
  ['night', 3, 'night|midnight|night-time|nighttime|to-night|tonight|dark night|at night'],
  ['night', 2, 'moon|moonlight|moonshine|moonbeam|moonbeams|moonlit|moon-light|half-moon|full moon|stars|starlight|starry|star-light'],
  ['night', 1, 'electric lamp|street lamp|lamplight|lamp-light|gas-lamp|street-lamp'],
  ['day', 2, 'morning|forenoon|noon|midday|mid-day|afternoon|daylight|broad day|all day|next day|daytime|day-time|noonday'],
  ['day', 1.5, 'sunshine|sunlight|sun shone|sun shining|sun was shining|sunny|sun beat|sunbeams|sunbeam'],
].map(([value, weight, list]) => ({ value, weight, seqs: list.split('|').map(s => s.split(' ')) }));

const WEATHER_CUES = [
  ['storm', 3, 'storm|thunder|lightning|tempest|gale|thunderstorm|thunder-storm|thunder-clap'],
  ['rain', 2.5, 'rain|raining|rained|rainy|drizzle|downpour|showers|rain-drops|raindrops|pouring rain'],
  ['snow', 2.4, 'snow|snowing|snowy|snowfall|snow-bank|snowflakes|snow-flakes|snowdrift|snow-drift|snow-covered'],
  ['fog', 2, 'fog|foggy|mist|misty|haze|hazy|vapour|vapours|vapor'],
  ['cloudy', 1, 'clouds|cloudy|overcast'],
  ['clear', 1.2, 'cloudless|clear sky|starry|blue sky'],
].map(([value, weight, list]) => ({ value, weight, seqs: list.split('|').map(s => s.split(' ')) }));

const SEASON_CUES = [
  ['spring', 'spring|springtime|spring-time|april'],
  ['summer', 'summer|midsummer|mid-summer|june|july|august|summer-time'],
  ['autumn', 'autumn|autumnal|september|october|november|harvest'],
  ['winter', 'winter|wintry|mid-december|december|january|february|frosty'],
].map(([value, list]) => ({ value, seqs: list.split('|').map(s => s.split(' ')) }));

const TIME_SPAN_BEFORE = new Set(['from', 'since', 'till', 'until', 'last', 'foregoing', 'previous', 'preceding', 'yesterday', 'every', 'each', 'past', 'other']);
const TIME_SPAN_AFTER = new Set(['to', 'till', 'until', 'before']);

function matchAt(tokens, i, seq) {
  for (let k = 0; k < seq.length; k++) {
    const t = tokens[i + k];
    if (!t || t.punct || t.lower !== seq[k]) return false;
  }
  return true;
}

// Per token: why it can't be taken as really there. Returns arrays of reasons.
function scopes(tokens) {
  const n = tokens.length;
  const why = Array.from({ length: n }, () => null);
  const mark = (from, to, reason) => {
    for (let k = from; k < to; k++) if (!why[k]) why[k] = reason;
  };
  const sentenceEnd = i => {
    let k = i;
    while (k < n && tokens[k].sentence === tokens[i].sentence && !(tokens[k].punct && (tokens[k].text === ';' || tokens[k].text === ':'))) k++;
    return k;
  };
  const clauseEnd = i => {
    let k = i;
    while (k < n && tokens[k].sentence === tokens[i].sentence && !(tokens[k].punct && BOUNDARY.has(tokens[k].text))) k++;
    return k;
  };
  const clauseStart = i => {
    let k = i;
    while (k > 0 && tokens[k - 1].sentence === tokens[i].sentence && !(tokens[k - 1].punct && BOUNDARY.has(tokens[k - 1].text))) k--;
    return k;
  };
  for (let i = 0; i < n; i++) {
    const t = tokens[i];
    if (t.punct) continue;
    const w = t.lower;
    const narrativeOne = w === 'as' && tokens[i + 1]?.lower === 'one' && /ed$/.test(tokens[i + 2]?.lower || ''); // "as one descended"
    if (!narrativeOne && SIMILE_STRONG.some(seq => matchAt(tokens, i, seq))) mark(i, sentenceEnd(i), 'compared');
    else if (SIMILE_WEAK.has(w)) {
      const prev = tokens[i - 1]?.lower;
      const isVerb = w === 'like' && ['i', 'we', 'you', 'they', 'would', 'should', 'did', 'do', 'to', "i'd", "we'd"].includes(prev);
      if (!isVerb) mark(i, clauseEnd(i + 1), 'compared');
    } else if (SIMILE_PHRASES.some(seq => matchAt(tokens, i, seq))) mark(i, clauseEnd(i + 1), 'compared');
    else if (MENTAL.has(w)) mark(i, sentenceEnd(i), 'imagined');
    else if (SEEKING.has(w) && (tokens[i + 1]?.lower === 'for' || tokens[i + 2]?.lower === 'for')) mark(i, clauseEnd(i + 1), 'only looked for');
    else if (ABOUT.has(w) && tokens[i + 1]?.lower === 'of') mark(i + 1, sentenceEnd(i), 'only talked about');
    else if (MODALS.has(w)) {
      const from = clauseStart(i);
      const to = clauseEnd(i + 1);
      const perceiving = tokens.slice(i, to).some(x => PERCEIVE.has(x.lower));
      if (!perceiving) mark(from, to, 'only possible');
    }
  }
  return why;
}

function guardOk(tokens, i) {
  const prev = tokens[i - 1];
  if (!prev || prev.punct) return false;
  return DETERMINERS.has(prev.lower) || ADJECTIVES.has(prev.lower) || SIZE_WORDS[prev.lower] || COLOUR_WORDS[prev.lower] || /'s$/.test(prev.text);
}

// Longest known phrase starting at token i: { kind, length } or null.
function phraseAt(tokens, i) {
  for (let len = Math.min(LONGEST_PHRASE, tokens.length - i); len >= 1; len--) {
    const slice = tokens.slice(i, i + len);
    if (slice.some(t => t.punct)) continue;
    const key = slice.map(t => t.lemma).join(' ');
    const kind = PHRASES.get(key) || (len === 1 && slice[0].lemma.includes('-') ? PHRASES.get(slice[0].lemma.replace(/-/g, ' ')) : null);
    if (kind) {
      if (len === 1 && GUARDED.has(key) && !guardOk(tokens, i)) return null;
      return { kind, length: len };
    }
  }
  // A compound like "elephant-gun" or "toad-like": only its last part names the thing, and only
  // if that part isn't a describing ending.
  const t = tokens[i];
  if (t.lemma.includes('-')) {
    const parts = t.lemma.split('-');
    const head = parts[parts.length - 1];
    if (parts.some(p => DESCRIBING_ENDINGS.has(p))) return { kind: null, length: 1, describing: true };
    const kind = PHRASES.get(head);
    if (kind && !GUARDED.has(head)) return { kind, length: 1 };
  }
  return null;
}

// Look back from a noun for numbers, sizes and colours that belong to it.
function describe(tokens, i) {
  let count = null;
  let size = 1;
  let colour = null;
  const cues = new Set();
  for (let k = i - 1, steps = 0; k >= 0 && steps < 7; k--, steps++) {
    const t = tokens[k];
    if (t.punct && t.text !== '—') break;
    if (t.punct) continue;
    const w = t.lower;
    if (count === null && /^\d+$/.test(w)) count = Number(w);
    else if (count === null && NUMBERS[w] !== undefined && !(w === 'a' && steps > 2)) count = NUMBERS[w];
    if (SIZE_WORDS[w]) size *= SIZE_WORDS[w];
    if (COLOUR_WORDS[w] && !colour) colour = COLOUR_WORDS[w];
    if (t.lower.includes('-')) {
      for (const part of t.lower.split('-')) if (COLOUR_WORDS[part] && !colour) colour = COLOUR_WORDS[part];
    }
    if (BIG_CUES.has(w)) cues.add('big');
    if (SMALL_CUES.has(w)) cues.add('small');
    if (w === 'flesh-eating' || w === 'carnivorous') cues.add('flesh');
    const describing = DETERMINERS.has(w) || ADJECTIVES.has(w) || SIZE_WORDS[w] || COLOUR_WORDS[w] || NUMBERS[w] !== undefined
      || /^\d+$/.test(w) || w.includes('-') || /(ly|ish|ed|ful|ous|less|ing)$/.test(w) || w === 'of';
    if (!describing) break;
  }
  return { count, size, colour, cues };
}

function negatedAt(tokens, i) {
  for (let k = i - 1, steps = 0; k >= 0 && steps < 6; k--, steps++) {
    const t = tokens[k];
    if (t.punct) return false;
    const w = t.lower;
    if (NEGATORS.has(w) || /n't$/.test(w)) return true;
    if (w === 'instead' && tokens[k + 1]?.lower === 'of') return true;
    if (w === 'or' || w === 'nor') continue;
    if (DETERMINERS.has(w) || ADJECTIVES.has(w) || NEGATION_SKIP.has(w) || SIZE_WORDS[w] || COLOUR_WORDS[w]) continue;
    if (KINDS[PHRASES.get(t.lemma)]) continue; // "no tree or bush"
    return false;
  }
  return false;
}

// "as a sapling", "as owls", "as big as elephants": a comparison, unless it's "as the ...".
function asComparison(tokens, i) {
  for (let k = i - 1, steps = 0; k >= 0 && steps < 4; k--, steps++) {
    const t = tokens[k];
    if (t.punct) return false;
    if (t.lower === 'as') return tokens[k - 1]?.lower !== 'such' && tokens[k - 1]?.lower !== 'known';
    if (t.lower === 'the') return false;
    if (!(DETERMINERS.has(t.lower) || ADJECTIVES.has(t.lower) || SIZE_WORDS[t.lower] || COLOUR_WORDS[t.lower] || /(ly|ed|ing)$/.test(t.lower))) return false;
  }
  return false;
}

function cueScan(tokens, table, skip) {
  const found = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].punct || skip[i]) continue;
    for (const cue of table) {
      for (const seq of cue.seqs) {
        if (!matchAt(tokens, i, seq)) continue;
        const before = tokens[i - 1]?.lower;
        const after = tokens[i + seq.length]?.lower;
        if (table === TIME_CUES && (TIME_SPAN_BEFORE.has(before) || TIME_SPAN_AFTER.has(after))) continue;
        found.push({ value: cue.value, weight: cue.weight || 1, at: i, sentence: tokens[i].sentence, speech: tokens[i].speech, words: seq.join(' ') });
      }
    }
  }
  return found;
}

// Best cue: the strongest in the paragraph; of equals, the latest (the story moves on).
function pickCue(found) {
  const narration = found.filter(c => !c.speech);
  const pool = narration.length ? narration : found.map(c => ({ ...c, weight: c.weight * 0.5 }));
  if (!pool.length) return null;
  const best = pool.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.at > a.at) ? b : a));
  return { value: best.value, weight: best.weight, words: best.words, speech: best.speech };
}

export function readParagraph(text, ctx = {}) {
  const profile = ctx.profile || {};
  const names = ctx.names || new Map();
  const { tokens, sentences } = tokenize(text);
  const why = scopes(tokens);
  const consumed = new Array(tokens.length).fill(false);

  // idioms and SHOUTED or SIGN-WRITTEN words name nothing in the scene
  for (let i = 0; i < tokens.length; i++) {
    for (const seq of IDIOMS) if (matchAt(tokens, i, seq)) for (let k = i; k < i + seq.length; k++) consumed[k] = true;
    if (/^[A-Z][A-Z'’-]+$/.test(tokens[i].text) && tokens[i].text.length > 1) consumed[i] = true;
  }

  const raw = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.punct || consumed[i]) continue;
    const found = phraseAt(tokens, i);
    if (found && found.kind) {
      const entry = KINDS[found.kind];
      for (let k = i; k < i + found.length; k++) consumed[k] = true;
      raw.push({ kind: found.kind, entry, i, length: found.length, words: tokens.slice(i, i + found.length).map(x => x.text).join(' ') });
      i += found.length - 1;
      continue;
    }
    if (found && found.describing) continue;
    if (GENERIC_BEASTS.has(t.lemma)) {
      raw.push({ kind: null, generic: t.lemma, i, length: 1, words: t.text });
      continue;
    }
    const nm = t.text.replace(/['’]s$/, '');
    if (t.cap && names.has(nm)) {
      const prev = raw[raw.length - 1];
      const adjacent = prev && prev.i + prev.length === i;
      if (adjacent && prev.name) { prev.length++; prev.words += ' ' + t.text; continue; }
      if (adjacent && TITLES.has(tokens[prev.i].lower)) {
        raw.pop();
        const kind = TITLES.get(tokens[prev.i].lower) === 'person' ? names.get(nm) : TITLES.get(tokens[prev.i].lower);
        raw.push({ kind, entry: KINDS[kind], i: prev.i, length: 2, words: prev.words + ' ' + t.text, name: nm });
        continue;
      }
      raw.push({ kind: names.get(nm), entry: KINDS[names.get(nm)], i, length: 1, words: t.text, name: nm });
    }
  }

  const mentions = [];
  const dropped = [];
  const votes = {};
  const voters = [];
  const vote = (setting, w, words, span) => {
    votes[setting] = (votes[setting] || 0) + w;
    if (w > 0 && words) voters.push({ setting, words, weight: w, span });
  };

  raw.forEach((m, idx) => {
    const t = tokens[m.i];
    m.span = [t.start, tokens[m.i + m.length - 1].end];
    const next = raw[idx + 1];
    // "stone wall", "flower fairies": the first word only describes the second.
    if (next && next.i === m.i + m.length && !m.name && m.entry?.group !== 'setting' && m.entry?.group !== 'sky') {
      dropped.push({ kind: m.kind || m.generic, words: m.words, why: 'describes the next word', span: m.span });
      return;
    }
    let reason = null;
    const placeWord = tokens[m.i - 1]?.lower === 'of' ? tokens[m.i - 2] : tokens[m.i - 1]?.lower === 'the' && tokens[m.i - 2]?.lower === 'of' ? tokens[m.i - 3] : null;
    if (t.speech) reason = 'said aloud';
    else if (placeWord && KINDS[PHRASES.get(placeWord.lemma)]?.group === 'setting' && m.entry?.group !== 'setting' && m.entry?.group !== 'sky' && !m.name) reason = 'names a place';
    else if (why[m.i] && !(m.entry?.group === 'sky' && why[m.i] === 'only possible')) reason = why[m.i];
    else if (negatedAt(tokens, m.i)) reason = 'denied';
    else if (asComparison(tokens, m.i)) reason = 'compared';

    const d = describe(tokens, m.i);
    let kind = m.kind;
    let entry = m.entry;

    if (!kind && m.generic) {
      if (has(profile, 'dinosaurs') && (['monster', 'brute', 'reptile', 'saurian'].includes(m.generic) || d.cues.has('big') || d.cues.has('flesh'))
          && !['thing', 'form', 'shape'].includes(m.generic)) {
        // "the pterodactyl swamp ... one of these great creatures": the creature just named
        const named = raw.slice(0, idx).reverse().find(r => r.entry?.group === 'dino');
        kind = d.cues.has('flesh') ? 'dinosaur' : named ? named.kind : (ctx.recent || []).find(k => KINDS[k]?.group === 'dino') || 'dinosaur';
      }
      else if (has(profile, 'magic') && ['form', 'shape', 'creature', 'thing'].includes(m.generic) && d.cues.has('small')) kind = 'fairy';
      if (!kind) return;
      entry = KINDS[kind];
      m.guessed = true;
    }
    if (entry?.needs && !has(profile, entry.needs)) {
      dropped.push({ kind, words: m.words, why: `no ${entry.needs} in this book`, span: m.span });
      return;
    }
    if (entry?.era === 'modern' && profile.era === 'old') {
      dropped.push({ kind, words: m.words, why: 'too new for this book', span: m.span });
      return;
    }

    let weight = reason === 'said aloud' ? 0.25 : reason ? 0 : 1;
    // many pools say "swamp" louder than one
    if (weight && entry?.group !== 'setting') weight *= 1 + 0.4 * Math.min(Math.max((d.count ?? (plural(tokens, m) ? 3 : 1)) - 1, 0), 2);
    // "we had left the morass": a place we are leaving; "emerged into a stream": one we arrive at
    if (entry?.vote && weight) {
      const lead = tokens.slice(Math.max(0, m.i - 4), m.i).map(x => x.lower);
      if (lead.some(w => LEAVING.has(w))) weight = 0;
      else if (lead.some(w => ARRIVING.has(w))) weight *= 1.5;
    }
    if (entry?.vote) for (const [s, w] of Object.entries(entry.vote)) { vote(s, w * weight, m.words, m.span); (m.voted ||= []).push([s, w * weight]); }
    if (reason) {
      dropped.push({ kind, words: m.words, why: reason, sentence: t.sentence, at: m.i, span: m.span });
      return;
    }
    if (entry.group === 'setting') {
      if (entry.also) mentions.push(mention(entry.also, m, d, t, tokens, sentences));
      return;
    }
    mentions.push(mention(kind, m, d, t, tokens, sentences));
  });

  // "it was no sea, but a low bog": take back what was said before.
  for (const d of dropped.filter(x => x.why === 'denied')) {
    const after = tokens.slice(d.at + 1, d.at + 4).map(x => x.lower);
    if (!(after.includes('but') && after.includes(','))) continue;
    for (let k = mentions.length - 1; k >= 0; k--) {
      if (mentions[k].kind === d.kind && mentions[k].at < d.at) {
        dropped.push({ kind: d.kind, words: mentions[k].words, why: 'taken back', span: mentions[k].span });
        mentions.splice(k, 1);
      }
    }
    for (const m of raw) if (m.kind === d.kind && m.i < d.at && m.voted) for (const [st, w] of m.voted) votes[st] -= w;
  }
  // "Seeing no door, I went round ... and there I found one": it was there after all.
  for (const d of dropped.filter(x => x.why === 'denied')) {
    for (let i = d.at + 1; i < tokens.length - 1; i++) {
      if (tokens[i].lower === 'one' && ['found', 'saw', 'spied', 'discovered', 'noticed'].includes(tokens[i - 1]?.lower)) {
        if (!mentions.some(m => m.kind === d.kind)) {
          mentions.push({ kind: d.kind, name: null, count: 1, size: 1, colour: null, guessed: false, at: i, words: d.words, sentence: sentences[tokens[i].sentence]?.text || '', relation: null, far: false });
        }
        break;
      }
    }
  }
  // "lookers-in from outside": we are out of doors
  tokens.forEach((t, i) => {
    if (t.punct || t.speech || why[i]) return;
    if (OUTDOOR.has(t.lower) || (t.lower === 'open' && tokens[i + 1]?.lower === 'air')) { vote('room', -1.5); vote('hall', -1.5); vote('burrow', -1); }
    if (INDOOR.has(t.lower)) vote('room', 0.8);
  });

  // "There were hundreds of them": a number for the thing just named.
  for (let i = 0; i < tokens.length - 2; i++) {
    const w = tokens[i].lower;
    if ((NUMBERS[w] || /^\d+$/.test(w)) && tokens[i + 1].lower === 'of' && tokens[i + 2].lower === 'them') {
      const before = mentions.filter(m => m.at < i).pop();
      if (before) before.count = Math.max(before.count, NUMBERS[w] || Number(w));
    }
  }

  relate(mentions, tokens);

  // "I seemed to be advancing towards a second midnight": not the real time
  const figurative = new Array(tokens.length).fill(false);
  tokens.forEach((t, i) => {
    if (['seemed', 'seem', 'seems', 'seeming'].includes(t.lower)) for (let k = i; k < tokens.length && !(tokens[k].punct && BOUNDARY.has(tokens[k].text)); k++) figurative[k] = true;
  });
  const skip = tokens.map((t, i) => figurative[i] || (why[i] === 'compared' || why[i] === 'imagined' || why[i] === 'only talked about') || (consumed[i] && !cueAllowed(i, raw)));
  const time = pickCue(cueScan(tokens, TIME_CUES, skip));
  const weather = pickCue(cueScan(tokens, WEATHER_CUES, skip));
  const seasonCues = cueScan(tokens, SEASON_CUES, skip).filter(c => !(c.value === 'spring' && guardOk(tokens, c.at)));
  const season = seasonCues.length ? seasonCues[seasonCues.length - 1].value : null;

  return { mentions, votes, voters, time, weather, season, dropped, sentences: sentences.map(s => s.text) };
}

// Words inside a known phrase ("morning star", a weapon) are not clues to the time of day,
// unless the phrase itself is one (the moon, snow, an electric lamp).
function cueAllowed(i, raw) {
  const m = raw.find(r => r.i <= i && i < r.i + r.length);
  if (!m) return true;
  return m.length === 1 || ['sky', 'feature'].includes(m.entry?.group) || m.kind === 'lamp';
}

function plural(tokens, m) {
  const last = tokens[m.i + m.length - 1];
  return last.lower !== last.lemma && !/'s$/.test(last.text);
}

function mention(kind, m, d, t, tokens, sentences) {
  const entry = KINDS[kind];
  let count = d.count ?? (plural(tokens, m) ? Math.min(entry.many || 3, 12) : 1);
  if (entry.many === 1) count = 1;
  return {
    kind,
    name: m.name || null,
    count: Math.max(1, Math.min(count, 24)),
    size: d.size,
    colour: d.colour,
    guessed: !!m.guessed,
    at: m.i,
    span: m.span,
    words: m.words,
    sentence: sentences[t.sentence]?.text || '',
    relation: null,
    far: false,
  };
}

function relate(mentions, tokens) {
  for (let a = 0; a < mentions.length; a++) {
    const A = mentions[a];
    // distance words in A's clause
    for (let k = A.at - 1, steps = 0; k >= 0 && steps < 8; k--, steps++) {
      if (tokens[k].punct && BOUNDARY.has(tokens[k].text)) break;
      if (FAR_WORDS.has(tokens[k].lower) || (tokens[k].lower === 'distance' && tokens[k - 1]?.lower === 'the')) A.far = true;
    }
    for (let k = A.at + 1, steps = 0; k < tokens.length && steps < 6; k++, steps++) {
      if (tokens[k].punct && BOUNDARY.has(tokens[k].text)) break;
      if (FAR_WORDS.has(tokens[k].lower) || (tokens[k].lower === 'far' && tokens[k + 1]?.lower)) A.far = true;
      const prep = PREPOSITIONS[tokens[k].lower];
      const obj = tokens[k + 1]?.lower;
      if (prep && ['us', 'me', 'them', 'him', 'her'].includes(obj) && !A.relation) A.relation = { rel: prep, target: 'viewer' };
    }
    const B = mentions[a + 1];
    if (!B || A.relation) continue;
    if (tokens.slice(A.at + 1, B.at).some(t => t.punct && BOUNDARY.has(t.text))) continue;
    if (B.at - A.at > 8) continue;
    let prep = null;
    for (let k = B.at - 1; k > A.at; k--) {
      const w = tokens[k].lower;
      if (DETERMINERS.has(w) || ADJECTIVES.has(w) || SIZE_WORDS[w] || COLOUR_WORDS[w] || /'s$/.test(tokens[k].text)) continue;
      if (w === 'of' && tokens[k - 1]?.lower === 'top') { prep = 'on'; break; }
      if (w === 'of' && ['foot', 'edge', 'side', 'bank', 'bottom', 'base', 'end', 'shore'].includes(tokens[k - 1]?.lower)) { prep = 'near'; break; }
      if (w === 'of' && tokens[k - 1]?.lower === 'front') { prep = 'front'; break; }
      prep = PREPOSITIONS[w] || null;
      break;
    }
    if (prep) A.relation = { rel: prep, target: B.kind, targetName: B.name };
  }
}
