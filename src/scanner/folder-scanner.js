/**
 * 文件夹扫描器：检测、导入、更新音声作品
 *
 * 约定：
 *  - 每个子文件夹（或所选文件夹本身）视为一个作品
 *  - 音频时长读取优先级：music-metadata → ffprobe → 按 128kbps 文件大小估算
 *  - RJ 编号从文件夹名正则提取：/RJ(\d+)/i
 *  - 封面自动发现顺序见 COVER_FILENAMES
 *
 * 依赖（第三方）：
 *  - music-metadata: 音频元数据解析（https://github.com/Borewit/music-metadata）
 *  - ffprobe: FFmpeg 附带的探测工具（可选，未安装时自动降级）
 */
const fs = require("fs");
const path = require("path");
const { parseFile } = require("music-metadata");
const { getDatabase } = require("../database/index");

/** 支持的音频扩展名 */
const AUDIO_EXTENSIONS = [".mp3", ".wav", ".flac", ".ogg", ".m4a", ".aac", ".wma"];
/** 封面文件名发现优先级 */
const COVER_FILENAMES = ["cover.jpg", "cover.png", "cover.jpeg", "folder.jpg", "folder.png", "Cover.jpg", "Cover.png"];

/** 自然排序（数字感知），用于按文件名排序音轨 */
function naturalSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/** 查找文件夹中的封面文件（按优先级，找不到则返回第一张图片或 null） */
function findCoverFile(folderPath) {
  for (const name of COVER_FILENAMES) {
    const coverPath = path.join(folderPath, name);
    if (fs.existsSync(coverPath)) {
      return coverPath;
    }
  }
  // 兜底：文件夹内任意一张图片
  try {
    const files = fs.readdirSync(folderPath);
    const imageFile = files.find((f) => /\.(jpg|jpeg|png|gif|webp)$/i.test(f));
    if (imageFile) return path.join(folderPath, imageFile);
  } catch (e) {
    /* 忽略 */
  }
  return null;
}

/**
 * Read audio duration in seconds.
 * 1) music-metadata (exact)
 * 2) ffprobe if available
 * 3) rough estimate from file size at 128kbps
 */
async function getAudioDuration(filePath) {
  try {
    const metadata = await parseFile(filePath, { duration: true });
    if (metadata && metadata.format && metadata.format.duration) {
      const dur = Math.round(metadata.format.duration);
      if (dur > 0) return dur;
    }
  } catch (e) {
    /* music-metadata failed, try next */
  }

  try {
    const { execFileSync } = require("child_process");
    const result = execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
      { timeout: 5000, encoding: "utf8" }
    );
    const duration = parseFloat(result.trim());
    if (!isNaN(duration) && duration > 0) return Math.round(duration);
  } catch (e) {
    /* ffprobe not available */
  }

  try {
    const stats = fs.statSync(filePath);
    if (stats.size > 0) {
      const estimatedDuration = Math.round(stats.size / ((128 * 1024) / 8));
      if (estimatedDuration > 0) return estimatedDuration;
    }
  } catch (e) {
    /* ignore */
  }

  return 0;
}

/** 从文件夹名提取 RJ 编号（如 `RJ01234567_标题` → `RJ01234567`） */
function extractRJCode(folderName) {
  const match = folderName.match(/RJ(\d+)/i);
  return match ? "RJ" + match[1] : null;
}

/** 解析文件夹名：拆分为 { rjCode, title } */
function parseFolderName(folderName) {
  const rjCode = extractRJCode(folderName);
  let title = folderName;
  if (rjCode) {
    title = folderName.replace(new RegExp(rjCode + "[ _-]*", "i"), "").trim();
  }
  return { rjCode, title: title || folderName };
}

/**
 * 扫描根文件夹并导入/更新所有作品（追加模式，不删除已有作品）
 * @param {string} rootFolderPath - 根文件夹路径
 * @returns {Object} { imported, updated, skipped, errors }
 */
