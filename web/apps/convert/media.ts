import { palette as colours } from "@/apps/media/palette";
import type { AudioCodec, OutputFormat, Rotation, VideoCodec } from "mediabunny";
import { convert, gif, inspect, isVideoFormat, MediaError, type Format, type Info } from "@/apps/media/lib";
import { ConvertError, MIME, type Done, type Note, type Target, type Work } from "./formats";
import type { Piece } from "./engine/worker";

/**
 * Sound and video. The browser's own decoders come first, they are fast and keep what need not change.
 * What they cannot open (AVI, WMV, FLV, WMA, AC-3 …) goes through the reader in engine/, and only the
 * writing is left to the browser.
 */
const CLIP = 20; // seconds of a GIF, longer ones become huge
const lib = () => import("mediabunny");

/** Encoders that are missing in some browsers, above all in the WebKit of older Macs. Loaded when needed. */
async function ready(codec: AudioCodec) {
  const m = await lib();
  // MP3 always comes from the own encoder: some systems have one that ignores the wanted quality.
  if (codec === "mp3") {
    (await import("@mediabunny/mp3-encoder")).registerMp3Encoder();
    return true;
  }
  if (await m.canEncodeAudio(codec)) return true;
  if (codec === "aac") (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  else if (codec === "flac") (await import("@mediabunny/flac-encoder")).registerFlacEncoder();
  return m.canEncodeAudio(codec);
}
const AUDIO: Partial<Record<Target, AudioCodec>> = { mp4: "aac", mov: "aac", mkv: "aac", webm: "opus", mp3: "mp3", m4a: "aac", ogg: "opus", flac: "flac", wav: "pcm-s16", aiff: "pcm-s16" };

/** WAV and AIFF hold the same numbers, only the other way round. */
export function wavToAiff(wav: Uint8Array): Uint8Array {
  const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  let at = 12, ch = 2, rate = 44100, data = 0, size = 0;
  while (at + 8 <= wav.length) {
    const id = String.fromCharCode(...wav.subarray(at, at + 4)), n = v.getUint32(at + 4, true);
    if (id === "fmt ") { ch = v.getUint16(at + 10, true); rate = v.getUint32(at + 12, true); }
    if (id === "data") { data = at + 8; size = Math.min(n, wav.length - data); break; }
    at += 8 + n + (n % 2);
  }
  size -= size % (ch * 2);
  const out = new Uint8Array(54 + size), o = new DataView(out.buffer);
  const put = (s: string, p: number) => [...s].forEach((c, i) => (out[p + i] = c.charCodeAt(0)));
  put("FORM", 0); o.setUint32(4, 46 + size); put("AIFF", 8);
  put("COMM", 12); o.setUint32(16, 18); o.setUint16(20, ch); o.setUint32(22, size / (ch * 2)); o.setUint16(26, 16);
  // The rate as an 80-bit float.
  const e = Math.floor(Math.log2(rate));
  o.setUint16(28, 16383 + e);
  o.setUint32(30, Math.round(rate * 2 ** (31 - e)));
  put("SSND", 38); o.setUint32(42, size + 8);
  for (let i = 0; i < size; i += 2) { out[54 + i] = wav[data + i + 1]; out[55 + i] = wav[data + i]; }
  return out;
}

async function native(w: Work, info: Info, notes: Note[]): Promise<Blob> {
  if (w.to === "gif") {
    let live = true;
    w.onStop(() => { live = false; });
    return gif(w.blob, info, { start: info.first, end: Math.min(info.first + CLIP, info.seconds), width: 480, fps: 12 }, w.onProgress, () => live);
  }
  const format = (w.to === "aiff" ? "wav" : w.to) as Format;
  const codec = AUDIO[w.to];
  if (codec && info.audio) await ready(codec);
  const go = (quality: "keep" | Work["quality"]) => convert(w.blob, info, { format, start: 0, end: info.seconds, height: 0, quality, maxMb: 0, mute: false, exact: false, clean: isVideoFormat(format) }, w.onProgress, w.onStop);
  if (w.quality !== "high") return go(w.quality);
  // Whoever wants an MP4 wants it to play everywhere, and HEVC from an iPhone does not. So it becomes H.264 if possible.
  if (w.to === "mp4" && info.video?.codec === "hevc") {
    try {
      return await go("high");
    } catch (e) {
      if (!(e instanceof MediaError) || e.code !== "codec") throw e;
      notes.push("hevc");
    }
  }
  return go("keep");
}

/** A decoded picture (I420, limited range) as RGBA, turned upright. Without a canvas, which may stand still while the window is covered. */
export function rgba(p: Uint8Array, w: number, h: number, turn: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4), cw = w >> 1, u0 = w * h, v0 = u0 + cw * (h >> 1);
  const [kr, kgu, kgv, kb] = h > 576 ? [1.793, 0.213, 0.533, 2.112] : [1.596, 0.392, 0.813, 2.017];
  // Where the next pixel to the right and the next row land in the turned picture.
  const [from, dx, dy] = turn === 90 ? [h - 1, h, -1] : turn === 180 ? [w * h - 1, -1, -w] : turn === 270 ? [(w - 1) * h, -h, 1] : [0, 1, w];
  for (let y = 0; y < h; y++)
    for (let x = 0, to = (from + y * dy) * 4; x < w; x++, to += dx * 4) {
      const c = (y >> 1) * cw + (x >> 1), l = 1.164 * (p[y * w + x] - 16), u = p[u0 + c] - 128, v = p[v0 + c] - 128;
      out[to] = l + kr * v;
      out[to + 1] = l - kgu * u - kgv * v;
      out[to + 2] = l + kb * u;
      out[to + 3] = 255;
    }
  return out;
}

