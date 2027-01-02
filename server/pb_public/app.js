'use strict';
{
const $ = (q, el = document) => el.querySelector(q), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = window.markdownit({ html: false, breaks: true, linkify: false }).use(window.markdownitChords);
const prefs = (() => { try { return JSON.parse(localStorage.getItem('songbook-prefs')) || {}; } catch { return {}; } })();
const setPref = (k, v) => { prefs[k] = v; try { localStorage.setItem('songbook-prefs', JSON.stringify(prefs)); } catch {} };
// The app's name; the second word is set in italics. The tab title in index.html says it too.
const NAME = ['Setlist', 'Seisiún'], brand = `${NAME[0]} <i>${NAME[1]}</i>`, appName = NAME.join(' ');
let songs = [], lists = [], comments = [], picked = null, find = '', toCheck = false, listScroll = 0, dirty = false;

function toast(text, box) { const t = $('#toast'); (box || document.body).append(t); t.textContent = text; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3500); }
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();
const capoText = n => n > 0 ? `Capo ${n}` : n ? `Tuned down a ${n === -1 ? 'half' : 'whole'} step` : '';
const facts = s => [s.artist, s.key && `Key of ${s.key}`, capoText(s.capo), s.tempo ? `${s.tempo} bpm` : ''].filter(Boolean).join(' · ');

// Markdown to a sheet: each heading and what follows it becomes one block that columns never split
// Spots to check are highlighted: a mark goes into the text just inside or after the chord's bracket, and is found again on the sheet.
const SPOT = '\ue000';
function sheet(body, spots = []) {
  const box = document.createElement('div'); let text = body || '';
  for (const s of [...spots].reverse()) { const i = s.chord ? text.indexOf(']', s.bracket) + 1 : s.bracket + 1; text = text.slice(0, i) + SPOT + text.slice(i); }
  box.innerHTML = md.render(text);
  if (spots.length) highlight(box, spots);
  const out = document.createElement('div'); let sec = null;
  for (const el of [...box.children]) {
    if (!sec || el.tagName === 'H2') { sec = document.createElement('section'); out.append(sec); if (/chorus|refrain/i.test(el.tagName === 'H2' ? el.textContent : '')) sec.className = 'chorus'; }
    sec.append(el);
  }
  for (const s of out.children) if (s.className && s.children.length < 2) s.className = '';
  return out.innerHTML;
}

function highlight(box, spots) {
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), found = []; let n = 0;
  while (walk.nextNode()) if (walk.currentNode.data.includes(SPOT)) found.push(walk.currentNode);
  for (let t of found) for (let i; (i = t.data.indexOf(SPOT)) >= 0;) {
    const s = spots[n++]; t.deleteData(i, 1);
    let el = t.parentElement.closest('.cw');
    if (!el) { // plain text: only the bracket itself
      const from = Math.max(0, t.data.lastIndexOf('[', i)), to = t.data.indexOf(']', i), word = t.splitText(from), rest = word.splitText(to < 0 ? word.length : to + 1 - from);
      el = document.createElement('span'); word.replaceWith(el); el.append(word); t = rest;
    }
    el.classList.add('spot'); if (s && !el.dataset.at) el.dataset.at = s.at;
  }
}

function showLogin(message = '') {
  setTimeout(colours);
  app.innerHTML = `<form class="login"><h1>${brand}</h1><label>Username<input id="user" autocomplete="username" autocapitalize="none" autocorrect="off" required></label>
    <label>Password<input id="pass" type="password" autocomplete="current-password" required></label><button class="main">Sign in</button><p class="err" role="alert">${esc(message)}</p></form>`;
  $('form').onsubmit = async e => {
    e.preventDefault(); const b = $('form button'); b.disabled = true;
    try { await store.login($('#user').value, $('#pass').value); await load(); }
    catch (err) { const p = $('.err'); if (p) p.textContent = err.status === 400 ? 'That username and password don’t match.' : err.message; b.disabled = false; }
  };
}

const byName = () => [...lists].sort((a, b) => a.name.localeCompare(b.name));
const icon = p => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const HOME = icon('<path d="M3 11.5 12 4l9 7.5M5.5 9.8V20h4.7v-5.5h3.6V20h4.7V9.8"/>'), MENU = icon('<path d="M4 7h16M4 12h16M4 17h16"/>'), GEAR = icon('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1z"/>');
// Every screen but playing sits beside the sidebar. The sidebar itself is kept, so typing in its search box is never interrupted.
function frame(html, on, cls = '') {
  if (!$('.home')) {
    app.innerHTML = `<div class="home"><div class="topbar"><button class="plain" data-do="menu" aria-label="Menu" aria-expanded="false" aria-controls="side">${MENU}</button><b>${brand}</b><button class="plain" data-do="home" aria-label="Library">${HOME}</button></div>
      <aside class="side" id="side"><div class="row name-row"><b class="brand">${brand}</b><button class="plain gear" data-do="settings" aria-label="Settings">${GEAR}</button></div>
      <input id="find" type="search" enterkeyhint="search" placeholder="Search" aria-label="Search titles, artists and lyrics" autocomplete="off"><nav></nav></aside><div class="scrim" data-shut></div><main></main></div>`;
    $('#find').oninput = e => { find = e.target.value; location.hash === '#songs' ? rows() : go('#songs'); };
    $('#find').onkeydown = e => { if (e.key === 'Enter') { e.target.blur(); drawer(false); } };
  }
  if ($('#find').value !== find) $('#find').value = find;
  const item = (key, attr, text, n) => `<button ${attr} ${on === key ? 'aria-current="page"' : ''}><span>${text}</span>${n === undefined ? '' : `<small>${n}</small>`}</button>`;
  $('.side nav').innerHTML = `<button class="lib" data-do="home" ${on === 'home' ? 'aria-current="page"' : ''}>${HOME}<span>Library</span></button>${item('songs', 'data-do="allsongs"', 'Songs', songs.length)}${item('artists', 'data-do="artists"', 'Artists', artists().length)}
    <h2>Setlists</h2>${byName().map(p => item(p.id, `data-list="${esc(p.id)}"`, esc(p.name), inList(p).length)).join('')}${store.admin ? '<button class="new" data-do="newlist">New setlist</button>' : lists.length ? '' : '<p class="hint">None yet</p>'}
    ${store.preview ? '<p class="note">Preview with example setlists. Nothing saved here is kept.</p>' : ''}`;
  const m = $('main'); m.className = cls; m.innerHTML = html;
}
function drawer(open) { const h = $('.home'); if (!h) return; h.classList.toggle('open', open); $('[data-do=menu]').setAttribute('aria-expanded', open); }
const artists = () => [...new Map(songs.filter(s => s.artist.trim()).map(s => [plain(s.artist.trim()), s.artist.trim()])).values()].sort((a, b) => a.localeCompare(b));
// Colors: light for browsing with a dark stage, unless the settings say always light or always dark
const COLOURS = [['auto', 'Light, dark on stage'], ['light', 'Always light'], ['dark', 'Always dark']];
function colours() {
  const day = prefs.colours === 'light' || (prefs.colours !== 'dark' && !$('.stage.play'));
  document.documentElement.classList.toggle('day', day); $('meta[name=theme-color]').content = day ? '#c9e8fa' : '#071219';
}
const colourPick = () => `<div class="choose three" role="group" aria-label="Colors">${COLOURS.map(([v, t]) => `<button data-colour="${v}" aria-pressed="${v === (prefs.colours || 'auto')}">${t}</button>`).join('')}</div>`;
const pickColour = (b, d) => { setPref('colours', b.dataset.colour); d.querySelectorAll('[data-colour]').forEach(x => x.setAttribute('aria-pressed', x === b)); colours(); };
function settings() {
  drawer(false);
  dialog(`<h2>Settings</h2><h3>Colors</h3>${colourPick()}<h3>Library</h3><div class="choose">${store.admin ? '<button data-go="import">Import songs</button>' : ''}<button data-go="exportany">Export</button></div>${store.admin ? '<h3>Band</h3><div class="choose"><button data-go="people">Users and logins</button></div>' : ''}
    ${onPad && !fromHomeScreen && !store.preview ? '<h3>Home Screen</h3><p class="hint">To open the songbook like an app, tap Safari’s Share button, then Add to Home Screen.</p>' : ''}
    ${store.preview ? '' : `<h3>Signed in as ${esc(store.session.username)}</h3><div class="choose"><button data-go="changepassword">Change password</button><button data-go="out">Sign out</button></div>`}<div class="pick"><button class="main" data-close>Done</button></div>`, (b, d) => {
    if (b.dataset.colour) pickColour(b, d); else if (b.dataset.go) { d.close(); actions[b.dataset.go](b); }
  });
}
// The library page: every setlist, and the ways into the songs
function showHome() {
  document.title = appName; const last = lists.find(p => p.id === prefs.list), all = last ? [last, ...byName().filter(p => p !== last)] : byName(), waiting = songs.filter(s => !s.checked).length;
  frame(`<div class="row"><h1>Library</h1>${store.admin ? '<button data-do="new">Add song</button><button data-do="import">Import</button>' : ''}</div>
    <div class="cards ways"><button data-do="allsongs"><b>Songs</b><small>${many(songs.length)}</small></button><button data-do="artists"><b>Artists</b><small>${artists().length}</small></button>${store.admin && waiting ? `<button data-do="tocheck"><b>To check</b><small>${many(waiting)}</small></button>` : ''}</div>
    <div class="row lists"><h2>Setlists</h2>${store.admin ? '<button data-do="newlist">New setlist</button>' : ''}</div>
    ${all.length ? `<div class="cards">${all.map(p => { const l = inList(p); return `<button class="card" data-list="${esc(p.id)}"><b>${esc(p.name)}</b><span>${l.slice(0, 3).map(s => esc(s.title)).join('<br>')}</span><small>${many(l.length)}</small></button>`; }).join('')}</div>` : `<p class="none">${songs.length ? 'No setlists yet.' : store.admin ? 'There are no songs yet. Import some, or add one, to begin.' : 'There are no songs yet.'}</p>`}`, 'home');
}
const startsOn = s => { const c = /\[([^\]]+)\]/.exec(s.body); return s.key ? `key of ${s.key}` : c ? `starts on ${c[1]}` : ''; };
function showSet(p) {
  document.title = p.name; setPref('list', p.id); const all = inList(p);
  frame(`<div class="row"><div class="grow"><h1>${esc(p.name)}</h1><p class="sub">${many(all.length)}</p></div>${store.admin ? '<button data-do="arrange">Edit</button>' : ''}${all.length ? '<button data-do="exportlist">Export</button>' : ''}</div>
    ${all.length ? '<button class="main start" data-do="play">Start</button>' : ''}
    ${all.length ? `<ol class="set">${all.map((s, i) => `<li><button data-play="${esc(s.id)}"><span class="n">${i + 1}</span><span class="name"><b>${esc(s.title)}</b>${s.artist ? `<small>${esc(s.artist)}</small>` : ''}</span><span class="key">${esc(startsOn(mine(s)))}</span></button></li>`).join('')}</ol>` : `<p class="none">This setlist is empty.${store.admin ? ' Tap “Edit” to add songs.' : ''}</p>`}`, p.id);
}
function showList() {
  document.title = 'Songs';
  const waiting = songs.filter(s => !s.checked).length;
  if (!waiting) toCheck = false;
  frame(`<div class="row"><h1>${picked ? 'Choose songs' : 'Songs'}</h1>${store.admin && !picked ? '<button data-do="new">Add song</button><button data-do="import">Import</button>' : ''}</div>
    <div class="find"><input id="find2" type="search" placeholder="Search titles, artists and lyrics" aria-label="Search songs" value="${esc(find)}">${store.admin && !picked && songs.length ? '<button class="plain" data-do="pick">Add songs to a setlist</button>' : ''}${store.admin && waiting && !picked ? `<button class="plain" data-do="check" aria-pressed="${toCheck}">To check (${waiting})</button>` : ''}</div>
    <div id="rows"></div>${picked ? '<div class="foot"><button data-do="unpick">Cancel</button><span class="gap" id="howmany"></span><button class="main" data-do="tag"></button></div>' : ''}`, 'songs');
  $('#find2').oninput = e => { find = $('#find').value = e.target.value; rows(); };
  rows(); countPicked(); scrollTo(0, listScroll);
}
function rows() {
  const words = plain(find).split(/\s+/).filter(Boolean);
  const hit = songs.filter(s => (!toCheck || !s.checked) && words.every(w => plain(`${s.title} ${s.artist} ${s.body.replace(/\[[^\]]*\]/g, '')}`).includes(w)));
  const first = s => words.length && words.every(w => plain(s.title).includes(w)) ? 0 : 1;
  hit.sort((a, b) => first(a) - first(b) || a.title.localeCompare(b.title));
  $('#rows').innerHTML = hit.length ? `<ul class="songs">${hit.map(s => `<li><button ${picked ? `data-pick="${esc(s.id)}" role="checkbox" aria-checked="${picked.ids.has(s.id)}"` : `data-open="${esc(s.id)}"`}>${picked ? '<i class="tick"></i>' : ''}<span class="name"><b>${esc(s.title)}</b>${s.artist ? `<small>${esc(s.artist)}</small>` : ''}</span>
    ${store.admin && !s.checked && !picked ? '<span class="tag">Check</span>' : ''}</button></li>`).join('')}</ul>`
    : `<p class="none">${songs.length ? 'No songs match that search.' : 'There are no songs yet.'}</p>`;
}

