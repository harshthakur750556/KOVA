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

const SUNRISE_STOPS = [
  { t: 0.0, r: 253, g: 216, b: 190 }, // #fdd8be soft warm peach
  { t: 0.28, r: 250, g: 226, b: 209 }, // #fae2d1 apricot cream
  { t: 0.52, r: 230, g: 234, b: 236 }, // #e6eaec neutral mist
  { t: 0.76, r: 208, g: 231, b: 246 }, // #d0e7f6 powder sky
  { t: 1.0, r: 191, g: 225, b: 248 }, // #bfe1f8 pastel sky blue
];

function sampleSunriseGradient(tNorm) {
  const t = Math.max(0, Math.min(1, tNorm));
  for (let i = 0; i < SUNRISE_STOPS.length - 1; i++) {
    const a = SUNRISE_STOPS[i];
    const b = SUNRISE_STOPS[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
      return [
        a.r + (b.r - a.r) * u,
        a.g + (b.g - a.g) * u,
        a.b + (b.b - a.b) * u,
      ];
    }
  }
  const last = SUNRISE_STOPS[SUNRISE_STOPS.length - 1];
  return [last.r, last.g, last.b];
}

function renderKovaIconRgba(width, height, options = {}) {
  const {
    shape = 'square', // 'square' | 'round' | 'foreground' | 'fullbleed'
    paddingRatio = 0.1,
    cornerRadiusRatio = 0.2,
  } = options;

  const rgba = Buffer.alloc(width * height * 4);
  const minDim = Math.min(width, height);
  const cxBg = width / 2;
  const cyBg = height / 2;

  // 1. Background fill: soft pastel sunrise-to-sky vertical linear gradient
  if (shape !== 'foreground') {
    const bgRadius =
      shape === 'fullbleed' ? 0 : shape === 'round' ? minDim / 2 : minDim * cornerRadiusRatio;
    const halfW = width / 2;
    const halfH = height / 2;
    for (let y = 0; y < height; y++) {
      const [br, bg, bb] = sampleSunriseGradient((y + 0.5) / height);
      for (let x = 0; x < width; x++) {
        let cov = 1;
        if (shape === 'round') {
          const d = Math.hypot(x + 0.5 - cxBg, y + 0.5 - cyBg) - (minDim / 2 - 0.5);
          cov = Math.max(0, Math.min(1, 0.5 - d));
        } else if (bgRadius > 0) {
          const d = roundedRectSdf(x + 0.5, y + 0.5, cxBg, cyBg, halfW - 0.25, halfH - 0.25, bgRadius);
          cov = Math.max(0, Math.min(1, 0.5 - d));
        }
        if (cov > 0) {
          setPixelBlend(rgba, width, height, x, y, br, bg, bb, cov);
        }
      }
    }
  }

  // 2. Render 16 crisp sculpted rounded squircle blocks with soft shadow & inner rim
  const availH = minDim * (1 - paddingRatio * 2);
  const cell = availH / 8;
  const blockSize = cell * 0.8;
  const halfBlock = blockSize / 2;
  const cornerR = Math.max(1, blockSize * 0.23);
  const gridLeft = cxBg - cell * 2;
  const gridTop = cyBg - cell * 4;
  const shadowOffY = Math.max(0.6, blockSize * 0.06);
  const shadowBlur = Math.max(1.0, blockSize * 0.14);
  const borderW = Math.max(0.6, blockSize * 0.045);

  for (const v of KOVA_LOGO_VOXELS) {
    const bx = gridLeft + (v.col + 0.5) * cell;
    const by = gridTop + (v.row + 0.5) * cell;

    // Soft ambient shadow behind each tile
    if (shape !== 'foreground' && width >= 32) {
      const sx0 = Math.max(0, Math.floor(bx - halfBlock - shadowBlur * 1.6));
      const sx1 = Math.min(width - 1, Math.ceil(bx + halfBlock + shadowBlur * 1.6));
      const sy0 = Math.max(0, Math.floor(by + shadowOffY - halfBlock - shadowBlur * 1.4));
      const sy1 = Math.min(height - 1, Math.ceil(by + shadowOffY + halfBlock + shadowBlur * 1.8));
      for (let y = sy0; y <= sy1; y++) {
        for (let x = sx0; x <= sx1; x++) {
          const sd = roundedRectSdf(x + 0.5, y + 0.5, bx, by + shadowOffY, halfBlock * 0.98, halfBlock * 0.98, cornerR);
          if (sd > shadowBlur * 1.8) continue;
          const t = Math.max(0, sd / shadowBlur);
          const sa = (v.accent ? 0.2 : 0.15) * Math.exp(-t * t * 1.45);
          if (sa > 0.004) {
            setPixelBlend(rgba, width, height, x, y, v.accent ? 156 : 112, v.accent ? 84 : 98, v.accent ? 52 : 88, sa);
          }
        }
      }
    }

    const x0 = Math.max(0, Math.floor(bx - halfBlock - 2));
    const x1 = Math.min(width - 1, Math.ceil(bx + halfBlock + 2));
    const y0 = Math.max(0, Math.floor(by - halfBlock - 2));
    const y1 = Math.min(height - 1, Math.ceil(by + halfBlock + 2));

    for (let y = y0; y <= y1; y++) {
      const vy = Math.max(0, Math.min(1, (y + 0.5 - (by - halfBlock)) / Math.max(1, blockSize)));
      const [fr, fg, fb] = v.accent
        ? [251 - 6 * vy, 160 - 22 * vy, 110 - 26 * vy] // #fba06e -> #f58a54
        : [255 - 7 * vy, 255 - 11 * vy, 255 - 15 * vy]; // #ffffff -> #f8f4f0
      const [er, eg, eb] = v.accent ? [233, 125, 72] : [235, 228, 221];

      for (let x = x0; x <= x1; x++) {
        const d = roundedRectSdf(x + 0.5, y + 0.5, bx, by, halfBlock, halfBlock, cornerR);
        const cov = Math.max(0, Math.min(1, 0.5 - d));
        if (cov > 0) {
          const isRim = d > -borderW && width >= 32;
          const rimMix = isRim ? Math.max(0, Math.min(1, (d + borderW) / borderW)) * 0.85 : 0;
          const r = fr + (er - fr) * rimMix;
          const g = fg + (eg - fg) * rimMix;
          const b = fb + (eb - fb) * rimMix;
          setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
        }
      }
    }
  }

  // 3. Optional crisp Beta Clone badge (bottom-right safe zone corner dot/bar for Android side-by-side testing)
  if (options.betaBadge) {
    const safeOffset = shape === 'foreground' ? minDim * 0.23 : minDim * 0.08;
    const badgeW = Math.max(6, minDim * (shape === 'foreground' ? 0.2 : 0.26));
    const badgeH = Math.max(4, minDim * (shape === 'foreground' ? 0.1 : 0.13));
    const bx = width - safeOffset - badgeW / 2;
    const by = height - safeOffset - badgeH / 2;
    const br = Math.max(1.5, badgeH * 0.35);
    const x0 = Math.max(0, Math.floor(bx - badgeW / 2 - 2));
    const x1 = Math.min(width - 1, Math.ceil(bx + badgeW / 2 + 2));
    const y0 = Math.max(0, Math.floor(by - badgeH / 2 - 2));
    const y1 = Math.min(height - 1, Math.ceil(by + badgeH / 2 + 2));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = roundedRectSdf(x + 0.5, y + 0.5, bx, by, badgeW / 2, badgeH / 2, br);
        const cov = Math.max(0, Math.min(1, 0.5 - d));
        if (cov > 0) {
          setPixelBlend(rgba, width, height, x, y, 255, 98, 26, cov);
        }
      }
    }
    // Crisp inner cyan/white "B" pixel glyph blocks inside the Beta marker
    const dotSize = Math.max(1.5, badgeH * 0.34);
    const offsets = [-badgeW * 0.2, 0, badgeW * 0.2];
    for (const ox of offsets) {
      const dx0 = Math.max(0, Math.floor(bx + ox - dotSize / 2 - 1));
      const dx1 = Math.min(width - 1, Math.ceil(bx + ox + dotSize / 2 + 1));
      const dy0 = Math.max(0, Math.floor(by - dotSize / 2 - 1));
      const dy1 = Math.min(height - 1, Math.ceil(by + dotSize / 2 + 1));
      for (let y = dy0; y <= dy1; y++) {
        for (let x = dx0; x <= dx1; x++) {
          const d = roundedRectSdf(x + 0.5, y + 0.5, bx + ox, by, dotSize / 2, dotSize / 2, dotSize * 0.3);
          const cov = Math.max(0, Math.min(1, 0.5 - d));
          if (cov > 0) {
            setPixelBlend(rgba, width, height, x, y, 255, 255, 255, cov);
          }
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
const isBetaClone =
  process.env.KOVA_BETA_CLONE === '1' ||
  process.env.KOVA_BETA_CLONE === 'true' ||
  process.env.NEXT_PUBLIC_KOVA_BETA_BUILD === '1';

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
    betaBadge: isBetaClone,
  });
  writePng(path.join(dir, 'ic_launcher_round.png'), size, size, {
    shape: 'round',
    paddingRatio: 0.18,
    betaBadge: isBetaClone,
  });
  writePng(path.join(dir, 'ic_launcher_foreground.png'), fgSize, fgSize, {
    shape: 'foreground',
    paddingRatio: 0.27,
    betaBadge: isBetaClone,
  });
}

function segmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function triangleSignedDist(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;
  const pq0 = Math.max(0, Math.min(1, (v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y)));
  const pq1 = Math.max(0, Math.min(1, (v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y)));
  const pq2 = Math.max(0, Math.min(1, (v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y)));
  const s = Math.sign(e0x * e2y - e0y * e2x) || 1;
  const d0x = v0x - e0x * pq0, d0y = v0y - e0y * pq0;
  const d1x = v1x - e1x * pq1, d1y = v1y - e1y * pq1;
  const d2x = v2x - e2x * pq2, d2y = v2y - e2y * pq2;
  const d0 = d0x * d0x + d0y * d0y;
  const d1 = d1x * d1x + d1y * d1y;
  const d2 = d2x * d2x + d2y * d2y;
  const c0 = s * (v0x * e0y - v0y * e0x);
  const c1 = s * (v1x * e1y - v1y * e1x);
  const c2 = s * (v2x * e2y - v2y * e2x);
  const minDist = Math.sqrt(Math.min(d0, d1, d2));
  const minCross = Math.min(c0, c1, c2);
  return minCross >= 0 ? -minDist : minDist;
}

function fillRoundedRect(rgba, width, height, cx, cy, hx, hy, radius, color, alpha = 1) {
  const x0 = Math.max(0, Math.floor(cx - hx - 2));
  const x1 = Math.min(width - 1, Math.ceil(cx + hx + 2));
  const y0 = Math.max(0, Math.floor(cy - hy - 2));
  const y1 = Math.min(height - 1, Math.ceil(cy + hy + 2));
  const [r, g, b] = color;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = roundedRectSdf(x + 0.5, y + 0.5, cx, cy, hx, hy, radius);
      const cov = Math.max(0, Math.min(1, 0.5 - d)) * alpha;
      if (cov > 0) setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
    }
  }
}

