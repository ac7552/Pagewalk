// Turns plain text into a book: chapters, each a list of paragraphs.
// Works on a Project Gutenberg file (its licence header and footer are cut off) or on
// anything pasted in. Verse (every line indented) is kept but marked, since it isn't scenery.
//
//   parseBook(text, { id, title, author, year, source }) -> { id, title, author, year, source, chapters }

// "CHAPTER IV.", "Chapter 12", "CHAPTER ONE", "IV. THE WILD WOOD"
const CHAPTER = /^\s*chapter\s+([ivxlc]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b[.:]?(\s+.{0,60})?\s*$/i;
const NUMBERED = /^\s*[IVXLC]+\.\s+["'A-Z][A-Z' ,."-]+\s*$/;
const isHeading = block => !block.includes('\n') && (CHAPTER.test(block) || NUMBERED.test(block));
const SMALL = new Set(['a', 'an', 'and', 'at', 'in', 'of', 'on', 'the', 'to']);

const clean = s => s
  .replace(/_/g, '')
  .replace(/--/g, '—')
  .replace(/\s+/g, ' ')
  .trim();

function titleCase(s) {
  return s.toLowerCase().replace(/[a-z][a-z']*/g, (w, i) => (i > 1 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
}

function headingTitle(block) {
  const text = clean(block);
  let m = text.match(/^([IVXLC]+)\.\s+(.*)$/);
  if (m) return `Chapter ${m[1]}: ${titleCase(m[2])}`;
  m = text.match(/^chapter\s+(\S+?)[.:]?(?:\s+(.*))?$/i);
  if (m) {
    const n = /^[ivxlc]+$/i.test(m[1]) ? m[1].toUpperCase() : /^\d+$/.test(m[1]) ? m[1] : titleCase(m[1]);
    const rest = m[2] ? (m[2] === m[2].toUpperCase() ? titleCase(m[2]) : m[2]) : '';
    return `Chapter ${n}` + (rest ? `: ${rest.replace(/^[.:—-]\s*/, '')}` : '');
  }
  return text;
}

// The text between Gutenberg's START and END lines, if they're there.
export function stripLicence(raw) {
  raw = raw.replace(/\r\n?/g, '\n');
  const start = raw.search(/^\*\*\* ?START OF.*$/m);
  const end = raw.search(/^\*\*\* ?END OF.*$/m);
  return raw.slice(start < 0 ? 0 : raw.indexOf('\n', start) + 1, end < 0 ? raw.length : end);
}

// "Title: The Wind in the Willows" / "Author: Kenneth Grahame" in a Gutenberg header.
export function guessMeta(raw) {
  const head = raw.slice(0, 6000);
  const title = head.match(/^Title:\s*(.+)$/m)?.[1]?.trim();
  const author = head.match(/^Author:\s*(.+)$/m)?.[1]?.trim();
  return { title, author };
}

export function parseBook(raw, meta = {}) {
  const body = stripLicence(raw);
  let blocks = body.split(/\n\s*\n/).map(b => b.replace(/\s+$/, '').replace(/^\n+/, '')).filter(b => b.trim());
  // pasted text often has one paragraph per line and no blank lines between them
  const oneLine = blocks.length <= 2 && body.split('\n').filter(l => l.trim()).length > 3;
  if (oneLine) blocks = body.split('\n').map(b => b.replace(/\s+$/, '')).filter(b => b.trim());
  const hasHeadings = blocks.some(isHeading);

  const chapters = [];
  let current = hasHeadings ? null : { title: meta.title || 'Your text', paragraphs: [] };
  if (current) chapters.push(current);
  let justHeaded = false;
  for (const block of blocks) {
    const lines = block.split('\n');
    const text = clean(block);
    if (isHeading(block)) {
      current = { title: headingTitle(block), paragraphs: [] };
      chapters.push(current);
      justHeaded = true;
      continue;
    }
    if (!current) continue; // front matter: title page, contents
    if (/^produced by/i.test(text) || /^the end\.?$/i.test(text) || /^end of (the )?project gutenberg/i.test(text)) continue;
    const verse = !oneLine && lines.every(l => /^\s{3,}\S/.test(l));
    // a quoted subtitle on its own line just under the heading
    if (justHeaded && lines.length === 1 && text.length < 80 && /^\s{8,}"[^"]+"\s*$/.test(block)) {
      current.title += ': ' + text.replace(/^"|"$/g, '');
      justHeaded = false;
      continue;
    }
    justHeaded = false;
    current.paragraphs.push(verse ? { text: lines.map(l => l.trim()).join('\n'), verse: true } : { text });
  }
  // a contents page lists every heading once before the real ones: drop chapters left empty
  const kept = chapters.filter(c => c.paragraphs.length);
  return { id: meta.id, title: meta.title, author: meta.author, year: meta.year, source: meta.source, chapters: kept };
}

export function countWords(book) {
  return book.chapters.reduce((n, c) => n + c.paragraphs.reduce((m, p) => m + p.text.split(/\s+/).length, 0), 0);
}
