// Generates PNG app icons with zero dependencies (raw PNG encoder via zlib).
// Design: dark navy rounded square, orange "dragon ball" circle with a star and a card outline.
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x / size, y / size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function inStar(px, py, cx, cy, R, r) {
  // 5-point star polygon test
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? R : r;
    pts.push([cx + rad * Math.cos(ang), cy + rad * Math.sin(ang)]);
  }
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function icon(maskable) {
  return (x, y) => {
    const bg = [11, 16, 32, 255];
    // rounded-square mask for non-maskable icons
    if (!maskable) {
      const m = 0.18, dx = Math.max(m - x, 0, x - (1 - m)), dy = Math.max(m - y, 0, y - (1 - m));
      if (dx * dx + dy * dy > m * m) return [0, 0, 0, 0];
    }
    const s = maskable ? 0.8 : 1; // keep safe zone for maskable
    const u = (x - 0.5) / s + 0.5, v = (y - 0.5) / s + 0.5;
    // card outline (tilted rectangle behind the ball)
    const cu = u - 0.62, cv = v - 0.4, a = 0.26;
    const ru = cu * Math.cos(a) + cv * Math.sin(a), rv = -cu * Math.sin(a) + cv * Math.cos(a);
    const inCard = Math.abs(ru) < 0.17 && Math.abs(rv) < 0.24;
    const inCardInner = Math.abs(ru) < 0.145 && Math.abs(rv) < 0.215;
    const d = Math.hypot(u - 0.45, v - 0.55);
    if (d < 0.27) {
      if (inStar(u, v, 0.45, 0.55, 0.12, 0.05)) return [220, 38, 38, 255];
      const shade = Math.max(0, 1 - Math.hypot(u - 0.38, v - 0.46) * 2.2);
      return [Math.min(255, 249 + shade * 6), Math.min(255, 115 + shade * 110), Math.min(255, 22 + shade * 120), 255];
    }
    if (d < 0.29) return bg;
    if (inCard && !inCardInner) return [226, 232, 240, 255];
    if (inCardInner) return [30, 58, 138, 255];
    return bg;
  };
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", png(192, icon(false)));
writeFileSync("public/icons/icon-512.png", png(512, icon(false)));
writeFileSync("public/icons/icon-512-maskable.png", png(512, icon(true)));
writeFileSync("public/icons/apple-touch-icon.png", png(180, icon(true)));
writeFileSync("src/app/icon.png", png(64, icon(false)));
console.log("icons written");