// ---- setlists ----
const many = n => `${n} song${n === 1 ? '' : 's'}`;
const inList = p => p.songs.map(id => songs.find(s => s.id === id)).filter(Boolean);
async function keepList(id, data) {
  const p = await store.save('playlists', id, data), i = lists.findIndex(x => x.id === p.id);
  if (i < 0) lists.push(p); else lists[i] = p;
  return p;
}
function countPicked() {
  if (!picked) return; const n = picked.ids.size;
  $('#howmany').textContent = n ? `${n} chosen` : 'Tap songs to choose them';
  const b = $('[data-do=tag]'); b.disabled = !n; b.textContent = 'Choose setlist';
}
function dialog(html, onclick) {
  const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d);
  d.addEventListener('close', () => { if (d.contains($('#toast'))) document.body.append($('#toast')); d.remove(); });
  // A window with unsaved words in it stays open until they are saved or cancelled
  const held = () => d.guard?.() && (toast('Save your changes or cancel them first.', d), true);
  d.addEventListener('cancel', e => { if (held()) e.preventDefault(); });
  d.addEventListener('keydown', e => { if (e.key === 'Escape' && held()) e.preventDefault(); }); // a browser lets only the first "cancel" be stopped
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) { if (!held()) d.close(); } else { const b = e.target.closest('button'); if (b) onclick?.(b, d); } });
  d.showModal(); return d;
}
// Ask for a name; resolves with the new or renamed setlist, or null
const askName = (title, old, done) => {
  const d = dialog(`<form><h2>${title}</h2><label>Name<input id="listname" maxlength="200" value="${esc(old?.name || '')}" autocomplete="off"></label><div class="pick"><button class="main">${old ? 'Rename' : 'Create'}</button><button type="button" data-close>Cancel</button></div></form>`);
  $('form', d).onsubmit = async e => {
    e.preventDefault(); const name = $('#listname').value.trim(), b = $('.main', d);
    if (!name) return $('#listname').focus();
    if (lists.some(p => p.id !== old?.id && p.name.toLowerCase() === name.toLowerCase())) return toast('There is already a setlist with that name.', d);
    b.disabled = true; try { const p = await keepList(old?.id, { name }); d.close(); done(p); } catch (err) { b.disabled = false; d.close(); failed(err); }
  };
};
async function addTo(p, ids) {
  const fresh = ids.filter(id => !p.songs.includes(id));
  if (fresh.length) await keepList(p.id, { 'songs+': fresh });
  picked = null; toast(fresh.length ? `Added ${many(fresh.length)} to ${p.name}` : `Already in ${p.name}`);
}
function chooseSetlist(ids) {
  if (!lists.length) return askName('Create a setlist', null, p => addTo(p, ids).then(() => go('#list-' + p.id), failed));
  dialog(`<h2>Add ${many(ids.length)} to</h2><div class="choose">${[...lists].sort((a, b) => a.name.localeCompare(b.name)).map(p => `<button data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('')}<button data-id="">New setlist…</button></div><div class="pick"><button data-close>Cancel</button></div>`, (b, d) => {
    if (b.dataset.id === undefined) return; d.close();
    const p = lists.find(x => x.id === b.dataset.id), then = p => addTo(p, ids).then(() => go('#list-' + p.id), failed);
    p ? then(p) : askName('Create a setlist', null, then);
  });
}
// From an open song: tick the setlists it belongs to
function tagSong(s) {
  const row = p => `<button data-id="${esc(p.id)}" role="checkbox" aria-checked="${p.songs.includes(s.id)}"><i class="tick"></i>${esc(p.name)}</button>`;
  dialog(`<h2>Setlists with this song</h2><div class="choose">${[...lists].sort((a, b) => a.name.localeCompare(b.name)).map(row).join('')}<button data-id="">New setlist…</button></div><div class="pick"><button class="main" data-close>Done</button></div>`, async (b, d) => {
    if (!b.dataset.id) { if (b.dataset.id === '') { d.close(); askName('Create a setlist', null, p => addTo(p, [s.id]).catch(failed)); } return; }
    const p = lists.find(x => x.id === b.dataset.id); b.disabled = true;
    try { const now = await keepList(p.id, { [p.songs.includes(s.id) ? 'songs-' : 'songs+']: [s.id] }); b.setAttribute('aria-checked', now.songs.includes(s.id)); } catch (e) { d.close(); failed(e); }
    b.disabled = false;
  });
}
function showArtists() {
  document.title = 'Artists'; const row = s => `<li><button data-open="${esc(s.id)}"><span class="name"><b>${esc(s.title)}</b></span></button></li>`, sorted = [...songs].sort((a, b) => a.title.localeCompare(b.title));
  const none = sorted.filter(s => !s.artist.trim());
  frame(`<h1>Artists</h1>${artists().map(a => `<h2 class="by">${esc(a)}</h2><ul class="songs">${sorted.filter(s => plain(s.artist.trim()) === plain(a)).map(row).join('')}</ul>`).join('')}${none.length ? `<h2 class="by quiet">No artist given</h2><ul class="songs">${none.map(row).join('')}</ul>` : ''}`, 'artists');
}
// Editing a setlist: drag on the left, add from the right
function showArrange(p) {
  document.title = 'Edit ' + p.name; const all = inList(p);
  frame(`<div class="arrange"><div><div class="row"><h1>${esc(p.name)}</h1><button data-do="rename">Rename</button><button data-do="droplist">Delete</button></div><p class="sub">${all.length ? 'Drag the lines to change the order' : 'Tap a song in the list to add it'}</p>
    <ol class="order">${all.map((s, i) => `<li data-id="${esc(s.id)}"><span class="n">${i + 1}</span><span class="name"><b>${esc(s.title)}</b></span><button class="x" data-take="${esc(s.id)}" aria-label="Remove ${esc(s.title)} from this setlist">✕</button><button class="grip" aria-label="Move ${esc(s.title)}. Drag, or use the up and down arrow keys."></button></li>`).join('')}</ol></div>
    <section class="pane"><div class="row"><h2>Add songs</h2><button class="main" data-do="tolist">Done</button></div><input id="addfind" type="search" placeholder="Search" aria-label="Search songs to add" value="${esc(addFind)}"><ul class="add"></ul></section></div>`, p.id, 'flat');
  const fill = () => { const words = plain(addFind).split(/\s+/).filter(Boolean); $('.add').innerHTML = songs.filter(s => !p.songs.includes(s.id) && words.every(w => plain(s.title + ' ' + s.artist).includes(w))).sort((a, b) => a.title.localeCompare(b.title)).map(s => `<li><button data-add="${esc(s.id)}">${esc(s.title)}</button></li>`).join('') || '<li class="none">No other songs.</li>'; };
  $('#addfind').oninput = e => { addFind = e.target.value; fill(); }; fill();
}
let addFind = '';
// Shows the setlist again after a change, with both lists where they were
function again() { const y = scrollY, a = $('.add')?.scrollTop || 0; route(); scrollTo(0, y); if ($('.add')) $('.add').scrollTop = a; }
const renumber = () => document.querySelectorAll('.order .n').forEach((n, i) => { n.textContent = i + 1; });
// Saves one order at a time; a newer order replaces one still waiting
let saving = null, waitingOrder = null;
async function saveOrder(p) {
  waitingOrder = { p, ids: [...document.querySelectorAll('.order li')].map(l => l.dataset.id) };
  const held = lists.find(x => x.id === p.id); if (held) held.songs = waitingOrder.ids;
  if (saving) return; saving = true;
  try {
    while (waitingOrder) {
      const { p, ids } = waitingOrder; waitingOrder = null;
      const live = (await store.get('playlists', p.id)).songs; // songs added or removed elsewhere stay added or removed
      const want = [...ids.filter(id => live.includes(id)), ...live.filter(id => !ids.includes(id))];
      const saved = await store.save('playlists', p.id, { songs: want });
      if (!waitingOrder) { const i = lists.findIndex(x => x.id === p.id); if (i >= 0) lists[i] = saved; if (want.join() !== ids.join()) again(); }
    }
  } catch (e) { waitingOrder = null; failed(e); if (store.preview || store.session) { try { lists = await store.list('playlists'); } catch {} route(); } }
  saving = null;
}
app.addEventListener('pointerdown', e => {
  const grip = e.target.closest('.grip'); if (!grip || e.button) return;
  e.preventDefault(); grip.focus({ preventScroll: true });
  const li = grip.closest('li'), ol = li.parentNode, before = [...ol.children].map(l => l.dataset.id).join(), p = current().list;
  let grab = e.clientY - li.getBoundingClientRect().top, y = e.clientY, on = true;
  grip.setPointerCapture(e.pointerId); li.classList.add('held');
  const place = () => {
    li.style.transform = '';
    const others = [...ol.children].filter(l => l !== li), mid = y - grab + li.offsetHeight / 2;
    const next = others.find(l => { const r = l.getBoundingClientRect(); return mid < r.top + r.height / 2; }) || null;
    // Move the neighbours past the held row, never the row itself: taking it out of the page would end a touch
    const up = next && (li.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_PRECEDING);
    if (next !== li.nextElementSibling) { while (li.nextElementSibling !== next) up ? li.after(li.previousElementSibling) : li.before(li.nextElementSibling); renumber(); }
    li.style.transform = `translateY(${y - grab - li.getBoundingClientRect().top}px)`;
  };
  // Holding a song near the top or bottom edge scrolls a long setlist
  const tick = () => { if (!on) return; const by = y < 110 ? -9 : y > innerHeight - 70 ? 9 : 0; if (by) { const was = scrollY; scrollBy(0, by); if (scrollY !== was) place(); } requestAnimationFrame(tick); };
  const move = ev => { y = ev.clientY; place(); };
  const stop = ev => {
    on = false; grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', stop); grip.removeEventListener('pointercancel', stop);
    li.style.transform = ''; li.classList.remove('held');
    if (!ol.isConnected) return;
    if ([...ol.children].map(l => l.dataset.id).join() !== before) saveOrder(p);
  };
  grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', stop); grip.addEventListener('pointercancel', stop); requestAnimationFrame(tick);
});
app.addEventListener('keydown', e => {
  const grip = e.target.closest?.('.grip'), up = e.key === 'ArrowUp'; if (!grip || (!up && e.key !== 'ArrowDown')) return;
  e.preventDefault(); const li = grip.closest('li'), other = up ? li.previousElementSibling : li.nextElementSibling; if (!other) return;
  up ? other.before(li) : other.after(li); renumber(); grip.focus(); li.scrollIntoView({ block: 'nearest' }); saveOrder(current().list);
});

// ---- export ----
let jspdf; // the PDF maker is large, so it loads only when the export window first opens
const loadPdf = () => jspdf ||= window.jspdf ? Promise.resolve(window.jspdf.jsPDF) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js'; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { jspdf = null; no(new Error('The PDF maker could not be loaded. Check the connection and try again.')); }; document.head.append(s); });
const FORMATS = [['pdf', 'PDF', 'To print or send'], ['docx', 'Word (DOCX)', 'To edit in Word'], ['md', 'Markdown (MD)', 'To keep or import again'], ['html', 'Web page (HTML)', 'Opens in any browser']];
const TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', md: 'text/markdown', html: 'text/html' };
const paper = /-(US|CA|MX|PH|CL|CO|VE)$/i.test(navigator.language || '') ? 'letter' : 'a4';
async function makeFile(ext, list, name, isList) {
  if (ext !== 'md') list = list.map(mine); // Markdown keeps the songs as written, to import again
  if (ext === 'pdf') return SongExport.toPdf(await loadPdf(), md, list, name, isList, paper);
  if (ext === 'docx') return SongExport.toDocx(md, list, name, isList, paper);
  return ext === 'md' ? SongExport.toMd(list) : SongExport.toHtml(list, name, sheet, isList);
}
const onPad = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fromHomeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
// Opened from an iPad's Home Screen over plain http there is no share sheet, and a download would fill the
// screen with no way back to the app (bugs.webkit.org 236943 and 290847). Safari itself has no such trouble.
const noSaving = () => !store.preview && onPad && fromHomeScreen && !navigator.canShare;
// Hands the file over: through Claude in the preview, the share sheet on an iPad, a download anywhere else
async function deliver(file, name) {
  if (store.preview) {
    const d = await window.claude?.use?.('downloads').catch(() => null);
    if (!d) throw new Error('Files can’t be saved from this view.');
    try { await d.save({ filename: name, data: file }); return true; }
    catch (e) { if (e.code === 'declined') return false; throw new Error(e.code === 'rate_limited' ? 'One moment, then try again.' : 'The file could not be saved from this view.'); }
  }
  const f = onPad && new File([file], name, { type: file.type });
  if (f && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
function exportBox(list, name, isList) {
  if (noSaving()) return dialog(`<h2>Export from Safari</h2><p>Opened from the Home Screen, the songbook can’t save files over this connection. Open this address in Safari, sign in, and export there:</p><p class="read">${esc(location.origin)}</p><div class="pick"><button class="main" data-close>OK</button></div>`);
  loadPdf().catch(() => {});
  dialog(`<h2>Export ${esc(name)}</h2><div class="choose">${FORMATS.map(([e, t, why]) => `<button data-ext="${e}"><span><b>${t}</b><small>${why}</small></span></button>`).join('')}</div>${list.some(s => mine(s) !== s) ? '<p class="hint">Songs come out in the key and capo you chose. Markdown keeps them as written.</p>' : ''}<div class="pick"><button data-close>Cancel</button></div>`, async (b, d) => {
    const ext = b.dataset.ext; if (!ext) return;
    d.querySelectorAll('.choose button').forEach(x => { x.disabled = true; });
    try {
      const file = new Blob([await makeFile(ext, list, name, isList)], { type: TYPES[ext] });
      const lost = ext === 'pdf' ? SongExport.pdfMissing(list) : [];
      if (await deliver(file, SongExport.fileName(name, ext))) { d.close(); toast(lost.length ? `Exported, but some letters in ${lost.slice(0, 3).join(', ')} don’t print in PDF. The other formats keep them.` : 'Exported'); return; }
    } catch (e) { toast(e.message, d); }
    d.querySelectorAll('.choose button').forEach(x => { x.disabled = false; });
  });
}

// ---- my key and capo: kept on this device for each login, and never part of the song ----
const myKeys = () => prefs.keys?.[store.session.id] || {};
// The song as this player sees it: as written, until they choose a key or a capo for it
const mine = s => { const k = myKeys()[s.id]; return k && Transpose.start(s) ? Transpose.view(s, k) : s; };
const flats = k => k.replace('b', '♭').replace('#', '♯');
const myFacts = s => { const m = mine(s); return facts(m === s ? s : { ...m, key: flats(m.key) }) + (m.shapes && m.capo ? `, ${flats(m.shapes)} shapes` : ''); };
function setKey(s, at, capo) {
  const old = Transpose.start(s), all = { ...myKeys() }; at = (at + 12) % 12;
  if (at === old.at && capo === old.capo) delete all[s.id]; else all[s.id] = { at, capo };
  setPref('keys', { ...prefs.keys, [store.session.id]: all });
  $('.stage .sheet').innerHTML = sheet(mine(s).body); $('.stage header p').textContent = myFacts(s); fit();
}
function keyBox() {
  const s = current().song, now = () => myKeys()[s.id] || Transpose.start(s);
  const d = dialog('<div id="keys"></div><div class="pick"><button class="main" data-close>Done</button><button data-written>As written</button></div>', (b, d) => {
    const k = now(), v = b.dataset;
    if (v.key) setKey(s, k.at + +v.key, k.capo); else if (v.capo) setKey(s, k.at, k.capo + +v.capo);
    else if (v.written !== undefined) { const o = Transpose.start(s); setKey(s, o.at, o.capo); } else return;
    draw(); ($(`[data-key="${v.key}"],[data-capo="${v.capo}"]`, d) || $('.main', d)).focus();
  });
  const draw = () => {
    const k = now(), m = Transpose.view(s, k);
    $('#keys', d).innerHTML = `<h2>Key and Capo</h2><h3>Key it sounds in</h3><div class="sizes"><button data-key="-1" aria-label="Key down a half step">−</button><output>${esc(flats(m.key))}</output><button data-key="1" aria-label="Key up a half step">+</button></div>
      <h3>Capo or tuning</h3><div class="sizes"><button data-capo="-1" aria-label="Capo down a fret" ${k.capo <= -2 ? 'disabled' : ''}>−</button><output class="long">${capoText(k.capo).replace('Tuned down', 'Down') || 'No capo'}${k.capo ? `<small>${esc(flats(m.shapes))} shapes</small>` : ''}</output><button data-capo="1" aria-label="Capo up a fret" ${k.capo >= 11 ? 'disabled' : ''}>+</button></div>
      <p class="hint">Only you see this, for this song, on this device.${s.key ? '' : ' The song doesn’t say its key, so it was worked out from the chords.'}</p>`;
    $('[data-written]', d).disabled = !myKeys()[s.id];
  };
  draw();
}

let leaf = 0, leaves = 1;
function showSong(s, p) {
  const all = p ? inList(p) : [], at = all.indexOf(s), prev = all[at - 1];
  document.title = s.title; leaf = 0;
  const notes = (s.notes || '').split('\n').filter(Boolean).length;
  const html = `<article class="stage${p ? ' play' : ''}"><header>${p ? `<button class="plain" data-do="home" aria-label="Library">${HOME}</button>` : ''}<h1>${esc(s.title)}</h1><p>${esc(myFacts(s))}</p>${commentButton(s)}${store.admin && !s.checked ? `<button class="mark" data-do="notes">Check${notes ? ` (${notes})` : ''}</button>` : ''}<span class="at">${p ? `${at + 1} of ${all.length}` : ''}</span></header>
    <div class="page"><div class="sheet">${sheet(mine(s).body)}</div></div>
    <nav class="turn"><button data-do="backward"></button>${p ? '<button data-do="tolist">Setlist</button>' : ''}${Transpose.start(s) ? '<button data-do="key">Key</button>' : ''}<button data-do="options">Options</button><button data-do="forward"></button></nav></article>`;
  if (p) app.innerHTML = html; else frame(html, 'songs', 'flat');
  colours();
  scrollTo(0, 0); fit();
}
// How wide the lines are at 20px. The widest few are left out: they wrap, rather than make the whole song small.
function lineWidth(el) {
  const all = [];
  for (const p of el.querySelectorAll('p')) {
    let r = document.createRange(); r.setStart(p, 0); const end = () => { const w = r.getBoundingClientRect().width; if (w) all.push(w); };
    for (const br of p.querySelectorAll('br')) { r.setEndBefore(br); end(); r = document.createRange(); r.setStartAfter(br); }
    r.setEnd(p, p.childNodes.length); end();
  }
  all.sort((a, b) => a - b); return all[Math.floor((all.length - 1) * .93)] || 200;
}
// The largest text that shows the whole song at once. A song too long for that is split into pages instead of scrolling.
function fit() {
  const page = $('.page'), el = page && $('.sheet', page); if (!el) return;
  const w = page.getBoundingClientRect().width, h = page.clientHeight, gap = Math.max(20, w * .025), set = (n, c) => { el.style.setProperty('--size', n + 'px'); el.style.columnCount = c; };
  el.style.cssText = `--gap:${gap}px;--size:20px`; el.classList.add('measure'); const line = lineWidth(el); el.classList.remove('measure');
  const widest = c => 20 * .99 * ((w - gap * (c - 1)) / c) / line, cols = [1, 2, 3].filter(c => c <= el.children.length);
  const fits = (n, c) => { set(n, c); return el.scrollWidth <= w + 1 && el.scrollHeight <= h + 1; };
  let size = Number(prefs.textSize) || 0, count = 1;
  if (!size) for (const c of cols) {
    let hi = Math.min(38, widest(c)), lo = Math.max(18, size); if (hi < lo) continue;
    if (fits(hi, c)) { size = hi; count = c; continue; }
    if (!fits(lo, c)) continue;
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; fits(m, c) ? lo = m : hi = m; }
    size = lo; count = c;
  }
  else count = cols.filter(c => widest(c) >= size).pop() || 1;
  if (!size) { count = cols.filter(c => widest(c) >= 15.5).pop() || 1; size = Math.max(17, Math.min(23, widest(count))); }
  set(size, count); el.dataset.size = Math.round(size);
  leaves = Math.max(1, Math.round((el.scrollWidth + gap) / (w + gap) + .49)); if (el.scrollWidth <= w + 1) leaves = 1;
  leaf = Math.min(leaf, leaves - 1); turned();
}
function turned() {
  const c = current(), page = $('.page'), el = $('.sheet', page), all = c.list ? inList(c.list) : [], at = all.indexOf(c.song), prev = all[at - 1], next = all[at + 1];
  el.style.transform = leaf ? `translateX(-${leaf * (page.getBoundingClientRect().width + parseFloat(el.style.getPropertyValue('--gap')))}px)` : '';
  const f = $('[data-do=forward]'), b = $('[data-do=backward]'), more = leaf < leaves - 1;
  f.innerHTML = more ? `<span class="t">Page ${leaf + 2} of ${leaves}</span> <span aria-hidden="true">›</span>` : next ? `<span class="t">Next: ${esc(next.title)}</span> <span aria-hidden="true">›</span>` : `<span class="t">${c.list ? 'End of setlist' : ''}</span>`;
  f.disabled = !more && !next;
  b.innerHTML = `<span aria-hidden="true">‹</span> <span class="t">${leaf ? `Page ${leaf} of ${leaves}` : c.list ? prev ? esc(prev.title) : 'Start of setlist' : 'Songs'}</span>`;
  b.disabled = !leaf && c.list && !prev; b.setAttribute('aria-label', b.textContent.replace('‹', 'Back:').trim());
}
function turn(by) {
  const c = current(); if (leaf + by >= 0 && leaf + by < leaves) { leaf += by; return turned(); }
  if (!c.list) { if (by < 0) go('#songs'); return; }
  const all = inList(c.list), to = all[all.indexOf(c.song) + by]; if (to) go(`#play-${c.list.id}-${to.id}`);
}
addEventListener('resize', () => { if ($('.page')) fit(); });
document.fonts?.ready.then(() => { if ($('.page')) fit(); }); document.fonts?.addEventListener?.('loadingdone', () => { if ($('.page')) fit(); });
// A sideways swipe turns the page or moves to the next song
let swipe = null;
app.addEventListener('touchstart', e => { swipe = e.touches.length === 1 && e.target.closest('.page') && !e.target.closest('pre') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
app.addEventListener('touchend', e => { if (!swipe) return; const x = e.changedTouches[0].clientX - swipe[0], y = e.changedTouches[0].clientY - swipe[1]; swipe = null; if (Math.abs(x) > 70 && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1); }, { passive: true });
function options() {
  const s = current().song;
  dialog(`<h2>${esc(s.title)}</h2><div class="sizes"><button data-size="-2" aria-label="Smaller text">A−</button><button data-size="0">Fit to screen</button><button data-size="2" aria-label="Larger text">A+</button></div>
    ${colourPick()}<div class="choose"><button data-go="exportsong">Export</button>${store.admin ? '<button data-go="tagsong">Setlists with this song</button><button data-go="edit">Edit song</button>' : ''}</div><div class="pick"><button class="main" data-close>Done</button></div>`, (b, d) => {
    if (b.dataset.size !== undefined) { const by = +b.dataset.size; setPref('textSize', by ? Math.min(48, Math.max(14, +$('.page .sheet').dataset.size + by)) : 0); fit(); }
    else if (b.dataset.colour) pickColour(b, d);
    else if (b.dataset.go) { d.close(); actions[b.dataset.go](b); }
  });
}
// Comments on a song: everybody reads and writes them, changes their own, and an admin may delete any
const commentsOn = s => comments.filter(c => c.song === s.id).sort((a, b) => a.created.localeCompare(b.created));
const commentButton = s => { const n = commentsOn(s).length; return `<button class="talk${n ? ' has' : ''}" data-do="comments">${n ? `${n} comment${n > 1 ? 's' : ''}` : 'Comment'}</button>`; };
const when = t => new Date(t.replace(' ', 'T')).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function showComments() {
  const s = current().song; let editing = null;
  const box = (id, label, text) => `<textarea id="${id}" maxlength="5000" aria-label="${label}" placeholder="${label}">${esc(text)}</textarea>`;
  const one = c => `<li><p class="by"><b>${esc(c.author)}</b> <time datetime="${esc(c.created)}">${esc(when(c.created))}</time>${c.edited ? ` <span title="${esc(when(c.edited))}">edited</span>` : ''}</p>${editing === c.id
    ? `${box('comedit', 'Change your comment', c.text)}<div class="pick"><button class="main" data-change="${esc(c.id)}">Save</button><button data-drop>Cancel</button></div>`
    : `<p class="read">${esc(c.text)}</p>${editing ? '' : `<div class="mine">${c.user === store.session.id ? `<button data-edit="${esc(c.id)}">Edit</button>` : ''}${c.user === store.session.id || store.admin ? `<button data-remove="${esc(c.id)}">Delete</button>` : ''}</div>`}`}</li>`;
  const d = dialog(`<h2 tabindex="-1" autofocus>Comments on ${esc(s.title)}</h2><ul class="talks"></ul><div class="write">${box('comnew', 'Write a comment for the band', '')}<div class="pick"><button class="main" data-post>Post</button><button data-leave>Close</button></div></div>`, async (b, d) => {
    const v = b.dataset, attempt = async run => {
      b.disabled = true;
      try { await run(); draw(); const t = $('[data-do=comments]'); if (t) t.outerHTML = commentButton(s); }
      catch (e) { b.disabled = false; if (e.status === 401) { d.guard = null; d.close(); failed(e); } else toast(e.status === 404 ? 'That comment, or the song, has been deleted.' : e.message, d); }
    };
    if (v.edit) { editing = v.edit; draw(); const t = $('#comedit', d); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
    else if (v.drop !== undefined) { editing = null; draw(); }
    else if (v.leave !== undefined) { const out = () => { d.guard = null; d.close(); }; d.guard() ? sure(b, 'Discard what you wrote?', out) : out(); }
    else if (v.post !== undefined) {
      const t = $('#comnew', d), text = t.value.trim(); if (!text) return t.focus();
      await attempt(async () => { comments.push(await store.save('comments', null, { song: s.id, text })); t.value = ''; editing = null; }); b.disabled = false; d.scrollTop = d.scrollHeight;
    } else if (v.change) {
      const text = $('#comedit', d).value.trim(); if (!text) return toast('Write something, or delete the comment.', d);
      await attempt(async () => { const c = await store.save('comments', v.change, { text }); comments = comments.map(x => x.id === c.id ? c : x); editing = null; });
    } else if (v.remove) sure(b, 'Really delete?', () => attempt(async () => { await store.remove('comments', v.remove); comments = comments.filter(c => c.id !== v.remove); }));
  });
  const draw = () => { $('.talks', d).innerHTML = commentsOn(s).map(one).join('') || '<li class="hint">No comments yet</li>'; $('.write', d).hidden = !!editing; };
  d.guard = () => !!$('#comnew', d).value.trim() || !!editing && $('#comedit', d)?.value.trim() !== comments.find(c => c.id === editing)?.text;
  draw();
  store.list('comments').then(l => { comments = l; if (d.open && !editing) { draw(); const t = $('[data-do=comments]'); if (t) t.outerHTML = commentButton(s); } }, e => { if (e.status === 401) { d.guard = null; d.close(); failed(e); } });
}

// ---- people: the admins add, change and delete logins ----
const ROLES = { viewer: 'Band member', admin: 'Admin' };
let people = [];
async function showPeople() {
  document.title = 'Users'; const draw = () => frame(`<div class="row"><h1>Users</h1><button class="main" data-do="addperson">Add user</button></div><p class="sub">Band members can read, play, export and comment. Admins can also change songs, setlists and people.</p>
    <ul class="set people">${[...people].sort((a, b) => a.username.localeCompare(b.username)).map(u => `<li><button data-person="${esc(u.id)}"><span class="name"><b>${esc(u.username)}</b>${u.id === store.session.id ? '<small>You</small>' : ''}</span><span class="key">${ROLES[u.role]}</span></button></li>`).join('')}</ul>`, 'people');
  draw(); try { people = await store.list('users'); if (current().view === 'people') draw(); } catch (e) { failed(e); }
}
const madeUp = () => { const from = 'abcdefghjkmnpqrstuvwxyz23456789', n = crypto.getRandomValues(new Uint32Array(12)); return [...n].map((x, i) => (i && i % 4 === 0 ? '-' : '') + from[x % from.length]).join(''); };
const whyNot = e => e.fields?.username?.code === 'validation_not_unique' ? 'Somebody already has that username.' : e.fields?.username ? 'Use only letters, digits, - and _ in the username.' : e.fields?.password ? 'Use a password of 8 to 70 characters.' : e.status === 404 ? 'That person has already been deleted, or this can’t be changed.' : e.message;
function person(u) {
  const me = u?.id === store.session.id;
  const d = dialog(`<form><h2>${u ? 'Edit user' : 'Add a user'}</h2><div class="stack"><label>Username, shown on their comments<input id="puser" maxlength="40" value="${esc(u?.username || '')}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
    <label>Can<select id="prole" ${me ? 'disabled' : ''}><option value="viewer">Read, play and comment (band member)</option><option value="admin" ${u?.role === 'admin' ? 'selected' : ''}>Change everything (admin)</option></select></label>
    ${me ? '<p class="hint">To change your own password, use Settings.</p>' : `<label>${u ? 'New password, if they forgot theirs' : 'First password'}<input id="ppass" maxlength="70" value="${u ? '' : madeUp()}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"></label>`}</div>
    <div class="pick"><button class="main">${u ? 'Save' : 'Add'}</button><button type="button" data-close>Cancel</button>${u && !me ? '<button type="button" data-delete>Delete user</button>' : ''}</div></form>`, async (b, d) => {
    if (b.dataset.delete === undefined) return;
    sure(b, 'Really delete?', async () => { b.disabled = true; try { await store.remove('users', u.id); d.close(); toast(`${u.username} was deleted`); showPeople(); } catch (e) { b.disabled = false; toast(whyNot(e), d); } });
  });
  const user = $('#puser', d); user.focus();
  $('form', d).onsubmit = async e => {
    e.preventDefault(); const b = $('.main', d), pass = $('#ppass', d)?.value.trim() || '', data = { username: user.value.trim().toLowerCase() };
    if (!data.username) { toast('Give a username.', d); return user.focus(); }
    if (!u && !pass || pass && pass.length < 8) { toast('Use a password of at least 8 characters.', d); return $('#ppass', d).focus(); }
    if (!me) data.role = $('#prole', d).value; if (pass) data.password = data.passwordConfirm = pass;
    b.disabled = true;
    try {
      await store.save('users', u?.id, data); if (me) Object.assign(store.session, { username: data.username }), store.keep?.(store.session);
      d.close(); showPeople();
      if (pass) dialog(`<h2>${u ? 'New password set' : `${esc(data.username)} can sign in`}</h2><p>Pass this on. The password is not shown again.</p><dl class="pass">${store.preview ? '' : `<dt>Address</dt><dd>${esc(location.origin)}</dd>`}<dt>Username</dt><dd>${esc(data.username)}</dd><dt>Password</dt><dd>${esc(pass)}</dd></dl><div class="pick"><button class="main" data-close>Done</button></div>`);
      else toast('Saved');
    } catch (x) { b.disabled = false; if (x.status === 401) { d.close(); failed(x); } else toast(whyNot(x), d); }
  };
}
function changePassword() {
  const d = dialog(`<form><h2>Change your password</h2><div class="stack"><input type="hidden" autocomplete="username" value="${esc(store.session.username)}"><label>Password now<input id="oldpass" type="password" autocomplete="current-password"></label><label>New password, at least 8 characters<input id="newpass" type="password" maxlength="70" autocomplete="new-password"></label><label>New password again<input id="newpass2" type="password" maxlength="70" autocomplete="new-password"></label></div><p class="hint">Your other devices will ask you to sign in again.</p><div class="pick"><button class="main">Change</button><button type="button" data-close>Cancel</button></div></form>`);
  $('form', d).onsubmit = async e => {
    e.preventDefault(); const v = id => $('#' + id, d).value, now = v('newpass'), b = $('.main', d), { id, username } = store.session;
    if (now.length < 8) return toast('Use at least 8 characters.', d); if (now !== v('newpass2')) return toast('The two new passwords are not the same.', d);
    b.disabled = true;
    try { await store.login(username, v('oldpass')); } catch (x) { b.disabled = false; return toast(x.status === 400 ? 'The password you have now is not right.' : x.message, d); }
    try { await store.save('users', id, { oldPassword: v('oldpass'), password: now, passwordConfirm: now }); await store.login(username, now); d.close(); toast('Password changed'); }
    catch (x) { b.disabled = false; toast(whyNot(x), d); }
  };
}
function showNotes() {
  const s = current().song, notes = (s.notes || '').split('\n').filter(Boolean);
  dialog(`<h2>Please check this song</h2>${s.page ? `<p class="hint">Compare it with page ${esc(s.page)} of the song book.</p>` : ''}${notes.length ? `<ul>${notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p>Nothing looked doubtful.</p>'}<div class="pick"><button class="main" data-ok>Mark as checked</button><button data-close>Not yet</button></div>`, async (b, d) => {
    if (b.dataset.ok === undefined) return; b.disabled = true;
    try { await keep(s.id, { checked: true }); d.close(); $('.mark')?.remove(); toast('Marked as checked'); } catch (e) { d.close(); failed(e); }
  });
}

function showEdit(s) {
  const isNew = !s.id;
  document.title = isNew ? 'New song' : 'Edit ' + s.title; dirty = false;
  frame(`<nav class="bar"><button data-do="cancel">Cancel</button><span class="gap"></span>${isNew ? '' : '<button data-do="dropsong">Delete song</button>'}<button class="main" data-do="save">Save</button></nav>
    <form class="edit"><div class="fields"><label class="wide">Title<input id="title" value="${esc(s.title)}"></label><label class="wide">Artist<input id="artist" value="${esc(s.artist)}"></label>
    <label>Key<input id="key" value="${esc(s.key)}" autocapitalize="characters" maxlength="10"></label><label>Capo<input id="capo" type="number" min="0" max="12" inputmode="numeric" value="${esc(s.capo || '')}"></label>
    <label>Tempo<input id="tempo" type="number" min="0" max="400" inputmode="numeric" value="${esc(s.tempo || '')}"></label></div>
    <p class="hint">Put a chord in square brackets just before its syllable, like [G]Amazing [C]grace. Start a section with ## Verse 1.${!isNew && mine(s) !== s ? ' These are the chords as written, not in the key you chose for yourself.' : ''}</p>
    <div class="pair"><textarea id="body" aria-label="Lyrics and chords" spellcheck="false" autocapitalize="sentences">${esc(s.body)}</textarea><div class="sheet" id="live">${sheet(s.body)}</div></div></form>`, 'songs', 'flat');
  let t; $('.edit').oninput = e => { dirty = true; if (e.target.id === 'body') { clearTimeout(t); t = setTimeout(() => { if ($('#live')) $('#live').innerHTML = sheet($('#body').value); }, 150); } };
  $('.edit').onsubmit = e => e.preventDefault();
  scrollTo(0, 0);
}

// ---- import: read, check, then save: one song with "Import this song", or all that are left with "Finish import" ----
let batch = [], pasted = '';
try { const b = JSON.parse(localStorage.getItem('songbook-import')); if (b) { batch = b.batch; pasted = b.pasted; } } catch {}
const keepBatch = () => { try { batch.length || pasted ? localStorage.setItem('songbook-import', JSON.stringify({ batch, pasted })) : localStorage.removeItem('songbook-import'); } catch {} };
const twin = b => songs.find(s => SongImport.sameTitle(s.title, b.title));
const twinInBatch = b => batch.find(x => x !== b && !x.skip && SongImport.sameTitle(x.title, b.title));
function addToBatch(list) {
  for (const s of list) {
    const b = { ...s, id: Math.random().toString(36).slice(2, 10), skip: false, seen: false, as: 'new' }, old = twin(b);
    if (old) { b.as = 'replace'; b.skip = old.body.trim() === b.body.trim(); }
    batch.push(b);
  }
  keepBatch();
}
const spotsOf = b => SongImport.look(b).flatMap(n => n.spots).sort((x, y) => x.at - y.at);
function showImport() {
  document.title = 'Import songs';
  frame(`<nav class="bar"><button data-do="back">Songs</button><span class="gap"></span>${batch.length ? '<button data-do="dropall">Start over</button><button class="main" data-do="finish"></button>' : ''}</nav>
    <article class="song import"><header><h1>${batch.length ? 'Check the songs' : 'Import songs'}</h1><p>${batch.length ? 'Open a song to check it, then import it. Or import all of them at once with Finish import.' : 'Paste songs or choose files. You check them before anything is saved.'}</p></header>
    ${batch.length ? '<div id="batch"></div>' : `<label>Paste one or more songs<textarea id="paste" spellcheck="false" autocapitalize="off" placeholder="# Song title&#10;&#10;G            C&#10;Words with the chords above them">${esc(pasted)}</textarea></label>
    <p class="hint">Chords can sit on the line above the words, or inline like [G]this. For several songs at once, put # and a space before each title.</p>
    <div class="pick"><button class="main" data-do="read">Check these songs</button><label class="file"><input type="file" id="files" multiple accept=".txt,.md,.markdown,text/plain,text/markdown">Choose text or Markdown files</label></div>`}</article>`, 'songs', 'flat');
  if (batch.length) { $('#batch').innerHTML = batch.map(item).join(''); batchCount(); }
  else {
    $('#paste').oninput = e => { pasted = e.target.value; keepBatch(); };
    $('#files').onchange = async e => {
      const bad = [];
      for (const f of [...e.target.files]) {
        if (f.size > 2e6) { bad.push(f.name + ' is too large'); continue; }
        const text = await f.text();
        const found = /\0|\ufffd/.test(text.slice(0, 5000)) ? [] : SongImport.readSongs(text, f.name);
        found.length ? addToBatch(found) : bad.push(f.name + ' could not be read as text');
      }
      showImport(); if (bad.length) toast(bad.join('. ') + '.');
    };
  }
  scrollTo(0, 0);
}
function status(b) {
  const n = SongImport.look(b).reduce((sum, x) => sum + (x.spots.length || 1), 0);
  return b.skip ? 'Skipped' : !b.title.trim() ? 'Needs a title' : twin(b) ? 'Already in songbook' : twinInBatch(b) ? 'Listed twice' : n ? `${n} to check` : 'Looks good';
}
const item = b => `<details data-id="${b.id}"${b.open ? ' open' : ''}><summary><b>${esc(b.title || 'Untitled song')}</b><span class="${status(b) === 'Looks good' ? 'key' : 'tag'}">${status(b)}</span></summary><div class="inside">${b.open ? inside(b) : ''}</div></details>`;
function inside(b) {
  const f = (k, name, extra = '') => `<label${extra.includes('wide') ? ' class="wide"' : ''}>${name}<input id="${k}-${b.id}" data-k="${k}" value="${esc(b[k] || '')}" ${extra.replace('wide', '')}></label>`;
  return `<div class="doubts">${doubtBox(b)}</div><div class="fields">${f('title', 'Title', 'wide')}${f('artist', 'Artist', 'wide')}${f('key', 'Key', 'maxlength="10"')}${f('capo', 'Capo', 'type="number" min="0" max="12"')}${f('tempo', 'Tempo', 'type="number" min="0" max="400"')}</div>
    <div class="pair"><textarea id="body-${b.id}" data-k="body" aria-label="Lyrics and chords" spellcheck="false">${esc(b.body)}</textarea><div class="sheet">${sheet(b.body, spotsOf(b))}</div></div>`;
}
function doubtBox(b) {
  const n = SongImport.look(b), old = twin(b), pick = (v, t) => `<button data-as="${v}" aria-pressed="${v === (b.skip ? 'skip' : b.as)}">${t}</button>`;
  const spots = l => l.length ? `<div class="spots">${l.slice(0, 12).map(s => `<button data-at="${s.at}">${esc(s.name)}</button>`).join('')}${l.length > 12 ? `<span>and ${l.length - 12} more, highlighted below</span>` : ''}</div>` : '';
  return `${n.length ? `<ul>${n.map(x => `<li>${esc(x.lead)}${spots(x.spots)}</li>`).join('')}</ul>` : ''}${old ? `<p>${old.body.trim() === b.body.trim() ? 'The same words and chords are already in the songbook.' : 'A song with this title is already in the songbook, with different words or chords.'}</p>` : twinInBatch(b) ? '<p>Another song in this import has the same title.</p>' : ''}
    ${old ? `<div class="pick which">${pick('replace', '<i class="tick"></i>Replace the old one')}${pick('new', '<i class="tick"></i>Keep both')}</div>` : ''}
    <div class="pick"><button class="main" data-do="importone">Import this song</button>${pick('skip', 'Skip')}</div>`;
}
function batchCount() { const b = $('[data-do=finish]'), n = batch.filter(x => !x.skip).length; if (b) { b.textContent = n ? `Finish import (${n})` : 'Finish without importing'; } }
function refresh(b, box) {
  const tag = $('summary span', box); tag.textContent = status(b); tag.className = status(b) === 'Looks good' ? 'key' : 'tag';
  $('summary b', box).textContent = b.title || 'Untitled song'; batchCount();
  const d = $('.doubts', box), now = document.createElement('div'); if (!d) return;
  now.innerHTML = doubtBox(b); if (d.innerHTML !== now.innerHTML) d.replaceChildren(...now.childNodes); // left alone if nothing changed, so a button is never replaced under a finger
}
const boxOf = el => { const box = el.closest('details[data-id]'); return box && [batch.find(b => b.id === box.dataset.id), box]; };
app.addEventListener('toggle', e => {
  const [b, box] = boxOf(e.target) || []; if (!b || b.open === box.open) return;
  b.open = box.open; if (b.open) { b.seen = true; $('.inside', box).innerHTML = inside(b); } keepBatch();
}, true);
let typing;
app.addEventListener('input', e => {
  const k = e.target.dataset.k, [b, box] = (k && boxOf(e.target)) || []; if (!b) return;
  b[k] = k === 'capo' || k === 'tempo' ? +e.target.value || 0 : e.target.value;
  if (k === 'title') b.notes = b.notes.filter(n => !/title/i.test(n));
  clearTimeout(typing); typing = setTimeout(() => {
    keepBatch(); if (k === 'body' && $('.sheet', box)) $('.sheet', box).innerHTML = sheet(b.body, spotsOf(b));
    for (const d of document.querySelectorAll('details[data-id]')) refresh(...boxOf(d));
  }, 200);
});
app.addEventListener('click', e => {
  const btn = e.target.closest('button[data-as]'); if (!btn) return;
  if (importing) return;
  const [b] = boxOf(btn), skip = btn.dataset.as === 'skip'; b.skip = skip && !b.skip; if (!skip) b.as = btn.dataset.as;
  for (const d of document.querySelectorAll('details[data-id]')) refresh(...boxOf(d));
  keepBatch();
});
// Tapping a spot, in the notes or on the sheet, selects it in the text box and brings it into view
app.addEventListener('click', e => {
  const el = e.target.closest('[data-at]'), [b, box] = (el && boxOf(el)) || []; if (!b) return;
  const s = spotsOf(b).find(x => x.at === +el.dataset.at), area = $('textarea', box), mark = $(`.sheet [data-at="${el.dataset.at}"]`, box); if (!s) return;
  const copy = area.cloneNode(); copy.value = b.body.slice(0, s.end);      // how far down the text box is it?
  copy.style.cssText = `position:absolute;visibility:hidden;min-height:0;height:0;width:${area.offsetWidth}px`; area.after(copy); const down = copy.scrollHeight; copy.remove();
  area.focus({ preventScroll: true }); area.setSelectionRange(s.at, s.end); area.scrollTop = down - area.clientHeight / 2;
  for (const x of box.querySelectorAll('.spot.on')) x.classList.remove('on');
  mark?.classList.add('on');
  const beside = $('.sheet', box).getBoundingClientRect().left > area.getBoundingClientRect().right;
  (beside && mark || area).scrollIntoView({ block: 'center' });
});
let importing = false;
const needsTitle = b => { const d = $(`details[data-id="${b.id}"]`); d.open = true; d.scrollIntoView({ block: 'center' }); toast('This song needs a title first.'); };
// Saves one song of the import and takes it off the list, so a retry never saves it twice. Says if it still needs checking.
async function keepImported(b) {
  const old = b.as === 'replace' && twin(b), notes = SongImport.look(b).map(n => n.text), checked = b.seen || !notes.length;
  const s = await keep(old ? old.id : null, { title: b.title.trim(), artist: b.artist.trim(), key: b.key.trim(), capo: b.capo || 0, tempo: b.tempo || 0, body: b.body.trim(), notes: notes.join('\n').slice(0, 5000), checked, page: 0 });
  batch = batch.filter(x => x !== b); if (!batch.length) pasted = ''; keepBatch();
  const text = (b.memo || '').trim().slice(0, 5000);    // "notes:" in the file becomes a comment
  if (text && !commentsOn(s).some(c => c.text === text)) comments.push(await store.save('comments', null, { song: s.id, text }));
  return checked;
}
async function importOne(btn) {
  const [b, box] = boxOf(btn); if (importing) return;
  if (!b.title.trim()) { needsTitle(b); $('[data-k=title]', box).focus({ preventScroll: true }); return; }
  importing = true; btn.disabled = true; btn.textContent = 'Saving'; $('[data-do=finish]').disabled = true;
  let error;
  try { songs = await store.list('songs'); await keepImported(b); } catch (e) { error = e; }
  importing = false;
  if (error?.status === 401) return failed(error);
  const saved = !batch.includes(b);
  if (location.hash === '#import') {
    if (!batch.length) go('#songs');
    else if (!saved) refresh(b, box);
    else { const next = box.nextElementSibling || box.previousElementSibling; box.remove(); for (const d of document.querySelectorAll('details[data-id]')) refresh(...boxOf(d)); $('summary', next).focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' }); }
    if ($('[data-do=finish]')) $('[data-do=finish]').disabled = false;
  }
  if (error) failed(error); else toast(`${b.title.trim()} imported`);
}
async function finish(btn) {
  if (importing) return;
  const todo = batch.filter(b => !b.skip), blank = todo.find(b => !b.title.trim());
  if (blank) { needsTitle(blank); return; }
  importing = true; btn.disabled = true; let done = 0, unseen = 0;
  try {
    if (todo.length) songs = await store.list('songs');       // look again for songs another device added
    for (const b of todo) {
      btn.textContent = `Saving ${done + 1} of ${todo.length}`;
      const checked = await keepImported(b); done++; if (!checked) unseen++;
    }
    batch = []; pasted = ''; keepBatch();
    toast(`${done} song${done === 1 ? '' : 's'} imported${unseen ? `. ${unseen} not opened, so marked "Check"` : ''}`); go('#songs');
  } catch (e) { btn.disabled = false; if (e.status !== 401) showImport(); failed(e); done = todo.filter(b => !batch.includes(b)).length; if (done) toast(`${done} saved. The rest are still here: ${e.message}`); }
  finally { importing = false; }
}

// The address says which screen is open, so Back works: #songs, #song-<id>, #edit-<id>, #new, #import, #people
// #list-<id> is a setlist, #arrange-<id> edits it and #play-<setlist>-<song> is a song opened from it.
// With no address the library page opens.
const current = () => {
  const l = /^#(list|play|arrange)-(\w+)(?:-(\w+))?$/.exec(location.hash), list = l && lists.find(p => p.id === l[2]);
  if (l) return { view: list ? l[1] : 'list-gone', list, song: list && l[3] && list.songs.includes(l[3]) ? songs.find(s => s.id === l[3]) : undefined };
  const m = /^#(song|edit)-([\w]+)$/.exec(location.hash); return m ? { view: m[1], song: songs.find(s => s.id === m[2]) } : { view: { '#new': 'new', '#import': 'import', '#songs': 'songs', '#artists': 'artists', '#people': 'people' }[location.hash] || 'home' }; };
let shown = '';
function route() {
  const c = current();
  if (dirty && location.hash !== shown) {
    // leaving an edit with unsaved words: stay, and ask in the page
    const to = location.hash; history.replaceState(null, '', shown || '#'); leaving(to); return;
  }
  document.querySelectorAll('dialog').forEach(d => d.close());
  if (shown === '#songs') listScroll = $('#rows') ? scrollY : listScroll;
  if (picked && c.view !== 'songs') picked = null;
  shown = location.hash; if (find && (c.view === 'artists' || c.view === 'home' || c.view === 'people' || c.list)) find = '';
  if (c.view === 'new' && store.admin) showEdit({ title: '', artist: '', key: '', body: '## Verse 1\n' });
  else if (c.view === 'import' && store.admin) showImport();
  else if (c.view === 'edit' && c.song && store.admin) showEdit(c.song);
  else if (c.list) c.song ? showSong(c.song, c.list) : c.view === 'arrange' && store.admin ? showArrange(c.list) : showSet(c.list);
  else if (c.song) showSong(c.song);
  else if (c.view === 'artists') showArtists();
  else if (c.view === 'people' && store.admin) showPeople();
  else if (c.view === 'songs') showList();
  else showHome();
  colours(); drawer(false);
}
function leaving(to) {
  if ($('#leave')) return;
  $('.bar').insertAdjacentHTML('afterend', '<div class="preview" id="leave" role="alert">You have unsaved changes. <button data-do="stay">Keep editing</button> <button data-do="discard">Discard them</button></div>');
  $('#leave').to = to; scrollTo(0, 0);
}
const go = hash => { if (location.hash === hash || (!location.hash && hash === '#')) route(); else location.hash = hash; };
addEventListener('hashchange', route);
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

async function keep(id, data) {
  const s = await store.save('songs', id, data), i = songs.findIndex(x => x.id === s.id);
  if (i < 0) songs.push(s); else songs[i] = s;
  return s;
}
const signedOut = () => { store.logout(); dirty = false; comments = []; showLogin('Please sign in again.'); };
const failed = e => { if (e.status === 401) signedOut(); else toast(e.status === 403 || e.status === 404 ? 'This login can’t change songs.' : e.message); };

// Editing a song opened from a setlist goes back to that setlist
let backTo = ''; const after = id => backTo.endsWith('-' + id) ? backTo : '#song-' + id;
const sure = (b, text, run) => { if (b.dataset.sure) return run(); const old = b.textContent; b.dataset.sure = 1; b.textContent = text; setTimeout(() => { delete b.dataset.sure; b.textContent = old; }, 4000); };
const actions = {
  exportsong() { const s = current().song; exportBox([s], s.title, false); },
  exportlist() { const p = current().list; exportBox(inList(p), p.name, true); },
  exportany() {
    const all = [...songs].sort((a, b) => a.title.localeCompare(b.title)), full = lists.filter(p => inList(p).length).sort((a, b) => a.name.localeCompare(b.name));
    if (!full.length) return exportBox(all, appName, true);
    dialog(`<h2>What would you like to export?</h2><div class="choose">${full.map(p => `<button data-id="${esc(p.id)}"><span><b>${esc(p.name)}</b><small>${many(inList(p).length)}</small></span></button>`).join('')}<button data-id=""><span><b>The whole songbook</b><small>${many(all.length)}</small></span></button></div><p class="hint">To export one song, open it first.</p><div class="pick"><button data-close>Cancel</button></div>`, (b, d) => {
      if (b.dataset.id === undefined) return; d.close(); const p = lists.find(x => x.id === b.dataset.id); p ? exportBox(inList(p), p.name, true) : exportBox(all, appName, true);
    });
  },
  newlist: () => askName('Create a setlist', null, p => { addFind = ''; go('#arrange-' + p.id); }),
  arrange() { addFind = ''; go('#arrange-' + current().list.id); }, allsongs() { toCheck = false; go('#songs'); }, artists: () => go('#artists'), home: () => go('#'), tocheck() { toCheck = true; find = ''; go('#songs'); }, comments: showComments, people: () => go('#people'), addperson: () => person(), changepassword: changePassword, settings, menu() { drawer(!$('.home').classList.contains('open')); },
 
  rename: () => askName('Rename setlist', current().list, () => route()),
  droplist: b => sure(b, 'Delete setlist?', async () => { const p = current().list; try { await store.remove('playlists', p.id); lists = lists.filter(x => x.id !== p.id); toast('Setlist deleted. Its songs are still in the songbook.'); go('#'); } catch (e) { failed(e); } }),
  dropsong: b => sure(b, 'Delete for good?', async () => { const s = current().song; try { await store.remove('songs', s.id); songs = songs.filter(x => x.id !== s.id); for (const p of lists) p.songs = p.songs.filter(id => id !== s.id); dirty = false; toast('Song deleted'); go('#songs'); } catch (e) { failed(e); } }),
  pick() { picked = { ids: new Set() }; toCheck = false; listScroll = scrollY; showList(); },
  unpick() { picked = null; showList(); },
  tag() { chooseSetlist(songs.filter(s => picked.ids.has(s.id)).sort((x, y) => x.title.localeCompare(y.title)).map(s => s.id)); },
  tagsong: () => tagSong(current().song), tolist: () => go('#list-' + current().list.id),
  play() { const p = current().list; go(`#play-${p.id}-${inList(p)[0].id}`); },
  import: () => go('#import'), finish, importone: importOne,
  read() { const found = SongImport.readSongs(pasted); if (!found.length) { toast('Paste a song first.'); $('#paste').focus(); return; } addToBatch(found); if (batch.length === 1) Object.assign(batch[0], { open: true, seen: true }); showImport(); },
  dropall(b) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Discard these songs?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Start over'; }, 4000); return; } batch = []; keepBatch(); showImport(); },
  back: () => go('#songs'), new: () => go('#new'), edit() { const c = current(); backTo = c.list ? location.hash : ''; go('#edit-' + c.song.id); },
  check() { toCheck = !toCheck; showList(); },
  out() { store.logout(); songs = []; lists = []; comments = []; picked = null; history.replaceState(null, '', location.pathname); shown = ''; showLogin(); },
  options, key: keyBox, notes: showNotes, forward: () => turn(1), backward: () => turn(-1),
  cancel() { const c = current(); go(c.song ? after(c.song.id) : '#songs'); },
  stay: () => $('#leave').remove(),
  discard() { const to = $('#leave').to; dirty = false; go(to || '#'); },
  async save(b) {
    const v = id => $('#' + id).value.trim(), title = v('title');
    if (!title) { toast('Give the song a title first.'); $('#title').focus(); return; }
    const c = current(); b.disabled = true;
    try {
      if (c.song) { // has another iPad saved this song since it was opened here?
        const live = await store.get('songs', c.song.id);
        if (live.updated !== c.song.updated && !b.dataset.sure) { b.dataset.sure = 1; b.disabled = false; b.textContent = 'Save anyway'; toast('This song was changed on another device. Saving replaces that version.'); return; }
      }
      const s = await keep(c.song?.id, { title, artist: v('artist'), key: v('key'), capo: +v('capo') || 0, tempo: +v('tempo') || 0, body: $('#body').value.trim(), ...(c.song ? {} : { checked: true }) });
      dirty = false; toast('Saved'); go(after(s.id));
    } catch (e) { b.disabled = false; failed(e); }
  },
};
app.addEventListener('click', e => {
  if (e.target.closest('[data-shut]')) return drawer(false);
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.open) go('#song-' + d.open);
  else if (d.person) person(people.find(u => u.id === d.person));
  else if (d.list) go('#list-' + d.list);
  else if (d.play) go(`#play-${current().list.id}-${d.play}`);
  else if (d.pick) { picked.ids.has(d.pick) ? picked.ids.delete(d.pick) : picked.ids.add(d.pick); b.setAttribute('aria-checked', picked.ids.has(d.pick)); countPicked(); }
  else if (d.take) { const p = current().list; b.disabled = true; keepList(p.id, { 'songs-': [d.take] }).then(() => { again(); toast('Removed from this setlist'); }, x => { b.disabled = false; failed(x); }); }
  else if (d.add) { const p = current().list; b.disabled = true; keepList(p.id, { 'songs+': [d.add] }).then(again, x => { b.disabled = false; failed(x); }); }
  else if (actions[b.dataset.do]) { if (b.type === 'submit') e.preventDefault(); actions[b.dataset.do](b); }
});
addEventListener('keydown', e => {
  if ($('dialog') || e.target.matches?.('input,textarea')) return;
  if (e.key === 'Escape') drawer(false);
  const c = current();
  if (!c.song || c.view === 'edit') return;
  if (e.key === 'Escape') go(c.list ? '#list-' + c.list.id : '#songs');
  // Page-turning pedals send these keys
  const by = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (by) { e.preventDefault(); turn(by); }
});

const fetchAll = () => Promise.all(['songs', 'playlists', 'comments'].map(t => store.list(t)));
async function load() { [songs, lists, comments] = await fetchAll(); route(); }
// Coming back to the app fetches anything changed elsewhere, without disturbing an edit
document.addEventListener('visibilitychange', async () => {
  const busy = () => dirty || picked || saving || $('dialog') || $('.held') || /^#(edit|new|import)/.test(location.hash);
  if (document.hidden || busy() || store.preview || !store.session) return;
  try {
    const role = store.session.role;
    if (!await store.resume()) return signedOut();          // the login was deleted, or has a new password
    const fresh = await fetchAll();
    if (busy() || (role === store.session.role && JSON.stringify(fresh) === JSON.stringify([songs, lists, comments]))) return;
    [songs, lists, comments] = fresh; const y = scrollY; route(); scrollTo(0, y);
  } catch {}
});
async function start() {
  try { if (await store.resume()) await load(); else showLogin(); }
  catch (e) { app.innerHTML = `<p class="wait">${esc(e.message)}<br><br><button id="again">Try again</button></p>`; $('#again').onclick = start; }
}
start();
}
