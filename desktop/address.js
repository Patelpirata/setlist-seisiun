// Turns what somebody types into the addresses worth trying, in order: "192.168.1.20", "songs.example.org", "http://server:8091/"
'use strict';
exports.candidates = (typed, port) => {
  const text = String(typed || '').trim(), scheme = /^https?:\/\//i.test(text);
  if (!text || (!scheme && /^[a-z][a-z0-9+.-]*:\/\//i.test(text))) return [];
  // A name on the internet is tried with https first, so a password never goes there unprotected by mistake
  const host = text.replace(/^https?:\/\//i, '').split(/[/:]/)[0], outside = /\.[a-z][a-z0-9-]*$/i.test(host) && !/\.(local|lan|home|internal|arpa|localdomain)$/i.test(host);
  const out = [];
  for (const s of scheme ? [''] : outside ? ['https://', 'http://'] : ['http://', 'https://']) {
    let u; try { u = new URL(s + text); } catch { return []; }
    if (!u.hostname || u.username || u.password) return [];
    if (!u.port && u.protocol === 'http:' && !/:80(\/|$)/.test(text)) out.push(`http://${u.hostname}:${port}`);
    out.push(u.origin);
  }
  return [...new Set(out)];
};
