import { palette as colours } from "./palette";
import type { ConversionAudioOptions, ConversionVideoOptions, Input, OutputFormat } from "mediabunny";

/**
 * Cutting and converting with WebCodecs, the encoders built into the browser. Where nothing about the
 * picture or sound changes, the data is copied as it is: that is fast and loses no quality.
 */
/** `first`: where the clock of the recording starts. `seconds`: where it ends. */
export type Info = { first: number; seconds: number; video: { w: number; h: number; codec: string } | null; audio: { codec: string; channels: number; rate: number } | null; kind: string; tags: string[] };
export type Format = "mp4" | "webm" | "mov" | "mkv" | "mp3" | "m4a" | "wav" | "ogg" | "flac";
/** The choices in this app. The converter for all files (apps/convert) knows a few more. */
export const VIDEO: Format[] = ["mp4", "webm"];
export const AUDIO: Format[] = ["mp3", "m4a", "wav", "ogg"];
export const MIME: Record<Format | "gif", string> = { mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", flac: "audio/flac", gif: "image/gif" };
export type Job = { format: Format; start: number; end: number; height: number; quality: "keep" | "high" | "medium" | "low"; maxMb: number; mute: boolean; exact: boolean; clean: boolean };
export class MediaError extends Error {
  constructor(public code: "read" | "codec" | "small" | "canceled") {
    super(code);
  }
}

const lib = () => import("mediabunny");
const inputs = new WeakMap<Blob, Promise<Input>>();
function open(blob: Blob) {
  let p = inputs.get(blob);
  if (!p) {
    p = lib().then((m) => new m.Input({ source: new m.BlobSource(blob), formats: m.ALL_FORMATS }));
    inputs.set(blob, p);
  }
  return p;
}

export async function inspect(blob: Blob): Promise<Info> {
  try {
    const input = await open(blob);
    const [v, a, seconds, format, tags] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack(), input.computeDuration(), input.getFormat(), input.getMetadataTags().catch(() => ({}))]);
    if (!v && !a) throw new Error("empty");
    const raw = (tags as { raw?: Record<string, unknown> }).raw ?? {};
    const found = Object.entries(tags).filter(([k, x]) => k !== "raw" && x != null && !(Array.isArray(x) && !x.length)).map(([k]) => k);
    // Phones write the place of recording as "©xyz" or an ISO 6709 string.
    if (Object.keys(raw).some((k) => /xyz|loci|location|gps/i.test(k))) found.unshift("location");
    if (Object.keys(raw).some((k) => /^(©mak|©mod|make|model)$|quicktime\.(make|model)/i.test(k))) found.push("device");
    // Recordings from cameras and television often start their clock somewhere, not at zero.
    const first = Math.max(0, await input.getFirstTimestamp([v, a].filter((t) => t !== null)));
    return { first, seconds, kind: format.name, tags: found, video: v && { w: v.displayWidth, h: v.displayHeight, codec: v.codec ?? "?" }, audio: a && { codec: a.codec ?? "?", channels: a.numberOfChannels, rate: a.sampleRate } };
  } catch {
    throw new MediaError("read");
  }
}

/** Small pictures along the timeline. */
export async function filmstrip(blob: Blob, info: Info, count: number, height: number, onFrame: (i: number, c: CanvasImageSource) => void, live: () => boolean) {
  const [m, input] = await Promise.all([lib(), open(blob)]);
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return;
  const sink = new m.CanvasSink(track, { height, poolSize: 0 });
  const first = await track.getFirstTimestamp();
  let i = 0;
  for await (const f of sink.canvasesAtTimestamps(Array.from({ length: count }, (_, k) => first + ((k + 0.5) / count) * (info.seconds - first)))) {
    if (!live()) return;
    if (f) onFrame(i, f.canvas);
    i++;
  }
}

/** Loudness along the timeline, 0 to 1. Long recordings are sampled in places. */
export async function waveform(blob: Blob, info: Info, count: number, live: () => boolean): Promise<number[] | null> {
  const [m, input] = await Promise.all([lib(), open(blob)]);
  const track = await input.getPrimaryAudioTrack();
  if (!track || !(await track.canDecode())) return null;
  const sink = new m.AudioBufferSink(track);
  const peaks: number[] = Array(count).fill(0);
  const peak = (b: AudioBuffer, from: number) => {
    const d = b.getChannelData(0);
    for (let k = 0; k < d.length; k += 8) {
      const i = Math.floor(((from + k / b.sampleRate) / info.seconds) * count);
      if (i >= 0 && i < count) peaks[i] = Math.max(peaks[i], Math.abs(d[k]));
    }
  };
  if (info.seconds > 600) {
    let i = 0;
    for await (const w of sink.buffersAtTimestamps(Array.from({ length: count }, (_, k) => ((k + 0.5) / count) * info.seconds))) {
      if (!live()) return null;
      if (w) peaks[i] = w.buffer.getChannelData(0).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      i++;
    }
  } else
    for await (const w of sink.buffers()) {
      if (!live()) return null;
      peak(w.buffer, w.timestamp);
    }
  const top = Math.max(...peaks, 0.01);
  return peaks.map((x) => x / top);
}

