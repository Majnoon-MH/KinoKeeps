const { app, BrowserWindow, shell, ipcMain } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const HOST = 'localhost';
const PORT = 41783; // fixed origin keeps IndexedDB data persistent between launches
const ROOT = app.getAppPath();
const archiveDir = () => path.join(app.getPath('documents'), 'KinoKeeps Archive');
const legacyArchiveDir = () => path.join(app.getPath('documents'), 'Frame Archive');
const snapshotFile = () => path.join(archiveDir(), 'snapshot.json.gz');
const eventsFile = () => path.join(archiveDir(), 'changes.ndjson');

async function ensureArchiveDir() {
  const dir = archiveDir();
  await fs.promises.mkdir(dir, { recursive: true });
  // Preserve backups created by older Frame-branded builds.
  for (const name of ['snapshot.json.gz', 'changes.ndjson']) {
    const destination = path.join(dir, name);
    try { await fs.promises.access(destination); continue; } catch {}
    try { await fs.promises.copyFile(path.join(legacyArchiveDir(), name), destination); } catch (error) {
      if (error.code !== 'ENOENT') console.warn(`Could not migrate legacy archive file ${name}:`, error.message);
    }
  }
  return dir;
}

function registerArchiveHandlers() {
  ipcMain.handle('frame:archive:load', async () => {
    const dir = await ensureArchiveDir();
    let snapshot = null;
    try {
      const compressed = await fs.promises.readFile(snapshotFile());
      const text = zlib.gunzipSync(compressed).toString('utf8');
      snapshot = JSON.parse(text);
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Could not read KinoKeeps snapshot:', error.message);
    }
    let events = '';
    try { events = await fs.promises.readFile(eventsFile(), 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') console.warn('Could not read Frame events:', error.message); }
    return { snapshot, events, hasSnapshot: Array.isArray(snapshot) || Array.isArray(snapshot?.items), location: dir };
  });

  ipcMain.handle('frame:archive:snapshot', async (_event, compactJson) => {
    if (typeof compactJson !== 'string' || compactJson.length > 30 * 1024 * 1024) throw new Error('Invalid snapshot payload');
    const dir = await ensureArchiveDir();
    const temporary = `${snapshotFile()}.tmp`;
    const compressed = zlib.gzipSync(Buffer.from(compactJson, 'utf8'), { level: 9 });
    await fs.promises.writeFile(temporary, compressed);
    await fs.promises.rename(temporary, snapshotFile());
    await fs.promises.writeFile(eventsFile(), '', 'utf8');
    return { ok: true, bytes: compressed.length, folder: dir };
  });

  ipcMain.handle('frame:archive:append', async (_event, item) => {
    if (!item || typeof item !== 'object' || !['n', 'p', 'd'].includes(item.o)) throw new Error('Invalid archive event');
    const line = JSON.stringify(item);
    if (line.length > 128 * 1024) throw new Error('Archive event is too large');
    await ensureArchiveDir();
    await fs.promises.appendFile(eventsFile(), `${line}\n`, 'utf8');
    return { ok: true };
  });

  ipcMain.handle('frame:archive:info', async () => ({ location: await ensureArchiveDir(), canOpen: true }));
  ipcMain.handle('frame:archive:open-folder', async () => {
    const dir = await ensureArchiveDir();
    const error = await shell.openPath(dir);
    if (error) throw new Error(error);
    return { ok: true };
  });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};
let server;

function startLocalServer() {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url, `http://${HOST}:${PORT}`).pathname); }
      catch { res.writeHead(400).end('Bad request'); return; }
      if (pathname === '/') pathname = '/index.html';
      const target = path.resolve(ROOT, `.${pathname}`);
      if (!target.startsWith(ROOT + path.sep) && target !== path.join(ROOT, 'index.html')) {
        res.writeHead(403).end('Forbidden'); return;
      }
      fs.readFile(target, (error, data) => {
        if (error) { res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found'); return; }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Service-Worker-Allowed': '/',
          'Cache-Control': 'no-cache'
        });
        res.end(data);
      });
    });
    server.once('error', reject);
    server.listen(PORT, HOST, resolve);
  });
}

async function createWindow() {
  await startLocalServer();
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#10131c',
    title: 'KinoKeeps',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    const firebaseAuthPopup = url.startsWith('https://frame-personal-archive.firebaseapp.com/__/auth/handler')
      || url.startsWith('https://accounts.google.com/');
    if (firebaseAuthPopup) return { action: 'allow' };
    if (url.startsWith('https://') || url.startsWith('http://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.loadURL(`http://${HOST}:${PORT}/`);
}

app.whenReady().then(() => { registerArchiveHandlers(); return createWindow(); }).catch((error) => {
  console.error(error);
  app.quit();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (server) server.close(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
