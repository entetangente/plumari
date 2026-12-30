/**
 * Minimal IndexedDB wrapper. Everything plumari stores lives in one database on this device.
 * Stores: docs (documents of every app), tray (items passed between apps), kv (small values).
 * Files inside records live apart in files-store.ts, because WebKit loses a stored Blob when its record is rewritten.
 */
const STORES: StoreName[] = ["docs", "tray", "kv"];
import { emptyFiles, pack, sweep, unpack } from "./files-store";

const DB_NAME = "plumari";
const DB_VERSION = 1;
export type StoreName = "docs" | "tray" | "kv";

let dbp: Promise<IDBDatabase> | null = null;

export function idbAvailable() {
  return typeof indexedDB !== "undefined";
}

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("docs")) db.createObjectStore("docs", { keyPath: "id" }).createIndex("app", "app");
      if (!db.objectStoreNames.contains("tray")) db.createObjectStore("tray", { keyPath: "id" });
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
    };
    req.onsuccess = () => {
      resolve(req.result);
      // Once per page: files of documents deleted earlier (or in another tab) go away.
      setTimeout(() => void tidyFiles().catch(() => {}), 5000);
    };
    req.onerror = () => {
      dbp = null;
      reject(req.error);
    };
  });
  return dbp;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

/** Resolves when the change is really on the disk. A request can succeed and still be taken back, for example when the disk is full. */
async function change<T>(name: StoreName, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const s = await store(name, "readwrite");
  const r = f(s);
  return new Promise((ok, no) => {
    s.transaction.oncomplete = () => ok(r.result);
    s.transaction.onerror = s.transaction.onabort = () => no(s.transaction.error ?? r.error);
  });
}

async function store(name: StoreName, mode: IDBTransactionMode = "readonly") {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export const idb = {
  async get<T>(name: StoreName, key: IDBValidKey): Promise<T | undefined> {
    return unpack(await (wrap((await store(name)).get(key)) as Promise<T | undefined>));
  },
  async all<T>(name: StoreName): Promise<T[]> {
    return unpack(await (wrap((await store(name)).getAll()) as Promise<T[]>));
  },
  async byIndex<T>(name: StoreName, index: string, value: IDBValidKey): Promise<T[]> {
    return unpack(await (wrap((await store(name)).index(index).getAll(value)) as Promise<T[]>));
  },
  async put<T>(name: StoreName, value: T, key?: IDBValidKey) {
    const packed = await pack(value);
    return change(name, (s) => s.put(packed, key));
  },
  async del(name: StoreName, key: IDBValidKey) {
    await change(name, (s) => s.delete(key));
    soonTidy();
  },
  async clear(name: StoreName) {
    await change(name, (s) => s.clear());
    // Everything gone: the files go too, at once. Otherwise only what nothing mentions any more.
    const left = await Promise.all(STORES.map(async (n) => wrap((await store(n)).count())));
    if (!left.some(Boolean)) await emptyFiles();
    else soonTidy();
  },
};

/** Tiny pub/sub so open tabs of the same app (and the data page) stay in sync. */
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("plumari") : null;
const local = new Set<(msg: { store: StoreName; app?: string }) => void>();
export function notify(msg: { store: StoreName; app?: string }) {
  local.forEach((f) => f(msg));
  channel?.postMessage(msg);
}
export function onChange(f: (msg: { store: StoreName; app?: string }) => void) {
  local.add(f);
  const h = (e: MessageEvent) => f(e.data);
  channel?.addEventListener("message", h);
  return () => {
    local.delete(f);
    channel?.removeEventListener("message", h);
  };
}
/** Only messages from other browser tabs. */
export function onRemote(f: (msg: { store: StoreName; app?: string }) => void) {
  const h = (e: MessageEvent) => f(e.data);
  channel?.addEventListener("message", h);
  return () => channel?.removeEventListener("message", h);
}

/** Removes stored files that no record mentions any more. */
export async function tidyFiles(now?: number) {
  await sweep(await Promise.all(STORES.map(async (n) => wrap((await store(n)).getAll()))), now);
}
let tidyTimer: ReturnType<typeof setTimeout> | undefined;
function soonTidy() {
  clearTimeout(tidyTimer);
  tidyTimer = setTimeout(() => void tidyFiles().catch(() => {}), 1500);
}
