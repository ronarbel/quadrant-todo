// The Home Screen icons: opaque PNGs (iOS turns transparency black) showing
// the four quadrant colors in grid order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

// Minimal reader for the PNGs scripts/make-icons.mjs writes: 8-bit RGB, filter 0 on every row.
function readPng(path) {
  const buf = readFileSync(new URL(`../${path}`, import.meta.url));
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20), colorType = buf[25];
  const idat = [];
  for (let off = 8; off < buf.length;) {
    const len = buf.readUInt32BE(off), type = buf.toString('latin1', off + 4, off + 8);
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = 1 + width * 3;
  const pixel = (x, y) => { const i = y * stride + 1 + x * 3; return [raw[i], raw[i + 1], raw[i + 2]]; };
  return { width, height, colorType, pixel };
}

test('icons are opaque RGB PNGs at 180, 192 and 512', () => {
  for (const [f, n] of [['apple-touch-icon-180', 180], ['icon-192', 192], ['icon-512', 512]]) {
    const p = readPng(`icons/${f}.png`);
    assert.deepEqual([p.width, p.height, p.colorType], [n, n, 2], f);
  }
});
test('icon shows the four quadrant colors in grid order on white', () => {
  const p = readPng('icons/icon-512.png');
  assert.deepEqual(p.pixel(154, 154), [0xd9, 0x3f, 0x3f]);
  assert.deepEqual(p.pixel(358, 154), [0x2f, 0x6f, 0xdb]);
  assert.deepEqual(p.pixel(154, 358), [0xc9, 0x8a, 0x0b]);
  assert.deepEqual(p.pixel(358, 358), [0x6b, 0x72, 0x80]);
  assert.deepEqual(p.pixel(2, 2), [255, 255, 255]);
  assert.deepEqual(p.pixel(256, 256), [255, 255, 255]);
});
