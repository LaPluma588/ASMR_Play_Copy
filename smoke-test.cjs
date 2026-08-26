const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const ROOT = __dirname;
const TEST_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'asmr-test-'));
const USERDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'asmr-ud-'));

function makeLibrary() {
  const rj1 = path.join(TEST_ROOT, 'RJ01000001_狂三ASMR');
  const rj2 = path.join(TEST_ROOT, 'RJ01000002_短時間媚び');
  fs.mkdirSync(rj1, { recursive: true });
  fs.mkdirSync(rj2, { recursive: true });
  fs.writeFileSync(path.join(rj1, 'cover.jpg'), Buffer.from('fakejpeg'));
  fs.writeFileSync(path.join(rj1, '01. プロローグ.mp3'), Buffer.alloc(20000));
  fs.writeFileSync(path.join(rj1, '02. 【添い寝】狂三と分身体.mp3'), Buffer.alloc(30000));
  fs.writeFileSync(path.join(rj2, 'cover.png'), Buffer.from('fakepng'));
  fs.writeFileSync(path.join(rj2, '01. トラック1.flac'), Buffer.alloc(15000));
  fs.writeFileSync(path.join(rj2, 'readme.txt'), 'not audio');
  fs.mkdirSync(path.join(TEST_ROOT, 'empty_folder'));
  return [rj1, rj2];
}

app.setPath('userData', USERDATA);
app.whenReady().then(async () => {
  try {
    const { initDatabase, getDatabase } = require(path.join(ROOT, 'src/database/index'));
    const { scanFolder } = require(path.join(ROOT, 'src/scanner/folder-scanner'));
    const [rj1, rj2] = makeLibrary();

    initDatabase();
    const db = getDatabase();

    let res = await scanFolder(TEST_ROOT);
    console.log('SCAN1', JSON.stringify(res));
    if (res.imported !== 2) throw new Error('expected 2 imports, got ' + res.imported);
    if (res.skipped !== 1) throw new Error('expected 1 skipped, got ' + res.skipped);

    res = await scanFolder(TEST_ROOT);
    console.log('SCAN2', JSON.stringify(res));
    if (res.updated !== 2) throw new Error('expected 2 updated, got ' + res.updated);

    const works = db.prepare('SELECT * FROM works ORDER BY id').all();
    console.log('WORKS', works.map(w => ({ title: w.title, rj: w.rj_code, cover: !!w.cover_path, duration: w.duration })));
    if (works.length !== 2) throw new Error('expected 2 works');

    const w1 = works.find(w => w.rj_code === 'RJ01000001');
    if (!w1) throw new Error('RJ code extraction failed');
    if (!w1.title.includes('狂三ASMR')) throw new Error('title parse failed: ' + w1.title);

    const tracks = db.prepare('SELECT * FROM tracks WHERE work_id = ? ORDER BY track_number').all(w1.id);
    console.log('TRACKS', tracks.map(t => t.track_number + ':' + t.title));
    if (tracks.length !== 2) throw new Error('expected 2 tracks');

    const searchRes = db.prepare("SELECT * FROM works WHERE title LIKE ?").all('%媚び%');
    if (searchRes.length !== 1) throw new Error('search failed');

    db.prepare('INSERT INTO favorites (work_id) VALUES (?)').run(w1.id);
    const favs = db.prepare('SELECT w.* FROM works w JOIN favorites f ON w.id = f.work_id').all();
    if (favs.length !== 1) throw new Error('favorite insert failed');

    const pl = db.prepare('INSERT INTO playlists (name) VALUES (?)').run('测试列表');
    db.prepare('INSERT INTO playlist_items (playlist_id, track_id, work_id, sort_order) VALUES (?, ?, ?, ?)').run(pl.lastInsertRowid, tracks[0].id, w1.id, 1);
    const items = db.prepare(
      'SELECT pi.*, w.title as work_title, w.id as work_id, t.title as track_title, t.duration, t.file_path, w.cover_path ' +
      'FROM playlist_items pi JOIN works w ON w.id = pi.work_id JOIN tracks t ON t.id = pi.track_id ' +
      'WHERE pi.playlist_id = ? ORDER BY pi.sort_order'
    ).all(pl.lastInsertRowid);
    console.log('PLAYLIST_ITEMS', items.length, items[0] && items[0].track_title, !!items[0].file_path);
    if (items.length !== 1 || !items[0].file_path) throw new Error('playlist item query failed');

    fs.rmSync(rj2, { recursive: true, force: true });
    res = await scanFolder(TEST_ROOT);
    console.log('SCAN3', JSON.stringify(res));
    const after = db.prepare('SELECT COUNT(*) c FROM works').get().c;
    if (after !== 2) throw new Error('scan must be additive (keep existing works), got ' + after);

    console.log('ALL_SMOKE_TESTS_PASSED');
    app.exit(0);
  } catch (e) {
    console.error('SMOKE_TEST_FAILED', e.message);
    console.error(e.stack);
    app.exit(1);
  }
});
setTimeout(() => { console.error('SMOKE_TIMEOUT'); app.exit(2); }, 60000);
