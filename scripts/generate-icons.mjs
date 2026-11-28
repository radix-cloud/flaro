import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const start = y * (size * 4 + 1);
    raw[start] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * size * 4, size * 4).copy(raw, start + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function roundedAlpha(x, y, size, radius, inset) {
  const left = inset;
  const top = inset;
  const right = size - inset - 1;
  const bottom = size - inset - 1;
  if (x < left || y < top || x > right || y > bottom) return 0;
  let cx = x;
  let cy = y;
  if (x < left + radius && y < top + radius) {
    cx = left + radius;
    cy = top + radius;
  } else if (x > right - radius && y < top + radius) {
    cx = right - radius;
    cy = top + radius;
  } else if (x < left + radius && y > bottom - radius) {
    cx = left + radius;
    cy = bottom - radius;
  } else if (x > right - radius && y > bottom - radius) {
    cx = right - radius;
    cy = bottom - radius;
  } else {
    return 255;
  }
  const dist = Math.hypot(x - cx, y - cy);
  if (dist <= radius - 0.6) return 255;
  if (dist >= radius + 0.6) return 0;
  return Math.round(255 * (1 - (dist - (radius - 0.6)) / 1.2));
}

function inLetterF(x, y, size) {
  const left = size * 0.31;
  const top = size * 0.23;
  const thick = size * 0.115;
  const stem = x >= left && x <= left + thick && y >= top && y <= size * 0.77;
  const bar = x >= left && x <= size * 0.7 && y >= top && y <= top + thick;
  const mid = x >= left && x <= size * 0.6 && y >= size * 0.46 && y <= size * 0.46 + thick * 0.9;
  return stem || bar || mid;
}

function draw(size, maskable) {
  const rgba = new Uint8Array(size * size * 4);
  const inset = maskable ? 0 : size * 0.04;
  const radius = maskable ? 0 : size * 0.22;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const alpha = maskable ? 255 : roundedAlpha(x, y, size, radius, inset);
      const i = (y * size + x) * 4;
      if (alpha === 0) continue;
      const t = x / size * 0.62 + y / size * 0.38;
      let r = lerp(88, 34, t);
      let g = lerp(78, 196, t);
      let b = lerp(255, 238, t);
      const glow = Math.max(0, x / size * 0.7 + y / size * 0.45 - 0.55);
      r = lerp(r, 232, glow);
      g = lerp(g, 90, glow * 0.45);
      b = lerp(b, 246, glow * 0.35);
      if (inLetterF(x, y, size)) {
        r = 255;
        g = 255;
        b = 255;
      }
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = alpha;
    }
  }
  return png(size, rgba);
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", draw(192, false));
writeFileSync("public/icons/icon-512.png", draw(512, false));
writeFileSync("public/icons/icon-maskable-512.png", draw(512, true));
writeFileSync("public/icons/apple-touch-icon.png", draw(180, true));
writeFileSync("app/icon.png", draw(512, false));
console.log("icons written");
