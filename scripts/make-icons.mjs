// Generates the Home Screen icons with Node built-ins only (zlib for PNG).
// Run: node scripts/make-icons.mjs
// Design: four rounded squares in the quadrant accent colors, in grid order,
// on an opaque white background (iOS fills transparent pixels with black).

import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const COLORS = [[0xd9, 0x3f, 0x3f], [0x2f, 0x6f, 0xdb], [0xc9, 0x8a, 0x0b], [0x6b, 0x72, 0x80]]; // Q1..Q4
const BACKGROUND = [255, 255, 255];
const SAMPLES = 4; // 4×4 supersampling per pixel for smooth corners

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

export function encodePng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB, no alpha
  const stride = width * 3, raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride); // filter byte 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function drawIcon(size) {
  const margin = 0.16 * size, gap = 0.06 * size;
  const tile = (size - 2 * margin - gap) / 2, r = 0.22 * tile;
  const starts = [margin, margin + tile + gap];
  const tiles = [0, 1, 2, 3].map(i => ({ x0: starts[i % 2], y0: starts[i >> 1], color: COLORS[i] }));
  const inRoundedSquare = (px, py, { x0, y0 }) => {
    const x1 = x0 + tile, y1 = y0 + tile;
    if (px < x0 || px > x1 || py < y0 || py > y1) return false;
    const dx = Math.max(x0 + r - px, 0, px - (x1 - r)), dy = Math.max(y0 + r - py, 0, py - (y1 - r));
    return dx * dx + dy * dy <= r * r;
  };
  const rgb = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < SAMPLES; j++) {
        for (let i = 0; i < SAMPLES; i++) {
          const px = x + (i + 0.5) / SAMPLES, py = y + (j + 0.5) / SAMPLES;
          const hit = tiles.find(t => inRoundedSquare(px, py, t));
          const c = hit ? hit.color : BACKGROUND;
          for (let k = 0; k < 3; k++) sum[k] += c[k];
        }
      }
      for (let k = 0; k < 3; k++) rgb[(y * size + x) * 3 + k] = Math.round(sum[k] / (SAMPLES * SAMPLES));
    }
  }
  return rgb;
}

const outDir = new URL('../icons/', import.meta.url);
mkdirSync(outDir, { recursive: true });
for (const [name, size] of [['apple-touch-icon-180', 180], ['icon-192', 192], ['icon-512', 512]]) {
  writeFileSync(new URL(`${name}.png`, outDir), encodePng(size, size, drawIcon(size)));
  console.log(`icons/${name}.png`);
}
