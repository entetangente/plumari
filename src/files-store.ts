/**
 * WebKit throws away the file behind a stored Blob as soon as its record is written again. A Blob
 * that was read before is then unreadable, and documents save themselves all the time. So every
 * file is stored once in its own database and never rewritten. Records only hold a reference.
 */
const KEY = "plumari:file";
const ids = new WeakMap<Blob, string>();
const fresh = new Set<string>();
let dbp: Promise<IDBDatabase> | null = null;

const open = () =>
  (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open("plumari-files", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ((dbp = null), no(r.error));
  }));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction("files", mode);
  const r = f(tx.objectStore("files"));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(r.result);
    tx.onerror = tx.onabort = () => no(tx.error ?? r.error);
  });
}

/** Copies plain objects and lists, and replaces what change() answers for. Everything else stays. */
async function map(v: unknown, change: (v: object) => Promise<unknown> | undefined): Promise<unknown> {
  if (!v || typeof v !== "object") return v;
  const other = change(v);
  if (other) return other;
  if (Array.isArray(v)) return Promise.all(v.map((x) => map(x, change)));
  if (Object.getPrototypeOf(v) !== Object.prototype) return v;
  return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await map(x, change)] as const)));
}

async function keep(b: Blob) {
  let id = ids.get(b);
  if (!id) {
    id = crypto.randomUUID();
    // Set at once, so that two saves shortly after one another do not store the file twice.
    ids.set(b, id);
    fresh.add(id);
    try {
      await run("readwrite", (s) => s.put(b, id));
    } catch (e) {
      ids.delete(b);
      throw e;
    }
  }
  return { [KEY]: id };
}
export const pack = <T>(v: T) => map(v, (x) => (x instanceof Blob ? keep(x) : undefined)) as Promise<T>;

const refOf = (x: object) => (KEY in x ? String((x as Record<string, unknown>)[KEY]) : null);
export const unpack = <T>(v: T) =>
  map(v, (x) => {
    const id = refOf(x);
    if (!id) return undefined;
    return run<Blob | undefined>("readonly", (s) => s.get(id)).then((b) => {
      const file = b ?? new Blob([]);
      ids.set(file, id);
      return file;
    });
  }) as Promise<T>;

/** Removes files that no record mentions any more. */
export async function sweep(records: unknown[]) {
  const used = new Set<string>();
  await map(records, (x) => {
    const id = refOf(x);
    return id ? (used.add(id), Promise.resolve(null)) : undefined;
  });
  const all = await run("readonly", (s) => s.getAllKeys());
  for (const k of all) if (!used.has(String(k)) && !fresh.has(String(k))) await run("readwrite", (s) => s.delete(k));
}
export const emptyFiles = () => run("readwrite", (s) => s.clear());
