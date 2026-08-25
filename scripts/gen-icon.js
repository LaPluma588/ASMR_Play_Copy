// Generate app icon (src/assets/icon.png) using pure Node (zlib PNG encoding).
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const SIZE = 256;
const px = Buffer.alloc(SIZE * SIZE * 4);

function setPixel(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  // alpha blend over existing
  const sa = a / 255;
  const da = px[i + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA === 0) return;
  px[i] = Math.round((r * sa + px[i] * da * (1 - sa)) / outA);
  px[i + 1] = Math.round((g * sa + px[i + 1] * da * (1 - sa)) / outA);
  px[i + 2] = Math.round((b * sa + px[i + 2] * da * (1 - sa)) / outA);
  px[i + 3] = Math.round(outA * 255);
}

function fillCircle(cx, cy, radius, r, g, b) {
  for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
    for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= radius * radius) setPixel(x, y, r, g, b);
    }
  }
}

function fillRect(x0, y0, w, h, r, g, b) {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) setPixel(x, y, r, g, b);
  }
}

function roundedRect(x0, y0, x1, y1, rad, r, g, b) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      // corner checks
      const cx = Math.min(Math.max(x, x0 + rad), x1 - rad);
      const cy = Math.min(Math.max(y, y0 + rad), y1 - rad);
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= rad * rad) setPixel(x, y, r, g, b);
    }
  }
}

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(size, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  // raw scanlines with filter byte 0
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// ---- Draw ----
// Background: rounded square, dark navy with accent gradient
const margin = 12;
const radius = 52;
for (let y = margin; y < SIZE - margin; y++) {
  const t = (y - margin) / (SIZE - 2 * margin);
  const r = Math.round(26 + (233 - 26) * t);
  const g = Math.round(26 + (69 - 26) * t);
  const b = Math.round(46 + (96 - 46) * t);
  roundedRect(margin, y, SIZE - margin - 1, y, radius, r, g, b);
}

// Headphones: arc band + two ear cups (white)
const bandY0 = 58, bandY1 = 128, cupY = 156, cupR = 34;
// Draw band as thick arc (two concentric circles, fill ring)
for (let y = bandY0; y <= bandY1; y++) {
  for (let x = margin + 14; x < SIZE - margin - 14; x++) {
    const cx = SIZE / 2;
    const dx = x - cx;
    // distance to circle centered at (cx, bandY1) with radius (bandY1 - bandY0)
    const cyc = bandY1;
    const dist = Math.sqrt(dx * dx + (y - cyc) * (y - cyc));
    if (dist <= (bandY1 - bandY0) + 22 && dist >= (bandY1 - bandY0) - 6) {
      setPixel(x, y, 255, 255, 255);
    }
  }
}
// Ear cups
fillCircle(SIZE / 2 - 70, cupY, cupR, 255, 255, 255);
fillCircle(SIZE / 2 + 70, cupY, cupR, 255, 255, 255);
// Cup inner accent
fillCircle(SIZE / 2 - 70, cupY, cupR - 12, 233, 69, 96);
fillCircle(SIZE / 2 + 70, cupY, cupR - 12, 233, 69, 96);

const outPath = path.join(__dirname, '..', 'src', 'assets', 'icon.png');
fs.writeFileSync(outPath, encodePNG(SIZE, px));
console.log('icon written:', outPath, fs.statSync(outPath).size, 'bytes');