const COPY: Record<Format, { v: string[]; a: string[] }> = {
  // VP9 and Opus are allowed inside MP4, but phones and messengers often do not play them.
  mp4: { v: ["avc", "hevc"], a: ["aac", "mp3"] }, webm: { v: ["vp8", "vp9", "av1"], a: ["opus", "vorbis"] },
  mov: { v: ["avc", "hevc"], a: ["aac", "mp3"] }, mkv: { v: ["avc", "hevc", "vp8", "vp9", "av1"], a: ["aac", "mp3", "opus", "vorbis", "flac", "ac3", "eac3"] },
  mp3: { v: [], a: ["mp3"] }, m4a: { v: [], a: ["aac"] }, wav: { v: [], a: [] }, ogg: { v: [], a: ["opus", "vorbis"] }, flac: { v: [], a: ["flac"] },
};
export const isVideoFormat = (f: Format) => VIDEO.includes(f) || f === "mov" || f === "mkv";

/** Encoders miss the wanted data rate with restless pictures. Then it is tried again with less, twice at most. */
export async function convert(blob: Blob, info: Info, job: Job, onProgress: (p: number) => void, onCancel: (stop: () => void) => void): Promise<Blob> {
  let squeeze = 1;
  for (let round = 0; ; round++) {
    const out = await once(blob, info, job, squeeze, onProgress, onCancel);
    const over = out.size / (job.maxMb * 1_000_000);
    if (!(job.maxMb > 0) || job.format === "wav" || over <= 1 || round === 2) return out;
    squeeze *= 0.9 / over;
  }
}

async function once(blob: Blob, info: Info, job: Job, squeeze: number, onProgress: (p: number) => void, onCancel: (stop: () => void) => void): Promise<Blob> {
  const [m, input] = await Promise.all([lib(), open(blob)]);
  const start = Math.max(job.start, info.first);
  const span = Math.max(0.05, job.end - start);
  const formats: Record<Format, () => OutputFormat> = {
    mp4: () => new m.Mp4OutputFormat({ fastStart: "in-memory" }), webm: () => new m.WebMOutputFormat(), mp3: () => new m.Mp3OutputFormat(), m4a: () => new m.Mp4OutputFormat({ fastStart: "in-memory" }), wav: () => new m.WavOutputFormat(), ogg: () => new m.OggOutputFormat(), flac: () => new m.FlacOutputFormat(),
    mov: () => new m.MovOutputFormat({ fastStart: "in-memory" }), mkv: () => new m.MkvOutputFormat(),
  };
  if (job.format === "mp3" && !(await m.canEncodeAudio("mp3"))) (await import("@mediabunny/mp3-encoder")).registerMp3Encoder();
  const q = { keep: m.QUALITY_HIGH, high: m.QUALITY_HIGH, medium: m.QUALITY_MEDIUM, low: m.QUALITY_LOW }[job.quality];
  const wantsVideo = isVideoFormat(job.format) && !!info.video;

  // Fit into a given size: sound gets a small fixed share, the picture the rest.
  let vBits: number | null = null, aBits: number | null = null;
  if (job.maxMb > 0 && job.format !== "wav") {
    const total = (job.maxMb * 1_000_000 * 8 * 0.94 * squeeze) / span;
    if (wantsVideo) {
      aBits = job.mute || !info.audio ? 0 : Math.max(32_000, Math.min(128_000, total * 0.12));
      vBits = Math.max(30_000, total - aBits);
      if (total - aBits < 60_000 && squeeze === 1) throw new MediaError("small");
    } else {
      aBits = Math.min(320_000, total);
      if (aBits < 24_000 && squeeze === 1) throw new MediaError("small");
    }
    // Already small enough: no need to make it worse.
    if ((blob.size * span) / info.seconds < job.maxMb * 950_000 && job.quality === "keep" && squeeze === 1) vBits = aBits = null;
  }
  const sameSize = !job.height || !info.video || job.height >= info.video.h;
  let height = sameSize ? undefined : job.height;
  // A tiny data rate looks better with fewer pixels than with blocks.
  if (vBits && info.video) {
    const cap = [1080, 720, 540, 480, 360, 240].find((h) => h * h * (info.video!.w / info.video!.h) * 30 * 0.05 <= vBits!) ?? 240;
    if (cap < (height ?? info.video.h)) height = cap;
  }
  const cut = start > info.first + 0.02;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const vCopy = COPY[job.format].v.includes(info.video?.codec ?? "") && job.quality === "keep" && !height && !vBits && !(cut && job.exact);
  const aCopy = COPY[job.format].a.includes(info.audio?.codec ?? "") && job.quality === "keep" && !aBits;
  const video: ConversionVideoOptions = !wantsVideo ? { discard: true } : vCopy ? {} : { forceTranscode: true, codec: job.format === "webm" ? "vp9" : "avc", bitrate: vBits ? Math.floor(vBits) : q, ...(height ? { height: even(height), width: even((height * info.video!.w) / info.video!.h), fit: "fill" } : {}) };
  const audio: ConversionAudioOptions = job.mute && isVideoFormat(job.format) ? { discard: true } : aCopy ? {} : { forceTranscode: true, codec: ({ mp4: "aac", mov: "aac", mkv: "aac", flac: "flac", m4a: "aac", webm: "opus", ogg: "opus", mp3: "mp3", wav: "pcm-s16" } as const)[job.format], ...(job.format === "wav" || job.format === "flac" ? {} : { bitrate: aBits ? Math.floor(aBits) : q }) };
  // Not every browser can write AAC. Opus inside MP4 plays in current browsers and players.
  if (audio.codec === "aac" && !(await m.canEncodeAudio("aac"))) {
    if (job.format === "m4a") throw new MediaError("codec");
    audio.codec = "opus";
  }

  const target = new m.BufferTarget();
  const output = new m.Output({ format: formats[job.format](), target });
  const c = await m.Conversion.init({ input, output, tracks: "primary", video, audio, trim: { start, end: job.end }, copy: { shiftTolerance: cut && job.exact ? 0.03 : Infinity }, showWarnings: false, ...(job.clean ? { tags: () => ({ creationTime: null }) } : {}) });
  const lost = c.discardedTracks.filter((d) => d.reason !== "discarded_by_user" && d.reason !== "max_track_count_reached" && d.reason !== "max_track_count_of_type_reached");
  if (!c.isValid || lost.length) throw new MediaError("codec");
  c.onProgress = onProgress;
  let stopped = false;
  onCancel(() => {
    stopped = true;
    c.cancel();
  });
  try {
    await c.execute();
  } catch (e) {
    if (stopped) throw new MediaError("canceled");
    throw e;
  }
  return new Blob([target.buffer!], { type: MIME[job.format] });
}

