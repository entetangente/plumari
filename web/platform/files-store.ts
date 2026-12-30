/**
 * Where files (Blobs) inside documents and the tray live.
 *
 * WebKit (Safari, and the Mac app's window) throws away the file behind a stored Blob as soon as
 * the record holding it is written again. A Blob read before is then unreadable after a reload,
 * and documents save themselves all the time. So every file is stored once, in its own database,
 * and never rewritten. Records only hold a reference { "plumari:file": id }.
 * The Mac app found this first; this is the same approach, with an age guard for other tabs.
 */
const KEY = "plumari:file";
const DB = "plumari-files";
/** Files younger than this are never swept, so a tab cannot remove what another tab just saved. */
const GRACE = 10 * 60 * 1000;

/** `bytes` instead of `blob` where the browser refuses to store files as such, see write(). */
type Old = Blob;
type Stored = { at: number; blob?: Blob; bytes?: ArrayBuffer; type?: string; name?: string; modified?: number };

/**
 * WebKit refuses Blobs in windows that keep nothing (private browsing): "Error preparing Blob/File
 * data to be stored in object store". Plain bytes are accepted there, so they are the second try.
 */
async function write(id: string, b: Blob) {
  const at = Date.now();
  try {
    await run("readwrite", (s) => s.put({ blob: b, at } satisfies Stored, id));
  } catch {
    const file = b instanceof File ? { name: b.name, modified: b.lastModified } : {};
    const bytes = await b.arrayBuffer();
    await run("readwrite", (s) => s.put({ bytes, type: b.type, at, ...file } satisfies Stored, id));
  }
}

function read(st: Stored | Old | undefined): Blob {
  if (st instanceof Blob) return st;
  if (st?.blob) return st.blob;
  if (!st?.bytes) return new Blob([]);
  if (st.name === undefined) return new Blob([st.bytes], { type: st.type });
  return new File([st.bytes], st.name, { type: st.type, lastModified: st.modified });
}

/** The reference of every file that is stored, or being stored. Whoever saves the same file again waits for that write. */
let ids = new WeakMap<Blob, Promise<string>>();
/** What sweep() removed. The document may have dropped such a file, but an undo or a reopened tab brings it back: then it is stored anew. */
const gone = new Set<string>();
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => {
      dbp = null;
      no(r.error);
    };
  });
  return dbp;
}

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction("files", mode);
  const r = f(tx.objectStore("files"));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(r.result);
    tx.onerror = tx.onabort = () => no(tx.error ?? r.error);
  });
}

/** Copies plain objects and arrays, and replaces what change() answers for. Everything else stays as it is. */
async function map(v: unknown, change: (v: object) => Promise<unknown> | undefined): Promise<unknown> {
  if (!v || typeof v !== "object") return v;
  const other = change(v);
  if (other) return other;
  if (Array.isArray(v)) return Promise.all(v.map((x) => map(x, change)));
  if (Object.getPrototypeOf(v) !== Object.prototype) return v;
  return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await map(x, change)] as const)));
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

async function keep(b: Blob) {
  let stored = ids.get(b);
  if (stored && gone.has(await stored)) {
    if (ids.get(b) === stored) ids.delete(b);
    stored = ids.get(b);
  }
  if (!stored) {
    const id = newId();
    const mine = ids;
    // Remembered at once, so two saves in quick succession do not store the file twice. A reference is
    // only given out after the write, or a document could point to a file that never arrived.
    stored = write(id, b).then(
      () => id,
      (e) => {
        mine.delete(b);
        throw e;
      },
    );
    ids.set(b, stored);
  }
  return { [KEY]: await stored };
}

/** Replaces every Blob in a value by a reference, storing each file once. */
export const pack = <T>(v: T) => map(v, (x) => (x instanceof Blob ? keep(x) : undefined)) as Promise<T>;

const refOf = (x: object) => (KEY in x ? String((x as Record<string, unknown>)[KEY]) : null);

/** Puts the files back in place of their references. A missing file becomes an empty one of the same kind. */
export const unpack = <T>(v: T) =>
  map(v, (x) => {
    const id = refOf(x);
    if (!id) return undefined;
    return run<Stored | Old | undefined>("readonly", (s) => s.get(id)).then((st) => {
      const file = read(st);
      ids.set(file, Promise.resolve(id));
      return file;
    });
  }) as Promise<T>;

/** Removes files that no record mentions any more and that are older than the grace period. */
export async function sweep(records: unknown[], now = Date.now()) {
  const used = new Set<string>();
  await map(records, (x) => {
    const id = refOf(x);
    if (!id) return undefined;
    used.add(id);
    return Promise.resolve(null);
  });
  const keys = await run("readonly", (s) => s.getAllKeys());
  for (const k of keys) {
    if (used.has(String(k))) continue;
    const st = await run<Stored | Old | undefined>("readonly", (s) => s.get(k));
    if (!st || st instanceof Blob || now - st.at > GRACE) {
      gone.add(String(k));
      await run("readwrite", (s) => s.delete(k));
    }
  }
}

/** Removes every file, for "delete all my data". */
export function emptyFiles() {
  // What is still open here has to be stored anew when it is saved again.
  ids = new WeakMap();
  return run("readwrite", (s) => s.clear());
}

export const fileCount = () => run("readonly", (s) => s.count());
