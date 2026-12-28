import { palette as colours } from "@/apps/media/palette";
import { ico, png as pngOf, sizedSvg } from "@/apps/icon/lib";
import { fileText } from "@/lib/utils";
import { ConvertError, MIME, moves, type Done, type Note, type Quality, type Target, type Work } from "./formats";

/** Pictures: read whatever it is, draw it once, write it anew. Place and camera data do not survive that. */
type Canvas = OffscreenCanvas;
const Q: Record<Quality, number> = { high: 0.92, medium: 0.8, low: 0.6 };
/** Readers for formats no browser knows, by extension. */
const OLD: Record<string, string> = { tif: "tiff", tiff: "tiff", psd: "psd", tga: "targa", pcx: "pcx", jp2: "jpeg2000", j2k: "jpeg2000", jpf: "jpeg2000", dds: "dds", ppm: "ppm", pgm: "pgm", pbm: "pbm", pam: "pam" };

const canvas = (w: number, h: number) => {
  if (w > 16384 || h > 16384 || w * h > 120_000_000) throw new ConvertError("large");
  return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
};

/** iPhones save in Display P3. The name stands in the colour profile, as text with two bytes per letter. */
function wide(b: Uint8Array) {
  const s = "Display P3", end = Math.min(b.length, 200_000);
  for (let i = 0; i < end; i++) if (b[i] === 68 && [...s].every((c, k) => b[i + k * 2] === c.charCodeAt(0)) && b[i + 1] === 0) return true;
  return false;
}

async function viaEngine(blob: Blob, ext: string, stop: Work["onStop"]): Promise<Canvas> {
  const { reader } = await import("./engine/old");
  const r = reader();
  stop(r.close);
  try {
    const p = OLD[ext] ? await r.picture(OLD[ext], blob) : await r.heic(blob);
    const c = canvas(p.w, p.h);
    const p3 = wide(new Uint8Array(await blob.slice(0, 200_000).arrayBuffer()));
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h, p3 ? { colorSpace: "display-p3" } : undefined), 0, 0);
    return c;
  } finally {
    r.close();
  }
}

