import { unzlibSync, zlibSync } from "fflate";
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFObject, PDFRawStream, PDFRef, PDFStream, PDFString } from "pdf-lib";

/**
 * Makes a PDF smaller by storing its pictures with fewer pixels and stronger JPEG compression.
 * Everything else (text, fonts, links, forms, bookmarks, attachments) is left as it is, so text stays
 * sharp and searchable. Pictures in formats that are touched only at a risk (CMYK, fax, JPEG 2000,
 * colour keys) stay untouched too. Runs in worker.ts.
 */
export type Level = "high" | "medium" | "small" | "max";
type Step = { dpi: number; q: number };
const STEP: Record<Exclude<Level, "max">, Step> = { high: { dpi: 220, q: 0.85 }, medium: { dpi: 150, q: 0.72 }, small: { dpi: 100, q: 0.55 } };
/** For "at most … MB": gentle first, stop at the first one that fits. */
const LADDER: Step[] = [STEP.high, STEP.medium, { dpi: 125, q: 0.62 }, STEP.small, { dpi: 80, q: 0.45 }, { dpi: 60, q: 0.35 }];

export type ShrinkOut = { bytes: Uint8Array | null; fits: boolean; signed: boolean };
type Pixels = { w: number; h: number; data: Uint8ClampedArray };
/** Turning bytes into pixels and back is the browser's work; tests bring their own. */
export type Codec = {
  /** A JPEG or RGBA pixels, scaled to w × h, as a JPEG. */
  jpeg(src: Blob | Pixels, w: number, h: number, q: number): Promise<Uint8Array>;
  /** The same as RGBA pixels, for masks. */
  pixels(src: Blob | Pixels, w: number, h: number): Promise<Uint8ClampedArray>;
};

const N = (s: string) => PDFName.of(s);

/** Size and channels of a JPEG, and a copy without colour profile, rotation and camera data (PDF ignores them, browsers do not). */
export function readJpeg(b: Uint8Array): { w: number; h: number; channels: number; bytes: Uint8Array } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let size: { w: number; h: number; channels: number } | null = null;
  for (let i = 2; i + 4 <= b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xda) {
      keep.push(b.subarray(i));
      break;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (b[i + 4] !== 8) return null;
      size = { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], channels: b[i + 9] };
    }
    // APP0 (JFIF) and APP14 (Adobe) say how to read the colours, the other APPn and comments do not.
    if (!((m >= 0xe1 && m <= 0xef && m !== 0xee) || m === 0xfe)) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  if (!size || !size.w || !size.h) return null;
  const bytes = new Uint8Array(keep.reduce((n, k) => n + k.length, 0));
  let at = 0;
  for (const k of keep) {
    bytes.set(k, at);
    at += k.length;
  }
  return { ...size, bytes };
}

/** Undoes the row filters PNG-style predictors put on uncompressed pixels. null: a kind not handled. */
export function unpredict(d: Uint8Array, predictor: number, colors: number, columns: number): Uint8Array | null {
  if (predictor < 2) return d;
  if (predictor < 10) return null;
  const row = columns * colors, rows = Math.floor(d.length / (row + 1));
  const out = new Uint8Array(row * rows);
  for (let y = 0; y < rows; y++) {
    const f = d[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
    if (f > 4) return null;
    for (let x = 0; x < row; x++) {
      const a = x >= colors ? out[to + x - colors] : 0;
      const b = y ? out[to + x - row] : 0;
      const c = y && x >= colors ? out[to + x - row - colors] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[to + x] = d[from + x] + p;
    }
  }
  return out;
}

/** Bytes written as text, five characters for four bytes. Some report and invoice programs do that. */
export function ascii85(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(b.length / 5) * 4 + b.length * 4 * Number(b.includes(0x7a)));
  let n = 0, v = 0, at = 0;
  const put = (count: number) => {
    for (let k = 0; k < count; k++) out[at++] = Math.floor(v / 256 ** (3 - k)) & 255;
    n = v = 0;
  };
  for (const c of b) {
    if (c === 0x7e) break;
    if (c === 0x7a && n === 0) at += 4;
    else if (c >= 0x21 && c <= 0x75) {
      v = v * 85 + c - 0x21;
      if (++n === 5) put(4);
    }
  }
  if (n > 1) {
    const count = n - 1;
    while (n++ < 5) v = v * 85 + 84;
    put(count);
  }
  return out.slice(0, at);
}

