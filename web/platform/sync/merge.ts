import type { Entries, Entry } from "../prefs";

/**
 * The synced document, readable by every plumari client (web, later the companion apps).
 * v is the format version. A client that meets a higher version must not write.
 * Keys: "@profiles/<id>" for a profile, "<id>/<setting>" for its settings.
 * Per entry the newer timestamp wins; d marks a deleted entry.
 */
export const FORMAT = 1;
export type SyncDoc = { v: number; entries: Entries };

const KEEP_DELETED = 400 * 86_400_000;

function newer(a: Entry, b: Entry) {
  if (a.t !== b.t) return a.t > b.t ? a : b;
  // Same time: any rule works as long as every device picks the same one.
  return stable(a) >= stable(b) ? a : b;
}

export function merge(a: Entries, b: Entries, now = Date.now()): Entries {
  const out: Entries = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = !a[k] ? b[k] : !b[k] ? a[k] : newer(a[k], b[k]);
  for (const k of Object.keys(out)) {
    const pid = k.startsWith("@") ? null : k.slice(0, k.indexOf("/"));
    if (pid && out[`@profiles/${pid}`]?.d) delete out[k];
    else if (pid && out[k].d && out[k].t < now - KEEP_DELETED) delete out[k];
  }
  return out;
}

/** JSON with sorted object keys, so equal content always gives equal text. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? "null" : stable(x))).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}

export function parseDoc(o: unknown): SyncDoc {
  const d = o as SyncDoc;
  if (!d || typeof d.v !== "number" || !d.entries || typeof d.entries !== "object") throw new Error("bad document");
  const entries: Entries = {};
  for (const [k, e] of Object.entries(d.entries)) if (e && Number.isFinite(e.t) && (e.d === 1 || e.v !== undefined)) entries[k] = e;
  return { v: d.v, entries };
}
