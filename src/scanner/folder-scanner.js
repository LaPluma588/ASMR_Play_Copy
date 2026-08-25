const fs = require('fs');
const path = require('path');
const { parseFile } = require('music-metadata');
const { getDatabase } = require('../database/index');

const AUDIO_EXTENSIONS = ['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac', '.wma'];
const COVER_FILENAMES = ['cover.jpg', 'cover.png', 'cover.jpeg', 'folder.jpg', 'folder.png', 'Cover.jpg', 'Cover.png'];

function naturalSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function findCoverFile(folderPath) {
  for (const name of COVER_FILENAMES) {
    const coverPath = path.join(folderPath, name);
    if (fs.existsSync(coverPath)) {
      return coverPath;
    }
  }
  // Try to find any image file
  try {
    const files = fs.readdirSync(folderPath);
    const imageFile = files.find(f => /\.(jpg|jpeg|png|gif|webp)$/i.test(f));
    if (imageFile) return path.join(folderPath, imageFile);
  } catch (e) { /* ignore */ }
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
  } catch (e) { /* music-metadata failed, try next */ }

  try {
    const { execFileSync } = require('child_process');
    const result = execFileSync('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath
    ], { timeout: 5000, encoding: 'utf8' });
    const duration = parseFloat(result.trim());
    if (!isNaN(duration) && duration > 0) return Math.round(duration);
  } catch (e) { /* ffprobe not available */ }

  try {
    const stats = fs.statSync(filePath);
    if (stats.size > 0) {
      const estimatedDuration = Math.round(stats.size / (128 * 1024 / 8));
      if (estimatedDuration > 0) return estimatedDuration;
    }
  } catch (e) { /* ignore */ }

  return 0;
}

function extractRJCode(folderName) {
  const match = folderName.match(/RJ(\d+)/i);
  return match ? 'RJ' + match[1] : null;
}

function parseFolderName(folderName) {
  const rjCode = extractRJCode(folderName);
  let title = folderName;
  if (rjCode) {
    title = folderName.replace(new RegExp(rjCode + '[ _-]*', 'i'), '').trim();
  }
  return { rjCode, title: title || folderName };
}

async function scanFolder(rootFolderPath) {
  const db = getDatabase();
  const results = { imported: 0, updated: 0, skipped: 0, errors: [] };

  if (!fs.existsSync(rootFolderPath)) {
    return { ...results, error: '文件夹不存在: ' + rootFolderPath };
  }

  const entries = fs.readdirSync(rootFolderPath, { withFileTypes: true });
  const folders = entries.filter(e => e.isDirectory());

  // Track existing works to detect deletions
  const existingPaths = new Set(db.prepare('SELECT folder_path FROM works').all().map(r => r.folder_path));
  const currentPaths = new Set();

  for (const folder of folders) {
    const folderPath = path.join(rootFolderPath, folder.name);
    currentPaths.add(folderPath);

    try {
      const audioFiles = fs.readdirSync(folderPath)
        .filter(f => AUDIO_EXTENSIONS.includes(path.extname(f).toLowerCase()))
        .sort(naturalSort);

      if (audioFiles.length === 0) {
        results.skipped++;
        continue;
      }

      const coverPath = findCoverFile(folderPath);
      const { rjCode, title } = parseFolderName(folder.name);

      // Calculate total duration (parallel reads)
      const durations = await Promise.all(audioFiles.map(f => getAudioDuration(path.join(folderPath, f))));
      let totalDuration = 0;
      const trackInfos = audioFiles.map((file, index) => {
        const dur = durations[index] || 0;
        totalDuration += dur;
        return {
          track_number: index + 1,
          title: path.parse(file).name,
          file_path: path.join(folderPath, file),
          duration: dur
        };
      });

      // Check if work already exists
      const existingWork = db.prepare('SELECT id FROM works WHERE folder_path = ?').get(folderPath);

      if (existingWork) {
        // Update existing work
        existingPaths.delete(folderPath);
        db.prepare('UPDATE works SET title = ?, rj_code = ?, cover_path = ?, duration = ? WHERE id = ?')
          .run(title, rjCode, coverPath, totalDuration, existingWork.id);

        // Update tracks (delete and re-insert)
        db.prepare('DELETE FROM tracks WHERE work_id = ?').run(existingWork.id);
        const insertTrack = db.prepare('INSERT INTO tracks (work_id, track_number, title, file_path, duration) VALUES (?, ?, ?, ?, ?)');
        for (const track of trackInfos) {
          insertTrack.run(existingWork.id, track.track_number, track.title, track.file_path, track.duration);
        }
        results.updated++;
      } else {
        // Insert new work
        const tags = JSON.stringify([]);
        const result = db.prepare(
          'INSERT INTO works (rj_code, title, cover_path, folder_path, duration, tags) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(rjCode, title, coverPath, folderPath, totalDuration, tags);

        const workId = result.lastInsertRowid;
        const insertTrack = db.prepare('INSERT INTO tracks (work_id, track_number, title, file_path, duration) VALUES (?, ?, ?, ?, ?)');
        for (const track of trackInfos) {
          insertTrack.run(workId, track.track_number, track.title, track.file_path, track.duration);
        }
        results.imported++;
      }
    } catch (e) {
      results.errors.push({ folder: folder.name, error: e.message });
    }
  }

  // Remove works whose folders no longer exist
  for (const oldPath of existingPaths) {
    if (!currentPaths.has(oldPath)) {
      const work = db.prepare('SELECT id FROM works WHERE folder_path = ?').get(oldPath);
      if (work) {
        db.prepare('DELETE FROM tracks WHERE work_id = ?').run(work.id);
        db.prepare('DELETE FROM works WHERE id = ?').run(work.id);
      }
    }
  }

  return results;
}

module.exports = { scanFolder };