const num = (d: PDFDict, k: string) => {
  const v = d.lookup(N(k));
  return v instanceof PDFNumber ? v.asNumber() : undefined;
};

/** Channels of a colour space, with the table for indexed ones. null: not one of the simple kinds. */
function colours(cs: PDFObject | undefined): { channels: number; table?: Uint8Array; base?: PDFObject } | null {
  if (cs === N("DeviceRGB")) return { channels: 3 };
  if (cs === N("DeviceGray")) return { channels: 1 };
  if (!(cs instanceof PDFArray)) return null;
  const kind = cs.lookup(0);
  if (kind === N("CalRGB")) return { channels: 3 };
  if (kind === N("CalGray")) return { channels: 1 };
  if (kind === N("ICCBased")) {
    const s = cs.lookup(1);
    const n = s instanceof PDFStream ? num(s.dict, "N") : 0;
    return n === 3 || n === 1 ? { channels: n } : null;
  }
  if (kind === N("Indexed")) {
    if (colours(cs.lookup(1))?.channels !== 3) return null;
    const t = cs.lookup(3);
    const table = t instanceof PDFString || t instanceof PDFHexString ? t.asBytes() : t instanceof PDFRawStream ? inflate(t) : null;
    return table && { channels: 1, table, base: cs.get(1) };
  }
  return null;
}

/** Names of the filters on a stream, outermost first. */
function filters(d: PDFDict) {
  const f = d.lookup(N("Filter"));
  const list = f instanceof PDFArray ? Array.from({ length: f.size() }, (_, i) => f.lookup(i)) : f ? [f] : [];
  return list.map((x) => (x instanceof PDFName ? x.decodeText() : "?"));
}
function parms(d: PDFDict, i: number) {
  const p = d.lookup(N("DecodeParms"));
  const q = p instanceof PDFArray ? (i < p.size() ? p.lookup(i) : undefined) : i === 0 || filters(d).length === 1 ? p : undefined;
  return q instanceof PDFDict ? q : undefined;
}
/** Contents of a stream without its Flate layers; null when another filter is on it. */
function inflate(s: PDFRawStream, upTo = ""): Uint8Array | null {
  const list = filters(s.dict);
  let b = s.contents;
  for (const [i, f] of list.entries()) {
    if (f === upTo) return b;
    if (f !== "FlateDecode") return null;
    b = unzlibSync(b);
    const p = parms(s.dict, i);
    if (p) {
      if ((num(p, "BitsPerComponent") ?? 8) !== 8 && (num(p, "Predictor") ?? 1) > 1) return null;
      const u = unpredict(b, num(p, "Predictor") ?? 1, num(p, "Colors") ?? 1, num(p, "Columns") ?? 1);
      if (!u) return null;
      b = u;
    }
  }
  return upTo ? null : b;
}

type Picture = { ref: PDFRef; dict: PDFDict; size: number; w: number; h: number; mask: boolean; jpeg: boolean; cs?: PDFObject; read: () => Blob | Pixels | null };

