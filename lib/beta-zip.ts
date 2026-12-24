/**
 * Minimal, zero-dependency UTF-8 ZIP archive builder (PKZIP STORE format).
 * Works identically in browsers, Android WebView, Node.js, and Bun without pulling extra packages.
 */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function writeU16(view: DataView, offset: number, val: number): void {
  view.setUint16(offset, val & 0xffff, true);
}

function writeU32(view: DataView, offset: number, val: number): void {
  view.setUint32(offset, val >>> 0, true);
}

function dosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getUTCFullYear());
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = Math.floor(date.getUTCSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

export function buildZipArchive(files: Record<string, string>, now = new Date()): Uint8Array {
  const { dosTime, dosDate } = dosDateTime(now);
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  let entryCount = 0;

  for (const [rawName, content] of Object.entries(files)) {
    const safeName = rawName.replace(/^[/\\]+/, '').replace(/\.\./g, '_');
    const nameBytes = encodeUtf8(safeName);
    const dataBytes = encodeUtf8(content);
    const crc = crc32Bytes(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    writeU32(lv, 0, 0x04034b50); // Local file header signature
    writeU16(lv, 4, 20); // Version needed to extract (2.0)
    writeU16(lv, 6, 0x0800); // General purpose bit flag: UTF-8 filename
    writeU16(lv, 8, 0); // Compression method: STORE (0)
    writeU16(lv, 10, dosTime);
    writeU16(lv, 12, dosDate);
    writeU32(lv, 14, crc);
    writeU32(lv, 18, size); // Compressed size
    writeU32(lv, 22, size); // Uncompressed size
    writeU16(lv, 26, nameBytes.length);
    writeU16(lv, 28, 0); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    writeU32(cv, 0, 0x02014b50); // Central directory signature
    writeU16(cv, 4, 20); // Version made by
    writeU16(cv, 6, 20); // Version needed
    writeU16(cv, 8, 0x0800); // UTF-8 flag
    writeU16(cv, 10, 0); // STORE
    writeU16(cv, 12, dosTime);
    writeU16(cv, 14, dosDate);
    writeU32(cv, 16, crc);
    writeU32(cv, 20, size);
    writeU32(cv, 24, size);
    writeU16(cv, 28, nameBytes.length);
    writeU16(cv, 30, 0); // Extra len
    writeU16(cv, 32, 0); // File comment len
    writeU16(cv, 34, 0); // Disk number start
    writeU16(cv, 36, 0); // Internal file attributes
    writeU32(cv, 38, 0); // External file attributes
    writeU32(cv, 42, offset); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
    entryCount += 1;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeU32(ev, 0, 0x06054b50);
  writeU16(ev, 4, 0); // Disk number
  writeU16(ev, 6, 0); // Start disk
  writeU16(ev, 8, entryCount);
  writeU16(ev, 10, entryCount);
  writeU32(ev, 12, centralSize);
  writeU32(ev, 16, offset);
  writeU16(ev, 20, 0); // Comment length

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of localParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  out.set(eocd, cursor);
  return out;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
