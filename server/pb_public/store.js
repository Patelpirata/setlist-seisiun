// Where songs come from. The real one talks to PocketBase; the preview one holds a copy in the page.
'use strict';
const serverStore = {
  preview: false,
  session: (() => { try { return JSON.parse(localStorage.getItem('songbook-session')); } catch { return null; } })(),
  keep(s) { this.session = s; try { s ? localStorage.setItem('songbook-session', JSON.stringify(s)) : localStorage.removeItem('songbook-session'); } catch {} },
  async call(path, method = 'GET', body) {
    let res;
    try {
      res = await fetch('/api/collections/' + path, { method, body: body && JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', ...(this.session ? { Authorization: this.session.token } : {}) } });
    } catch { throw Object.assign(new Error('The songbook can’t be reached. Check the internet connection and try again.'), { offline: true }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(res.status === 429 ? 'Too many tries. Wait a minute, then try again.' : data.message || 'Something went wrong.'), { status: res.status, fields: data.data || {} });
    return data;
  },
  take(r) { const { id, username, role } = r.record; this.keep({ token: r.token, role, id, username }); },
  async login(username, password) {
    const r = await this.call('users/auth-with-password', 'POST', { identity: username.trim().toLowerCase(), password });
    this.take(r);
  },
  // Renews the sign-in, and finds out if it has ended or the role has changed
  async resume() {
    if (!this.session) return false;
    try { const r = await this.call('users/auth-refresh', 'POST'); this.take(r); return true; }
    catch (e) { if (e.offline || e.status >= 500 || e.status === 429) throw e; this.keep(null); return false; }
  },
  logout() { this.keep(null); },
  get admin() { return this.session?.role === 'admin'; },
  // table is "songs", "playlists", "comments" or "users"
  async list(table) {
    const all = [];
    for (let page = 1; ; page++) {
      const r = await this.call(`${table}/records?perPage=500&page=${page}&skipTotal=1`);
      all.push(...r.items);
      if (r.items.length < 500) return all;
    }
  },
  get(table, id) { return this.call(`${table}/records/${id}`); },
  // "songs+" and "songs-" in data add to or take from a playlist without touching the rest of it
  save(table, id, data) { return this.call(`${table}/records${id ? '/' + id : ''}`, id ? 'PATCH' : 'POST', data); },
  remove(table, id) { return this.call(`${table}/records/${id}`, 'DELETE'); },
};
const previewStore = songs => ({
  preview: true, admin: true, session: { id: 'u0', username: 'admin', role: 'admin' }, comments: [],
  users: [{ id: 'u0', username: 'admin', role: 'admin' }, { id: 'u1', username: 'fiddle', role: 'viewer' }, { id: 'u2', username: 'bodhran', role: 'viewer' }],
  resume: async () => true, logout() {}, next: songs.length,
  songs: songs.map((s, i) => ({ id: 's' + i, ...s })), playlists: [],
  examples(o) { this.playlists = Object.entries(o).map(([name, t], i) => ({ id: 'p' + i, name, songs: t.map(t => this.songs.find(s => s.title === t)?.id).filter(Boolean) }));
    const song = this.playlists[0]?.songs[0], c = (id, u, h, text) => ({ id, song, user: u.id, author: u.username, text, edited: '', created: new Date(Date.now() - h * 36e5).toISOString() });
    if (song) this.comments = [c('c1', this.users[1], 26, 'Example comment: who starts this one?'), c('c2', this.users[0], 3, 'Example comment: I will, with four bars alone. Everyone in after that.')];
    return this; },
  async list(table) { return structuredClone(this[table]); },
  async get(table, id) { return structuredClone(this[table].find(r => r.id === id)); },
  async save(table, id, data) {
    let r = this[table].find(x => x.id === id);
    if (!r) this[table].push(r = { id: 's' + this.next++, ...(table === 'playlists' ? { songs: [] } : {}), ...(table === 'comments' ? { user: this.session.id, author: this.session.username, edited: '', created: new Date().toISOString() } : {}) });
    else if (table === 'comments') r.edited = new Date().toISOString();
    for (const [k, v] of Object.entries(data)) {
      if (k === 'songs+') r.songs = [...new Set([...r.songs, ...v])];
      else if (k === 'songs-') r.songs = r.songs.filter(x => !v.includes(x));
      else r[k] = v;
    }
    return structuredClone(r);
  },
  async remove(table, id) {
    this[table] = this[table].filter(r => r.id !== id);
    if (table === 'songs') this.comments = this.comments.filter(c => c.song !== id);
    if (table === 'songs') for (const p of this.playlists) p.songs = p.songs.filter(x => x !== id);
  },
});
const store = window.PREVIEW_SONGS ? previewStore(window.PREVIEW_SONGS).examples(window.PREVIEW_LISTS || {}) : serverStore;
