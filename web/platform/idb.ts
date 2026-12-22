/**
 * Minimal IndexedDB wrapper. Everything plumari stores lives in one database on this device.
 * Stores: docs (documents of every app), tray (items passed between apps), kv (small values).
 */
import { emptyFiles, pack, sweep, unpack } from "~/files-store";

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
    req.onsuccess = () => resolve(req.result);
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
    return wrap((await store(name, "readwrite")).put(packed, key));
  },
  async del(name: StoreName, key: IDBValidKey) {
    return wrap((await store(name, "readwrite")).delete(key));
  },
  async clear(name: StoreName) {
    await wrap((await store(name, "readwrite")).clear());
    if (!(await Promise.all((["docs", "tray", "kv"] as const).map(async (n) => wrap((await store(n)).count())))).some(Boolean)) await emptyFiles();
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

/** At the start: removes files of documents that are gone. */
export async function tidyFiles() {
  await sweep(await Promise.all((["docs", "tray", "kv"] as const).map(async (n) => wrap((await store(n)).getAll()))));
}
