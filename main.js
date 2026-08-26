const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { initDatabase, getDatabase } = require('./src/database/index');

let mainWindow;
let tray = null;
let isQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    },
    icon: path.join(__dirname, 'src/assets/icon.png'),
    show: false
  });

  if (process.env.NODE_ENV === 'development' || process.argv.includes('--dev')) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (tray && !isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const iconPath = path.join(__dirname, 'src/assets/icon.png');
  const icon = fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }) : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('ASMR Local');
  const contextMenu = Menu.buildFromTemplate([
    { label: '显示主窗口', click: () => { mainWindow.show(); mainWindow.focus(); } },
    { type: 'separator' },
    { label: '退出', click: () => { isQuitting = true; app.quit(); } }
  ]);
  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    mainWindow.show();
    mainWindow.focus();
  });
}

app.whenReady().then(() => {
  initDatabase();
  createWindow();
  createTray();
  setupUiTestHook();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

function setupUiTestHook() {
  if (!process.argv.includes('--ui-test') || !mainWindow) return;
  mainWindow.webContents.once('did-finish-load', async () => {
    try {
      await new Promise(r => setTimeout(r, 2000));
      const result = await mainWindow.webContents.executeJavaScript(`({
        hasApp: !!document.querySelector('#app-root'),
        hasHeader: !!document.querySelector('.app-header'),
        hasSidebar: !!document.querySelector('.sidebar'),
        hasElectronAPI: !!window.electronAPI,
        pageText: (document.body.innerText || '').slice(0, 300)
      })`);
      try {
        const img = await mainWindow.webContents.capturePage();
        require('fs').writeFileSync(path.join(app.getPath('userData'), 'ui-screenshot.png'), img.toPNG());
      } catch (e) { console.error('SCREENSHOT_FAIL ' + e.message); }
      console.log('UI_TEST_RESULT ' + JSON.stringify(result));
      app.exit(result.hasApp && result.hasHeader && result.hasSidebar && result.hasElectronAPI ? 0 : 1);
    } catch (e) {
      console.error('UI_TEST_FAIL ' + e.message);
      app.exit(1);
    }
  });
}
// ==================== IPC Handlers ====================

// Folder scanning
ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: '选择音声文件夹'
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

ipcMain.handle('scan:scanFolder', async (event, folderPath) => {
  const { scanFolder } = require('./src/scanner/folder-scanner');
  return await scanFolder(folderPath);
});

// Database operations
ipcMain.handle('db:getWorks', async (event, options) => {
  const db = getDatabase();
  const { search, sort, order, tags, page, pageSize, favoritesOnly } = options || {};
  let conditions = [];
  let params = [];

  if (search) {
    conditions.push('(title LIKE ? OR circle LIKE ? OR artist LIKE ? OR rj_code LIKE ?)');
    const searchParam = '%' + search + '%';
    params.push(searchParam, searchParam, searchParam, searchParam);
  }

  if (tags && tags.length > 0) {
    conditions.push('(' + tags.map(t => 'tags LIKE ?').join(' OR ') + ')');
    params.push(...tags.map(t => '%' + t + '%'));
  }

  if (favoritesOnly) {
    conditions.push('id IN (SELECT work_id FROM favorites)');
  }

  const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  let orderClause = 'ORDER BY created_at DESC';
  if (sort) { orderClause = 'ORDER BY ' + sort + ' ' + (order || 'DESC'); }
  const limit = pageSize || 20;
  const offset = ((page || 1) - 1) * limit;

  const countResult = db.prepare('SELECT COUNT(*) as total FROM works ' + where).get(...params);
  const works = db.prepare(
    'SELECT *, EXISTS(SELECT 1 FROM favorites f WHERE f.work_id = works.id) as isFavorite FROM works ' + where + ' ' + orderClause + ' LIMIT ? OFFSET ?'
  ).all(...params, limit, offset);

  return { works, total: countResult.total, page: page || 1, pageSize: limit };
});

ipcMain.handle('db:getWork', async (event, id) => {
  const db = getDatabase();
  const work = db.prepare('SELECT * FROM works WHERE id = ?').get(id);
  if (work) {
    work.tracks = db.prepare('SELECT * FROM tracks WHERE work_id = ? ORDER BY track_number').all(id);
    work.tags = JSON.parse(work.tags || '[]');
    work.isFavorite = !!db.prepare('SELECT 1 FROM favorites WHERE work_id = ?').get(id);
  }
  return work;
});

ipcMain.handle('db:getTracks', async (event, workId) => {
  const db = getDatabase();
  return db.prepare('SELECT * FROM tracks WHERE work_id = ? ORDER BY track_number').all(workId);
});

ipcMain.handle('db:updatePlayCount', async (event, workId) => {
  const db = getDatabase();
  db.prepare('UPDATE works SET play_count = play_count + 1 WHERE id = ?').run(workId);
});

ipcMain.handle('db:addPlayHistory', async (event, { trackId, workId, position }) => {
  const db = getDatabase();
  db.prepare('INSERT INTO play_history (track_id, work_id, position) VALUES (?, ?, ?)').run(trackId, workId, position || 0);
});

ipcMain.handle('db:getPlayHistory', async (event) => {
  const db = getDatabase();
  return db.prepare(
    'SELECT ph.*, w.title as work_title, t.title as track_title, w.cover_path ' +
    'FROM play_history ph JOIN works w ON w.id = ph.work_id JOIN tracks t ON t.id = ph.track_id ' +
    'ORDER BY ph.played_at DESC LIMIT 50'
  ).all();
});

ipcMain.handle('db:toggleFavorite', async (event, workId) => {
  const db = getDatabase();
  const existing = db.prepare('SELECT 1 FROM favorites WHERE work_id = ?').get(workId);
  if (existing) {
    db.prepare('DELETE FROM favorites WHERE work_id = ?').run(workId);
    return false;
  } else {
    db.prepare('INSERT INTO favorites (work_id) VALUES (?)').run(workId);
    return true;
  }
});

ipcMain.handle('db:getFavorites', async (event) => {
  const db = getDatabase();
  return db.prepare('SELECT w.*, 1 as isFavorite FROM works w JOIN favorites f ON w.id = f.work_id ORDER BY f.created_at DESC').all();
});

ipcMain.handle('db:updateWork', async (event, id, data) => {
  const db = getDatabase();
  const fields = [];
  const params = [];
  for (const [key, value] of Object.entries(data)) {
    if (key !== 'id' && key !== 'tracks' && key !== 'isFavorite' && key !== 'cover_path' && key !== 'folder_path') {
      fields.push(key + ' = ?');
      params.push(value);
    }
  }
  if (fields.length === 0) return true;
  params.push(id);
  db.prepare('UPDATE works SET ' + fields.join(', ') + ' WHERE id = ?').run(...params);
  return true;
});

ipcMain.handle('db:getAllTags', async (event) => {
  const db = getDatabase();
  const rows = db.prepare('SELECT tags FROM works').all();
  const tagSet = new Set();
  for (const row of rows) {
    try {
      const arr = JSON.parse(row.tags || '[]');
      arr.forEach(t => tagSet.add(t));
    } catch (e) { /* ignore */ }
  }
  return Array.from(tagSet).sort();
});

// Update work settings (title, cover, tags, folder path)
ipcMain.handle('db:updateWorkSettings', async (event, id, data) => {
  const db = getDatabase();
  const fields = [];
  const params = [];
  for (const [key, value] of Object.entries(data)) {
    if (key === 'id' || key === 'tracks' || key === 'isFavorite') continue;
    fields.push(key + ' = ?');
    params.push(value);
  }
  if (fields.length === 0) return true;
  params.push(id);
  db.prepare('UPDATE works SET ' + fields.join(', ') + ' WHERE id = ?').run(...params);
  return true;
});

// Playlists
// Import modal
ipcMain.handle('scan:detectFolder', async (event, folderPath) => {
  const { detectFolder } = require('./src/scanner/folder-scanner');
  return await detectFolder(folderPath);
});

ipcMain.handle('scan:importWork', async (event, data) => {
  const { importWork } = require('./src/scanner/folder-scanner');
  return await importWork(data);
});

ipcMain.handle('dialog:selectImage', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    title: '选择封面图片',
    filters: [{ name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'] }]
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

ipcMain.handle('db:deleteWork', async (event, workId) => {
  const db = getDatabase();
  db.prepare('DELETE FROM works WHERE id = ?').run(workId);
  return true;
});

ipcMain.handle('db:getPlaylists', async () => {
  const db = getDatabase();
  return db.prepare('SELECT * FROM playlists ORDER BY created_at DESC').all();
});

ipcMain.handle('db:createPlaylist', async (event, name) => {
  const db = getDatabase();
  const result = db.prepare('INSERT INTO playlists (name) VALUES (?)').run(name);
  return { id: result.lastInsertRowid, name };
});

ipcMain.handle('db:deletePlaylist', async (event, playlistId) => {
  const db = getDatabase();
  db.prepare('DELETE FROM playlists WHERE id = ?').run(playlistId);
  return true;
});

ipcMain.handle('db:addToPlaylist', async (event, { playlistId, trackId, workId }) => {
  const db = getDatabase();
  const maxOrder = db.prepare('SELECT MAX(sort_order) as max FROM playlist_items WHERE playlist_id = ?').get(playlistId);
  db.prepare('INSERT INTO playlist_items (playlist_id, track_id, work_id, sort_order) VALUES (?, ?, ?, ?)').run(playlistId, trackId, workId, (maxOrder.max || 0) + 1);
  return true;
});

ipcMain.handle('db:removePlaylistItem', async (event, itemId) => {
  const db = getDatabase();
  db.prepare('DELETE FROM playlist_items WHERE id = ?').run(itemId);
  return true;
});

ipcMain.handle('db:getPlaylistItems', async (event, playlistId) => {
  const db = getDatabase();
  return db.prepare(
    'SELECT pi.*, w.title as work_title, w.id as work_id, t.title as track_title, t.duration, t.file_path, w.cover_path ' +
    'FROM playlist_items pi JOIN works w ON w.id = pi.work_id JOIN tracks t ON t.id = pi.track_id ' +
    'WHERE pi.playlist_id = ? ORDER BY pi.sort_order'
  ).all(playlistId);
});

// File / system operations
ipcMain.handle('file:getFileUrl', async (event, filePath) => {
  return 'file:///' + filePath.replace(/\\/g, '/');
});

ipcMain.handle('file:getCoverUrl', async (event, coverPath) => {
  if (!coverPath) return null;
  return 'file:///' + coverPath.replace(/\\/g, '/');
});

// Save a cropped cover image (dataURL) into a target folder, returns saved path.
ipcMain.handle('file:saveCroppedImage', async (event, { dataUrl, folderPath }) => {
  try {
    const match = dataUrl.match(/^data:image\/([a-zA-Z]+);base64,(.+)$/);
    if (!match) return { success: false, error: '无效的图片数据' };
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const base64 = match[2];
    const fileName = 'cover-cropped-' + Date.now() + '.' + ext;
    const targetDir = folderPath || app.getPath('userData');
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    const targetPath = path.join(targetDir, fileName);
    fs.writeFileSync(targetPath, Buffer.from(base64, 'base64'));
    return { success: true, path: targetPath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

ipcMain.handle('shell:openPath', async (event, folderPath) => {
  if (!folderPath) return { success: false, error: '路径为空' };
  const error = await shell.openPath(folderPath);
  return { success: !error, error: error || null };
});