function pictures(doc: PDFDocument): Picture[] {
  const all = doc.context.enumerateIndirectObjects();
  const masks = new Set<PDFObject>();
  for (const [, o] of all) {
    const m = o instanceof PDFStream && o.dict.get(N("SMask"));
    if (m) masks.add(m);
  }
  const out: Picture[] = [];
  for (const [ref, o] of all) {
    if (!(o instanceof PDFRawStream) || o.dict.lookup(N("Subtype")) !== N("Image")) continue;
    const d = o.dict;
    // Colour keys, inverted values and pre-blended edges only work with the exact original pixels.
    if (d.lookup(N("ImageMask")) || d.has(N("Decode")) || d.has(N("Matte")) || d.lookup(N("Mask")) instanceof PDFArray) continue;
    const soft = d.lookup(N("SMask"));
    if (soft instanceof PDFStream && soft.dict.has(N("Matte"))) continue;
    const w = num(d, "Width") ?? 0, h = num(d, "Height") ?? 0;
    if (w < 8 || h < 8) continue;
    const list = filters(d), jpeg = list.at(-1) === "DCTDecode";
    const mask = masks.has(ref);
    if (jpeg) {
      const how = parms(d, list.length - 1);
      if (how && num(how, "ColorTransform") === 0) continue;
      const raw = d.get(N("ColorSpace"));
      const c = colours(d.lookup(N("ColorSpace")));
      out.push({
        ref, dict: d, size: o.contents.length, w, h, mask, jpeg, cs: raw,
        read: () => {
          const b = inflate(o, "DCTDecode");
          const j = b && readJpeg(b);
          return j && c && !c.table && j.channels === c.channels && j.w === w && j.h === h ? new Blob([j.bytes as BlobPart], { type: "image/jpeg" }) : null;
        },
      });
    } else if (num(d, "BitsPerComponent") === 8) {
      const c = colours(d.lookup(N("ColorSpace")));
      if (!c || list.some((f) => f !== "FlateDecode")) continue;
      out.push({
        ref, dict: d, size: o.contents.length, w, h, mask, jpeg, cs: c.base ?? d.get(N("ColorSpace")),
        read: () => {
          const b = inflate(o);
          if (!b || b.length < w * h * c.channels) return null;
          const data = new Uint8ClampedArray(w * h * 4);
          for (let i = 0, k = 0; i < w * h; i++, k += 4) {
            const at = c.table ? b[i] * 3 : i * c.channels, from = c.table ?? b, g = c.channels === 1 && !c.table;
            data[k] = from[at];
            data[k + 1] = from[g ? at : at + 1];
            data[k + 2] = from[g ? at : at + 2];
            data[k + 3] = 255;
          }
          return { w, h, data };
        },
      });
    }
  }
  return out;
}

/** Turns streams written as text back into bytes, a fifth smaller, before anything else looks at them. */
function dropAscii85(doc: PDFDocument) {
  const { context } = doc;
  for (const [ref, o] of context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || filters(o.dict)[0] !== "ASCII85Decode") continue;
    const d = o.dict.clone(context);
    for (const k of ["Filter", "DecodeParms"]) {
      const v = d.lookup(N(k));
      if (v instanceof PDFArray && v.size() > 1) {
        const rest = context.obj([]) as PDFArray;
        for (let i = 1; i < v.size(); i++) rest.push(v.get(i));
        d.set(N(k), rest);
      } else if (k === "Filter" || v instanceof PDFArray) d.delete(N(k));
    }
    context.assign(ref, PDFRawStream.of(d, ascii85(o.contents)));
  }
}

/** Drops what nothing in the document mentions any more, such as earlier versions of edited pages. */
function dropUnused(doc: PDFDocument) {
  const { context } = doc;
  const seen = new Set<PDFObject>();
  const todo: (PDFObject | undefined)[] = [context.trailerInfo.Root, context.trailerInfo.Info, context.trailerInfo.ID];
  while (todo.length) {
    const o = todo.pop();
    if (!o || seen.has(o)) continue;
    if (o instanceof PDFRef) {
      seen.add(o);
      todo.push(context.lookup(o));
    } else if (o instanceof PDFDict || o instanceof PDFStream) {
      seen.add(o);
      for (const [, v] of (o instanceof PDFStream ? o.dict : o).entries()) todo.push(v);
    } else if (o instanceof PDFArray) {
      seen.add(o);
      for (const v of o.asArray()) todo.push(v);
    }
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!seen.has(ref)) context.delete(ref);
}

/** Changing a signed document breaks its signature, so the person has to know. */
const isSigned = (doc: PDFDocument) => {
  const form = doc.catalog.lookup(N("AcroForm"));
  if (form instanceof PDFDict && ((num(form, "SigFlags") ?? 0) & 1)) return true;
  return doc.context.enumerateIndirectObjects().some(([, o]) => o instanceof PDFDict && o.has(N("ByteRange")) && o.has(N("Contents")));
};

