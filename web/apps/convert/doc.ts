/** One shape for every document: each format is read into it and written from it. */
export type Run = { s: string; b?: true; i?: true; u?: true; x?: true; code?: true; v?: "sup" | "sub"; href?: string };
export type Img = { data: Uint8Array; mime: "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/svg+xml"; /** in points */ w: number; h: number; alt?: string };
export type Block =
  | { t: "p"; runs: Run[]; align?: "center" | "right" | "justify"; quote?: true }
  | { t: "h"; level: number; runs: Run[] }
  | { t: "li"; depth: number; ordered: boolean; n: number; runs: Run[] }
  | { t: "table"; rows: Run[][][]; header: boolean }
  | { t: "img"; img: Img }
  | { t: "pre"; s: string }
  | { t: "hr" }
  | { t: "page" };
export type Note = "pictures" | "formulas" | "signs" | "plain" | "sheet" | "slides" | "layout";
export type Doc = { title: string; blocks: Block[]; notes: Set<Note> };

export const plain = (r: Run[]) => r.map((x) => x.s).join("");
const same = (a: Run, b: Run) => a.b === b.b && a.i === b.i && a.u === b.u && a.x === b.x && a.code === b.code && a.v === b.v && a.href === b.href;
/** Neighbours that look the same become one. Word splits words into many pieces. */
export function join(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.s) continue;
    const last = out.at(-1);
    if (last && same(last, r)) last.s += r.s;
    else out.push({ ...r });
  }
  return out;
}
/** Without blanks at both ends. */
export function trim(runs: Run[]): Run[] {
  const r = join(runs);
  while (r.length && !(r[0].s = r[0].s.replace(/^[ \n\t]+/, ""))) r.shift();
  while (r.length && !(r.at(-1)!.s = r.at(-1)!.s.replace(/[ \n\t]+$/, ""))) r.pop();
  return r;
}

const TYPES: [string, Img["mime"]][] = [["\x89PNG", "image/png"], ["\xff\xd8\xff", "image/jpeg"], ["GIF8", "image/gif"]];
/** A picture with its size in points, or null for kinds a document cannot carry (EMF, WMF …). */
export function picture(data: Uint8Array, w = 0, h = 0, alt?: string): Img | null {
  const starts = (s: string, at = 0) => [...s].every((c, i) => data[at + i] === c.charCodeAt(0));
  const mime = TYPES.find(([s]) => starts(s))?.[1] ?? (starts("RIFF") && starts("WEBP", 8) ? "image/webp" : null);
  if (!mime) return null;
  const px = sizeOf(data, mime);
  if (!px) return null;
  const k = 0.75; // 96 pixels are 72 points
  if (w && !h) h = (w * px[1]) / px[0];
  if (h && !w) w = (h * px[0]) / px[1];
  return { data, mime, w: w || px[0] * k, h: h || px[1] * k, ...(alt ? { alt } : {}) };
}
function sizeOf(b: Uint8Array, mime: string): [number, number] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (mime === "image/png") return [v.getUint32(16), v.getUint32(20)];
    if (mime === "image/gif") return [v.getUint16(6, true), v.getUint16(8, true)];
    if (mime === "image/webp") {
      const kind = String.fromCharCode(...b.subarray(12, 16));
      if (kind === "VP8X") return [1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(27, true) & 0xffffff)];
      if (kind === "VP8L") return [1 + (v.getUint16(21, true) & 0x3fff), 1 + ((v.getUint32(21, true) >> 14) & 0x3fff)];
      return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
    }
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [v.getUint16(i + 7), v.getUint16(i + 5)];
      i += 2 + v.getUint16(i + 2);
    }
  } catch {}
  return null;
}

/** "Heading 1" of a document with nothing above it is its title. */
export const titleOf = (blocks: Block[], fallback: string) => {
  const h = blocks.find((x) => x.t === "h");
  return (h && h.t === "h" && plain(h.runs).trim()) || fallback;
};
/** The numbers of ordered lists, counted anew after anything that is not a list. */
export function count(blocks: Block[]) {
  const at: number[] = [];
  for (const b of blocks) {
    if (b.t !== "li") {
      if (b.t !== "p" || !b.runs.length) at.length = 0;
      continue;
    }
    at.length = b.depth + 1;
    if (b.ordered) at[b.depth] = b.n > 0 ? b.n : (at[b.depth] ?? 0) + 1;
    b.n = b.ordered ? at[b.depth] : 0;
  }
  return blocks;
}
