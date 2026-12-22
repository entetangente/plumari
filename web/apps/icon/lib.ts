/** Icon building: one piece of artwork in, every size and container format out. */
export type Shape = "none" | "square" | "round" | "circle" | "feather";
export type Style = { shape: Shape; bg: string; pad: number };
/** Artwork with its visible part, so padding is measured from what one can see. */
export type Art = { img: CanvasImageSource; x: number; y: number; w: number; h: number; opaque: boolean };

const canvas = (w: number, h = w) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
const ctxOf = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = url;
  });
}

/** Visible box of an image, found on a small copy. */
function boxOf(img: CanvasImageSource, w: number, h: number) {
  const k = Math.min(1, 512 / Math.max(w, h));
  const c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  const g = ctxOf(c);
  g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, solid = 0;
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const a = d[(y * c.width + x) * 4 + 3];
      if (a > 250) solid++;
      if (a > 12) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
  if (x1 < 0) return null;
  return { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k, opaque: solid > c.width * c.height * 0.98 };
}

export async function artFromBlob(blob: Blob): Promise<Art> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    await img.decode().catch(() => {});
    const w = img.naturalWidth, h = img.naturalHeight;
    const b = w && h ? boxOf(img, w, h) : null;
    if (!b) throw new Error("empty");
    return { img, ...b };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Give an SVG a real size, otherwise browsers draw it small and blurry. */
export function sizedSvg(svg: string): string {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const el = doc.documentElement;
  if (el.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) throw new Error("svg");
  const w = parseFloat(el.getAttribute("width") ?? ""), h = parseFloat(el.getAttribute("height") ?? "");
  if (!el.getAttribute("viewBox")) el.setAttribute("viewBox", `0 0 ${w || 300} ${h || 150}`);
  const [, , vw, vh] = el.getAttribute("viewBox")!.trim().split(/[\s,]+/).map(Number);
  const k = 1024 / Math.max(vw || 1, vh || 1);
  el.setAttribute("width", String(vw * k));
  el.setAttribute("height", String(vh * k));
  return new XMLSerializer().serializeToString(el);
}
export const artFromSvg = (svg: string) => artFromBlob(new Blob([sizedSvg(svg)], { type: "image/svg+xml" }));

export function artFromText(text: string, o: { color: string; weight: number; font: string; emoji: boolean }): Art | null {
  const c = canvas(1400, 900);
  const g = ctxOf(c);
  const family = o.emoji ? '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' : o.font === "serif" ? 'Georgia,"Times New Roman",serif' : o.font === "mono" ? "ui-monospace,Menlo,Consolas,monospace" : `${getComputedStyle(document.body).fontFamily},sans-serif`;
  let size = 560;
  g.font = `${o.weight} ${size}px ${family}`;
  const wide = g.measureText(text).width;
  if (wide > 1300) size *= 1300 / wide;
  g.font = `${o.weight} ${size}px ${family}`;
  g.fillStyle = o.color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 700, 450);
  const b = boxOf(c, c.width, c.height);
  return b && { img: c, ...b, opaque: false };
}

function path(g: CanvasRenderingContext2D, shape: Shape, n: number) {
  g.beginPath();
  if (shape === "circle") g.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2);
  else if (shape === "round") g.roundRect(0, 0, n, n, n * 0.225);
  else if (shape === "feather") g.roundRect(0, 0, n, n, [n * 0.28, 0, n * 0.28, n * 0.28]);
  else g.rect(0, 0, n, n);
}