async function once(src: Uint8Array, step: Step, codec: Codec, tick: (part: number) => void) {
  const doc = await PDFDocument.load(src, { updateMetadata: false });
  const signed = isSigned(doc);
  const { context } = doc;
  let long = 0;
  for (const p of doc.getPages()) {
    const { width, height } = p.getMediaBox();
    long = Math.max(long, Math.abs(width) * (num(p.node, "UserUnit") ?? 1), Math.abs(height) * (num(p.node, "UserUnit") ?? 1));
    // Private data of the program that made the page, and ready-made previews: no viewer needs them.
    p.node.delete(N("PieceInfo"));
    p.node.delete(N("Thumb"));
  }
  // No picture needs more pixels than one that fills the longest side of the largest page.
  const limit = Math.max(64, Math.round((long / 72) * step.dpi));
  dropAscii85(doc);
  const list = pictures(doc);
  const total = list.reduce((n, p) => n + p.size, 0) || 1;
  let done = 0;
  for (const p of list) {
    try {
      const k = Math.min(1, limit / Math.max(p.w, p.h));
      const w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k));
      const px = !p.mask || k < 1 ? p.read() : null;
      if (px) {
        const d = p.dict.clone(context);
        d.delete(N("DecodeParms"));
        d.delete(N("ColorTransform"));
        d.set(N("Width"), PDFNumber.of(w));
        d.set(N("Height"), PDFNumber.of(h));
        d.set(N("BitsPerComponent"), PDFNumber.of(8));
        let bytes: Uint8Array;
        if (p.mask) {
          const rgba = await codec.pixels(px, w, h);
          const grey = new Uint8Array(w * h);
          for (let i = 0; i < grey.length; i++) grey[i] = rgba[i * 4];
          bytes = zlibSync(grey, { level: 9 });
          d.set(N("ColorSpace"), N("DeviceGray"));
          d.set(N("Filter"), N("FlateDecode"));
        } else {
          bytes = await codec.jpeg(px, w, h, step.q);
          // The browser always writes three channels, so a grey picture becomes RGB with grey values.
          const three = colours(context.lookup(p.cs))?.channels === 3;
          d.set(N("ColorSpace"), three ? p.cs! : N("DeviceRGB"));
          d.set(N("Filter"), N("DCTDecode"));
        }
        // Sharp graphics lose more than photos do, so they have to be worth it.
        if (bytes.length < p.size * (p.jpeg || p.mask ? 0.92 : 0.7)) context.assign(p.ref, PDFRawStream.of(d, bytes));
      }
    } catch {
      // A picture the browser cannot read stays as it was.
    }
    done += p.size;
    tick(done / total);
  }
  for (const [ref, o] of context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || o.dict.has(N("Filter")) || o.dict.lookup(N("Type")) === N("Metadata") || o.contents.length < 200) continue;
    const d = o.dict.clone(context);
    d.set(N("Filter"), N("FlateDecode"));
    const bytes = zlibSync(o.contents, { level: 9 });
    if (bytes.length < o.contents.length) context.assign(ref, PDFRawStream.of(d, bytes));
  }
  dropUnused(doc);
  return { bytes: await doc.save({ addDefaultPage: false, updateFieldAppearances: false }), signed };
}

/** `bytes` is null when the file cannot be made noticeably smaller: then the original is the best version. */
export async function shrink(src: Uint8Array, level: Level, maxBytes: number, codec: Codec, tick: (part: number) => void = () => {}): Promise<ShrinkOut> {
  if (level !== "max") {
    const r = await once(src, STEP[level], codec, tick);
    return { bytes: r.bytes.length < src.length * 0.98 ? r.bytes : null, fits: true, signed: r.signed };
  }
  if (src.length <= maxBytes) return { bytes: null, fits: true, signed: false };
  let best: Uint8Array | null = null, signed = false;
  for (const [i, step] of LADDER.entries()) {
    const r = await once(src, step, codec, (x) => tick((i + x) / LADDER.length));
    signed = r.signed;
    if (r.bytes.length < (best ?? src).length) best = r.bytes;
    if (best && best.length <= maxBytes) return { bytes: best, fits: true, signed };
  }
  return { bytes: best, fits: false, signed };
}
