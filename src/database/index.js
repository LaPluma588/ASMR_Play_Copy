/**
 * SQLite 数据库初始化与访问
 *
 * 依赖：better-sqlite3（同步 API 的 SQLite 驱动，https://github.com/WiseLibs/better-sqlite3）
 * 数据库文件：`app.getPath('userData')/asmr-local.db`（Windows 下为 %APPDATA%\asmr-local\）
 *
 * 特性：WAL 日志模式（读写并发更好）+ 外键约束开启。
 * schema.sql 与本文件中的建表语句一致，schema.sql 仅作参考文档。
 */
const Database = require("better-sqlite3");
const path = require("path");
const { app } = require("electron");

let db = null;

/** 初始化数据库：打开文件、开启 WAL 与外键、建表（首次运行自动创建） */
function initDatabase() {
  const dbPath = path.join(app.getPath("userData"), "asmr-local.db");
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  createTables();
  return db;
}

/** 建表：works / tracks / play_history / playlists / playlist_items / favorites */
function createTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS works (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rj_code TEXT,
      title TEXT NOT NULL DEFAULT '',
      circle TEXT DEFAULT '',
      artist TEXT DEFAULT '',
      cover_path TEXT,
      folder_path TEXT NOT NULL,
      duration INTEGER DEFAULT 0,
      rating REAL DEFAULT 0,
      tags TEXT DEFAULT '[]',
      comment_count INTEGER DEFAULT 0,
      play_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      work_id INTEGER NOT NULL,
      track_number INTEGER DEFAULT 0,
      title TEXT NOT NULL DEFAULT '',
      file_path TEXT NOT NULL,
      duration INTEGER DEFAULT 0,
      FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS play_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_id INTEGER,
      work_id INTEGER,
      position REAL DEFAULT 0,
      played_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS playlist_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      playlist_id INTEGER NOT NULL,
      track_id INTEGER,
      work_id INTEGER,
      sort_order INTEGER DEFAULT 0,
      FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      work_id INTEGER UNIQUE NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (work_id) REFERENCES works(id) ON DELETE CASCADE
    );
  `);
}

/** 获取数据库实例（未初始化时抛出错误） */
function getDatabase() {
  if (!db) {
    throw new Error("Database not initialized. Call initDatabase() first.");
  }
  return db;
}

module.exports = { initDatabase, getDatabase };
