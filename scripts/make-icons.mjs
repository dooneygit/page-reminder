// Generates the extension icons: a rounded indigo square with a white dot.
// Run with `node scripts/make-icons.mjs` after changing the look.
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const BG = [79, 70, 229];
const FG = [255, 255, 255];

function pixels(size) {
  const radius = size * 0.22;
  const dot = size * 0.26;
  const c = (size - 1) / 2;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [0]; // PNG filter type: none
    for (let x = 0; x < size; x++) {
      const dx = Math.max(radius - 0.5 - x, x - (size - radius - 0.5), 0);
      const dy = Math.max(radius - 0.5 - y, y - (size - radius - 0.5), 0);
      const outside = Math.hypot(dx, dy) > radius;
      const inDot = Math.hypot(x - c, y - c) <= dot;
      if (outside) row.push(0, 0, 0, 0);
      else row.push(...(inDot ? FG : BG), 255);
    }
    rows.push(Buffer.from(row));
  }
  return Buffer.concat(rows);
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function png(size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(pixels(size), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 48, 128]) {
  const path = new URL(`../public/icons/icon${size}.png`, import.meta.url);
  writeFileSync(path, png(size));
}