function strokeRoundedRect(rgba, width, height, cx, cy, hx, hy, radius, thickness, color, alpha = 1) {
  const pad = thickness + 2;
  const x0 = Math.max(0, Math.floor(cx - hx - pad));
  const x1 = Math.min(width - 1, Math.ceil(cx + hx + pad));
  const y0 = Math.max(0, Math.floor(cy - hy - pad));
  const y1 = Math.min(height - 1, Math.ceil(cy + hy + pad));
  const halfT = thickness / 2;
  const [r, g, b] = color;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.abs(roundedRectSdf(x + 0.5, y + 0.5, cx, cy, hx, hy, radius)) - halfT;
      const cov = Math.max(0, Math.min(1, 0.5 - d)) * alpha;
      if (cov > 0) setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
    }
  }
}

function drawCapsuleLine(rgba, width, height, x1, y1, x2, y2, radius, color, alpha = 1) {
  const pad = Math.ceil(radius + 2);
  const x0 = Math.max(0, Math.floor(Math.min(x1, x2) - pad));
  const xMax = Math.min(width - 1, Math.ceil(Math.max(x1, x2) + pad));
  const y0 = Math.max(0, Math.floor(Math.min(y1, y2) - pad));
  const yMax = Math.min(height - 1, Math.ceil(Math.max(y1, y2) + pad));
  const [r, g, b] = color;
  for (let y = y0; y <= yMax; y++) {
    for (let x = x0; x <= xMax; x++) {
      const d = segmentDist(x + 0.5, y + 0.5, x1, y1, x2, y2) - radius;
      const cov = Math.max(0, Math.min(1, 0.5 - d)) * alpha;
      if (cov > 0) setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
    }
  }
}

function drawTriangle(rgba, width, height, ax, ay, bx, by, cx, cy, color, alpha = 1) {
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 2));
  const x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx) + 2));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 2));
  const y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy) + 2));
  const [r, g, b] = color;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = triangleSignedDist(x + 0.5, y + 0.5, ax, ay, bx, by, cx, cy);
      const cov = Math.max(0, Math.min(1, 0.5 - d)) * alpha;
      if (cov > 0) setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
    }
  }
}