async function old(w: Work, notes: Note[]): Promise<Blob> {
  const [m, { reader }] = await Promise.all([lib(), import("./engine/old")]);
  const r = reader();
  let stopped = false;
  w.onStop(() => {
    stopped = true;
    r.close();
  });
  try {
    const info = await r.open(w.blob).catch(() => { throw new ConvertError(stopped ? "canceled" : "read"); });
    const moving = w.to === "gif" || isVideoFormat(w.to as Format);
    if (moving && !info.video) throw new ConvertError("read");
    if (moving && !info.video!.ok) throw new ConvertError(info.video!.codec === "hevc" ? "hevc" : "read");
    const sound = w.to !== "gif" && !!info.audio?.ok;
    if (!moving && !sound) throw new ConvertError("read");
    const v = info.video!;
    const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
    const k = w.to === "gif" ? Math.min(1, 480 / v.w) : 1;
    const W = moving ? even(v.w * k) : 0, H = moving ? even(v.h * k) : 0;
    const codec = AUDIO[w.to];
    const rate = !sound ? 0 : codec === "opus" ? 48000 : codec === "aac" || codec === "mp3" ? (info.audio!.rate > 46000 ? 48000 : info.audio!.rate > 24000 ? 44100 : 24000) : 0;
    await r.want({ video: moving, audio: sound, w: W, h: H, rate });
    const progress = (t: number) => info.seconds > 0 && w.onProgress(Math.min(0.99, t / info.seconds));

    async function* pieces(): AsyncGenerator<Piece> {
      for (;;) {
        const list = await r.next().catch(() => { throw new ConvertError(stopped ? "canceled" : "read"); });
        if (!list.length) return;
        yield* list;
      }
    }
    const step = 1 / (v?.fps > 0 && v.fps <= 240 ? v.fps : 25);
    let last = -Infinity;
    const stamp = (p: Piece) => {
      // Old files number their pictures badly: every one has to come after the one before.
      let at = p.at >= 0 ? p.at : Math.max(0, last + step);
      if (at <= last) at = last + step / 2;
      return (last = at);
    };
    const picture = (p: Piece) => {
      const at = stamp(p);
      return new m.VideoSample(new Uint8Array(p.data), { format: "I420", codedWidth: W, codedHeight: H, timestamp: at, duration: p.length > 0 ? p.length : step, colorSpace: { primaries: H > 576 ? "bt709" : "smpte170m", transfer: H > 576 ? "bt709" : "smpte170m", matrix: H > 576 ? "bt709" : "smpte170m", fullRange: false } });
    };

    if (w.to === "gif") {
      const { GIFEncoder, applyPalette } = await import("gifenc");
      const enc = GIFEncoder(), turned = v.rotation % 180 !== 0;
      const gw = turned ? H : W, gh = turned ? W : H;
      let shown = 0, due = 0;
      for await (const p of pieces()) {
        if (p.at > CLIP) { notes.push("clip"); break; }
        stamp(p);
        if (last + 1e-6 >= due) {
          const data = rgba(new Uint8Array(p.data), W, H, v.rotation), palette = colours(data);
          const until = Math.max(shown + 2, Math.round((last + Math.max(step, 1 / 12)) * 100));
          enc.writeFrame(applyPalette(data, palette), gw, gh, { palette, delay: (until - shown) * 10 });
          shown = until;
          due = last + 1 / 12 - step / 2;
        }
        progress((last / Math.min(CLIP, info.seconds || CLIP)) * info.seconds);
      }
      if (!shown) throw new ConvertError("read");
      enc.finish();
      return new Blob([enc.bytes() as BlobPart], { type: MIME.gif });
    }

    const formats: Partial<Record<Target, () => OutputFormat>> = {
      mp4: () => new m.Mp4OutputFormat({ fastStart: "in-memory" }), mov: () => new m.MovOutputFormat({ fastStart: "in-memory" }), webm: () => new m.WebMOutputFormat(), mkv: () => new m.MkvOutputFormat(),
      mp3: () => new m.Mp3OutputFormat(), m4a: () => new m.Mp4OutputFormat({ fastStart: "in-memory" }), ogg: () => new m.OggOutputFormat(), flac: () => new m.FlacOutputFormat(), wav: () => new m.WavOutputFormat(), aiff: () => new m.WavOutputFormat(),
    };
    const q = { high: m.QUALITY_HIGH, medium: m.QUALITY_MEDIUM, low: m.QUALITY_LOW }[w.quality];
    const target = new m.BufferTarget(), output = new m.Output({ format: formats[w.to]!(), target });
    let vs: InstanceType<typeof m.VideoSampleSource> | null = null, as: InstanceType<typeof m.AudioSampleSource> | null = null;
    if (moving) {
      const vc: VideoCodec = w.to === "webm" ? "vp9" : "avc";
      if (!(await m.canEncodeVideo(vc, { width: W, height: H }))) throw new ConvertError("write");
      vs = new m.VideoSampleSource({ codec: vc, bitrate: q });
      output.addVideoTrack(vs, { rotation: v.rotation as Rotation });
    }
    if (sound) {
      if (!(await ready(codec!))) throw new ConvertError("write");
      as = new m.AudioSampleSource({ codec: codec!, ...(codec!.startsWith("pcm") || codec === "flac" ? {} : { bitrate: q }) });
      output.addAudioTrack(as);
    }
    await output.start();
    let heard = 0;
    for await (const p of pieces()) {
      if (p.kind === "video") {
        const s = picture(p);
        await vs!.add(s);
        s.close();
        progress(last);
      } else {
        // Gapless while the clock of the file agrees; after a real gap it starts again at the new time.
        if (p.at >= 0 && Math.abs(p.at - heard) > 0.25) heard = Math.max(heard, p.at);
        const s = new m.AudioSample({ data: p.data, format: "f32", numberOfChannels: p.ch, sampleRate: p.rate, timestamp: heard });
        heard += p.n / p.rate;
        await as!.add(s);
        s.close();
        if (!moving) progress(heard);
      }
    }
    if (moving && last < 0) throw new ConvertError("read");
    if (!moving && !heard) throw new ConvertError("read");
    await output.finalize();
    return new Blob([target.buffer!], { type: MIME[w.to] });
  } catch (e) {
    if (stopped) throw new ConvertError("canceled");
    throw e;
  } finally {
    r.close();
  }
}

