// Scoring the reader against passages labeled by hand (data/labeled.json).

import { sceneAt } from './story.js';
import { isA } from './lexicon.js';

export function scorePassage(book, label) {
  const [c, p] = label.at;
  const scene = sceneAt(book, c, p, book.profile);
  const kinds = scene.things.map(t => t.kind);
  const hasKind = k => kinds.some(kind => isA(kind, k));
  const r = {
    id: `${label.book} ${c}.${p}`,
    scene,
    setting: label.setting ? label.setting.includes(scene.setting) : null,
    time: label.time ? label.time.includes(scene.time) : null,
    weather: label.weather ? label.weather.includes(scene.weather) : null,
    found: label.present.filter(hasKind),
    missed: label.present.filter(k => !hasKind(k)),
    wrong: label.absent.filter(k => hasKind(k) || scene.setting === k),
    kept: label.absent.filter(k => !(hasKind(k) || scene.setting === k)),
  };
  r.perfect = r.setting !== false && r.time !== false && r.weather !== false && !r.missed.length && !r.wrong.length;
  return r;
}

export function scoreAll(books, labels) {
  const results = labels.map(l => scorePassage(books[l.book], l));
  const rate = (list, f) => {
    const scored = list.filter(r => f(r) !== null);
    return { right: scored.filter(f).length, of: scored.length };
  };
  const present = results.reduce((a, r) => ({ right: a.right + r.found.length, of: a.of + r.found.length + r.missed.length }), { right: 0, of: 0 });
  const absent = results.reduce((a, r) => ({ right: a.right + r.kept.length, of: a.of + r.kept.length + r.wrong.length }), { right: 0, of: 0 });
  return {
    results,
    setting: rate(results, r => r.setting),
    time: rate(results, r => r.time),
    weather: rate(results, r => r.weather),
    present,
    absent,
    perfect: { right: results.filter(r => r.perfect).length, of: results.length },
  };
}

export const pct = ({ right, of }) => (of ? (100 * right / of) : 100);