async function vector(blob: Blob): Promise<Canvas> {
  const url = URL.createObjectURL(new Blob([sizedSvg(await fileText(blob))], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // A drawing has no pixels of its own. Small icons get enough of them to be useful.
    const k = Math.max(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function draw(blob: Blob, ext: string, stop: Work["onStop"] = () => {}): Promise<Canvas> {
  try {
    if (ext === "svg") return await vector(blob);
    let bmp: ImageBitmap;
    try {
      bmp = await createImageBitmap(blob);
    } catch (e) {
      if (!OLD[ext] && !/^(heic|heif|hif)$/.test(ext)) throw e;
      return await viaEngine(blob, ext, stop);
    }
    const c = canvas(bmp.width, bmp.height);
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    bmp.close();
    return c;
  } catch (e) {
    throw e instanceof ConvertError ? e : new ConvertError("read");
  }
}

const pixels = (c: Canvas) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
const seeThrough = (d: Uint8ClampedArray) => {
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
};
function onWhite(c: Canvas) {
  const o = canvas(c.width, c.height), x = o.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, o.width, o.height);
  x.drawImage(c, 0, 0);
  return o;
}

export function toBmp(d: Uint8ClampedArray, w: number, h: number) {
  const row = Math.ceil((w * 3) / 4) * 4, out = new Uint8Array(54 + row * h), v = new DataView(out.buffer);
  out.set([0x42, 0x4d]);
  v.setUint32(2, out.length, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, w, true);
  v.setInt32(22, h, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * h, true);
  v.setInt32(38, 3780, true);
  v.setInt32(42, 3780, true);
  for (let y = 0; y < h; y++)
    for (let x = 0, i = (h - 1 - y) * w * 4, o = 54 + y * row; x < w; x++, i += 4, o += 3) {
      out[o] = d[i + 2];
      out[o + 1] = d[i + 1];
      out[o + 2] = d[i];
    }
  return out;
}

/** TIFF without compression, 150 dots per inch, transparency only where there is some. */
export function toTiff(d: Uint8ClampedArray, w: number, h: number) {
  const alpha = seeThrough(d), n = alpha ? 4 : 3, size = w * h * n;
  const tags: [number, number, number, number][] = [
    [256, 4, 1, w], [257, 4, 1, h], [258, 3, n, 0], [259, 3, 1, 1], [262, 3, 1, 2], [273, 4, 1, 8], [277, 3, 1, n], [278, 4, 1, h], [279, 4, 1, size],
    [282, 5, 1, 0], [283, 5, 1, 0], [284, 3, 1, 1], [296, 3, 1, 2], ...(alpha ? ([[338, 3, 1, 2]] as [number, number, number, number][]) : []),
  ];
  const dir = 8 + size + (size % 2), extra = dir + 2 + tags.length * 12 + 4;
  const out = new Uint8Array(extra + 16), v = new DataView(out.buffer);
  out.set([0x49, 0x49, 42, 0]);
  v.setUint32(4, dir, true);
  if (alpha) out.set(d, 8);
  else for (let i = 0, o = 8; i < d.length; i += 4) { out[o++] = d[i]; out[o++] = d[i + 1]; out[o++] = d[i + 2]; }
  for (let i = 0; i < 4; i++) v.setUint16(extra + i * 2, 8, true);
  v.setUint32(extra + 8, 150, true);
  v.setUint32(extra + 12, 1, true);
  v.setUint16(dir, tags.length, true);
  tags.forEach(([t, type, count, val], i) => {
    const at = dir + 2 + i * 12;
    v.setUint16(at, t, true);
    v.setUint16(at + 2, type, true);
    v.setUint32(at + 4, count, true);
    if (t === 258) v.setUint32(at + 8, extra, true);
    else if (type === 5) v.setUint32(at + 8, extra + 8, true);
    else if (type === 3) v.setUint16(at + 8, val, true);
    else v.setUint32(at + 8, val, true);
  });
  return out;
}

async function toGif(c: Canvas) {
  const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
  const d = pixels(c), clear = seeThrough(d), enc = GIFEncoder();
  const format = clear ? "rgba4444" : "rgb565";
  const palette = clear ? quantize(d, 256, { format, oneBitAlpha: true }) : colours(d);
  const at = clear ? palette.findIndex((p) => p[3] === 0) : -1;
  enc.writeFrame(applyPalette(d, palette, format), c.width, c.height, { palette, ...(at >= 0 ? { transparent: true, transparentIndex: at } : {}) });
  enc.finish();
  return enc.bytes();
}

/** Windows shows these sizes. The picture keeps its shape, the rest stays clear. */
async function toIco(c: Canvas) {
  const list = [];
  for (const size of [16, 24, 32, 48, 64, 128, 256]) {
    if (size > 48 && size > Math.max(c.width, c.height) * 1.5) continue;
    const o = document.createElement("canvas"), k = size / Math.max(c.width, c.height);
    o.width = o.height = size;
    const x = o.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    // In halves, one big step would skip fine lines.
    let from: Canvas = c;
    while (Math.max(from.width, from.height) > size * 2) {
      const half = canvas(Math.max(1, from.width >> 1), Math.max(1, from.height >> 1)), hx = half.getContext("2d")!;
      hx.imageSmoothingQuality = "high";
      hx.drawImage(from, 0, 0, half.width, half.height);
      from = half;
    }
    const w = c.width * k, h = c.height * k;
    x.drawImage(from, (size - w) / 2, (size - h) / 2, w, h);
    list.push({ size, data: await pngOf(o) });
  }
  return ico(list);
}

async function toWebp(c: Canvas, q: number) {
  const b = await c.convertToBlob({ type: "image/webp", quality: q });
  if (b.type === "image/webp") return b;
  // WebKit on the Mac can read WebP, but not write it.
  const { default: encode } = await import("@jsquash/webp/encode");
  return new Blob([await encode(c.getContext("2d")!.getImageData(0, 0, c.width, c.height), { quality: Math.round(q * 100) })], { type: "image/webp" });
}

export async function write(c: Canvas, to: Target, quality: Quality, source: string): Promise<Blob> {
  const blob = (b: Uint8Array | ArrayBuffer) => new Blob([b as BlobPart], { type: MIME[to] });
  if (to === "png") return c.convertToBlob({ type: "image/png" });
  if (to === "jpg") return onWhite(c).convertToBlob({ type: "image/jpeg", quality: Q[quality] });
  if (to === "webp") return toWebp(c, Q[quality]);
  if (to === "gif") return blob(await toGif(c));
  if (to === "bmp") return blob(toBmp(pixels(onWhite(c)), c.width, c.height));
  if (to === "tiff") return blob(toTiff(pixels(c), c.width, c.height));
  if (to === "ico") return blob(await toIco(c));
  if (to === "pdf") {
    const { imageToPdf } = await import("@/apps/pdf/lib");
    // Photos as JPG, everything with sharp edges as PNG.
    const photo = /^(jpg|jpeg|jpe|jfif|heic|heif|hif|avif)$/.test(source);
    return (await imageToPdf(await write(c, photo ? "jpg" : "png", "high", source))).blob;
  }
  throw new ConvertError("write");
}

/** Pages of a TIFF. Only the first is taken, and the person should know. */
async function tiffPages(blob: Blob) {
  const v = new DataView(await blob.arrayBuffer()), le = v.getUint16(0) === 0x4949;
  let n = 0;
  try {
    for (let at = v.getUint32(4, le); at && n < 1000; n++) at = v.getUint32(at + 2 + v.getUint16(at, le) * 12, le);
  } catch {}
  return n;
}

export async function image(w: Work): Promise<Done> {
  const notes: Note[] = [];
  const { ext } = w.known;
  if (ext === "gif" && (await moves(w.blob))) notes.push("frame");
  if (/^tiff?$/.test(ext) && (await tiffPages(w.blob)) > 1) notes.push("page");
  const c = await draw(w.blob, ext, w.onStop);
  w.onProgress(0.5);
  return { files: [{ name: "", blob: await write(c, w.to, w.quality, ext) }], notes };
}
