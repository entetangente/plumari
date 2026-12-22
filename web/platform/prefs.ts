"use client";

import { useCallback, useSyncExternalStore } from "react";
import { webStore, type KeyValueStore } from "./kv-store";

/**
 * Small persisted values: app settings, presets, favorites, the look of the site.
 * Inputs themselves never go here; documents live in IndexedDB and only when autosave is on.
 *
 * Keys that belong to the personal profile (see isProfileKey) also get a timestamp, so that
 * several devices can be merged entry by entry. That is why every write goes through this file.
 */
let store: KeyValueStore = webStore;
let watching = false;
const listeners = new Map<string, Set<() => void>>();
const anyListeners = new Set<(key: string | null) => void>();
const cache = new Map<string, unknown>();
let version = 0;

export function setKeyValueStore(s: KeyValueStore) {
  store = s;
  watching = false;
  cache.clear();
  emit(null);
}

function emit(key: string | null) {
  version++;
  if (key === null) listeners.forEach((set) => set.forEach((l) => l()));
  else listeners.get(key)?.forEach((l) => l());
  anyListeners.forEach((l) => l(key));
}

function watch() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  store.watch((key) => {
    if (key === null) cache.clear();
    else cache.delete(key);
    emit(key);
  });
}

function parse(raw: string | null): unknown {
  if (raw == null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T;
  const v = parse(store.get(key));
  const out = v === undefined ? fallback : (v as T);
  cache.set(key, out);
  return out;
}

/* ---------- Profile entries ---------- */

/** Everything that makes up the personal profile. One key = one entry that is merged on its own. */
const PROFILE_KEY = /^(look|home|keys|favorites|(collection|flow|default|presets):.+|[a-z][a-z0-9-]*:(settings|currency))$/;
export const isProfileKey = (key: string) => PROFILE_KEY.test(key);

export type Entry = { t: number; v?: unknown; d?: 1 };
export type Entries = Record<string, Entry>;
type Meta = Record<string, { t: number; d?: 1 }>;
const META = "meta";
// Always read fresh: another tab may have stamped a key a moment ago.
const readMeta = () => (parse(store.get(META)) as Meta | undefined) ?? {};

function stamp(key: string, deleted: boolean) {
  const meta = readMeta();
  const t = Math.max(Date.now(), (meta[key]?.t ?? 0) + 1);
  meta[key] = deleted ? { t, d: 1 } : { t };
  store.set(META, JSON.stringify(meta));
}

/** The active profile as entries. Values from before profiles existed count as very old. */
export function profileEntries(): Entries {
  const meta = readMeta();
  const out: Entries = {};
  for (const [k, m] of Object.entries(meta)) if (m.d && isProfileKey(k)) out[k] = { t: m.t, d: 1 };
  for (const k of store.keys()) {
    if (!isProfileKey(k)) continue;
    const v = parse(store.get(k));
    if (v !== undefined) out[k] = { t: meta[k]?.t ?? 1, v };
  }
  return out;
}

/** Replace the active profile (profile switch, sync). Timestamps are taken over, not renewed. */
export function replaceProfileEntries(entries: Entries) {
  const meta: Meta = {};
  const changed: string[] = [];
  for (const k of store.keys()) {
    if (isProfileKey(k) && (!entries[k] || entries[k].d)) {
      store.remove(k);
      changed.push(k);
    }
  }
  for (const [k, e] of Object.entries(entries)) {
    if (!isProfileKey(k)) continue;
    meta[k] = e.d ? { t: e.t, d: 1 } : { t: e.t };
    if (e.d) continue;
    const raw = JSON.stringify(e.v);
    if (store.get(k) !== raw) {
      store.set(k, raw);
      changed.push(k);
    }
  }
  store.set(META, JSON.stringify(meta));
  changed.forEach((k) => cache.delete(k));
  changed.forEach((k) => emit(k));
}

/* ---------- Single values ---------- */

export function writePref<T>(key: string, value: T) {
  const raw = JSON.stringify(value);
  const same = store.get(key) === raw;
  cache.set(key, value);
  if (!same) {
    store.set(key, raw);
    if (isProfileKey(key)) stamp(key, false);
  }
  emit(key);
}

export function readPref<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  watch();
  return read(key, fallback);
}

/** Remove one value. For profile entries the removal reaches the other devices too. */
export function removePref(key: string) {
  if (store.get(key) === null) return;
  store.remove(key);
  cache.delete(key);
  if (isProfileKey(key)) stamp(key, true);
  emit(key);
}

/** Clear this device. Unlike removePref this is not passed on to other devices. */
export function removePrefs(match: (key: string) => boolean) {
  const gone = store.keys().filter(match);
  const meta = readMeta();
  gone.forEach((k) => {
    store.remove(k);
    cache.delete(k);
    delete meta[k];
  });
  if (Object.keys(meta).length && !gone.includes(META)) store.set(META, JSON.stringify(meta));
  gone.forEach((k) => emit(k));
}

export const rawPref = (key: string) => store.get(key);

export function listPrefs() {
  return store.keys().map((key) => ({ key, bytes: (store.get(key) || "").length }));
}

/** Told about every change, also from other tabs. */
export function onPrefChange(cb: (key: string | null) => void) {
  watch();
  anyListeners.add(cb);
  return () => {
    anyListeners.delete(cb);
  };
}

/** React hook for one persisted value. Server render uses the fallback. */
export function usePref<T>(key: string, fallback: T) {
  const sub = useCallback(
    (cb: () => void) => {
      watch();
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(cb);
      return () => {
        listeners.get(key)!.delete(cb);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(sub, () => read(key, fallback), () => fallback);
  const set = useCallback(
    (v: T | ((prev: T) => T)) => writePref(key, typeof v === "function" ? (v as (p: T) => T)(read(key, fallback)) : v),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  return [value, set] as const;
}

/** All values under a prefix ("collection:", "flow:", "default:"), each stored as its own entry. */
export type GroupItem<T> = { id: string; value: T };
const groups = new Map<string, { version: number; sig: string; list: GroupItem<unknown>[] }>();
const NONE: GroupItem<never>[] = [];

export function readPrefGroup<T>(prefix: string): GroupItem<T>[] {
  const hit = groups.get(prefix);
  if (hit?.version === version) return hit.list as GroupItem<T>[];
  const raw = store.keys().filter((k) => k.startsWith(prefix)).sort().map((k) => [k, store.get(k)] as const);
  const sig = JSON.stringify(raw);
  if (hit?.sig === sig) {
    hit.version = version;
    return hit.list as GroupItem<T>[];
  }
  const list = raw.map(([k, r]) => ({ id: k.slice(prefix.length), value: parse(r) as T })).filter((x) => x.value !== undefined);
  groups.set(prefix, { version, sig, list });
  return list;
}

export function usePrefGroup<T>(prefix: string): GroupItem<T>[] {
  return useSyncExternalStore(
    onPrefChange,
    () => readPrefGroup<T>(prefix),
    () => NONE,
  );
}