function renderWidgetPreviewRgba(width = 640, height = 320) {
  const rgba = Buffer.alloc(width * height * 4);
  const cxCard = width / 2;
  const cyCard = height / 2;
  const cardHx = width / 2 - 8;
  const cardHy = height / 2 - 8;
  const cardR = 40;

  // 1. Dark editorial obsidian card (#0C0D12) with subtle vertical sheen & warm terracotta ambient glow
  for (let y = 0; y < height; y++) {
    const ty = y / height;
    for (let x = 0; x < width; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const d = roundedRectSdf(px, py, cxCard, cyCard, cardHx, cardHy, cardR);
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov <= 0) continue;

      let r = 18 - 6 * ty;
      let g = 19 - 6 * ty;
      let b = 26 - 8 * ty;

      // Soft warm glow behind orange play button and active waveform
      const gpX = (px - 156) / 150;
      const gpY = (py - 252) / 96;
      const gwX = (px - 290) / 190;
      const gwY = (py - 184) / 52;
      const glowPlay = Math.exp(-(gpX * gpX + gpY * gpY));
      const glowWave = Math.exp(-(gwX * gwX + gwY * gwY));
      const glow = glowPlay * 0.13 + glowWave * 0.08;
      r = Math.min(255, r + 255 * glow);
      g = Math.min(255, g + 98 * glow);
      b = Math.min(255, b + 16 * glow);

      setPixelBlend(rgba, width, height, x, y, r, g, b, cov);

      // Subtle #22FFFFFF border (1.5px stroke around card edge)
      const borderD = Math.abs(d + 0.75) - 0.75;
      const borderCov = Math.max(0, Math.min(1, 0.5 - borderD)) * (0x22 / 255);
      if (borderCov > 0) {
        setPixelBlend(rgba, width, height, x, y, 255, 255, 255, borderCov);
      }
    }
  }

  // 2. Top-left orange KOVA badge with crisp white voxel figure-8 mark
  const badgeCx = 62;
  const badgeCy = 60;
  const badgeHalf = 23;
  for (let y = badgeCy - badgeHalf - 2; y <= badgeCy + badgeHalf + 2; y++) {
    for (let x = badgeCx - badgeHalf - 2; x <= badgeCx + badgeHalf + 2; x++) {
      const d = roundedRectSdf(x + 0.5, y + 0.5, badgeCx, badgeCy, badgeHalf, badgeHalf, 13);
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov <= 0) continue;
      const t = Math.max(0, Math.min(1, (x - (badgeCx - badgeHalf) + (y - (badgeCy - badgeHalf))) / (badgeHalf * 4)));
      const r = 255 - 23 * t;
      const g = 108 - 10 * t;
      const b = 12 + 38 * t;
      setPixelBlend(rgba, width, height, x, y, r, g, b, cov);
    }
  }
  const vCell = 3.9;
  const vBlock = vCell * 0.84;
  const vHalf = vBlock / 2;
  for (const v of KOVA_LOGO_VOXELS) {
    const vx = badgeCx - vCell * 2 + (v.col + 0.5) * vCell;
    const vy = badgeCy - vCell * 4 + (v.row + 0.5) * vCell;
    fillRoundedRect(rgba, width, height, vx, vy, vHalf, vHalf, 0.75, [255, 255, 255], v.accent ? 0.98 : 0.82);
  }

  // Playlist / status pills beside badge
  fillRoundedRect(rgba, width, height, 154, 53, 56, 7.5, 7.5, [255, 255, 255], 0.10);
  fillRoundedRect(rgba, width, height, 138, 53, 28, 3.5, 3.5, [232, 111, 63], 0.9);
  fillRoundedRect(rgba, width, height, 184, 53, 14, 3.5, 3.5, [255, 255, 255], 0.35);
  fillRoundedRect(rgba, width, height, 132, 70, 34, 4, 4, [138, 141, 152], 0.55);

  // Top-right frosted action chips (queue + open app)
  const queueBtnCx = 532;
  const openBtnCx = 582;
  const topBtnCy = 58;
  fillRoundedRect(rgba, width, height, queueBtnCx, topBtnCy, 19, 19, 12, [255, 255, 255], 0.08);
  strokeRoundedRect(rgba, width, height, queueBtnCx, topBtnCy, 19, 19, 12, 1.2, [255, 255, 255], 0.14);
  for (let i = -1; i <= 1; i++) {
    drawCapsuleLine(rgba, width, height, queueBtnCx - 7, topBtnCy + i * 5.2, queueBtnCx + (i === 1 ? 3 : 7), topBtnCy + i * 5.2, 1.35, [240, 238, 234], 0.88);
  }

  fillRoundedRect(rgba, width, height, openBtnCx, topBtnCy, 19, 19, 12, [255, 255, 255], 0.08);
  strokeRoundedRect(rgba, width, height, openBtnCx, topBtnCy, 19, 19, 12, 1.2, [255, 255, 255], 0.14);
  drawCapsuleLine(rgba, width, height, openBtnCx - 5, topBtnCy + 5, openBtnCx + 5, topBtnCy - 5, 1.35, [240, 238, 234], 0.88);
  drawCapsuleLine(rgba, width, height, openBtnCx - 1, topBtnCy - 5, openBtnCx + 5, topBtnCy - 5, 1.35, [240, 238, 234], 0.88);
  drawCapsuleLine(rgba, width, height, openBtnCx + 5, topBtnCy - 5, openBtnCx + 5, topBtnCy + 1, 1.35, [240, 238, 234], 0.88);

  // 3. Mock track title bar (warm white pill) & artist bar (muted grey pill)
  fillRoundedRect(rgba, width, height, 184, 114, 145, 9.5, 9.5, [245, 242, 238], 0.96);
  fillRoundedRect(rgba, width, height, 126, 142, 87, 5.5, 5.5, [138, 141, 152], 0.78);

  // Small time markers above right end of waveform/progress
  fillRoundedRect(rgba, width, height, 526, 142, 16, 4, 4, [232, 111, 63], 0.9);
  fillRoundedRect(rgba, width, height, 551, 142, 2.2, 2.2, 2.2, [255, 255, 255], 0.25);
  fillRoundedRect(rgba, width, height, 581, 142, 18, 4, 4, [138, 141, 152], 0.65);

  // 4. Smooth orange waveform curve (62% played) + rounded progress bar
  const trackLeft = 39;
  const trackRight = 601;
  const trackW = trackRight - trackLeft;
  const progress = 0.62;
  const splitX = trackLeft + trackW * progress;
  const waveCy = 180;
  const waveFn = (x) => {
    const u = (x - trackLeft) / trackW;
    const env = Math.sin(Math.PI * Math.max(0, Math.min(1, u))) ** 0.55;
    return (
      waveCy +
      (Math.sin(u * Math.PI * 10) * 10.5 +
        Math.sin(u * Math.PI * 22 + 0.9) * 4.2 +
        Math.cos(u * Math.PI * 6 - 0.4) * 3.0) *
        env
    );
  };

  for (let x = trackLeft; x <= trackRight; x++) {
    const px = x + 0.5;
    const yc = waveFn(px);
    const ycPrev = waveFn(px - 1);
    const ycNext = waveFn(px + 1);
    const slope = (ycNext - ycPrev) * 0.5;
    const norm = Math.hypot(1, slope);
    const isPlayed = px <= splitX;
    const t = (px - trackLeft) / trackW;

    const yMin = Math.max(0, Math.floor(Math.min(yc, waveCy) - 6));
    const yMax = Math.min(height - 1, Math.ceil(Math.max(yc, waveCy) + 6));
    for (let y = yMin; y <= yMax; y++) {
      const py = y + 0.5;
      const distCurve = Math.abs(py - yc) / norm;
      const strokeHalf = isPlayed ? 2.1 : 1.55;
      const strokeCov = Math.max(0, Math.min(1, strokeHalf + 0.5 - distCurve));
      if (strokeCov > 0) {
        if (isPlayed) {
          const r = 255 - 23 * t;
          const g = 98 + 13 * t;
          const b = 63 * t;
          setPixelBlend(rgba, width, height, x, y, r, g, b, strokeCov * 0.98);
        } else {
          setPixelBlend(rgba, width, height, x, y, 255, 255, 255, strokeCov * 0.24);
        }
      }
      // Subtle translucent echo ribbon under the played waveform curve
      if (isPlayed && py > yc && py <= waveCy + 14) {
        const ribAlpha = Math.max(0, 1 - (py - yc) / 22) * 0.14;
        if (ribAlpha > 0.005) {
          setPixelBlend(rgba, width, height, x, y, 255, 98, 0, ribAlpha);
        }
      }
    }
  }

  // Rounded progress bar (~62% filled)
  const barCy = 207;
  const barH = 3.6;
  fillRoundedRect(rgba, width, height, (trackLeft + trackRight) / 2, barCy, trackW / 2, barH, barH, [255, 255, 255], 0.14);
  const fillW = trackW * progress;
  for (let y = Math.floor(barCy - barH - 2); y <= Math.ceil(barCy + barH + 2); y++) {
    for (let x = Math.floor(trackLeft - 2); x <= Math.ceil(splitX + 2); x++) {
      const d = roundedRectSdf(x + 0.5, y + 0.5, trackLeft + fillW / 2, barCy, fillW / 2, barH, barH);
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov <= 0) continue;
      const t = Math.max(0, Math.min(1, (x - trackLeft) / Math.max(1, fillW)));
      setPixelBlend(rgba, width, height, x, y, 255 - 23 * t, 98 + 13 * t, 63 * t, cov);
    }
  }
  // Thumb knob at 62%
  fillRoundedRect(rgba, width, height, splitX, barCy, 9, 9, 9, [255, 98, 0], 0.28);
  fillRoundedRect(rgba, width, height, splitX, barCy, 6.5, 6.5, 6.5, [245, 242, 238], 1);

  // 5. Bottom row of rounded controls: Prev, prominent orange Play/Pause, Next, lime active Repeat pill
  const ctrlCy = 256;

  // Prev pill
  const prevCx = 71;
  fillRoundedRect(rgba, width, height, prevCx, ctrlCy, 32, 22, 22, [255, 255, 255], 0.09);
  strokeRoundedRect(rgba, width, height, prevCx, ctrlCy, 32, 22, 22, 1.2, [255, 255, 255], 0.14);
  fillRoundedRect(rgba, width, height, prevCx - 7, ctrlCy, 1.7, 7.2, 1.2, [245, 242, 238], 0.96);
  drawTriangle(rgba, width, height, prevCx - 4.5, ctrlCy, prevCx + 7.5, ctrlCy - 7.2, prevCx + 7.5, ctrlCy + 7.2, [245, 242, 238], 0.96);

  // Prominent orange Play/Pause circle/pill with soft halo
  const playCx = 148;
  fillRoundedRect(rgba, width, height, playCx, ctrlCy, 30, 30, 30, [255, 98, 0], 0.16);
  for (let y = ctrlCy - 28; y <= ctrlCy + 28; y++) {
    for (let x = playCx - 28; x <= playCx + 28; x++) {
      const d = Math.hypot(x + 0.5 - playCx, y + 0.5 - ctrlCy) - 25.5;
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov <= 0) continue;
      const t = Math.max(0, Math.min(1, (y - (ctrlCy - 26)) / 52));
      setPixelBlend(rgba, width, height, x, y, 255 - 23 * t, 108 - 10 * t, 12 + 40 * t, cov);
    }
  }
  // Crisp white Pause bars inside prominent orange circle
  fillRoundedRect(rgba, width, height, playCx - 5.8, ctrlCy, 3.1, 9.2, 2.2, [255, 255, 255], 1);
  fillRoundedRect(rgba, width, height, playCx + 5.8, ctrlCy, 3.1, 9.2, 2.2, [255, 255, 255], 1);

  // Next pill
  const nextCx = 225;
  fillRoundedRect(rgba, width, height, nextCx, ctrlCy, 32, 22, 22, [255, 255, 255], 0.09);
  strokeRoundedRect(rgba, width, height, nextCx, ctrlCy, 32, 22, 22, 1.2, [255, 255, 255], 0.14);
  drawTriangle(rgba, width, height, nextCx + 4.5, ctrlCy, nextCx - 7.5, ctrlCy - 7.2, nextCx - 7.5, ctrlCy + 7.2, [245, 242, 238], 0.96);
  fillRoundedRect(rgba, width, height, nextCx + 7, ctrlCy, 1.7, 7.2, 1.2, [245, 242, 238], 0.96);

  // Segmented repeat strip on the right with prominent lime active pill (#C7F249 / #1F2607)
  fillRoundedRect(rgba, width, height, 488, ctrlCy, 113, 22, 22, [255, 255, 255], 0.06);
  strokeRoundedRect(rgba, width, height, 488, ctrlCy, 113, 22, 22, 1.2, [255, 255, 255], 0.12);
  // Inactive left & middle repeat segments
  fillRoundedRect(rgba, width, height, 412, ctrlCy, 16, 3.5, 3.5, [255, 255, 255], 0.34);
  fillRoundedRect(rgba, width, height, 468, ctrlCy, 16, 3.5, 3.5, [255, 255, 255], 0.34);

  // Active lime repeat pill (#C7F249)
  const limeCx = 552;
  const limeColor = [199, 242, 73];
  const limeInk = [31, 38, 7];
  fillRoundedRect(rgba, width, height, limeCx, ctrlCy, 46, 19, 19, limeColor, 1);
  // Repeat loop glyph inside lime pill (#1F2607)
  strokeRoundedRect(rgba, width, height, limeCx - 16, ctrlCy, 9.5, 5.8, 4.2, 2.1, limeInk, 0.96);
  drawTriangle(rgba, width, height, limeCx - 7, ctrlCy - 5.8, limeCx - 12.2, ctrlCy - 9.4, limeCx - 12.2, ctrlCy - 2.2, limeInk, 0.96);
  drawTriangle(rgba, width, height, limeCx - 25, ctrlCy + 5.8, limeCx - 19.8, ctrlCy + 2.2, limeCx - 19.8, ctrlCy + 9.4, limeInk, 0.96);
  // Active label pill + infinity dot mark (#1F2607)
  fillRoundedRect(rgba, width, height, limeCx + 12, ctrlCy, 13, 3.6, 3.6, limeInk, 0.94);
  fillRoundedRect(rgba, width, height, limeCx + 31, ctrlCy, 3.2, 3.2, 3.2, limeInk, 0.94);

  return rgba;
}

