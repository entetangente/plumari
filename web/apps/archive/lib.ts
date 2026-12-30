import type { Entry, FileEntry } from "@zip.js/zip.js";

/**
 * Reading and writing archives in the browser. ZIP goes through zip.js (passwords, ZIP64), TAR and GZ
 * are read here. Files are only unpacked when somebody looks at them, so large archives open quickly.
 */
export type Item = {
  id: string;
  path: string;
  size: number;
  date: number;
  /** added by hand, or unpacked from a lone .gz */
  blob?: Blob;
  /** position in the source archive: entry number for ZIP, byte offset for TAR */
  at?: number;
  locked?: boolean;
};
export type Source = { kind: "zip" | "tar"; blob: Blob };
export type Opened = { source: Source | null; items: Item[]; format: "zip" | "tar.gz" };
export class ArchiveError extends Error {
  constructor(public code: "unsupported" | "broken" | "password" | "large" | "bomb", public detail = "") {
    super(code);
  }
}

/**
 * A few kilobytes can unpack to gigabytes and take all memory. Up to 1 GB is always fine, more only if the
 * archive itself is of some size: real files hardly ever shrink to a hundredth, the made-up ones do.
 */
const FREE = 1_000_000_000;
export const roomFor = (packed: number, free = FREE) => Math.max(free, packed * 100);
const MAX_ENTRIES = 250_000;

/** Hands the bytes on and stops as soon as there are more than allowed, whatever the archive said before. */
function atMost(max: number, code: "bomb" | "broken") {
  let n = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(part, out) {
      if ((n += part.byteLength) > max) throw new ArchiveError(code);
      out.enqueue(part);
    },
  });
}

let seq = 0;
export const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Paths inside archives are untrusted: no drive letters, no leading slash, no "..". */
export function cleanPath(p: string) {
  return p.replace(/\\/g, "/").replace(/^[a-z]:/i, "").split("/").map((x) => x.replace(/[\x00-\x1f]/g, "")).filter((x) => x && x !== "." && x !== "..").join("/");
}
/** Leftovers of macOS and Windows that nobody misses. */
export const isJunk = (p: string) => /(^|\/)(__MACOSX(\/|$)|\.DS_Store$|\._[^/]*$|Thumbs\.db$|desktop\.ini$)/i.test(p);
export const baseName = (p: string) => p.slice(p.lastIndexOf("/") + 1);

async function zipLib() {
  const z = await import("@zip.js/zip.js");
  // Workers would be loaded from a blob: URL. The browser's own compression streams are off the main thread anyway.
  z.configure({ useWebWorkers: false });
  return z;
}
const entryCache = new WeakMap<Blob, Promise<Entry[]>>();
function zipEntries(blob: Blob) {
  let p = entryCache.get(blob);
  if (!p) {
    p = zipLib().then(async (z) => {
      const all: Entry[] = [];
      for await (const e of new z.ZipReader(new z.BlobReader(blob)).getEntriesGenerator()) if (all.push(e) > MAX_ENTRIES) throw new ArchiveError("bomb");
      return all;
    });
    entryCache.set(blob, p);
  }
  return p;
}

export async function sniff(blob: Blob): Promise<"zip" | "gz" | "tar" | "7z" | "rar" | "bz2" | "xz" | null> {
  const b = new Uint8Array(await blob.slice(0, 265).arrayBuffer());
  const is = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (is(0x50, 0x4b, 3, 4) || is(0x50, 0x4b, 5, 6)) return "zip";
  if (is(0x1f, 0x8b)) return "gz";
  if (is(0x37, 0x7a, 0xbc, 0xaf)) return "7z";
  if (is(0x52, 0x61, 0x72, 0x21)) return "rar";
  if (is(0x42, 0x5a, 0x68)) return "bz2";
  if (is(0xfd, 0x37, 0x7a, 0x58)) return "xz";
  if (String.fromCharCode(...b.slice(257, 262)) === "ustar") return "tar";
  return null;
}