async function scanFolder(rootFolderPath) {
  const db = getDatabase();
  const results = { imported: 0, updated: 0, skipped: 0, errors: [] };

  if (!fs.existsSync(rootFolderPath)) {
    return { ...results, error: "文件夹不存在: " + rootFolderPath };
  }

  const entries = fs.readdirSync(rootFolderPath, { withFileTypes: true });
  const folders = entries.filter((e) => e.isDirectory());

  for (const folder of folders) {
    const folderPath = path.join(rootFolderPath, folder.name);

    try {
      const audioFiles = fs
        .readdirSync(folderPath)
        .filter((f) => AUDIO_EXTENSIONS.includes(path.extname(f).toLowerCase()))
        .sort(naturalSort);

      if (audioFiles.length === 0) {
        results.skipped++;
        continue;
      }

      const coverPath = findCoverFile(folderPath);
      const { rjCode, title } = parseFolderName(folder.name);

      // Calculate total duration (parallel reads)
      const durations = await Promise.all(audioFiles.map((f) => getAudioDuration(path.join(folderPath, f))));
      let totalDuration = 0;
      const trackInfos = audioFiles.map((file, index) => {
        const dur = durations[index] || 0;
        totalDuration += dur;
        return {
          track_number: index + 1,
          title: path.parse(file).name,
          file_path: path.join(folderPath, file),
          duration: dur,
        };
      });

      // Check if work already exists
      const existingWork = db.prepare("SELECT id FROM works WHERE folder_path = ?").get(folderPath);

      if (existingWork) {
        // Update existing work
        db.prepare("UPDATE works SET title = ?, rj_code = ?, cover_path = ?, duration = ? WHERE id = ?").run(
          title,
          rjCode,
          coverPath,
          totalDuration,
          existingWork.id
        );

        // Update tracks (delete and re-insert)
        db.prepare("DELETE FROM tracks WHERE work_id = ?").run(existingWork.id);
        const insertTrack = db.prepare(
          "INSERT INTO tracks (work_id, track_number, title, file_path, duration) VALUES (?, ?, ?, ?, ?)"
        );
        for (const track of trackInfos) {
          insertTrack.run(existingWork.id, track.track_number, track.title, track.file_path, track.duration);
        }
        results.updated++;
      } else {
        // Insert new work
        const tags = JSON.stringify([]);
        const result = db
          .prepare(
            "INSERT INTO works (rj_code, title, cover_path, folder_path, duration, tags) VALUES (?, ?, ?, ?, ?, ?)"
          )
          .run(rjCode, title, coverPath, folderPath, totalDuration, tags);

        const workId = result.lastInsertRowid;
        const insertTrack = db.prepare(
          "INSERT INTO tracks (work_id, track_number, title, file_path, duration) VALUES (?, ?, ?, ?, ?)"
        );
        for (const track of trackInfos) {
          insertTrack.run(workId, track.track_number, track.title, track.file_path, track.duration);
        }
        results.imported++;
      }
    } catch (e) {
      results.errors.push({ folder: folder.name, error: e.message });
    }
  }

  return results;
}

/**
 * Detect works in a folder without importing to DB.
 * Returns array of detected work info for preview in the import modal.
 */