function fillCircle(rgba, width, height, cx, cy, r, color, alpha = 1) {
  const x0 = Math.max(0, Math.floor(cx - r - 2));
  const x1 = Math.min(width - 1, Math.ceil(cx + r + 2));
  const y0 = Math.max(0, Math.floor(cy - r - 2));
  const y1 = Math.min(height - 1, Math.ceil(cy + r + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r;
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov > 0) setPixelBlend(rgba, width, height, x, y, color[0], color[1], color[2], cov * alpha);
    }
  }
}

function strokeCircle(rgba, width, height, cx, cy, r, strokeW, color, alpha = 1) {
  const x0 = Math.max(0, Math.floor(cx - r - strokeW - 2));
  const x1 = Math.min(width - 1, Math.ceil(cx + r + strokeW + 2));
  const y0 = Math.max(0, Math.floor(cy - r - strokeW - 2));
  const y1 = Math.min(height - 1, Math.ceil(cy + r + strokeW + 2));
  const half = strokeW / 2;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.abs(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - r) - half;
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov > 0) setPixelBlend(rgba, width, height, x, y, color[0], color[1], color[2], cov * alpha);
    }
  }
}

function drawSunsetLandscapeIntoRoundedBox(rgba, width, height, cx, cy, hw, hh, radius) {
  // Temporary buffer for clean rounded clipping
  const tmp = Buffer.alloc(width * height * 4);
  const x0 = Math.max(0, Math.floor(cx - hw - 1));
  const x1 = Math.min(width - 1, Math.ceil(cx + hw + 1));
  const y0 = Math.max(0, Math.floor(cy - hh - 1));
  const y1 = Math.min(height - 1, Math.ceil(cy + hh + 1));
  const left = cx - hw;
  const top = cy - hh;
  const bw = hw * 2;
  const bh = hh * 2;

  // Indigo sky
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      setPixelBlend(tmp, width, height, x, y, 58, 38, 113, 1);
    }
  }
  // Golden sun
  fillCircle(tmp, width, height, left + bw * 0.62, top + bh * 0.36, Math.min(bw, bh) * 0.25, [255, 181, 71], 1);
  // Left coral-pink mountain
  drawTriangle(
    tmp, width, height,
    left - bw * 0.04, top + bh * 1.05,
    left + bw * 0.28, top + bh * 0.42,
    left + bw * 0.68, top + bh * 1.05,
    [223, 74, 116], 1,
  );
  // Mid purple ridge
  drawTriangle(
    tmp, width, height,
    left + bw * 0.02, top + bh * 1.06,
    left + bw * 0.42, top + bh * 0.68,
    left + bw * 0.84, top + bh * 1.06,
    [104, 50, 142], 1,
  );
  // Right coral-pink mountain
  drawTriangle(
    tmp, width, height,
    left + bw * 0.42, top + bh * 1.05,
    left + bw * 0.68, top + bh * 0.56,
    left + bw * 1.05, top + bh * 1.05,
    [223, 74, 116], 1,
  );

  // Composite clipped to rounded rect SDF
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = roundedRectSdf(x + 0.5, y + 0.5, cx, cy, hw, hh, radius);
      const cov = Math.max(0, Math.min(1, 0.5 - d));
      if (cov <= 0) continue;
      const idx = (y * width + x) * 4;
      setPixelBlend(rgba, width, height, x, y, tmp[idx], tmp[idx + 1], tmp[idx + 2], cov);
    }
  }
}

