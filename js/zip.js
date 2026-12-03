/**
 * Minimal ZIP (store, no compression) builder. Creates valid ZIP files for PNG blobs.
 * No external dependencies.
 */

const encoder = new TextEncoder();

function crc32(uint8) {
  let c = ~0;
  for (let i = 0; i < uint8.length; i++) {
    c ^= uint8[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function u16(n) { return [n & 0xff, (n >> 8) & 0xff]; }
function u32(n) { return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff]; }
function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosTime, dosDate };
}

export async function createZip(files) {
  // files: [{name, blob}]
  const entries = [];
  let offset = 0;
  const chunks = [];
  const now = dosDateTime();

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const data = new Uint8Array(await file.blob.arrayBuffer());
    const crc = crc32(data);
    const localHeader = new Uint8Array([
      ...u32(0x04034b50),
      ...u16(20),           // version needed
      ...u16(0),            // flags
      ...u16(0),            // store
      ...u16(now.dosTime),
      ...u16(now.dosDate),
      ...u32(crc),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(nameBytes.length),
      ...u16(0),            // extra
    ]);
    chunks.push(localHeader, nameBytes, data);
    entries.push({ nameBytes, crc, size: data.length, offset, ...now });
    offset += localHeader.length + nameBytes.length + data.length;
  }

  const centralStart = offset;
  for (const e of entries) {
    const central = new Uint8Array([
      ...u32(0x02014b50),
      ...u16(20), ...u16(20),
      ...u16(0), ...u16(0),
      ...u16(e.dosTime), ...u16(e.dosDate),
      ...u32(e.crc), ...u32(e.size), ...u32(e.size),
      ...u16(e.nameBytes.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0),
      ...u32(0),
      ...u32(e.offset),
    ]);
    chunks.push(central, e.nameBytes);
    offset += central.length + e.nameBytes.length;
  }

  const centralSize = offset - centralStart;
  const eocd = new Uint8Array([
    ...u32(0x06054b50),
    ...u16(0), ...u16(0),
    ...u16(entries.length), ...u16(entries.length),
    ...u32(centralSize), ...u32(centralStart),
    ...u16(0),
  ]);
  chunks.push(eocd);
  return new Blob(chunks, { type: 'application/zip' });
}
