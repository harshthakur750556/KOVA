import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = process.cwd();
const iconsDir = path.join(rootDir, 'build', 'icons');
const linuxDir = path.join(iconsDir, 'linux');
const androidDir = path.join(iconsDir, 'android');

// Precomputed CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter: None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function setPixelBlend(rgba, width, height, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width || y >= height || a <= 0) return;
  const idx = (y * width + x) * 4;
  const alpha = Math.min(1, Math.max(0, a));
  const dstA = rgba[idx + 3] / 255;
  const outA = alpha + dstA * (1 - alpha);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * alpha + rgba[idx] * dstA * (1 - alpha)) / outA);
  rgba[idx + 1] = Math.round((g * alpha + rgba[idx + 1] * dstA * (1 - alpha)) / outA);
  rgba[idx + 2] = Math.round((b * alpha + rgba[idx + 2] * dstA * (1 - alpha)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

// Signed distance to a rounded rectangle centered at (cx, cy) with half-sizes (hx, hy) and corner radius r
function roundedRectSdf(px, py, cx, cy, hx, hy, radius) {
  const dx = Math.abs(px - cx) - (hx - radius);
  const dy = Math.abs(py - cy) - (hy - radius);
  const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return out + inside - radius;
}

// KOVA vertical figure-8 voxel emblem matching the uploaded KOVA logo (4 cols x 8 rows)
const KOVA_LOGO_VOXELS = [
  // Upper white loop
  { col: 1, row: 0, accent: false },
  { col: 2, row: 0, accent: false },
  { col: 0, row: 1, accent: false },
  { col: 3, row: 1, accent: false },
  { col: 0, row: 2, accent: false },
  { col: 3, row: 2, accent: false },
  // Center twist (white + orange crossover)
  { col: 1, row: 3, accent: false },
  { col: 2, row: 3, accent: true },
  { col: 1, row: 4, accent: true },
  { col: 2, row: 4, accent: false },
  // Lower vibrant orange loop
  { col: 0, row: 5, accent: true },
  { col: 3, row: 5, accent: true },
  { col: 0, row: 6, accent: true },
  { col: 3, row: 6, accent: true },
  { col: 1, row: 7, accent: true },
  { col: 2, row: 7, accent: true },
];

function renderKovaIconRgba(width, height, options = {}) {
  const {
    shape = 'square', // 'square' | 'round' | 'foreground'
    paddingRatio = 0.14,
  } = options;

  const rgba = Buffer.alloc(width * height * 4);
  const minDim = Math.min(width, height);
  const cxBg = width / 2;
  const cyBg = height / 2;

  // 1. Background fill
  if (shape !== 'foreground') {
    const bgRadius = shape === 'round' ? minDim / 2 : minDim * 0.2;
    const halfW = width / 2;
    const halfH = height / 2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let cov = 1;
        if (shape === 'round') {
          const d = Math.hypot(x + 0.5 - cxBg, y + 0.5 - cyBg) - (minDim / 2 - 0.5);
          cov = Math.max(0, Math.min(1, 0.5 - d));
        } else if (width === height && bgRadius > 0) {
          const d = roundedRectSdf(x + 0.5, y + 0.5, cxBg, cyBg, halfW - 0.25, halfH - 0.25, bgRadius);
          cov = Math.max(0, Math.min(1, 0.5 - d));
        }
        if (cov > 0) {
          setPixelBlend(rgba, width, height, x, y, 5, 6, 10, cov);
        }
      }
    }
  }

  // 2. Render 16 crisp anti-aliased rounded voxel blocks
  const availH = minDim * (1 - paddingRatio * 2);
  const cell = availH / 8;
  const blockSize = cell * 0.84;
  const halfBlock = blockSize / 2;
  const cornerR = Math.max(1, blockSize * 0.24);
  const gridLeft = cxBg - cell * 2;
  const gridTop = cyBg - cell * 4;

  for (const v of KOVA_LOGO_VOXELS) {
    const bx = gridLeft + (v.col + 0.5) * cell;
    const by = gridTop + (v.row + 0.5) * cell;
    const [r, g, b] = v.accent ? [255, 98, 26] : [255, 255, 255];

    const x0 = Math.max(0, Math.floor(bx - halfBlock - 2));
    const x1 = Math.min(width - 1, Math.ceil(bx + halfBlock + 2));
    const y0 = Math.max(0, Math.floor(by - halfBlock - 2));
    const y1 = Math.min(height - 1, Math.ceil(by + halfBlock + 2));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = roundedRectSdf(x + 0.5, y + 0.5, bx, by, halfBlock, halfBlock, cornerR);
        const cov = Math.max(0, Math.min(1, 0.5 - d));
        if (cov > 0) {
          setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
        }
      }
    }
  }

  return rgba;
}

