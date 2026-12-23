import { shrinkGray, toGray, type Gray, type Rgba } from "./gray";
import { findPage, type Quad } from "./page-edges";
import { prepare, type Wish } from "./prepare";
import type { Look } from "./clean";
import type { Stroke } from "./rules";
import { isWritten, letters } from "./written";

/** Straightens and cleans pictures away from the page, so it stays usable. */
export type Job =
  | { id: number; kind: "sheet"; src: ImageBitmap; wish: Wish; /** long side of the finished page */ side: number }
  | { id: number; kind: "written"; src: Blob };
export type Ready = { quad: Quad; look: Look; page: Blob; read: Blob; w: number; h: number; lines: Stroke[]; ink: boolean; lies: boolean };

/** The simplest picture format there is: a short head and one byte per pixel. */
function pgm(g: Gray): Blob {
  return new Blob([`P5\n${g.w} ${g.h}\n255\n`, g.d as BlobPart], { type: "image/x-portable-graymap" });
}

function pixels(b: ImageBitmap, longSide = Infinity): Rgba {
  const k = Math.min(1, longSide / Math.max(b.width, b.height));
  const w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k));
  const x = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
  // Clear areas of a picture stand for paper.
  x.fillStyle = "#fff";
  x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = "high";
  x.drawImage(b, 0, 0, w, h);
  b.close();
  return { d: x.getImageData(0, 0, w, h).data, w, h };
}

async function encode(p: Rgba, look: Look, side: number): Promise<Blob> {
  const c = new OffscreenCanvas(p.w, p.h);
  c.getContext("2d")!.putImageData(new ImageData(p.d as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), 0, 0);
  const k = Math.min(1, side / Math.max(p.w, p.h));
  let out = c;
  if (k < 1) {
    out = new OffscreenCanvas(Math.round(p.w * k), Math.round(p.h * k));
    const x = out.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(c, 0, 0, out.width, out.height);
  }
  return out.convertToBlob(look === "bw" ? { type: "image/png" } : { type: "image/jpeg", quality: 0.82 });
}

self.onmessage = async ({ data: j }: MessageEvent<Job>) => {
  try {
    if (j.kind === "written") {
      const g = toGray(pixels(await createImageBitmap(j.src), 1500));
      const n = letters(g);
      self.postMessage({ id: j.id, out: isWritten(n, n >= 40 && !!findPage(shrinkGray(g, 1200))) });
      return;
    }
    const s = prepare(pixels(j.src), j.wish);
    const page = await encode(s.page, s.look, j.side);
    self.postMessage({ id: j.id, out: { quad: s.quad, look: s.look, page, read: pgm(s.read), w: s.read.w, h: s.read.h, lines: s.lines, ink: s.ink, lies: s.lies } satisfies Ready });
  } catch (e) {
    self.postMessage({ id: j.id, error: String(e) });
  }
};
