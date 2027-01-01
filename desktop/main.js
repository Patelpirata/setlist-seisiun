// A window onto somebody's own songbook server. It keeps the server's address and nothing else:
// the songs, the logins and the page itself all come from that server, as they do in a browser.
'use strict';
const { app, BrowserWindow, Menu, ipcMain, net, screen, session, shell } = require('electron');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { candidates } = require('./address.js');

const NAME = 'Setlist Seisiún', PORT = 8091;
if (process.env.SEISIUN_DATA) app.setPath('userData', process.env.SEISIUN_DATA);   // the tests use a folder of their own
const file = () => path.join(app.getPath('userData'), 'settings.json');
let win, settings = {};
const load = () => { try { settings = JSON.parse(fs.readFileSync(file(), 'utf8')) || {}; } catch { settings = {}; } };
const save = now => { Object.assign(settings, now); try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(settings, null, 2)); } catch (e) { console.error(e.message); } };

const origin = url => { try { return new URL(url).origin; } catch { return ''; } };
const ours = url => decodeURI(url.split(/[?#]/)[0]).normalize() === decodeURI(pathToFileURL(path.join(__dirname, 'setup.html')).href).normalize();
const setup = problem => win.loadFile('setup.html', { query: { address: settings.server || '', ...(problem ? { problem } : {}) } });
const open = () => settings.server ? win.loadURL(settings.server + '/').catch(() => {}) : setup();   // did-fail-load deals with a failure

// Is there a songbook at this address? Its manifest says so. Gives the address a redirect led to, if there was one.
const isSongbook = address => new Promise((found, fail) => {
  let at = address, text = '';
  const ask = net.request({ url: address + '/manifest.json', redirect: 'manual', cache: 'no-store' }), timer = setTimeout(() => { ask.abort(); fail(new Error('No answer')); }, 6000);
  const end = (f, x) => { clearTimeout(timer); f(x); };
  ask.on('redirect', (_status, _method, url) => { at = origin(url); ask.followRedirect(); });
  ask.on('error', e => end(fail, e));
  ask.on('response', res => {
    res.on('data', d => { if (text.length < 1e5) text += d; }); res.on('error', e => end(fail, e));
    res.on('end', () => { let name; try { name = JSON.parse(text).name; } catch {} end(found, res.statusCode === 200 && name === NAME && at); });
  });
  ask.end();
});
ipcMain.handle('connect', async (event, typed) => {
  if (!event.senderFrame || !ours(event.senderFrame.url)) return 'Not allowed.';
  const tries = candidates(typed, PORT); if (!tries.length) return 'That doesn’t look like an address.';
  let answered = false;
  for (const address of tries) {
    try { const found = await isSongbook(address); if (found) { save({ server: found }); open(); return ''; } answered = true; } catch {}
  }
  return answered ? 'Something answers at that address, but it isn’t Setlist Seisiún 1.4 or newer. Check the port number.' : 'Nothing answers at that address. Check it, and that this computer is on the same network as the server.';
});

function menu() {
  const mac = process.platform === 'darwin';
  const change = { label: 'Change Server…', click: () => win && setup() };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: NAME, submenu: [{ role: 'about' }, { type: 'separator' }, change, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }]
      : [{ label: 'File', submenu: [change, { type: 'separator' }, { role: 'quit' }] }]),
    { role: 'editMenu' },
    { label: 'View', submenu: [{ label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => win && (origin(win.webContents.getURL()) === settings.server ? win.reload() : open()) }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ]));
}
function create() {
  const b = settings.bounds, seen = b && screen.getAllDisplays().some(({ workArea: w }) => b.x < w.x + w.width - 80 && b.x + b.width > w.x + 80 && b.y >= w.y - 10 && b.y < w.y + w.height - 80);
  win = new BrowserWindow({ width: 1180, height: 820, ...(seen ? b : {}), minWidth: 360, minHeight: 420, title: NAME, backgroundColor: '#c9e8fa',
    ...(process.platform === 'linux' ? { icon: path.join(__dirname, 'icon.png') } : {}),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } });
  if (settings.maximized) win.maximize();
  win.on('close', () => save({ bounds: win.getNormalBounds(), maximized: win.isMaximized() }));
  win.on('closed', () => { win = null; });
  const page = win.webContents;
  page.on('did-fail-load', (_e, code, _text, url, main) => { if (main && code !== -3 && !url.startsWith('file:')) setup('down'); });   // -3: another page was asked for first
  open();
}
// The window shows the songbook and nothing else. Other links open in the person's own browser.
app.on('web-contents-created', (_e, page) => {
  const outside = url => { if (/^https?:/.test(url)) shell.openExternal(url); };
  const stay = e => { if (!ours(e.url) && origin(e.url) !== settings.server) { e.preventDefault(); if (e.isMainFrame) outside(e.url); } };
  page.on('will-navigate', stay); page.on('will-redirect', stay);
  page.on('will-attach-webview', e => e.preventDefault());
  page.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    load(); menu();
    const fine = ['fullscreen', 'screen-wake-lock', 'clipboard-sanitized-write'];
    session.defaultSession.setPermissionRequestHandler((_p, what, done) => done(fine.includes(what)));
    session.defaultSession.setPermissionCheckHandler((_p, what) => fine.includes(what));
    session.defaultSession.setSpellCheckerLanguages([]); session.defaultSession.setSpellCheckerEnabled(false);   // or it fetches a dictionary from Google
    create(); app.on('activate', () => { if (!win) create(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
