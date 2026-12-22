/**
 * Backup file of everything on this device. JSON cannot hold files, so images and PDFs inside
 * documents and the tray are written as base64 and turned back into real files on import.
 */
import type { Doc } from "./documents";
import type { TrayItem } from "./tray";

type Packed = { __blob: string; type: string };
const isPacked = (v: unknown): v is Packed => !!v && typeof v === "object" && typeof (v as Packed).__blob === "string";

async function pack(v: unknown): Promise<unknown> {
  if (v instanceof Blob) return { __blob: toBase64(new Uint8Array(await v.arrayBuffer())), type: v.type } satisfies Packed;
  if (Array.isArray(v)) return Promise.all(v.map(pack));
  if (v && typeof v === "object") return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await pack(x)] as const)));
  return v;
}

function unpack(v: unknown): unknown {
  if (isPacked(v)) return new Blob([fromBase64(v.__blob) as BlobPart], { type: v.type });
  if (Array.isArray(v)) return v.map(unpack);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)]));
  return v;
}

function toBase64(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(s: string) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export type Backup = { docs: Doc<unknown>[]; tray: TrayItem[]; prefs: Record<string, string> };

export async function serialize(b: Backup) {
  return JSON.stringify({ plumari: 1, exported: new Date().toISOString(), docs: await pack(b.docs), tray: await pack(b.tray), prefs: b.prefs });
}
export const serializeDocs = (docs: Doc<unknown>[]) => serialize({ docs, tray: [], prefs: {} });

/** Read a backup file. Throws when it is not one; skips entries that are incomplete. */
export function parseBackup(text: string): Backup {
  const o = JSON.parse(text);
  if (o?.plumari !== 1 || !Array.isArray(o.docs)) throw new Error("not a backup");
  const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
  const docs = (o.docs as Record<string, unknown>[])
    .filter((d) => d && typeof d.id === "string" && typeof d.app === "string" && d.state && typeof d.state === "object")
    .map((d, i) => ({ id: d.id, app: d.app, n: num(d.n, i + 1), title: typeof d.title === "string" ? d.title : undefined, state: unpack(d.state), created: num(d.created, 0), updated: num(d.updated, 0), versions: Array.isArray(d.versions) ? unpack(d.versions) : undefined }) as Doc<unknown>);
  const tray = (Array.isArray(o.tray) ? (o.tray as Record<string, unknown>[]) : [])
    .filter((t) => t && typeof t.id === "string" && typeof t.name === "string" && typeof t.mime === "string")
    .map((t) => ({ ...(unpack(t) as TrayItem), at: num(t.at, 0) }));
  const prefs = Object.fromEntries(Object.entries(o.prefs ?? {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  return { docs, tray, prefs };
}

/** Bytes a value takes, counting the files inside it. */
export function sizeOf(v: unknown): number {
  if (v instanceof Blob) return v.size;
  if (typeof v === "string") return v.length;
  if (Array.isArray(v)) return v.reduce<number>((n, x) => n + sizeOf(x), 0);
  if (v && typeof v === "object") return Object.entries(v).reduce((n, [k, x]) => n + k.length + sizeOf(x), 0);
  return 8;
}