export async function openArchive(blob: Blob, name: string, free = FREE): Promise<Opened> {
  const kind = await sniff(blob);
  if (kind === "zip") {
    const entries = await zipEntries(blob).catch((e) => {
      throw e instanceof ArchiveError ? e : new ArchiveError("broken");
    });
    if (entries.reduce((a, e) => a + e.uncompressedSize, 0) > roomFor(blob.size, free)) throw new ArchiveError("bomb");
    const items = entries.flatMap((e, at): Item[] => {
      const path = cleanPath(e.filename);
      return e.directory || !path ? [] : [{ id: newId(), path, size: e.uncompressedSize, date: e.lastModDate?.getTime() || 0, at, locked: e.encrypted || undefined }];
    });
    return { source: { kind: "zip", blob }, items, format: "zip" };
  }
  if (kind === "gz") {
    const plain = await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip")).pipeThrough(atMost(roomFor(blob.size, free), "bomb"))).blob().catch((e) => {
      throw e instanceof ArchiveError ? e : new ArchiveError("broken");
    });
    if ((await sniff(plain)) === "tar" || /\.(tgz|tar\.gz)$/i.test(name)) return { source: { kind: "tar", blob: plain }, items: await readTar(plain), format: "tar.gz" };
    const inner = cleanPath(name.replace(/\.gz$/i, "")) || "file";
    return { source: null, items: [{ id: newId(), path: inner, size: plain.size, date: Date.now(), blob: plain }], format: "zip" };
  }
  if (kind === "tar") return { source: { kind: "tar", blob }, items: await readTar(blob), format: "tar.gz" };
  throw new ArchiveError("unsupported", kind ?? name.split(".").pop() ?? "");
}

async function readTar(blob: Blob): Promise<Item[]> {
  const out: Item[] = [];
  const dec = new TextDecoder();
  const str = (b: Uint8Array) => dec.decode(b.subarray(0, b.indexOf(0) < 0 ? b.length : b.indexOf(0)));
  let pos = 0;
  let next: { path?: string; size?: number; mtime?: number } = {};
  while (pos + 512 <= blob.size) {
    const h = new Uint8Array(await blob.slice(pos, pos + 512).arrayBuffer());
    if (h.every((x) => x === 0)) break;
    // Sizes above 8 GB are stored in binary.
    let size = h[124] & 0x80 ? h.subarray(125, 136).reduce((a, x) => a * 256 + x, 0) : parseInt(str(h.subarray(124, 136)).trim() || "0", 8);
    if (!Number.isFinite(size)) throw new ArchiveError("broken");
    const type = String.fromCharCode(h[156] || 48);
    const at = pos + 512;
    if (type === "x" || type === "L") {
      const text = dec.decode(await blob.slice(at, at + size).arrayBuffer());
      if (type === "L") next.path = text.replace(/\0+$/, "");
      else for (const m of text.matchAll(/\d+ (path|size|mtime)=([^\n]*)\n/g)) next = { ...next, [m[1]]: m[1] === "path" ? m[2] : +m[2] };
    } else {
      if (next.size != null) size = next.size;
      const prefix = String.fromCharCode(...h.subarray(257, 263)) === "ustar\0" ? str(h.subarray(345, 500)) : "";
      const path = cleanPath(next.path ?? (prefix ? `${prefix}/` : "") + str(h.subarray(0, 100)));
      const date = (next.mtime ?? parseInt(str(h.subarray(136, 148)).trim() || "0", 8)) * 1000;
      if ((type === "0" || type === "7") && path && out.push({ id: newId(), path, size, date, at }) > MAX_ENTRIES) throw new ArchiveError("bomb");
      next = {};
    }
    if (!(size >= 0)) throw new ArchiveError("broken"); // would never reach the end
    pos = at + Math.ceil(size / 512) * 512;
  }
  return out;
}

export async function extract(item: Item, source: Source | null, password: string, mime = ""): Promise<Blob> {
  if (item.blob) return item.blob;
  if (!source || item.at == null) throw new ArchiveError("broken");
  if (source.kind === "tar") return source.blob.slice(item.at, item.at + item.size, mime);
  if (item.locked && !password) throw new ArchiveError("password");
  const entries = await zipEntries(source.blob);
  const e = entries[item.at] as FileEntry | undefined;
  if (!e || !e.getData) throw new ArchiveError("broken");
  try {
    // The size in the list is only what the archive claims. The real data must not go beyond it.
    const room = atMost(e.uncompressedSize, "broken");
    const [blob] = await Promise.all([new Response(room.readable).blob(), e.getData(room.writable, { password: password || undefined, checkSignature: true })]);
    return blob.slice(0, blob.size, mime);
  } catch (err) {
    if (err instanceof ArchiveError) throw err;
    throw new ArchiveError(item.locked ? "password" : "broken", String(err));
  }
}

/** Already compressed, a second round only costs time. */
const PACKED = /\.(zip|gz|tgz|7z|rar|bz2|xz|jpe?g|png|webp|avif|gif|heic|mp[34]|m4[av]|mov|mkv|webm|ogg|opus|aac|flac|docx|xlsx|pptx|odt|ods|epub|woff2?)$/i;

