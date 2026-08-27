/**
 * ASMR Local — Electron 主进程入口
 *
 * 职责：
 *  - 创建主窗口与系统托盘
 *  - 初始化 SQLite 数据库（better-sqlite3，来源: https://github.com/WiseLibs/better-sqlite3）
 *  - 注册全部 IPC 处理器（渲染进程通过 window.electronAPI 调用，见 preload.js）
 *
 * 依赖（第三方来源）：
 *  - electron: 桌面应用框架，https://www.electronjs.org/
 *  - better-sqlite3: 同步 SQLite 驱动，npm i better-sqlite3
 *  - music-metadata: 音频元数据解析（在 scanner 中使用），npm i music-metadata
 */
const { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { initDatabase, getDatabase } = require("./src/database/index");

let mainWindow; // 主窗口引用
let tray = null; // 系统托盘
let isQuitting = false; // 是否真正退出（区别于最小化到托盘）

/** 创建主窗口（生产环境加载 dist，开发环境加载 localhost:5173） */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, // 渲染进程与主进程隔离
      nodeIntegration: false, // 渲染进程不直接访问 Node
      webSecurity: false, // 允许渲染进程加载 file:// 本地音频/封面
    },
    icon: path.join(__dirname, "src/assets/icon.png"),
    show: false,
  });

  if (process.env.NODE_ENV === "development" || process.argv.includes("--dev")) {
    mainWindow.loadURL("http://localhost:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "dist", "index.html"));
  }

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.on("close", (event) => {
    // 有托盘时关闭窗口 = 隐藏到托盘继续播放
    if (tray && !isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

/** 创建系统托盘（关闭窗口时隐藏到托盘，托盘菜单可退出） */
function createTray() {
  const iconPath = path.join(__dirname, "src/assets/icon.png");
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip("ASMR Local");
  const contextMenu = Menu.buildFromTemplate([
    {
      label: "显示主窗口",
      click: () => {
        mainWindow.show();
        mainWindow.focus();
      },
    },
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    mainWindow.show();
    mainWindow.focus();
  });
}

/** 主进程未捕获异常统一处理（避免静默崩溃） */
process.on('uncaughtException', (err) => {
  console.error('[Main] uncaughtException:', err);
});

/** 应用就绪：初始化数据库、创建窗口与托盘、注册 UI 测试钩子 */
app.whenReady().then(() => {
  initDatabase();
  createWindow();
  createTray();
  setupUiTestHook();
});

/** 所有窗口关闭时退出（macOS 除外） */
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

/** macOS 点击 Dock 图标时恢复窗口 */
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

/**
 * UI 自动化测试钩子：`electron . --ui-test` 时执行 DOM 检查并截图
 * 供 `npm run test:ui` 使用
 */
function setupUiTestHook() {
  if (!process.argv.includes("--ui-test") || !mainWindow) return;
  mainWindow.webContents.once("did-finish-load", async () => {
    try {
      await new Promise((r) => setTimeout(r, 2000));
      const result = await mainWindow.webContents.executeJavaScript(`({
        hasApp: !!document.querySelector('#app-root'),
        hasHeader: !!document.querySelector('.app-header'),
        hasSidebar: !!document.querySelector('.sidebar'),
        hasElectronAPI: !!window.electronAPI,
        pageText: (document.body.innerText || '').slice(0, 300)
      })`);
      try {
        const img = await mainWindow.webContents.capturePage();
        require("fs").writeFileSync(path.join(app.getPath("userData"), "ui-screenshot.png"), img.toPNG());
      } catch (e) {
        console.error("SCREENSHOT_FAIL " + e.message);
      }
      console.log("UI_TEST_RESULT " + JSON.stringify(result));
      app.exit(result.hasApp && result.hasHeader && result.hasSidebar && result.hasElectronAPI ? 0 : 1);
    } catch (e) {
      console.error("UI_TEST_FAIL " + e.message);
      app.exit(1);
    }
  });
}
// ==================== IPC Handlers ====================
// 说明：所有 IPC 通道均通过 preload.js 的 contextBridge 暴露给渲染进程，
// 通道命名规范：`域:动作`，如 `db:getWorks`、`scan:scanFolder`。

// -------------------- 文件夹选择 & 扫描 --------------------

/** IPC: 打开目录选择对话框，返回所选文件夹路径（取消返回 null） */
ipcMain.handle("dialog:selectFolder", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory"],
    title: "选择音声文件夹",
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

/** IPC: 打开图片选择对话框（选择封面用），返回图片路径 */
ipcMain.handle("dialog:selectImage", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile"],
    title: "选择封面图片",
    filters: [{ name: "图片文件", extensions: ["jpg", "jpeg", "png", "gif", "webp"] }],
  });
  if (result.canceled) return null;
  return result.filePaths[0];
});

/** IPC: 扫描根文件夹并导入/更新作品（旧版整目录扫描） */
ipcMain.handle("scan:scanFolder", async (event, folderPath) => {
  const { scanFolder } = require("./src/scanner/folder-scanner");
  return await scanFolder(folderPath);
});

/** IPC: 检测文件夹中的音声作品（只检测，不写入数据库，供导入模态框预览） */
ipcMain.handle("scan:detectFolder", async (event, folderPath) => {
  const { detectFolder } = require("./src/scanner/folder-scanner");
  return await detectFolder(folderPath);
});

/** IPC: 按用户自定义信息导入单个音声作品 */
ipcMain.handle("scan:importWork", async (event, data) => {
  const { importWork } = require("./src/scanner/folder-scanner");
  return await importWork(data);
});

// -------------------- 作品查询 --------------------

/**
 * IPC: 查询作品列表（支持搜索/标签/排序/分页/仅收藏）
 * @param {Object} options - { search, sort, order, tags, page, pageSize, favoritesOnly }
 * @returns {Object} { works, total, page, pageSize }
 */
ipcMain.handle("db:getWorks", async (event, options) => {
  const db = getDatabase();
  const { search, sort, order, tags, page, pageSize, favoritesOnly } = options || {};
  let conditions = [];
  let params = [];

  // 关键词搜索：标题 / 社团 / 声优 / RJ 编号 模糊匹配
  if (search) {
    conditions.push("(title LIKE ? OR circle LIKE ? OR artist LIKE ? OR rj_code LIKE ?)");
    const searchParam = "%" + search + "%";
    params.push(searchParam, searchParam, searchParam, searchParam);
  }

  // 标签筛选（tags 为 JSON 字符串，用 LIKE 匹配）
  if (tags && tags.length > 0) {
    conditions.push("(" + tags.map((t) => "tags LIKE ?").join(" OR ") + ")");
    params.push(...tags.map((t) => "%" + t + "%"));
  }

  // 仅收藏
  if (favoritesOnly) {
    conditions.push("id IN (SELECT work_id FROM favorites)");
  }

  const where = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
  let orderClause = "ORDER BY created_at DESC";
  if (sort) {
    orderClause = "ORDER BY " + sort + " " + (order || "DESC");
  }
  const limit = pageSize || 20;
  const offset = ((page || 1) - 1) * limit;

  // 总条数 + 当前页数据（附带 isFavorite 字段）
  const countResult = db.prepare("SELECT COUNT(*) as total FROM works " + where).get(...params);
  const works = db
    .prepare(
      "SELECT *, EXISTS(SELECT 1 FROM favorites f WHERE f.work_id = works.id) as isFavorite FROM works " +
        where +
        " " +
        orderClause +
        " LIMIT ? OFFSET ?"
    )
    .all(...params, limit, offset);

  return { works, total: countResult.total, page: page || 1, pageSize: limit };
});

/**
 * IPC: 查询单个作品详情（含音轨、标签数组、收藏状态）
 * @param {number} id - 作品 ID
 */
ipcMain.handle("db:getWork", async (event, id) => {
  const db = getDatabase();
  const work = db.prepare("SELECT * FROM works WHERE id = ?").get(id);
  if (work) {
    work.tracks = db.prepare("SELECT * FROM tracks WHERE work_id = ? ORDER BY track_number").all(id);
    work.tags = JSON.parse(work.tags || "[]");
    work.isFavorite = !!db.prepare("SELECT 1 FROM favorites WHERE work_id = ?").get(id);
  }
  return work;
});

/** IPC: 查询某作品的音轨列表 */
ipcMain.handle("db:getTracks", async (event, workId) => {
  const db = getDatabase();
  return db.prepare("SELECT * FROM tracks WHERE work_id = ? ORDER BY track_number").all(workId);
});

/** IPC: 作品播放次数 +1 */
ipcMain.handle("db:updatePlayCount", async (event, workId) => {
  const db = getDatabase();
  db.prepare("UPDATE works SET play_count = play_count + 1 WHERE id = ?").run(workId);
});

/** IPC: 添加一条播放历史记录 */
ipcMain.handle("db:addPlayHistory", async (event, { trackId, workId, position }) => {
  const db = getDatabase();
  db.prepare("INSERT INTO play_history (track_id, work_id, position) VALUES (?, ?, ?)").run(
    trackId,
    workId,
    position || 0
  );
});

/** IPC: 查询播放历史（最近 50 条，倒序，附带作品/音轨标题与封面） */
ipcMain.handle("db:getPlayHistory", async (event) => {
  const db = getDatabase();
  return db
    .prepare(
      "SELECT ph.*, w.title as work_title, t.title as track_title, w.cover_path " +
        "FROM play_history ph JOIN works w ON w.id = ph.work_id JOIN tracks t ON t.id = ph.track_id " +
        "ORDER BY ph.played_at DESC LIMIT 50"
    )
    .all();
});

/** IPC: 切换收藏状态，返回是否已收藏 */
ipcMain.handle("db:toggleFavorite", async (event, workId) => {
  const db = getDatabase();
  const existing = db.prepare("SELECT 1 FROM favorites WHERE work_id = ?").get(workId);
  if (existing) {
    db.prepare("DELETE FROM favorites WHERE work_id = ?").run(workId);
    return false;
  } else {
    db.prepare("INSERT INTO favorites (work_id) VALUES (?)").run(workId);
    return true;
  }
});

/** IPC: 查询全部收藏作品 */
ipcMain.handle("db:getFavorites", async (event) => {
  const db = getDatabase();
  return db
    .prepare("SELECT w.*, 1 as isFavorite FROM works w JOIN favorites f ON w.id = f.work_id ORDER BY f.created_at DESC")
    .all();
});

/**
 * IPC: 更新作品元数据（标题/社团/声优/评分/标签）
 * 注意：此通道不允许修改 cover_path 与 folder_path（请用 db:updateWorkSettings）
 */
ipcMain.handle("db:updateWork", async (event, id, data) => {
  const db = getDatabase();
  const fields = [];
  const params = [];
  for (const [key, value] of Object.entries(data)) {
    if (key !== "id" && key !== "tracks" && key !== "isFavorite" && key !== "cover_path" && key !== "folder_path") {
      fields.push(key + " = ?");
      params.push(value);
    }
  }
  if (fields.length === 0) return true;
  params.push(id);
  db.prepare("UPDATE works SET " + fields.join(", ") + " WHERE id = ?").run(...params);
  return true;
});

/** IPC: 汇总所有作品中的标签（去重排序） */
ipcMain.handle("db:getAllTags", async (event) => {
  const db = getDatabase();
  const rows = db.prepare("SELECT tags FROM works").all();
  const tagSet = new Set();
  for (const row of rows) {
    try {
      const arr = JSON.parse(row.tags || "[]");
      arr.forEach((t) => tagSet.add(t));
    } catch (e) {
      /* 忽略损坏的 JSON */
    }
  }
  return Array.from(tagSet).sort();
});

/**
 * IPC: 更新作品设置（含封面与仓库地址）
 * 由「设置」模态框调用，允许修改 title / cover_path / folder_path / tags 等全部字段
 */
ipcMain.handle("db:updateWorkSettings", async (event, id, data) => {
  const db = getDatabase();
  const fields = [];
  const params = [];
  for (const [key, value] of Object.entries(data)) {
    if (key === "id" || key === "tracks" || key === "isFavorite") continue;
    fields.push(key + " = ?");
    params.push(value);
  }
  if (fields.length === 0) return true;
  params.push(id);
  db.prepare("UPDATE works SET " + fields.join(", ") + " WHERE id = ?").run(...params);
  return true;
});

// -------------------- 播放列表 --------------------

/** IPC: 从库中删除作品（级联删除音轨/收藏/播放列表项） */
ipcMain.handle("db:deleteWork", async (event, workId) => {
  const db = getDatabase();
  db.prepare("DELETE FROM works WHERE id = ?").run(workId);
  return true;
});

/** IPC: 查询全部播放列表（倒序） */
ipcMain.handle("db:getPlaylists", async () => {
  const db = getDatabase();
  return db.prepare("SELECT * FROM playlists ORDER BY created_at DESC").all();
});

/** IPC: 新建播放列表 */
ipcMain.handle("db:createPlaylist", async (event, name) => {
  const db = getDatabase();
  const result = db.prepare("INSERT INTO playlists (name) VALUES (?)").run(name);
  return { id: result.lastInsertRowid, name };
});

/** IPC: 删除播放列表（级联删除其下的列表项） */
ipcMain.handle("db:deletePlaylist", async (event, playlistId) => {
  const db = getDatabase();
  db.prepare("DELETE FROM playlists WHERE id = ?").run(playlistId);
  return true;
});

/** IPC: 添加音轨到播放列表（sort_order 自增） */
ipcMain.handle("db:addToPlaylist", async (event, { playlistId, trackId, workId }) => {
  const db = getDatabase();
  const maxOrder = db
    .prepare("SELECT MAX(sort_order) as max FROM playlist_items WHERE playlist_id = ?")
    .get(playlistId);
  db.prepare("INSERT INTO playlist_items (playlist_id, track_id, work_id, sort_order) VALUES (?, ?, ?, ?)").run(
    playlistId,
    trackId,
    workId,
    (maxOrder.max || 0) + 1
  );
  return true;
});

/** IPC: 从播放列表移除单个音轨 */
ipcMain.handle("db:removePlaylistItem", async (event, itemId) => {
  const db = getDatabase();
  db.prepare("DELETE FROM playlist_items WHERE id = ?").run(itemId);
  return true;
});

/** IPC: 查询播放列表中的音轨（联表附带作品/音轨标题、时长、文件路径、封面） */
ipcMain.handle("db:getPlaylistItems", async (event, playlistId) => {
  const db = getDatabase();
  return db
    .prepare(
      "SELECT pi.*, w.title as work_title, w.id as work_id, t.title as track_title, t.duration, t.file_path, w.cover_path " +
        "FROM playlist_items pi JOIN works w ON w.id = pi.work_id JOIN tracks t ON t.id = pi.track_id " +
        "WHERE pi.playlist_id = ? ORDER BY pi.sort_order"
    )
    .all(playlistId);
});

// -------------------- 文件 / 系统操作 --------------------

/** IPC: 文件路径 → file:// URL（供 <audio> 与 <img> 加载本地资源） */
ipcMain.handle("file:getFileUrl", async (event, filePath) => {
  return "file:///" + filePath.replace(/\\/g, "/");
});

/** IPC: 封面路径 → file:// URL（空路径返回 null） */
ipcMain.handle("file:getCoverUrl", async (event, coverPath) => {
  if (!coverPath) return null;
  return "file:///" + coverPath.replace(/\\/g, "/");
});

/** IPC: 将裁剪后的封面图片（dataURL）保存到指定文件夹，返回保存路径 */
ipcMain.handle("file:saveCroppedImage", async (event, { dataUrl, folderPath }) => {
  try {
    const match = dataUrl.match(/^data:image\/([a-zA-Z]+);base64,(.+)$/);
    if (!match) return { success: false, error: "无效的图片数据" };
    const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
    const base64 = match[2];
    const fileName = "cover-cropped-" + Date.now() + "." + ext;
    const targetDir = folderPath || app.getPath("userData");
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });
    const targetPath = path.join(targetDir, fileName);
    fs.writeFileSync(targetPath, Buffer.from(base64, "base64"));
    return { success: true, path: targetPath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

/** IPC: 在系统文件管理器中打开指定路径 */
ipcMain.handle("shell:openPath", async (event, folderPath) => {
  if (!folderPath) return { success: false, error: "路径为空" };
  const error = await shell.openPath(folderPath);
  return { success: !error, error: error || null };
});
