// Shows a song in another key, or as the shapes to play with a capo. No page access here, so it can be tested alone.
'use strict';
(function (root) {
const isChord = (root.markdownitChords || require('./lib/markdown-it-chords.js')).isChord;
// Notes as steps along the circle of fifths, C = 0: sharps grow to the right, flats to the left
const LINE = 'FCGDAEB', round = n => ((n % 12) + 12) % 12, semi = p => round(p * 7);
const place = n => LINE.indexOf(n[0]) - 1 + 7 * [...n.slice(1)].reduce((t, c) => t + (/[#♯]/.test(c) ? 1 : -1), 0);
const name = p => { while (p > 10) p -= 12; while (p < -6) p += 12; const a = Math.floor((p + 1) / 7); return LINE[p + 1 - 7 * a] + (a > 0 ? '#' : 'b').repeat(Math.abs(a)); };
// A key is { minor, at }, where "at" is the major key with the same sharps or flats: A minor and C major are both 0
const MAJORS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5], key = (n, minor) => ({ minor, at: round(n) === 6 && minor ? -6 : MAJORS[round(n)] });
const keyName = k => name(k.minor ? k.at + 3 : k.at) + (k.minor ? 'm' : '');
function readKey(text) {
  const m = /^\s*([A-Ga-g])([b#♭♯]?)\s*(m(?!aj)|min)?/.exec(text || ''); if (!m) return null;
  const minor = !!m[3]; return key(semi(place(m[1].toUpperCase() + m[2]) - (minor ? 3 : 0)), minor);
}
const PARTS = /^([A-G][b#♭♯]*)(.*?)(?:\/([A-G][b#♭♯]*))?(\*?)(\|.*)?$/;
// Runs over the chords of a song, but not over tablature
const eachChord = (body, f) => body.split(/(```[^]*?(?:```|$))/).map((t, i) => i % 2 ? t : t.replace(/\[([^\]\n]+)\]/g, (all, c) => isChord(c) ? f(c) : all)).join('');
// The likeliest key of a song that doesn't say: the one most of its chords belong to, helped by the first and last
const FITS = { 0: false, 2: true, 4: true, 5: false, 7: false, 9: true }; // steps above the major key, and whether that chord is minor
function guess(body) {
  const all = []; eachChord(body, c => { const m = PARTS.exec(c); all.push({ n: semi(place(m[1])), minor: /^(m(?!aj)|min|-)/.test(m[2]) }); });
  let best = null; if (!all.length) return null;
  for (let n = 0; n < 12; n++) for (const minor of [false, true]) {
    const home = c => c.n === round(minor ? n + 9 : n) && c.minor === minor, part = all.filter(home).length / all.length;
    const score = all.reduce((t, c) => t + (FITS[round(c.n - n)] === c.minor ? 1 : minor && round(c.n - n) === 4 ? .9 : 0), 0) / all.length + .12 * home(all[0]) + .15 * home(all.at(-1)) + .25 * part;
    if (!best || score > best.score) best = { score, n, minor };
  }
  return key(best.n, best.minor);
}
// The key of the chords as they are written. With a capo, the song's own key may be that one or the one that sounds.
function written(s) {
  const said = readKey(s.key); if (said && !s.capo) return said;
  const like = guess(s.body); return said && !(like && semi(like.at) === round(semi(said.at) - s.capo)) ? said : said ? key(semi(like.at), said.minor) : like;
}
// What a player starts from: the key that sounds, as half steps above C, and the capo. Null for a song without chords.
function start(s) { const k = guess(s.body) && written(s); return k && { at: round(semi(k.at) + (s.capo || 0)), capo: s.capo || 0 }; }
// The song for a player who wants it to sound in "at" with this capo; a capo below 0 is a guitar tuned down
function view(s, { at, capo }) {
  const from = written(s), to = key(at - capo, from.minor);
  const note = x => { let d = place(x) - from.at; while (d > 6) d -= 12; while (d < -5) d += 12; return name(to.at + d); };
  // A fingering diagram would be wrong for the new chord, so it is left out. A star stays.
  const chord = c => { const m = PARTS.exec(c); return `[${note(m[1])}${m[2]}${m[3] ? '/' + note(m[3]) : ''}${m[4]}]`; };
  return { ...s, body: semi(to.at) === semi(from.at) ? s.body : eachChord(s.body, chord), key: keyName(key(at, from.minor)), capo, shapes: keyName(to) };
}
const api = { view, start, guess, readKey, keyName };
if (typeof module !== 'undefined') module.exports = api; else root.Transpose = api;
})(typeof self !== 'undefined' ? self : this);
