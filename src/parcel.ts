/**
 * Files on their way from the quick window to the main window. The two windows are separate pages, and
 * messages between them carry only text, so the files wait in a small store of their own.
 */
const STORE = "parcels";
/** Up to this size files are copied into memory, so nothing stays behind. Larger ones are cleared at the next start. */
const SMALL = 64 * 1024 * 1024;
type Parcel = { file: Blob; name: string; type: string; modified: number }[];

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("plumari-parcels", 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  try {
    const tx = db.transaction(STORE, mode);
    const r = f(tx.objectStore(STORE));
    return await new Promise<T>((ok, no) => {
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => no(tx.error ?? r.error);
    });
  } finally {
    db.close();
  }
}

export async function sendFiles(files: File[]): Promise<string> {
  const id = crypto.randomUUID();
  const parcel: Parcel = files.map((f) => ({ file: f, name: f.name, type: f.type, modified: f.lastModified }));
  await run("readwrite", (s) => s.put(parcel, id));
  return id;
}

export async function receiveFiles(id: string): Promise<File[]> {
  const parcel = await run<Parcel | undefined>("readonly", (s) => s.get(id));
  if (!parcel) return [];
  const small = parcel.reduce((n, x) => n + x.file.size, 0) <= SMALL;
  const files = await Promise.all(parcel.map(async (x) => new File([small ? await x.file.arrayBuffer() : x.file], x.name, { type: x.type, lastModified: x.modified })));
  if (small) await run("readwrite", (s) => s.delete(id));
  return files;
}

/** At the start of the main window nothing can be on its way any more. */
export const clearParcels = () => run("readwrite", (s) => s.clear()).catch(() => {});
