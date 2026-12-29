import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Generates clean, valid PNG app icons (192x192, 512x512, 180x180) with zero dependencies.
 */
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));

  // Colors
  const bg = [15, 118, 110]; // teal-700
  const bgDark = [17, 94, 89]; // teal-800
  const white = [255, 255, 255];
  const mint = [153, 246, 228];

  const cx = size * 0.5;
  const rCorner = size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // no filter
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const nx = x / size;
      const ny = y / size;

      // Rounded rect alpha
      const dx = Math.max(0, Math.abs(x - cx) - (size * 0.5 - rCorner));
      const dy = Math.max(0, Math.abs(y - cx) - (size * 0.5 - rCorner));
      const cornerDist = Math.hypot(dx, dy);
      if (cornerDist > rCorner) {
        raw[px + 3] = 0;
        continue;
      }

      // Subtle vertical teal gradient
      const mix = ny;
      let r = Math.round(bg[0] * (1 - mix) + bgDark[0] * mix);
      let g = Math.round(bg[1] * (1 - mix) + bgDark[1] * mix);
      let b = Math.round(bg[2] * (1 - mix) + bgDark[2] * mix);

      // Subtle border ring
      const bx = Math.abs(nx - 0.5);
      const by = Math.abs(ny - 0.5);
      if (bx > 0.42 || by > 0.42) {
        // soft edge highlight
        const dEdge = Math.max(bx, by);
        if (dEdge > 0.42 && dEdge < 0.435) {
          r = Math.round(r * 0.72 + mint[0] * 0.28);
          g = Math.round(g * 0.72 + mint[1] * 0.28);
          b = Math.round(b * 0.72 + mint[2] * 0.28);
        }
      }

      // White medical badge circle + shield-like drop
      const dTop = Math.hypot(nx - 0.5, ny - 0.39);
      const inDrop = dTop < 0.165 || (ny >= 0.39 && ny <= 0.62 && Math.abs(nx - 0.5) < (0.62 - ny) * 0.71);
      if (inDrop) {
        r = white[0];
        g = white[1];
        b = white[2];
      }

      // Teal cross inside drop
      const inCrossV = Math.abs(nx - 0.5) < 0.028 && Math.abs(ny - 0.395) < 0.088;
      const inCrossH = Math.abs(nx - 0.5) < 0.088 && Math.abs(ny - 0.395) < 0.028;
      if (inCrossV || inCrossH) {
        r = bg[0];
        g = bg[1];
        b = bg[2];
      }

      // Bottom handover smile/arc
      const arcDist = Math.hypot(nx - 0.5, (ny - 0.42) * 1.15);
      if (ny > 0.69 && arcDist > 0.35 && arcDist < 0.405 && Math.abs(nx - 0.5) < 0.25) {
        r = mint[0];
        g = mint[1];
        b = mint[2];
      }
      // Side dots representing shifting doctors
      if (Math.hypot(nx - 0.34, ny - 0.70) < 0.03 || Math.hypot(nx - 0.66, ny - 0.70) < 0.03) {
        r = mint[0];
        g = mint[1];
        b = mint[2];
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });
for (const [name, size] of [
  ['pwa-192.png', 192],
  ['pwa-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  fs.writeFileSync(path.join(outDir, name), renderIconPng(size));
  console.log('Generated', name, `${size}x${size}`);
}
