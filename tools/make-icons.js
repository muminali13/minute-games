// Renders the Minute Games icon (a die on a violet→pink gradient) to PNG, with no dependencies.
// Usage: node tools/make-icons.js .   (writes apple-touch-icon.png and icon-512.png into the given folder)
const fs = require('fs'), zlib = require('zlib'), path = require('path');

const G0 = [0x6d, 0x3d, 0xf5], G1 = [0xff, 0x6f, 0x91];   // gradient, top-left → bottom-right
const DIE = [0xff, 0xff, 0xff], PIP = [0x2a, 0x14, 0x60], SHADOW = [0x3a, 0x1a, 0x7a];
// Units are a 100×100 canvas. The die is tilted a little for a playful look.
const TILT = (-10 * Math.PI) / 180, CX = 50, CY = 50, HALF = 25, R = 9;
const PIPS = [[-12, -12], [12, -12], [0, 0], [-12, 12], [12, 12]];

function rot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }
function inDie(x, y, dy = 0) {
  const [u, v] = rot(x - CX, y - CY - dy, -TILT);
  const qx = Math.abs(u) - (HALF - R), qy = Math.abs(v) - (HALF - R);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= R;
}
function inPip(x, y) {
  const [u, v] = rot(x - CX, y - CY, -TILT);
  return PIPS.some(([px, py]) => (u - px) ** 2 + (v - py) ** 2 <= 4.6 ** 2);
}
function colourAt(x, y) {
  if (inPip(x, y) && inDie(x, y)) return PIP;
  if (inDie(x, y)) return DIE;
  if (inDie(x, y, 4)) return SHADOW; // drop shadow under the die
  const t = Math.min(1, Math.max(0, (x + y) / 200));
  return G0.map((c, k) => c + (G1[k] - c) * t);
}

const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
}
function png(size) {
  const SS = 4, raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const col = colourAt(((x + (sx + 0.5) / SS) / size) * 100, ((y + (sy + 0.5) / SS) / size) * 100);
        for (let k = 0; k < 3; k++) acc[k] += col[k];
      }
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(acc[k] / (SS * SS));
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const out = process.argv[2] || '.';
fs.writeFileSync(path.join(out, 'apple-touch-icon.png'), png(180)); // iOS rounds the corners itself
fs.writeFileSync(path.join(out, 'icon-512.png'), png(512));
console.log('icons written');
