import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { MIME } from "@/apps/convert/formats";
import { native } from "~/native";

/**
 * Files plumari was opened with, by a right click in the Explorer. They end up in the field on the start
 * page, exactly as if they had been dropped there.
 */
export type Item = { id: number; name: string; size: number; modified: number };
export type Arrived = { files: File[]; /** Still being read. */ busy: boolean; failed: boolean };

/** Says that files are on their way. The start animation makes room at once. */
export const OPENED = "plumari:opened";
/** Files marked together come one after the other. Within this time they belong together. */
const TOGETHER = 1500;

const MORE: Record<string, string> = {
  jpeg: MIME.jpg, jfif: MIME.jpg, svg: "image/svg+xml", avif: "image/avif", heic: "image/heic", heif: "image/heif", tif: MIME.tiff,
  m4v: MIME.mp4, avi: "video/x-msvideo", mpg: "video/mpeg", mpeg: "video/mpeg", ogv: "video/ogg", opus: MIME.ogg, aac: "audio/aac", aif: MIME.aiff,
  htm: MIME.html, markdown: MIME.md, yml: MIME.yaml, css: "text/css", zip: "application/zip", tar: "application/x-tar", gz: "application/gzip", tgz: "application/gzip",
};
/** A dropped file brings its type along, one from the disk only has its name. */
export function typeOf(name: string): string {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";
  const known: Record<string, string> = { ...MIME, ...MORE };
  return Object.hasOwn(known, ext) ? known[ext] : "";
}

export async function readItem(x: Item): Promise<File> {
  try {
    const parts: Blob[] = [];
    for (let at = 0; ; ) {
      const piece = await invoke<ArrayBuffer>("opened_read", { id: x.id, at });
      if (!piece.byteLength) break;
      // As a blob each piece may leave the memory again, which matters for long videos.
      parts.push(new Blob([piece]));
      at += piece.byteLength;
    }
    return new File(parts, x.name, { type: typeOf(x.name), lastModified: x.modified });
  } finally {
    void invoke("opened_done", { id: x.id }).catch(() => {});
  }
}

let now: Arrived | null = null;
const subs = new Set<() => void>();
export const arrived = {
  get: () => now,
  watch: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
  /** The field has them, so they do not come back when the start page is opened again. */
  taken: () => void (now = null),
};

/** Calls `home` as soon as files arrive, so that the start page is there to take them. */
export function watchOpened(home: () => void) {
  if (!native) return () => {};
  let batch: File[] = [];
  let failed = false;
  let last = -Infinity;
  let line = Promise.resolve();
  const say = (busy: boolean) => {
    now = { files: batch, busy, failed };
    subs.forEach((f) => f());
  };
  const look = async () => {
    const items = await invoke<Item[]>("opened_take");
    if (!items.length) return;
    if (performance.now() - last > TOGETHER) {
      batch = [];
      failed = false;
    }
    window.dispatchEvent(new Event(OPENED));
    home();
    say(true);
    for (const x of items) {
      try {
        batch = [...batch, await readItem(x)];
      } catch {
        failed = true;
      }
    }
    // They arrive in any order, but pages to be joined should follow their names.
    batch.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    last = performance.now();
    say(false);
  };
  const next = () => void (line = line.then(look).catch(() => {}));
  const off = listen("opened", next);
  // Those from the start itself were there before anyone listened.
  void off.then(next);
  return () => void off.then((f) => f());
}