/** Lets the page react in between. A timer would be slowed down to one round a second while the window is covered. */
const breathe = () => new Promise<void>((done) => {
  const c = new MessageChannel();
  c.port1.onmessage = () => { c.port1.close(); done(); };
  c.port2.postMessage(0);
});

export async function gif(blob: Blob, info: Info, o: { start: number; end: number; width: number; fps: number }, onProgress: (p: number) => void, live: () => boolean): Promise<Blob> {
  const [m, input, g] = await Promise.all([lib(), open(blob), import("gifenc")]);
  const track = await input.getPrimaryVideoTrack();
  if (!track || !info.video || !(await track.canDecode())) throw new MediaError("codec");
  const width = Math.min(o.width, info.video.w), height = Math.max(1, Math.round((width * info.video.h) / info.video.w));
  const sink = new m.CanvasSink(track, { width, height, fit: "fill", poolSize: 1 });
  const n = Math.max(1, Math.round((o.end - o.start) * o.fps));
  const enc = g.GIFEncoder();
  // GIF counts in hundredths of a second; the leftovers are carried on so the speed stays right.
  let i = 0, shown = 0;
  for await (const f of sink.canvasesAtTimestamps(Array.from({ length: n }, (_, k) => o.start + k / o.fps))) {
    if (!live()) throw new MediaError("canceled");
    if (!f) { i++; continue; }
    const ctx = f.canvas.getContext("2d") as CanvasRenderingContext2D;
    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = colours(data);
    const until = Math.round(((i + 1) / o.fps) * 100);
    enc.writeFrame(g.applyPalette(data, palette), width, height, { palette, delay: (until - shown) * 10 });
    shown = until;
    onProgress(++i / n);
    if (i % 4 === 0) await breathe();
  }
  enc.finish();
  return new Blob([enc.bytes()], { type: MIME.gif });
}

export async function still(blob: Blob, at: number): Promise<Blob> {
  const [m, input] = await Promise.all([lib(), open(blob)]);
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new MediaError("codec");
  const f = await new m.CanvasSink(track).getCanvas(at);
  if (!f) throw new MediaError("read");
  const c = document.createElement("canvas");
  c.width = f.canvas.width;
  c.height = f.canvas.height;
  c.getContext("2d")!.drawImage(f.canvas, 0, 0);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new MediaError("read"))), "image/png"));
}

/** 75.25 → "1:15.3", and back from "1:15.3", "75,3" or "1:02:03" */
export function clock(t: number, digits = 1) {
  const r = +t.toFixed(digits);
  const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), s = (r % 60).toFixed(digits).padStart(digits ? digits + 3 : 2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
export function parseClock(s: string) {
  const p = s.trim().replace(",", ".").split(":").map(Number);
  return !p.length || p.length > 3 || p.some((x) => !Number.isFinite(x) || x < 0) ? NaN : p.reduce((a, x) => a * 60 + x, 0);
}