async function detectFolder(rootFolderPath) {
  if (!fs.existsSync(rootFolderPath)) {
    return { error: "文件夹不存在: " + rootFolderPath, works: [] };
  }

  const entries = fs.readdirSync(rootFolderPath, { withFileTypes: true });
  const folders = entries.filter((e) => e.isDirectory());
  const works = [];

  // If the selected folder itself contains audio files, treat it as a single work.
  const rootAudio = fs
    .readdirSync(rootFolderPath)
    .filter((f) => fs.statSync(path.join(rootFolderPath, f)).isFile())
    .filter((f) => AUDIO_EXTENSIONS.includes(path.extname(f).toLowerCase()))
    .sort(naturalSort);

  if (rootAudio.length > 0) {
    const autoCover = findCoverFile(rootFolderPath);
    const { rjCode, title } = parseFolderName(path.basename(rootFolderPath));
    works.push({
      folder_name: path.basename(rootFolderPath),
      folder_path: rootFolderPath,
      rj_code: rjCode || "",
      auto_title: title,
      auto_cover: autoCover,
      audio_files: rootAudio,
      audio_count: rootAudio.length,
    });
  }

  for (const folder of folders) {
    const folderPath = path.join(rootFolderPath, folder.name);
    try {
      const audioFiles = fs
        .readdirSync(folderPath)
        .filter((f) => AUDIO_EXTENSIONS.includes(path.extname(f).toLowerCase()))
        .sort(naturalSort);

      if (audioFiles.length === 0) continue;

      const autoCover = findCoverFile(folderPath);
      const { rjCode, title } = parseFolderName(folder.name);

      works.push({
        folder_name: folder.name,
        folder_path: folderPath,
        rj_code: rjCode || "",
        auto_title: title,
        auto_cover: autoCover,
        audio_files: audioFiles,
        audio_count: audioFiles.length,
      });
    } catch (e) {
      works.push({
        folder_name: folder.name,
        folder_path: folderPath,
        rj_code: "",
        auto_title: folder.name,
        auto_cover: null,
        audio_files: [],
        audio_count: 0,
        error: e.message,
      });
    }
  }

  return { works };
}

/**
 * Import a single work with user-provided metadata.
 */
async function importWork(data) {
  const db = getDatabase();
  const { folder_path, title, cover_path, tags, rj_code } = data;

  if (!fs.existsSync(folder_path)) {
    return { success: false, error: "文件夹不存在: " + folder_path };
  }

  const audioFiles = fs
    .readdirSync(folder_path)
    .filter((f) => AUDIO_EXTENSIONS.includes(path.extname(f).toLowerCase()))
    .sort(naturalSort);

  if (audioFiles.length === 0) {
    return { success: false, error: "未找到音频文件" };
  }

  const durations = await Promise.all(audioFiles.map((f) => getAudioDuration(path.join(folder_path, f))));
  let totalDuration = 0;
  const trackInfos = audioFiles.map((file, index) => {
    const dur = durations[index] || 0;
    totalDuration += dur;
    return {
      track_number: index + 1,
      title: path.parse(file).name,
      file_path: path.join(folder_path, file),
      duration: dur,
    };
  });

  const existing = db.prepare("SELECT id FROM works WHERE folder_path = ?").get(folder_path);
  if (existing) {
    db.prepare("UPDATE works SET title = ?, rj_code = ?, cover_path = ?, duration = ?, tags = ? WHERE id = ?").run(
      title,
      rj_code || null,
      cover_path || null,
      totalDuration,
      JSON.stringify(tags || []),
      existing.id
    );
    db.prepare("DELETE FROM tracks WHERE work_id = ?").run(existing.id);
    const insertTrack = db.prepare(
      "INSERT INTO tracks (work_id, track_number, title, file_path, duration) VALUES (?, ?, ?, ?, ?)"
    );
    for (const track of trackInfos) {
      insertTrack.run(existing.id, track.track_number, track.title, track.file_path, track.duration);
    }
    return { success: true, id: existing.id, action: "updated" };
  }

  const result = db
    .prepare("INSERT INTO works (rj_code, title, cover_path, folder_path, duration, tags) VALUES (?, ?, ?, ?, ?, ?)")
    .run(rj_code || null, title, cover_path || null, folder_path, totalDuration, JSON.stringify(tags || []));

  const workId = result.lastInsertRowid;
  const insertTrack = db.prepare(
    "INSERT INTO tracks (work_id, track_number, title, file_path, duration) VALUES (?, ?, ?, ?, ?)"
  );
  for (const track of trackInfos) {
    insertTrack.run(workId, track.track_number, track.title, track.file_path, track.duration);
  }

  return { success: true, id: workId, action: "imported" };
}

module.exports = { scanFolder, detectFolder, importWork };
