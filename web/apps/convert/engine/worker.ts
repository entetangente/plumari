import create, { type OldModule } from "./open-old.mjs";

/** Only workers have it, and the types of the page do not know it. */
declare class FileReaderSync {
  readAsArrayBuffer(b: Blob): ArrayBuffer;
}

/** Runs the reader for old formats and for iPhone pictures away from the page. One file at a time per worker. */
export type OldInfo = { seconds: number; format: string; video: { w: number; h: number; codec: string; fps: number; rotation: number; ok: boolean } | null; audio: { codec: string; channels: number; rate: number; ok: boolean } | null };
export type Piece = { kind: "video" | "audio"; at: number; length: number; data: ArrayBuffer; n: number; rate: number; ch: number };
export type Pixels = { data: ArrayBuffer; w: number; h: number };
export type Ask =
  | { op: "open"; blob: Blob }
  | { op: "want"; video: boolean; audio: boolean; w: number; h: number; rate: number }
  | { op: "next" }
  | { op: "picture"; codec: string; blob: Blob }
  | { op: "heic"; blob: Blob };

let mod: Promise<OldModule> | null = null;
const engine = () => (mod ??= create());
/** About this much is handed over at once, so that short pieces of sound do not cost a round trip each. */
const BATCH = 4_000_000;

async function open(blob: Blob): Promise<OldInfo> {
  const m = await engine();
  const files = new FileReaderSync();
  m.readAt = (pos, to, n) => {
    const part = new Uint8Array(files.readAsArrayBuffer(blob.slice(pos, pos + n)));
    m.HEAPU8.set(part, to);
    return part.length;
  };
  if (m._oo_open(blob.size, 0) < 0) throw new Error("read");
  const text = (p: number) => m.UTF8ToString(p);
  const v = text(m._oo_codec(1)), a = text(m._oo_codec(0));
  return {
    seconds: m._oo_duration(),
    format: text(m._oo_format()),
    video: v ? { w: m._oo_width(), h: m._oo_height(), codec: v, fps: m._oo_fps(), rotation: m._oo_rotation(), ok: !!m._oo_can(1) } : null,
    audio: a ? { codec: a, channels: m._oo_channels(), rate: m._oo_samplerate(), ok: !!m._oo_can(0) } : null,
  };
}

async function next(): Promise<Piece[]> {
  const m = await engine();
  const out: Piece[] = [];
  for (let size = 0; size < BATCH; ) {
    const r = m._oo_next();
    if (r < 0) throw new Error("read");
    if (!r) break;
    const video = r === 1, n = m._oo_count(), at = m._oo_data();
    const bytes = video ? n : n * m._oo_ch() * 4;
    out.push({ kind: video ? "video" : "audio", at: m._oo_time(), length: video ? m._oo_frame_duration() : 0, data: m.HEAPU8.slice(at, at + bytes).buffer, n, rate: m._oo_rate(), ch: m._oo_ch() });
    size += bytes;
  }
  return out;
}

async function picture(codec: string, blob: Blob): Promise<Pixels> {
  const m = await engine();
  const b = new Uint8Array(await blob.arrayBuffer());
  const data = m._malloc(b.length + 64), name = m.stringToNewUTF8(codec);
  if (!data) throw new Error("large");
  m.HEAPU8.set(b, data);
  m.HEAPU8.fill(0, data + b.length, data + b.length + 64);
  const r = m._oo_picture(name, data, b.length);
  m._free(data);
  m._free(name);
  if (r < 0) throw new Error("read");
  const at = m._oo_data();
  return { data: m.HEAPU8.slice(at, at + m._oo_count()).buffer, w: m._oo_w(), h: m._oo_h() };
}

async function heic(blob: Blob): Promise<Pixels> {
  const lib = (await import("libheif-js/libheif-wasm/libheif-bundle.mjs")).default();
  const list = new lib.HeifDecoder().decode(new Uint8Array(await blob.arrayBuffer()));
  const first = list.find((x) => x.is_primary?.()) ?? list[0];
  if (!first) throw new Error("read");
  const w = first.get_width(), h = first.get_height();
  const got = await new Promise<{ data: Uint8ClampedArray } | null>((res) => first.display({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }, res));
  for (const x of list) x.free?.();
  if (!got) throw new Error("read");
  return { data: got.data.buffer as ArrayBuffer, w, h };
}

const post = (id: number, ok: unknown, move: Transferable[]) => (self as unknown as Worker).postMessage({ id, ok }, move);
self.onmessage = async (e: MessageEvent<{ id: number; ask: Ask }>) => {
  const { id, ask } = e.data;
  try {
    if (ask.op === "open") post(id, await open(ask.blob), []);
    else if (ask.op === "want") {
      const m = await engine();
      m._oo_want(+ask.video, +ask.audio, ask.w, ask.h, ask.rate);
      post(id, true, []);
    } else if (ask.op === "next") {
      const p = await next();
      post(id, p, p.map((x) => x.data));
    } else {
      const p = ask.op === "heic" ? await heic(ask.blob) : await picture(ask.codec, ask.blob);
      post(id, p, [p.data]);
    }
  } catch (x) {
    self.postMessage({ id, error: String((x as Error)?.message ?? x) });
  }
};