/** Draw at one size. Shrinks in halves, which keeps 16 px versions of photos and logos clean. */
export function render(art: Art, n: number, s: Style): HTMLCanvasElement {
  const c = canvas(n);
  const g = ctxOf(c);
  g.imageSmoothingQuality = "high";
  if (s.shape !== "none") {
    path(g, s.shape, n);
    g.save();
    g.clip();
    g.fillStyle = s.bg;
    g.fillRect(0, 0, n, n);
  }
  // A photo without transparency fills the shape, a logo sits inside it.
  const inner = n * (1 - (2 * s.pad) / 100);
  const fill = art.opaque && s.shape !== "none";
  const k = fill ? Math.max(inner / art.w, inner / art.h) : Math.min(inner / art.w, inner / art.h);
  const w = art.w * k, h = art.h * k;
  let src: CanvasImageSource = art.img, sx = art.x, sy = art.y, sw = art.w, sh = art.h;
  while (sw / w > 2.2) {
    const half = canvas(Math.max(1, Math.round(sw / 2)), Math.max(1, Math.round(sh / 2)));
    const hg = ctxOf(half);
    hg.imageSmoothingQuality = "high";
    hg.drawImage(src, sx, sy, sw, sh, 0, 0, half.width, half.height);
    src = half; sx = 0; sy = 0; sw = half.width; sh = half.height;
  }
  if (fill) {
    g.beginPath();
    g.rect((n - inner) / 2, (n - inner) / 2, inner, inner);
    g.clip();
  }
  g.drawImage(src, sx, sy, sw, sh, (n - w) / 2, (n - h) / 2, w, h);
  if (s.shape !== "none") g.restore();
  return c;
}

export const png = (c: HTMLCanvasElement) =>
  new Promise<Uint8Array<ArrayBuffer>>((ok, no) => c.toBlob(async (b) => (b ? ok(new Uint8Array(await b.arrayBuffer())) : no(new Error("png"))), "image/png"));

/** Windows icon with PNG images inside. */
export function ico(images: { size: number; data: Uint8Array }[]) {
  const head = 6 + images.length * 16;
  const out = new Uint8Array(head + images.reduce((a, i) => a + i.data.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true);
  v.setUint16(4, images.length, true);
  let at = head;
  images.forEach((im, i) => {
    const e = 6 + i * 16;
    out[e] = out[e + 1] = im.size >= 256 ? 0 : im.size;
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, im.data.length, true);
    v.setUint32(e + 12, at, true);
    out.set(im.data, at);
    at += im.data.length;
  });
  return out;
}

/** macOS icon: PNG images with a four letter type each. */
const ICNS: [string, number][] = [["icp4", 16], ["icp5", 32], ["ic11", 32], ["ic12", 64], ["ic07", 128], ["ic13", 256], ["ic08", 256], ["ic14", 512], ["ic09", 512], ["ic10", 1024]];
export function icns(bySize: Map<number, Uint8Array>) {
  const parts = ICNS.map(([type, size]) => ({ type, data: bySize.get(size)! }));
  const out = new Uint8Array(8 + parts.reduce((a, p) => a + 8 + p.data.length, 0));
  const v = new DataView(out.buffer);
  const tag = (at: number, s: string, len: number) => {
    for (let i = 0; i < 4; i++) out[at + i] = s.charCodeAt(i);
    v.setUint32(at + 4, len);
  };
  tag(0, "icns", out.length);
  let at = 8;
  for (const p of parts) {
    tag(at, p.type, p.data.length + 8);
    out.set(p.data, at + 8);
    at += p.data.length + 8;
  }
  return out;
}

