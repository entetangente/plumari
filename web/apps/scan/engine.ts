"use client";
import type { Worker as Reader } from "tesseract.js";
import type { Job, Ready } from "./worker";
import type { Blocks } from "./words";

/** The two helpers behind reading pictures: one prepares them, the others recognise text. All files come with the app. */
const HOME = "/vendor/ocr";
const IDLE = 60_000;

/* ---------- pictures ---------- */

let artist: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { ok: (v: never) => void; no: (e: Error) => void }>();
function ask<T>(job: { kind: "sheet" } & Omit<Extract<Job, { kind: "sheet" }>, "id"> | { kind: "written" } & Omit<Extract<Job, { kind: "written" }>, "id">, move: Transferable[] = []): Promise<T> {
  if (!artist) {
    artist = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    artist.onmessage = ({ data }: MessageEvent<{ id: number; out?: never; error?: string }>) => {
      const w = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) w?.no(new Error(data.error));
      else w?.ok(data.out as never);
    };
    artist.onerror = () => {
      waiting.forEach((w) => w.no(new Error("worker")));
      waiting.clear();
      artist?.terminate();
      artist = null;
    };
  }
  const id = ++seq;
  return new Promise<T>((ok, no) => {
    waiting.set(id, { ok, no });
    artist!.postMessage({ ...job, id }, move);
  });
}
export const prepareSheet = (src: ImageBitmap, wish: Extract<Job, { kind: "sheet" }>["wish"], side: number) => ask<Ready>({ kind: "sheet", src, wish, side }, [src]);
/** Does the picture show text worth reading? */
export const showsText = (src: Blob) => ask<boolean>({ kind: "written", src });

/* ---------- text ---------- */

const free: Reader[] = [];
const queue: ((r: Reader) => void)[] = [];
let running = 0;
let rest: ReturnType<typeof setTimeout> | undefined;
/** Every reader needs memory for itself, so only half of the processor cores get one. */
const most = () => Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));

async function hire(): Promise<Reader> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  // The German model reads English just as well, so one is enough and nobody has to choose.
  const w = await createWorker("deu", OEM.LSTM_ONLY, {
    workerPath: `${HOME}/worker.min.js`, corePath: `${HOME}/tesseract-core-simd-lstm.wasm.js`, langPath: HOME,
    workerBlobURL: false, cacheMethod: "none", gzip: true,
  });
  await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, user_defined_dpi: "300" });
  return w;
}
async function take(): Promise<Reader> {
  clearTimeout(rest);
  const r = free.pop();
  if (r) return r;
  if (running < most()) {
    running++;
    try {
      return await hire();
    } catch (e) {
      running--;
      throw e;
    }
  }
  return new Promise((ok) => queue.push(ok));
}
function give(r: Reader) {
  const next = queue.shift();
  if (next) return next(r);
  free.push(r);
  clearTimeout(rest);
  // Gives the memory back after a while without work.
  rest = setTimeout(() => {
    running -= free.length;
    free.splice(0).forEach((x) => void x.terminate());
  }, IDLE);
}

export async function recognise(picture: Blob): Promise<Blocks | null> {
  const r = await take();
  try {
    return (await r.recognize(picture, {}, { blocks: true, text: false })).data.blocks as Blocks | null;
  } finally {
    give(r);
  }
}