export async function media(w: Work): Promise<Done> {
  const notes: Note[] = [];
  let out: Blob | null = null;
  let halted = false;
  const halt = w.onStop;
  w = { ...w, onStop: (stop) => halt(() => { halted = true; stop(); }) };
  // Moving GIFs are nothing for a video decoder. MPEG recordings look like a few moments of MP3 to it.
  if (w.known.kind !== "motion" && !/^(mpg|mpeg|mpe|vob|m2v|mp2)$/.test(w.known.ext)) {
    try {
      const info = await inspect(w.blob);
      // A picture that only the other reader can open must not be lost on the way.
      if (w.known.kind === "video" && !info.video) throw new ConvertError("read");
      if (w.to === "gif" ? !info.video : isVideoFormat(w.to as Format) ? !info.video : !info.audio) throw new ConvertError("read");
      if (w.to === "gif" && info.seconds - info.first > CLIP) notes.push("clip");
      out = await native(w, info, notes);
    } catch (e) {
      if (halted || (e instanceof MediaError && e.code === "canceled")) throw new ConvertError("canceled");
      notes.length = 0;
    }
  }
  if (!out) {
    out = await old(w, notes);
  }
  if (w.to === "aiff") out = new Blob([wavToAiff(new Uint8Array(await out.arrayBuffer())) as BlobPart], { type: MIME.aiff });
  return { files: [{ name: "", blob: out }], notes };
}
