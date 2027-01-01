// Makes PDF, DOCX, MD and HTML files from songs. No page access here, so it can be tested alone.
'use strict';
(function (root) {
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const facts = s => [s.artist, s.key && `Key of ${s.key}`, s.capo > 0 ? `Capo ${s.capo}` : s.capo ? `Tuned down a ${s.capo === -1 ? 'half' : 'whole'} step` : '', s.tempo ? `${s.tempo} bpm` : ''].filter(Boolean);
const fileName = (name, ext) => (name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80) || 'Songs') + '.' + ext;

// Markdown -> sections of rows: {t:'line', words:[[{c,s,b,i}]], row}, {t:'mono', text}, {t:'gap'}
function sections(md, body) {
  const list = []; let sec = null, li = false;
  const add = x => { if (!sec) list.push(sec = { head: '', rows: [] }); sec.rows.push(x); };
  const tokens = md.parse(body || '', {});
  tokens.forEach((t, n) => {
    if (t.type === 'heading_open') { const text = tokens[n + 1].children.map(c => c.type === 'chord_word' ? c.meta.map(m => (m.chord ? `[${m.chord}]` : '') + m.text).join('') : c.content).join(''); list.push(sec = { head: text, chorus: /chorus|refrain/i.test(text), rows: [] }); }
    else if (t.type === 'list_item_open') li = true;
    else if (t.type === 'fence' || t.type === 'code_block') { if (sec?.rows.length) add({ t: 'gap' }); t.content.replace(/\n$/, '').split('\n').forEach(text => add({ t: 'mono', text })); }
    else if (t.type === 'inline' && tokens[n - 1].type !== 'heading_open') {
      if (sec?.rows.length && !(li && sec.rows.at(-1).li)) add({ t: 'gap' });
      let b = false, i = false, words = li ? [[{ c: '', s: '• ' }]] : [], row = false;
      const end = () => { if (words.length) add({ t: 'line', words, row, li }); words = []; row = false; };
      for (const c of t.children) {
        if (c.type === 'chord_word') { row ||= !!c.info; words.push(c.meta.map(m => ({ c: m.chord, s: m.text, b, i }))); }
        else if (/break$/.test(c.type)) end();
        else if (c.type === 'strong_open') b = true; else if (c.type === 'strong_close') b = false;
        else if (c.type === 'em_open') i = true; else if (c.type === 'em_close') i = false;
        else if (c.content) for (const w of c.content.match(/\S+\s*|\s+/g) || []) words.push([{ c: '', s: w, b, i }]);
      }
      end(); li = false;
    }
  });
  return list;
}

const toMd = songs => songs.map(s => '---\n' + [['title', s.title], ['artist', s.artist], ['key', s.key], ['capo', s.capo], ['tempo', s.tempo]].filter(([k, v]) => v || k === 'title')
  .map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n') + '\n---\n\n' + s.body.trim() + '\n').join('\n');

// sheet: the function the page itself uses to draw a song, so the file looks the same
function toHtml(songs, name, sheet, isList) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(name)}</title><style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0d1a22);--ink:light-dark(#0d2431,#eaf4f9);--soft:light-dark(#4a6472,#9fb8c5);--line:light-dark(#d3e6ef,#25404e);--chord:light-dark(#075a9c,#86cdf7);--tint:light-dark(#e8f5fc,#142a36)}
*{box-sizing:border-box}body{margin:0 auto;max-width:900px;padding:24px max(20px,4vw) 60px;background:var(--bg);color:var(--ink);font:19px/1.3 "Avenir Next",Avenir,"Segoe UI",system-ui,sans-serif}
h1{font-size:34px;line-height:1.1;margin:0}h1+p{margin:6px 0 20px;color:var(--soft);font-size:16px}h2{font-size:.82em;margin:0 0 .35em;color:var(--soft)}article{padding:26px 0;border-top:1px solid var(--line)}article:first-of-type{border:0}
section{break-inside:avoid;margin:0 0 1.3em}.chorus{background:var(--tint);border-radius:10px;padding:.6em .8em;margin-inline:-.8em}p{margin:0 0 .8em}section>:last-child{margin-bottom:0}em{color:var(--soft)}
pre{overflow-x:auto;font:.72em/1.25 Menlo,Consolas,monospace}ol a{color:inherit;line-height:2}
.cw{display:inline-block;white-space:nowrap;vertical-align:bottom;max-width:100%}.cs{display:inline-flex;flex-direction:column;justify-content:flex-end;vertical-align:bottom;white-space:pre}
.chord{color:var(--chord);font-weight:700;font-size:.88em;line-height:1.15;padding:.12em .35em 0 0}.cs .ly{min-height:1.3em}.bare{min-width:1em}.row .cs{flex-direction:row;align-items:baseline;min-width:0;line-height:1.5}.row .chord{font-size:1em;padding:0}.row .bare .ly{min-width:.5em}.diagram{font:10px/6px monospace}
@media print{body{padding:0;max-width:none;font-size:15px;color-scheme:light}article{break-before:page;border:0;padding:0}article:first-of-type{break-before:auto}nav+article{break-before:page!important}}
</style></head><body>
${isList ? `<nav><h1>${esc(name)}</h1><p>${songs.length} song${songs.length === 1 ? '' : 's'}</p><ol>${songs.map((s, i) => `<li><a href="#s${i + 1}">${esc(s.title)}</a>${s.key ? ` (${esc(s.key)})` : ''}</li>`).join('')}</ol></nav>\n` : ''}${songs.map((s, i) => `<article id="s${i + 1}"><h1>${esc(s.title)}</h1><p>${esc(facts(s).join(' · '))}</p>${sheet(s.body)}</article>`).join('\n')}
</body></html>
`;
}

// ---- PDF (J is jsPDF) ----
const pdfText = t => String(t ?? '').replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[\u2010\u2011\u2212]/g, '-');
const outside = /[^\u0000-\u00ff\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192]/;
const pdfMissing = songs => songs.filter(s => outside.test(pdfText(s.title + s.artist + s.body))).map(s => s.title);
function toPdf(J, md, songs, name, isList, paper) {
  const doc = new J({ unit: 'pt', format: paper, compress: true }), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 50, max = W - 2 * M;
  doc.setProperties({ title: name });
  const font = (f, style, size) => { doc.setFont(f, style); doc.setFontSize(size); }, wide = t => doc.getStringUnitWidth(t, { doKerning: false }) * doc.getFontSize(); // jsPDF draws without kerning, so measure without it
  const INK = [13, 36, 49], SOFT = [74, 100, 114], CHORD = [7, 90, 156];
  let first = true; const page = () => { if (!first) doc.addPage(paper); first = false; };
  const fit = (t, room, style, size, least) => { font('helvetica', style, size); while (wide(t) > room && size > least) font('helvetica', style, --size); while (wide(t) > room && t.length > 4) t = t.slice(0, -4).trimEnd() + '...'; return t; };
  if (isList) {
    page(); doc.setTextColor(...INK); font('helvetica', 'bold', 30); let y = M + 24;
    for (const l of doc.splitTextToSize(pdfText(name), max)) { doc.text(l, M, y); y += 34; }
    y += 12; const step = Math.max(18, Math.min(32, (H - M - y) / Math.max(1, songs.length))), size = Math.min(19, step * .62);
    songs.forEach((s, i) => {
      if (y > H - M) { doc.addPage(paper); y = M + 20; }
      const key = pdfText(s.key); font('helvetica', 'bold', size); const kw = wide(key);
      doc.setTextColor(...SOFT); doc.text(String(i + 1), M, y); doc.setTextColor(...INK); doc.text(fit(pdfText(s.title), max - 54 - kw, 'bold', size, size), M + 38, y);
      font('helvetica', 'bold', size); doc.setTextColor(...CHORD); if (key) doc.text(key, W - M - kw, y); y += step;
    });
  }
  const style = g => g.b ? (g.i ? 'bolditalic' : 'bold') : g.i ? 'italic' : 'normal';
  function rows(sec, size, max) {
    const out = [], cs = size * .92, x0 = sec.chorus ? 12 : 0;
    if (sec.head) { font('helvetica', 'bold', size * .92); for (const l of doc.splitTextToSize(pdfText(sec.head), max - x0)) out.push({ h: size * 1.4, d: [{ x: x0, t: l, f: 'helvetica', st: 'bold', z: size * .92, c: SOFT }] }); }
    for (const r of sec.rows) {
      if (r.t === 'gap') { out.push({ h: size * .7, gap: true }); continue; }
      if (r.t === 'mono') { font('courier', 'normal', size); const z = size * Math.min(.9, (max - x0) / (wide(r.text) || 1)); out.push({ h: z * 1.2, d: [{ x: x0, t: pdfText(r.text), f: 'courier', st: 'normal', z, c: INK }] }); continue; }
      let x = x0, d = [], chords = false;
      const flush = () => { if (d.length) out.push({ h: chords && !r.row ? size * 2.35 : size * 1.32, d }); d = []; x = x0; chords = false; };
      for (const w of r.words) {
        const segs = w.map(g => {
          const c = pdfText(g.c), s = pdfText(g.s); font('helvetica', style(g), size); const sw = wide(s); font('helvetica', 'bold', r.row ? size : cs);
          const cw = c ? wide(c) + (r.row ? 0 : size * .4) : 0; return { ...g, c, s, cw, w: r.row ? cw + sw : Math.max(sw, cw) };
        }), total = segs.reduce((a, g) => a + g.w, 0);
        if (x > x0 && x + total > max + size * .3) flush();
        for (const g of segs) {
          if (g.c) { chords = true; d.push({ x, t: g.c, f: 'helvetica', st: 'bold', z: r.row ? size : cs, c: CHORD, up: !r.row }); }
          if (g.s.trim()) d.push({ x: x + (r.row ? g.cw : 0), t: g.s, f: 'helvetica', st: style(g), z: size, c: INK });
          x += g.w;
        }
      }
      flush();
    }
    return out;
  }
  const tall = list => list.reduce((a, r) => a + r.h, 0);
  for (const s of songs) {
    page(); const start = doc.getNumberOfPages(), secs = sections(md, s.body), top = M + 48, room = H - M - top;
    let size = 13, laid;
    const lay = room => { laid = secs.map(x => rows(x, size, room)); };
    // One page if it can be read there: one column first, then two, otherwise as many pages as it takes
    const half = (max - 26) / 2; let cut = 0;
    const oneColumn = () => { lay(max); return laid.reduce((a, l) => a + tall(l) + size * .9, 0) - size * .9 <= room; };
    const twoColumns = () => {
      lay(half); const hs = laid.map(l => tall(l) + size * .9); let left = 0; cut = 0;
      while (cut < hs.length && left + hs[cut] - size * .9 <= room) left += hs[cut++];
      return hs.slice(cut).reduce((a, h) => a + h, 0) - size * .9 <= room;
    };
    let fits = false;
    for (; size >= 10 && !(fits = oneColumn()); size -= .5);
    if (!fits) for (size = 12; size >= 9.5 && !(fits = twoColumns()); size -= .5);
    const columns = fits && cut > 0;
    if (!fits) { size = 12; cut = 0; lay(max); }
    doc.setTextColor(...INK); const title = fit(pdfText(s.title), max, 'bold', 22, 13); doc.text(title, M, M + 8);
    font('helvetica', 'normal', 11); doc.setTextColor(...SOFT); doc.text(fit(pdfText(facts(s).join('   |   ')), max, 'normal', 11, 9), M, M + 25);
    let y = top, left = M;
    laid.forEach((list, k) => {
      if (columns && k === cut) { y = top; left = M + half + 26; }
      const need = tall(list);
      if (!columns && y > top && y + need > H - M && (need <= H - 2 * M || y > H * .6)) { doc.addPage(paper); y = M; }
      list.forEach((r, i) => {
        if (!columns && y + r.h + (i === 0 && list[1] ? list[1].h : 0) > H - M) { doc.addPage(paper); y = M; if (r.gap) return; }
        const base = y + r.h - size * .35;
        for (const p of r.d || []) { font(p.f, p.st, p.z); doc.setTextColor(...p.c); doc.text(p.t, left + p.x, p.up ? base - size * 1.05 : base); }
        y += r.h;
      });
      y += size * .9;
    });
    const n = doc.getNumberOfPages();
    if (n > start) for (let i = start; i <= n; i++) { doc.setPage(i); font('helvetica', 'normal', 9); doc.setTextColor(...SOFT); const t = `${pdfText(s.title)}, page ${i - start + 1} of ${n - start + 1}`; doc.text(t, W - M - wide(t), H - 24); }
    doc.setPage(n);
  }
  return doc.output('arraybuffer');
}

// ---- DOCX: chords and words on two lines of a fixed-width font, so they stay lined up when edited ----
function pairs(words, width) {
  const out = []; let top = '', low = '', runs = [];
  const flush = () => { if (low || top) out.push({ top: top.trimEnd(), runs }); top = low = ''; runs = []; };
  for (const w of words) {
    const len = w.reduce((a, g) => a + Math.max(g.s.length, g.c ? g.c.length + 1 : 0), 0);
    if (low && low.length + len > width + 1) flush();
    for (const g of w) {
      if (g.c) { if (top && top.length >= low.length) { const n = top.length + 1 - low.length; low += ' '.repeat(n); runs.push({ s: ' '.repeat(n) }); } top = top.padEnd(low.length) + g.c; }
      low += g.s; runs.push(g);
    }
  }
  flush(); return out;
}
const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text); let crc = -1; for (const b of d) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8); crc = (crc ^ -1) >>> 0;
    const head = (sig, extra) => { const v = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const u4 = x => { v.setUint32(o, x, true); o += 4; }, u2 = x => { v.setUint16(o, x, true); o += 2; };
      u4(sig); if (extra !== undefined) u2(20); u2(20); u2(0x800); u2(0); u2(0); u2(0x21); u4(crc); u4(d.length); u4(d.length); u2(n.length); u2(0); if (extra !== undefined) { u2(0); u2(0); u2(0); u4(0); u4(extra); } return new Uint8Array(v.buffer); };
    parts.push(head(0x04034b50), n, d); dir.push(head(0x02014b50, at), n); at += 30 + n.length + d.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0), v = new DataView(new ArrayBuffer(22));
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
  const all = [...parts, ...dir, new Uint8Array(v.buffer)], out = new Uint8Array(at + size + 22); let o = 0; for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}
function toDocx(md, songs, name, isList, paper) {
  const NS = 'http://schemas.openxmlformats.org/', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const clean = t => esc(t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
  const run = (t, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${clean(t)}</w:t></w:r>`;
  const para = (st, inner, extra = '') => `<w:p><w:pPr><w:pStyle w:val="${st}"/>${extra}</w:pPr>${inner}</w:p>`;
  const [pw, ph, chars] = paper === 'letter' ? [12240, 15840, 84] : [11906, 16838, 81];
  let body = '';
  if (isList) body += para('Title', run(name)) + songs.map((s, i) => para('SetList', run(`${i + 1}.  ${s.title}`) + (s.key ? run(`   ${s.key}`, '<w:b/><w:color w:val="075A9C"/>') : ''))).join('');
  songs.forEach((s, n) => {
    body += para('Heading1', run(s.title), n || isList ? '<w:pageBreakBefore/>' : ''); if (facts(s).length) body += para('Facts', run(facts(s).join('  |  ')));
    for (const sec of sections(md, s.body)) {
      body += sec.head ? para('Heading2', run(sec.head)) : para('Lyrics', '');
      for (const r of sec.rows) {
        if (r.t === 'gap') body += para('Lyrics', '');
        else if (r.t === 'mono') body += para('Lyrics', run(r.text));
        else if (r.row) body += para('Lyrics', r.words.flat().map(g => (g.c ? run(g.c, '<w:b/><w:color w:val="075A9C"/>') : '') + (g.s ? run(g.s) : '')).join(''));
        else for (const l of pairs(r.words, chars)) {
          if (l.top) body += para('Chords', run(l.top));
          if (l.runs.some(g => g.s.trim())) body += para('Lyrics', l.runs.filter(g => g.s).map(g => run(g.s, (g.b ? '<w:b/>' : '') + (g.i ? '<w:i/>' : ''))).join(''));
        }
      }
    }
  });
  const st = (id, nm, p, r, base = 'Normal') => `<w:style w:type="paragraph" ${id === 'Normal' ? 'w:default="1" ' : ''}w:styleId="${id}"><w:name w:val="${nm}"/>${id === 'Normal' ? '' : `<w:basedOn w:val="${base}"/>`}<w:qFormat/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
  const mono = '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>';
  const styles = `${X}<w:styles xmlns:w="${NS}wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>`
    + st('Normal', 'Normal', '<w:spacing w:after="0"/>', '') + st('Title', 'Title', '<w:spacing w:after="240"/>', '<w:b/><w:sz w:val="56"/>') + st('SetList', 'Set List', '<w:spacing w:after="80"/>', '<w:sz w:val="28"/>')
    + st('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:after="40"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="36"/>') + st('Facts', 'Song Details', '<w:keepNext/><w:spacing w:after="80"/>', '<w:color w:val="4A6472"/>')
    + st('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="200" w:after="20"/><w:outlineLvl w:val="1"/>', '<w:b/><w:color w:val="4A6472"/><w:sz w:val="20"/>')
    + st('Lyrics', 'Lyrics', '', mono + '<w:noProof/><w:sz w:val="20"/>') + st('Chords', 'Chords', '<w:keepNext/>', '<w:b/><w:color w:val="075A9C"/>', 'Lyrics') + '</w:styles>';
  const R = NS + 'officeDocument/2006/relationships', T = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${T}styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['word/styles.xml', styles],
    ['word/document.xml', `${X}<w:document xmlns:w="${NS}wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="${pw}" w:h="${ph}"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ]);
}
const api = { sections, toMd, toHtml, toPdf, toDocx, pdfMissing, fileName };
if (typeof module !== 'undefined') module.exports = api; else root.SongExport = api;
})(typeof self !== 'undefined' ? self : globalThis);