function encodeIcoBmpDib(width, height, rgba) {
  const headerSize = 40;
  const pixelBytes = width * height * 4;
  const maskRowStride = Math.ceil(width / 32) * 4;
  const maskBytes = maskRowStride * height;
  const buf = Buffer.alloc(headerSize + pixelBytes + maskBytes);

  // BITMAPINFOHEADER
  buf.writeUInt32LE(headerSize, 0);
  buf.writeInt32LE(width, 4);
  buf.writeInt32LE(height * 2, 8); // ICO DIB height includes XOR + AND masks
  buf.writeUInt16LE(1, 12); // planes
  buf.writeUInt16LE(32, 14); // bpp
  buf.writeUInt32LE(0, 16); // BI_RGB (uncompressed)
  buf.writeUInt32LE(pixelBytes + maskBytes, 20);

  // Bottom-up BGRA pixel data + 1-bit AND transparency mask
  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = headerSize + y * width * 4;
    const maskRow = headerSize + pixelBytes + y * maskRowStride;
    for (let x = 0; x < width; x++) {
      const r = rgba[srcRow + x * 4];
      const g = rgba[srcRow + x * 4 + 1];
      const b = rgba[srcRow + x * 4 + 2];
      const a = rgba[srcRow + x * 4 + 3];
      buf[dstRow + x * 4] = b;
      buf[dstRow + x * 4 + 1] = g;
      buf[dstRow + x * 4 + 2] = r;
      buf[dstRow + x * 4 + 3] = a;
      if (a < 128) {
        buf[maskRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return buf;
}

function buildMultiResIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, payload } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // palette
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(payload.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += payload.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.payload)]);
}

function writePng(filePath, width, height, options) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const rgba = renderKovaIconRgba(width, height, options);
  const png = encodePngRgba(width, height, rgba);
  fs.writeFileSync(filePath, png);
  return { png, rgba };
}

// 1. Desktop Master PNG + Multi-Res Windows ICO (16..128px DIB BMP + 256px PNG for NSIS & Windows Explorer)
fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(linuxDir, { recursive: true });

const linuxSizes = [16, 32, 48, 64, 128, 256, 512];
const icoSizes = new Set([16, 32, 48, 64, 128, 256]);
const icoEntries = [];

for (const size of linuxSizes) {
  const { png, rgba } = writePng(path.join(linuxDir, `${size}x${size}.png`), size, size, {
    shape: 'square',
    paddingRatio: 0.13,
  });
  if (size === 512) {
    fs.writeFileSync(path.join(iconsDir, 'icon.png'), png);
  }
  if (icoSizes.has(size)) {
    icoEntries.push({
      size,
      payload: size >= 256 ? png : encodeIcoBmpDib(size, size, rgba),
    });
  }
}

fs.writeFileSync(path.join(iconsDir, 'icon.ico'), buildMultiResIco(icoEntries));

// 2. Android Adaptive Launcher, Round, Foreground & Splash Assets across all DPIs
const androidMipmaps = [
  { density: 'mdpi', size: 48, fgSize: 108 },
  { density: 'hdpi', size: 72, fgSize: 162 },
  { density: 'xhdpi', size: 96, fgSize: 216 },
  { density: 'xxhdpi', size: 144, fgSize: 324 },
  { density: 'xxxhdpi', size: 192, fgSize: 432 },
];

for (const { density, size, fgSize } of androidMipmaps) {
  const dir = path.join(androidDir, `mipmap-${density}`);
  writePng(path.join(dir, 'ic_launcher.png'), size, size, {
    shape: 'square',
    paddingRatio: 0.14,
  });
  writePng(path.join(dir, 'ic_launcher_round.png'), size, size, {
    shape: 'round',
    paddingRatio: 0.18,
  });
  writePng(path.join(dir, 'ic_launcher_foreground.png'), fgSize, fgSize, {
    shape: 'foreground',
    paddingRatio: 0.27,
  });
}

writePng(path.join(androidDir, 'splash.png'), 720, 1280, {
  shape: 'square',
  paddingRatio: 0.34,
});

console.log('Generated KOVA desktop (.ico, .png, Linux icon set) and Android adaptive icons in build/icons/.');