function drawSunsetCircle(rgba, width, height, cx, cy, radius) {
  const tmp = Buffer.alloc(width * height * 4);
  drawSunsetLandscapeIntoRoundedBox(tmp, width, height, cx, cy, radius, radius, radius);
  const x0 = Math.max(0, Math.floor(cx - radius - 2));
  const x1 = Math.min(width - 1, Math.ceil(cx + radius + 2));
  const y0 = Math.max(0, Math.floor(cy - radius - 2));
  const y1 = Math.min(height - 1, Math.ceil(cy + radius + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * width + x) * 4;
      if (tmp[idx + 3] > 0) {
        setPixelBlend(rgba, width, height, x, y, tmp[idx], tmp[idx + 1], tmp[idx + 2], tmp[idx + 3] / 255);
      }
    }
  }
}

function renderTurntableLabelRgba(size = 256) {
  const rgba = Buffer.alloc(size * size * 4);
  drawSunsetCircle(rgba, size, size, size / 2, size / 2, size * 0.49);
  return rgba;
}

function renderTilesArtRgba(width = 480, height = 340) {
  const rgba = Buffer.alloc(width * height * 4);
  drawSunsetLandscapeIntoRoundedBox(rgba, width, height, width / 2, height / 2, width / 2, height / 2, 56);
  return rgba;
}

