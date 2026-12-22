/**
 * Photos without the data cameras add: place, time, device, editor notes, embedded previews.
 * JPEG and PNG are rewritten without those parts, the picture itself stays bit for bit the same.
 */
type Cleaned = { data: Uint8Array; orientation: number };

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

function exifOrientation(b: Uint8Array, at: number, end: number) {
  if (ascii(b, at, 4) !== "Exif") return 1;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const t = at + 6;
  if (t + 8 > end) return 1;
  const le = v.getUint16(t) === 0x4949;
  const dir = t + v.getUint32(t + 4, le);
  if (dir + 2 > end) return 1;
  for (let i = 0, n = v.getUint16(dir, le); i < n && dir + 14 + i * 12 <= end; i++) {
    const e = dir + 2 + i * 12;
    if (v.getUint16(e, le) === 0x112) return v.getUint16(e + 8, le) || 1;
  }
  return 1;
}

function join(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function jpeg(b: Uint8Array): Cleaned | null {
  const parts = [b.subarray(0, 2)];
  let orientation = 1;
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xda) {
      // Everything after the end mark is extra: second pictures, depth maps, motion photos.
      let end = i + 2;
      while (end + 1 < b.length && !(b[end] === 0xff && b[end + 1] === 0xd9)) end++;
      if (end + 1 >= b.length) return null;
      parts.push(b.subarray(i, end + 2));
      return { data: join(parts), orientation };
    }
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (end > b.length) return null;
    if (m === 0xe1) orientation = Math.max(orientation, exifOrientation(b, i + 4, end));
    // Kept: JFIF header, colour profile and the Adobe colour mark. They say nothing about the person.
    const keep = m < 0xe0 || m === 0xe0 || (m === 0xe2 && ascii(b, i + 4, 11) === "ICC_PROFILE") || m === 0xee;
    if (keep && m !== 0xfe) parts.push(b.subarray(i, end));
    i = end;
  }
  return null;
}

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
function png(b: Uint8Array): Cleaned | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts = [b.subarray(0, 8)];
  let orientation = 1;
  for (let i = 8; i + 12 <= b.length; ) {
    const end = i + 12 + v.getUint32(i);
    if (end > b.length) return null;
    const type = ascii(b, i + 4, 4);
    // Browsers turn PNGs by this entry too, so it has to be known before it is dropped.
    if (type === "eXIf") orientation = exifOrientation(join([new Uint8Array([69, 120, 105, 102, 0, 0]), b.subarray(i + 8, end - 4)]), 0, end - i - 6);
    if (!PNG_DROP.has(type)) parts.push(b.subarray(i, end));
    if (type === "IEND") return { data: join(parts), orientation };
    i = end;
  }
  return null;
}

/** The same picture without camera data, or null when it has to be drawn again to get rid of them. */
export async function withoutPhotoData(blob: Blob): Promise<Blob | null> {
  const b = new Uint8Array(await blob.arrayBuffer());
  const r = b[0] === 0xff && b[1] === 0xd8 ? jpeg(b) : b[0] === 0x89 && ascii(b, 1, 3) === "PNG" ? png(b) : null;
  if (!r || r.orientation !== 1) return null;
  return r.data.length === b.length ? blob : new Blob([r.data as BlobPart], { type: b[0] === 0xff ? "image/jpeg" : "image/png" });
}