export async function pack(items: Item[], source: Source | null, o: { format: "zip" | "tar.gz"; openWith: string; password: string; onProgress: (done: number) => void }): Promise<Blob> {
  const seen = new Set<string>();
  const unique = (p: string) => {
    let q = p;
    for (let i = 2; seen.has(q); i++) q = p.replace(/(\.[^./]*)?$/, (ext) => ` (${i})${ext}`);
    seen.add(q);
    return q;
  };
  let done = 0;
  if (o.format === "zip") {
    const z = await zipLib();
    const w = new z.ZipWriter(new z.BlobWriter("application/zip"), { password: o.password || undefined, encryptionStrength: 3, extendedTimestamp: true });
    for (const it of items) {
      const blob = await extract(it, source, o.openWith);
      await w.add(unique(it.path), new z.BlobReader(blob), { lastModDate: new Date(it.date || Date.now()), ...(PACKED.test(it.path) ? { level: 0 } : {}) });
      o.onProgress(++done);
    }
    return w.close();
  }
  const parts: BlobPart[] = [];
  for (const it of items) {
    const blob = await extract(it, source, o.openWith);
    const path = unique(it.path);
    if (/[^\x20-\x7e]/.test(path) || path.length > 100) {
      const body = pax("path", path);
      parts.push(tarHeader("PaxHeader", body.length, it.date, "x"), body, new Uint8Array(pad(body.length)));
    }
    parts.push(tarHeader(path, blob.size, it.date, "0"), blob, new Uint8Array(pad(blob.size)));
    o.onProgress(++done);
  }
  parts.push(new Uint8Array(1024));
  return new Response(new Blob(parts).stream().pipeThrough(new CompressionStream("gzip")), { headers: { "content-type": "application/gzip" } }).blob();
}
const pad = (n: number) => (512 - (n % 512)) % 512;
/** "<length> key=value\n", where the length counts itself. */
function pax(key: string, value: string) {
  const enc = new TextEncoder();
  const rest = ` ${key}=${value}\n`;
  const bare = enc.encode(rest).length;
  let n = bare + String(bare).length;
  if (bare + String(n).length !== n) n = bare + String(n).length;
  return enc.encode(n + rest);
}
function tarHeader(name: string, size: number, date: number, type: string) {
  const h = new Uint8Array(512);
  const put = (at: number, s: string) => h.set(new TextEncoder().encode(s), at);
  const oct = (at: number, n: number, len: number) => put(at, Math.floor(n).toString(8).padStart(len - 1, "0") + "\0");
  put(0, name.replace(/[^\x20-\x7e]/g, "_").slice(0, 100));
  oct(100, 0o644, 8);
  oct(108, 0, 8);
  oct(116, 0, 8);
  if (size < 8 ** 11) oct(124, size, 12);
  else { let n = size; for (let i = 135; i > 124; i--) { h[i] = n % 256; n = Math.floor(n / 256); } h[124] = 0x80; }
  oct(136, Math.max(0, (date || Date.now()) / 1000), 12);
  put(148, "        ");
  put(156, type);
  put(257, "ustar\0" + "00");
  put(148, h.reduce((a, x) => a + x, 0).toString(8).padStart(6, "0") + "\0 ");
  return h;
}

/* ---------- tree ---------- */
export type Row = { key: string; name: string; depth: number; item?: Item; dir?: { path: string; count: number; size: number; open: boolean } };
type Node = { dirs: Map<string, Node>; files: Item[]; count: number; size: number };

export function rows(items: Item[], isOpen: (path: string) => boolean, lang: string): Row[] {
  const make = (): Node => ({ dirs: new Map(), files: [], count: 0, size: 0 });
  const root = make();
  for (const it of items) {
    let n = root;
    const parts = it.path.split("/");
    for (const d of parts.slice(0, -1)) {
      if (!n.dirs.has(d)) n.dirs.set(d, make());
      n = n.dirs.get(d)!;
      n.count++;
      n.size += it.size;
    }
    n.files.push(it);
  }
  const cmp = new Intl.Collator(lang, { numeric: true }).compare;
  const out: Row[] = [];
  const walk = (n: Node, prefix: string, depth: number) => {
    for (const [name, d] of [...n.dirs].sort((a, b) => cmp(a[0], b[0]))) {
      const path = prefix + name;
      const open = isOpen(path);
      out.push({ key: `d:${path}`, name, depth, dir: { path, count: d.count, size: d.size, open } });
      if (open) walk(d, `${path}/`, depth + 1);
    }
    for (const it of [...n.files].sort((a, b) => cmp(baseName(a.path), baseName(b.path)))) out.push({ key: it.id, name: baseName(it.path), depth, item: it });
  };
  walk(root, "", 0);
  return out;
}