function renderTurntablePreviewRgba(width = 640, height = 320) {
  const rgba = Buffer.alloc(width * height * 4);
  // Warm cream card (#F5EFE1)
  fillRoundedRect(rgba, width, height, width / 2, height / 2, width / 2 - 4, height / 2 - 4, 48, [245, 239, 225], 1);
  // Subtle cream rim
  strokeRoundedRect(rgba, width, height, width / 2, height / 2, width / 2 - 4, height / 2 - 4, 48, 2, [35, 31, 26], 0.08);

  // Left: dark vinyl disc with concentric grooves & geometric sunset label
  const vcx = 160;
  const vcy = height / 2;
  fillCircle(rgba, width, height, vcx, vcy, 128, [24, 23, 21], 1);
  strokeCircle(rgba, width, height, vcx, vcy, 112, 1.5, [255, 255, 255], 0.09);
  strokeCircle(rgba, width, height, vcx, vcy, 94, 1.5, [255, 255, 255], 0.08);
  strokeCircle(rgba, width, height, vcx, vcy, 76, 1.5, [255, 255, 255], 0.07);
  drawSunsetCircle(rgba, width, height, vcx, vcy, 58);

  // Right: mock dark title & muted artist bars
  fillRoundedRect(rgba, width, height, 430, 102, 112, 12, 6, [31, 28, 24], 0.92);
  fillRoundedRect(rgba, width, height, 386, 134, 68, 7, 4, [110, 104, 92], 0.72);

  // Right: rounded-square transport buttons (Prev warm, Terracotta Pause, Next warm)
  const cy = 192;
  fillRoundedRect(rgba, width, height, 356, cy, 32, 32, 18, [235, 227, 211], 1);
  fillRoundedRect(rgba, width, height, 349, cy, 2.2, 9, 1.2, [35, 31, 26], 0.92);
  drawTriangle(rgba, width, height, 352, cy, 365, cy - 9, 365, cy + 9, [35, 31, 26], 0.92);

  fillRoundedRect(rgba, width, height, 440, cy, 40, 40, 20, [206, 63, 31], 1);
  fillRoundedRect(rgba, width, height, 432, cy, 4, 11, 2.2, [255, 255, 255], 1);
  fillRoundedRect(rgba, width, height, 448, cy, 4, 11, 2.2, [255, 255, 255], 1);

  fillRoundedRect(rgba, width, height, 524, cy, 32, 32, 18, [235, 227, 211], 1);
  drawTriangle(rgba, width, height, 528, cy, 515, cy - 9, 515, cy + 9, [35, 31, 26], 0.92);
  fillRoundedRect(rgba, width, height, 531, cy, 2.2, 9, 1.2, [35, 31, 26], 0.92);

  // Subtle timeline progress bar underneath controls
  fillRoundedRect(rgba, width, height, 452, 262, 130, 4, 4, [31, 28, 24], 0.14);
  fillRoundedRect(rgba, width, height, 378, 262, 56, 4, 4, [206, 63, 31], 0.96);

  return rgba;
}