/** SVG favicon from SVG artwork: background shape plus the original drawing, still sharp at any size. */
export function svgIcon(svg: string, art: Art, s: Style) {
  const doc = new DOMParser().parseFromString(sizedSvg(svg), "image/svg+xml");
  const el = doc.documentElement;
  const full = +el.getAttribute("width")!, tall = +el.getAttribute("height")!;
  const k = (512 * (1 - (2 * s.pad) / 100)) / Math.max(art.w, art.h);
  el.setAttribute("width", (full * k).toFixed(2));
  el.setAttribute("height", (tall * k).toFixed(2));
  el.setAttribute("x", (256 - (art.x + art.w / 2) * k).toFixed(2));
  el.setAttribute("y", (256 - (art.y + art.h / 2) * k).toFixed(2));
  const bg = `fill="${s.bg}"`;
  const shape = { none: "", square: `<path ${bg} d="M0 0h512v512H0z"/>`, round: `<rect ${bg} width="512" height="512" rx="115"/>`, circle: `<circle ${bg} cx="256" cy="256" r="256"/>`, feather: `<path ${bg} d="M143 0h369v369a143 143 0 0 1-143 143H143A143 143 0 0 1 0 369V143A143 143 0 0 1 143 0z"/>` }[s.shape];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${shape}${new XMLSerializer().serializeToString(el)}</svg>`;
}

/** Can the icon be told apart from a browser tab of this colour? */
export function visibleOn(c: HTMLCanvasElement, [r, g, b]: [number, number, number]) {
  const lin = (x: number) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  const lum = (x: number, y: number, z: number) => 0.2126 * lin(x) + 0.7152 * lin(y) + 0.0722 * lin(z);
  const back = lum(r, g, b);
  const d = ctxOf(c).getImageData(0, 0, c.width, c.height).data;
  let seen = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    if (a < 0.2) continue;
    const l = lum(d[i] * a + r * (1 - a), d[i + 1] * a + g * (1 - a), d[i + 2] * a + b * (1 - a));
    if ((Math.max(l, back) + 0.05) / (Math.min(l, back) + 0.05) >= 1.6) seen++;
  }
  return seen / (c.width * c.height) > 0.06;
}

export type Out = { path: string; data: Uint8Array | string; note: "ico" | "svg" | "apple" | "png" | "mask" | "manifest" | "html" | "ios" | "play" | "mac" | "win" };
export type Target = "web" | "next" | "app";

/** Home screen icons fill the whole square, so a logo needs a little air of its own. */
export const homeStyle = (art: Art, s: Style): Style => ({ ...s, shape: "square", pad: art.opaque ? s.pad : Math.max(s.pad, 12) });

export async function build(art: Art, s: Style, o: { target: Target; svg: string | null; name: string; theme: string }): Promise<Out[]> {
  // Phones cut the shape themselves: full square, no transparency, some air for the round mask.
  const solid: Style = homeStyle(art, s);
  const roomy: Style = { ...solid, pad: art.opaque ? s.pad : Math.max(s.pad, 18) };
  const at = (n: number, st = s) => png(render(art, n, st));
  if (o.target === "app") {
    const mac: Style = s.shape === "none" ? s : { ...s };
    const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
    const all = new Map(await Promise.all(sizes.map(async (n) => [n, await at(n, mac)] as const)));
    return [
      { path: "ios/AppIcon-1024.png", data: await at(1024, solid), note: "ios" },
      { path: "android/play-store-512.png", data: await at(512, solid), note: "play" },
      { path: "android/ic_launcher-foreground-432.png", data: await at(432, { ...s, shape: "none", pad: Math.max(s.pad, 22) }), note: "mask" },
      { path: "macos/icon.icns", data: icns(all), note: "mac" },
      { path: "windows/icon.ico", data: ico([16, 24, 32, 48, 64, 256].map((size) => ({ size, data: all.get(size)! }))), note: "win" },
    ];
  }
  const fav = ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await at(size) }))));
  const svg = o.svg ? svgIcon(o.svg, art, s) : null;
  if (o.target === "next")
    return [
      { path: "app/favicon.ico", data: fav, note: "ico" },
      svg ? { path: "app/icon.svg", data: svg, note: "svg" } : { path: "app/icon.png", data: await at(512), note: "png" },
      { path: "app/apple-icon.png", data: await at(180, solid), note: "apple" },
    ];
  const manifest = {
    name: o.name, short_name: o.name.slice(0, 12), start_url: "/", display: "standalone", background_color: s.shape === "none" ? "#ffffff" : s.bg, theme_color: o.theme,
    icons: [{ src: "/icon-192.png", type: "image/png", sizes: "192x192" }, { src: "/icon-512.png", type: "image/png", sizes: "512x512" }, { src: "/icon-maskable-512.png", type: "image/png", sizes: "512x512", purpose: "maskable" }],
  };
  return [
    { path: "favicon.ico", data: fav, note: "ico" },
    ...(svg ? [{ path: "icon.svg", data: svg, note: "svg" } as Out] : []),
    { path: "apple-touch-icon.png", data: await at(180, solid), note: "apple" },
    { path: "icon-192.png", data: await at(192), note: "png" },
    { path: "icon-512.png", data: await at(512), note: "png" },
    { path: "icon-maskable-512.png", data: await at(512, roomy), note: "mask" },
    { path: "manifest.webmanifest", data: JSON.stringify(manifest, null, 2), note: "manifest" },
  ];
}

export const snippet = (svg: boolean, theme: string) =>
  [`<link rel="icon" href="/favicon.ico" sizes="32x32">`, ...(svg ? [`<link rel="icon" href="/icon.svg" type="image/svg+xml">`] : []), `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`, `<link rel="manifest" href="/manifest.webmanifest">`, `<meta name="theme-color" content="${theme}">`].join("\n");
