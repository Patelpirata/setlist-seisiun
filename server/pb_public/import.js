// Turns pasted text or files into songs with inline [G] chords. No page access here, so it can be tested alone.
'use strict';
(function (root) {
const isChord = (root.markdownitChords || require('./lib/markdown-it-chords.js')).isChord;
const FILLER = /^(\|+|\|:|:\||%|\/|-|–|x\d+|\(x\d+\)|\d+x|N\.?C\.?|\(hold\))$/i;
const TAB = /^\s*[eBGDAE]\s*[|:][-\d|]/;
const SECTION = '(?:pre-?\\s?chorus|chorus|refrain|verse|bridge|intro|outro|interlude|instrumental|riff|ending|solo|guitar solo|coda|tag|hook|break)';
const bare = w => w.replace(/^\((.+)\)$/, '$1');
const chordLine = l => { const w = l.trim().split(/\s+/); return w.some(x => isChord(bare(x))) && w.every(x => isChord(bare(x)) || FILLER.test(x)); };
const markChords = l => l.trim().split(/\s+/).map(w => isChord(bare(w)) ? (w === bare(w) ? `[${w}]` : `([${bare(w)}])`) : w).join(' ');

function heading(l) {
  const t = l.trim();
  const m = /^#{2,4}\s+(.+?)\s*#*$/.exec(t) || new RegExp(`^\\[(${SECTION}[^\\]}]*)[\\]}]:?\\s*(\\(?x\\d+\\)?)?$`, 'i').exec(t)
    || new RegExp(`^\\(?(${SECTION}(?:\\s*\\d+)?)\\)?\\s*:?\\s*(\\(?x\\s?\\d+\\)?)?$`, 'i').exec(t);
  if (!m) return '';
  const h = m[1].replace(/[*_]/g, '');
  return (h === h.toUpperCase() ? h.toLowerCase().replace(/(^|[\s/-])[a-z]/g, c => c.toUpperCase()) : h[0].toUpperCase() + h.slice(1)) + (m[2] ? ' ' + m[2] : '');
}

// Real syllable breaks after one letter, where a chord on the second letter is probably meant
const SPLIT = /^(away|alone|again|against|about|around|across|along|among|above|ahead|another|over|obey|even|awhile)$/i;
const MOVED = '\u0001';     // stands before a moved chord until the song is put together
function merge(chords, lyric, count) {
  const text = lyric, n = text.length, out = [...chords.matchAll(/\S+/g)].map(m => [m.index, m[0]]);
  const taken = new Set(out.map(o => o[0])), letter = c => /[\p{L}\p{N}]/u.test(c || '');
  for (const o of out) {
    const col = o[0];
    if (col >= n) continue;
    if (text[col] === ' ') {
      let k = col; while (k < n && text[k] === ' ') k++;
      if (k < n && k - col <= 2 && !taken.has(k)) { o[0] = k; taken.add(k); }
    } else if (letter(text[col]) && letter(text[col - 1]) && !/[\p{L}\p{N}'’-]/u.test(text[col - 2] || ' ') && !taken.has(col - 1)
      && !SPLIT.test(/^[\p{L}\p{N}]+/u.exec(text.slice(col - 1))[0])) { count.moved++; o[0] = col - 1; o[2] = MOVED; taken.add(col - 1); }
  }
  let s = text;
  for (const [col, c, moved = ''] of out.reverse()) {
    const tag = moved + (isChord(bare(c)) ? `[${bare(c)}]` : FILLER.test(c) && !/\d|N/i.test(c) ? '' : `*${c}*`);
    if (col >= s.length) s = s.padEnd(col) + tag;
    else s = s.slice(0, col) + tag + (s[col] === ' ' ? ' ' : '') + s.slice(col);
  }
  return s.replace(/ {2,}/g, ' ').trim();
}

function frontMatter(text) {
  const m = /^\s*---\n([\s\S]*?)\n---\n?/.exec(text); if (!m) return [{}, text];
  const meta = {};
  for (const l of m[1].split('\n')) { const k = /^(title|artist|key|capo|tempo|notes)\s*:\s*(.*)$/i.exec(l); if (k) { let v = k[2].trim(); try { if (v[0] === '"') v = JSON.parse(v); } catch {} meta[k[1].toLowerCase()] = String(v); } }
  return [meta, text.slice(m[0].length)];
}
const number = (v, max) => { const n = parseInt(/\d+/.exec(v || '')?.[0] || 0, 10); return n <= max ? n : 0; };
const splitArtist = t => { const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(t); return m ? [m[1], m[2]] : [t, '']; };

function one(source, fileName) {
  const [meta, rest] = frontMatter(source), notes = [], count = { moved: 0 };
  const s = { title: meta.title || '', artist: meta.artist || '', key: meta.key || '', capo: number(meta.capo, 12), tempo: number(meta.tempo, 400), memo: meta.notes || '' };
  let L = rest.split('\n').map(l => { let o = ''; for (const c of l) o += c === '\t' ? ' '.repeat(8 - o.length % 8) : c; return o.trimEnd(); });
  // Word puts an empty line after every line: take those out, keep the longer gaps
  const full = L.map((l, i) => l && i < L.length - 1 ? i : -1).filter(i => i >= 0);
  if (full.length > 7 && full.filter(i => !L[i + 1]).length > full.length * .85) L = L.filter((l, i) => l || (i && !L[i - 1]));
  while (L.length && !L[0]) L.shift();
  if (/^#\s+\S/.test(L[0] || '')) { const [t, a] = splitArtist(L.shift().replace(/^#\s+/, '').trim()); s.title ||= t; s.artist ||= a; }
  for (let i = 0, seen = 0; i < L.length && seen < 8; i++) {
    const l = L[i].replace(/\*/g, '').trim(); let m;
    if (!l) continue; seen++;
    if (heading(l) || chordLine(l) || /\[/.test(l)) break;      // the song has begun: nothing below is a detail
    if (!s.key && (m = /^key\s*(?:[:=]|of)?\s*([A-G][#b♯♭]?m?)(?:\s*(major|minor|maj|min))?$/i.exec(l))) s.key = m[1][0].toUpperCase() + m[1].slice(1) + (/^min/i.test(m[2] || '') && !/m$/.test(m[1]) ? 'm' : '');
    else if (!s.capo && (m = /^capo\s*[:=]?\s*(?:on\s*)?(\d+)(?:st|nd|rd|th)?(?:\s*fret)?$/i.exec(l))) s.capo = number(m[1], 12);
    else if (!s.tempo && (m = /^(?:tempo|bpm)\s*[:=]?\s*~?(\d+)(?:\s*bpm)?$/i.exec(l))) s.tempo = number(m[1], 400);
    else if (!s.artist && (m = /^(?:[Aa]rtist\s*:\s*|[Bb]y\s*:\s*|[Bb]y\s+(?=[A-Z]))(.{1,60}[^,.;!?])$/.exec(l)) && seen < 4 && (seen > 1 || s.title)) s.artist = m[1];
    else if (!s.title && (m = /^title\s*:\s*(.+)$/i.exec(l))) s.title = m[1];
    else continue;
    L.splice(i--, 1);
  }
  while (L.length && !L[0]) L.shift();
  if (!s.title && L.length) {
    const l = L[0].trim(), n = L[1] || '';
    if (l.length < 80 && !chordLine(l) && !heading(l) && !/\[|^[-*>`|]/.test(l) && !TAB.test(l) && (!n || heading(n) || chordLine(n))) { const [t, a] = splitArtist(l); s.title = t; s.artist ||= a; L.shift(); }
  }
  if (!s.title && fileName) { const [t, a] = splitArtist(fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim()); s.title = t; s.artist ||= a; notes.push('The title comes from the file name.'); }
  if (!s.title) notes.push('No title was found.');

  const out = []; let fence = false;
  for (let i = 0; i < L.length; i++) {
    const l = L[i], n = L[i + 1] || '', h = !fence && heading(l);
    if (/^\s*```/.test(l)) { fence = !fence; out.push(l.trim()); continue; }
    if (fence) { out.push(l); continue; }
    if (!l) { out.push(''); continue; }
    if (h) { out.push('', '## ' + h); while (i + 1 < L.length && !L[i + 1]) i++; continue; }
    if (TAB.test(l) || (chordLine(l) && !/\|/.test(l) && TAB.test(n))) { out.push('```', l); while (TAB.test(L[i + 1] || '')) out.push(L[++i]); out.push('```'); continue; }
    if (/^\s*\|/.test(l) && !/\[/.test(l)) { out.push(markChords(l)); continue; }
    if (chordLine(l)) {
      if (n && !chordLine(n) && !heading(n) && !/^\s*(\||```)/.test(n) && !/\[[^\]]+\]/.test(n)) { out.push(merge(l, n, count)); i++; }
      else out.push(markChords(l));
      continue;
    }
    const cue = /^\s*\[([^\]]+)\]\s*$/.exec(l);
    out.push(cue && !isChord(cue[1]) ? `*${cue[1]}*` : l.trim().replace(/ {2,}/g, ' '));
  }
  s.moved = [];        // where the moved chords are: the line, and how far into it
  s.body = out.join('\n').replace(/\n{3,}/g, '\n\n').trim().split('\n').map(l => {
    const [first, ...more] = l.split(MOVED), line = first + more.join(''); let at = first.length;
    for (const m of more) { s.moved.push({ line, at }); at += m.length; }
    return line;
  }).join('\n');
  if (count.moved) notes.push(`${count.moved} chord${count.moved > 1 ? 's' : ''} sat one letter into a word and ${count.moved > 1 ? 'were' : 'was'} moved to the start of that word.`);
  return { ...s, notes };
}

// Several songs in one text: each starts with "# Title" or with its own --- details ---
function readSongs(text, fileName) {
  const t = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u0001\u200b\u2060]/g, '');
  let parts = t.split(/^(?=---\n(?:(?!---\n).*\n)*?title\s*:)/m).flatMap(p => /^---\n/.test(p) ? [p] : p.split(/^(?=# +\S)/m)).filter(p => p.trim());
  if (parts.length > 1 && !/^(---\n|# )/.test(parts[0]) && !parts[0].trim().includes('\n')) parts.shift();
  return parts.map(p => one(p, parts.length > 1 ? '' : fileName)).filter(s => s.body || s.title);
}

const syllables = w => (w.toLowerCase().replace(/([^aeiouyl])e$|([aeiouy]l)e$/, '$1$2').replace(/([^td])e[sd]$/, '$1').match(/[aeiouy]+/g) || []).length || 1;
// What deserves a second look in the text as it stands now. Each note has its text, a shorter lead for when its spots
// are listed beside it, and the spots: where they start and end in the text, and where their chord's bracket is.
function look({ body, notes = [], moved = [] }) {
  const text = body.replace(/```[\s\S]*?```/g, f => f.replace(/[^\n]/g, ' ')), unknown = new Map(), inside = []; let chords = 0;
  for (const m of text.matchAll(/\[([^\]\n]+)\]/g)) {
    if (isChord(m[1])) { chords++; continue; }
    if (!unknown.has(m[0])) unknown.set(m[0], []);
    unknown.get(m[0]).push({ at: m.index, end: m.index + m[0].length, bracket: m.index, chord: false, name: m[0] });
  }
  for (const m of text.matchAll(/([A-Za-z’']+)\[([^\]\n]+)\]([a-z’']+)/g)) if (isChord(m[2]) && syllables(m[1] + m[3]) === 1)
    inside.push({ at: m.index, end: m.index + m[0].length, bracket: m.index + m[1].length, chord: true, name: `${m[2]} in "${m[1]}${m[3]}"` });
  // A line that was changed since has been looked at, so its moved chords are no longer pointed out
  const shifted = []; let start = 0;
  if (moved.length) for (const l of body.split('\n')) {
    for (const at of new Set(moved.filter(m => m.line === l).map(m => m.at))) {
      const m = /^\[([^\]]+)\]([^\s[]*)/.exec(l.slice(at));
      if (m) shifted.push({ at: start + at, end: start + at + m[0].length, bracket: start + at, chord: true, name: `${m[1]} at "${m[2].replace(/[^\p{L}\p{N}]+$/u, '')}"` });
    }
    start += l.length + 1;
  }
  const n = inside.length, lead = `${n} chord${n > 1 ? 's fall' : ' falls'} in the middle of a one-syllable word`;
  return [...notes.map(t => ({ text: t, lead: t, spots: / sat one letter into a word /.test(t) ? shifted : [] })),
    ...[...unknown].map(([c, spots]) => { const t = `${c} is not a chord the songbook knows, so it shows as plain text.`; return { text: t, lead: t, spots }; }),
    ...(n ? [{ text: `${lead}: ${[...new Set(inside.map(s => s.name))].join(', ')}.`, lead: lead + '.', spots: inside }] : []),
    ...(chords ? [] : [{ text: 'There are no chords.', lead: 'There are no chords.', spots: [] }])];
}
const doubts = body => look({ body }).map(n => n.text);
const same = t => (t || '').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const api = { readSongs, look, doubts, sameTitle: (a, b) => !!same(a) && same(a) === same(b) };
if (typeof module !== 'undefined') module.exports = api; else root.SongImport = api;
})(typeof self !== 'undefined' ? self : globalThis);