function renderTilesPreviewRgba(width = 640, height = 520) {
  const rgba = Buffer.alloc(width * height * 4);
  // Black curved corner outer shell enclosing all four grids, timeline, and dock tab bar
  fillRoundedRect(rgba, width, height, width / 2, height / 2, width / 2 - 2, height / 2 - 2, 56, [13, 13, 16], 1);
  strokeRoundedRect(rgba, width, height, width / 2, height / 2, width / 2 - 2, height / 2 - 2, 56, 2.5, [48, 48, 54], 1);

  const gap = 12;
  const pad = 22;
  const tileW = (width - pad * 2 - gap) / 2;
  const tileH = 176;
  const r = 40;

  // Tile 1 (top-left): sunset mountains art
  drawSunsetLandscapeIntoRoundedBox(rgba, width, height, pad + tileW / 2, pad + tileH / 2, tileW / 2, tileH / 2, r);

  // Tile 2 (top-right): electric lime info tile (#DEFC5D)
  const limeCx = pad + tileW + gap + tileW / 2;
  const limeCy = pad + tileH / 2;
  fillRoundedRect(rgba, width, height, limeCx, limeCy, tileW / 2, tileH / 2, r, [222, 252, 93], 1);
  fillRoundedRect(rgba, width, height, limeCx - 28, limeCy + 30, 92, 11, 5.5, [22, 26, 6], 0.92);
  fillRoundedRect(rgba, width, height, limeCx - 62, limeCy + 56, 58, 6.5, 3.5, [61, 70, 22], 0.78);

  // Tile 3 (bottom-left): soft lavender equalizer tile (#C2B2FF)
  const lavCx = pad + tileW / 2;
  const lavCy = pad + tileH + gap + tileH / 2;
  fillRoundedRect(rgba, width, height, lavCx, lavCy, tileW / 2, tileH / 2, r, [194, 178, 255], 1);
  const barHeights = [48, 34, 22, 58, 18, 26];
  const barBaseY = lavCy + 50;
  for (let i = 0; i < barHeights.length; i++) {
    const bx = lavCx - 94 + i * 37.5;
    const bh = barHeights[i];
    fillRoundedRect(rgba, width, height, bx, barBaseY - bh / 2, 12, bh / 2, 6, [28, 20, 74], 1);
  }

  // Tile 4 (bottom-right): coral-orange oval play/pause tile (#FF784E)
  const coralCx = pad + tileW + gap + tileW / 2;
  const coralCy = pad + tileH + gap + tileH / 2;
  fillRoundedRect(rgba, width, height, coralCx, coralCy, tileW / 2, tileH / 2, tileH / 2, [255, 120, 78], 1);
  fillRoundedRect(rgba, width, height, coralCx - 12, coralCy, 6.5, 24, 3.5, [56, 14, 2], 0.95);
  fillRoundedRect(rgba, width, height, coralCx + 12, coralCy, 6.5, 24, 3.5, [56, 14, 2], 0.95);

  // Timeline bar right above dock
  const tlY = pad + tileH * 2 + gap + 18;
  fillRoundedRect(rgba, width, height, width / 2, tlY, width / 2 - 52, 4, 4, [255, 255, 255], 0.22);
  fillRoundedRect(rgba, width, height, 158, tlY, 106, 4, 4, [222, 252, 93], 0.96);

  // Bottom dark pill dock strip: Queue | Prev | Next | Repeat
  const dockY = tlY + 46;
  fillRoundedRect(rgba, width, height, width / 2, dockY, width / 2 - pad, 34, 34, [24, 24, 29], 1);
  strokeRoundedRect(rgba, width, height, width / 2, dockY, width / 2 - pad, 34, 34, 1.5, [255, 255, 255], 0.1);
  const dockXs = [112, 250, 390, 528];
  for (let i = 0; i < dockXs.length; i++) {
    const dx = dockXs[i];
    fillRoundedRect(rgba, width, height, dx, dockY, 24, 20, 12, [255, 255, 255], 0.08);
    if (i === 0) {
      fillRoundedRect(rgba, width, height, dx, dockY - 5, 9, 1.6, 1, [245, 244, 248], 0.85);
      fillRoundedRect(rgba, width, height, dx, dockY, 9, 1.6, 1, [245, 244, 248], 0.85);
      fillRoundedRect(rgba, width, height, dx - 2, dockY + 5, 7, 1.6, 1, [245, 244, 248], 0.85);
    } else if (i === 1) {
      fillRoundedRect(rgba, width, height, dx - 6, dockY, 1.8, 7, 1, [245, 244, 248], 0.9);
      drawTriangle(rgba, width, height, dx - 4, dockY, dx + 7, dockY - 7, dx + 7, dockY + 7, [245, 244, 248], 0.9);
    } else if (i === 2) {
      drawTriangle(rgba, width, height, dx + 4, dockY, dx - 7, dockY - 7, dx - 7, dockY + 7, [245, 244, 248], 0.9);
      fillRoundedRect(rgba, width, height, dx + 6, dockY, 1.8, 7, 1, [245, 244, 248], 0.9);
    } else {
      strokeRoundedRect(rgba, width, height, dx, dockY, 8, 6, 4, 2, [222, 252, 93], 0.95);
    }
  }

  return rgba;
}

writePng(path.join(androidDir, 'splash.png'), 720, 1280, {
  shape: 'fullbleed',
  paddingRatio: 0.22,
});

// 3. Public web/PWA icons, Apple Touch Icon & Favicon matching the new sunrise logo
const publicDir = path.join(rootDir, 'public');
writePng(path.join(publicDir, 'pwa-192x192.png'), 192, 192, {
  shape: 'fullbleed',
  paddingRatio: 0.1,
});
writePng(path.join(publicDir, 'pwa-512x512.png'), 512, 512, {
  shape: 'fullbleed',
  paddingRatio: 0.1,
});
writePng(path.join(publicDir, 'pwa-maskable-512x512.png'), 512, 512, {
  shape: 'fullbleed',
  paddingRatio: 0.18,
});
writePng(path.join(publicDir, 'apple-touch-icon.png'), 180, 180, {
  shape: 'fullbleed',
  paddingRatio: 0.1,
});
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), buildMultiResIco(icoEntries));

const nodpiDir = path.join(androidDir, 'drawable-nodpi');
fs.mkdirSync(nodpiDir, { recursive: true });
fs.writeFileSync(path.join(nodpiDir, 'kova_turntable_preview.png'), encodePngRgba(640, 320, renderTurntablePreviewRgba(640, 320)));
fs.writeFileSync(path.join(nodpiDir, 'kova_tiles_preview.png'), encodePngRgba(640, 520, renderTilesPreviewRgba(640, 520)));
fs.writeFileSync(path.join(nodpiDir, 'kova_turntable_art_default.png'), encodePngRgba(256, 256, renderTurntableLabelRgba(256)));
fs.writeFileSync(path.join(nodpiDir, 'kova_tiles_art_default.png'), encodePngRgba(480, 340, renderTilesArtRgba(480, 340)));

console.log(
  `Generated new sunrise KOVA web/PWA icons, desktop (.ico, .png, Linux icon set), Android adaptive icons${isBetaClone ? ' (BETA CLONE BADGE)' : ''}, splash & widget assets.`,
);


