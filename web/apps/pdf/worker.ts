import { shrink, type Codec, type Level } from "./shrink";

/** Shrinks PDFs away from the page, so it stays usable and the work can be stopped. */
export type ShrinkJob = { src: ArrayBuffer; level: Level; maxBytes: number };

async function draw(src: Parameters<Codec["jpeg"]>[0], w: number, h: number) {
  const bmp = await createImageBitmap(src instanceof Blob ? src : new ImageData(src.data as Uint8ClampedArray<ArrayBuffer>, src.w, src.h));
  let from: ImageBitmap | OffscreenCanvas = bmp;
  // Halving step by step keeps thin lines that one big step would skip in some browsers.
  for (;;) {
    const last = from.width <= w * 2 && from.height <= h * 2;
    const c: OffscreenCanvas = new OffscreenCanvas(last ? w : Math.max(w, Math.ceil(from.width / 2)), last ? h : Math.max(h, Math.ceil(from.height / 2)));
    const x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(from, 0, 0, c.width, c.height);
    from = c;
    if (last) break;
  }
  bmp.close();
  return from as OffscreenCanvas;
}

const codec: Codec = {
  async jpeg(src, w, h, q) {
    const b = await (await draw(src, w, h)).convertToBlob({ type: "image/jpeg", quality: q });
    if (b.type !== "image/jpeg") throw new Error("no jpeg");
    return new Uint8Array(await b.arrayBuffer());
  },
  async pixels(src, w, h) {
    return (await draw(src, w, h)).getContext("2d")!.getImageData(0, 0, w, h).data;
  },
};

self.onmessage = async (e: MessageEvent<ShrinkJob>) => {
  const { src, level, maxBytes } = e.data;
  try {
    let last = 0;
    const out = await shrink(new Uint8Array(src), level, maxBytes, codec, (part) => {
      if (part - last < 0.02) return;
      last = part;
      self.postMessage({ part });
    });
    self.postMessage({ out });
  } catch (x) {
    self.postMessage({ error: String(x) });
  }
};
