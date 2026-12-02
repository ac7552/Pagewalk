// The questions asked before you step into a book, and what the answers change.
// A book's text alone can't always say what a "great beast" or "tiny forms" are: the answers
// give the reader its starting point, and they decide how ordinary words come to life.

export const QUESTIONS = [
  {
    key: 'dinosaurs',
    ask: 'Are there dinosaurs or other giant reptiles?',
    hint: 'If yes, a "great beast" or "monster" becomes a dinosaur.',
    options: [['yes', 'Yes'], ['no', 'No']],
  },
  {
    key: 'magic',
    ask: 'Are there fairies, elves, goblins or other magic folk?',
    hint: 'If no, "fairyland" is only a figure of speech, and nobody with wings turns up.',
    options: [['yes', 'Yes'], ['no', 'No']],
  },
  {
    key: 'talking',
    ask: 'Do animals talk, wear clothes and walk upright?',
    hint: 'If yes, the Mole and the Rat stand on two legs in coats.',
    options: [['yes', 'Yes'], ['no', 'No']],
  },
  {
    key: 'era',
    ask: 'When is it set?',
    hint: 'Lamps, roads, clothes and buildings follow this.',
    options: [['old', 'Long ago (castles, candles, swords)'], ['victorian', 'The 1800s or early 1900s'], ['modern', 'Today']],
  },
  {
    key: 'land',
    ask: 'What is the land like where most of it happens?',
    hint: 'Used whenever the text says "trees" without saying which.',
    options: [['jungle', 'Hot and wet: jungle and palms'], ['green', 'Green: woods, fields and rivers'], ['cold', 'Cold: pine and snow'], ['dry', 'Dry: desert and scrub']],
  },
];

export const DEFAULT_PROFILE = { dinosaurs: 'no', magic: 'no', talking: 'no', era: 'victorian', land: 'green' };

export function normalizeProfile(p = {}) {
  const out = { ...DEFAULT_PROFILE };
  for (const q of QUESTIONS) {
    const v = p[q.key];
    if (q.options.some(([value]) => value === v)) out[q.key] = v;
  }
  return out;
}

export const has = (profile, key) => profile[key] === 'yes';

// What a plain "tree" is in this land.
export function treeFor(land, rng) {
  const table = {
    jungle: ['palm', 'elm', 'tree-fern', 'palm', 'elm'],
    green: ['oak', 'elm', 'birch', 'oak', 'willow'],
    cold: ['pine', 'pine', 'birch', 'pine'],
    dry: ['palm', 'bush', 'pine'],
  }[land] || ['oak'];
  return rng ? rng.pick(table) : table[0];
}

// Where to stand when the text gives nothing to go on.
export function defaultSetting(land) {
  return { jungle: 'jungle', green: 'meadow', cold: 'forest', dry: 'desert' }[land] || 'meadow';
}

export function profileKey(p) {
  const n = normalizeProfile(p);
  return QUESTIONS.map(q => n[q.key]).join('/');
}
