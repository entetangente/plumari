"use client";

import { useSyncExternalStore } from "react";
import { idb, idbAvailable } from "../idb";
import { isProfileKey, onPrefChange, rawPref } from "../prefs";
import { applyAll, collectAll } from "../profile/profiles";
import { createKey, derive, NewerFormat, parseKey, seal, unseal, type Access } from "./crypto";
import { FORMAT, merge, parseDoc, stable } from "./merge";

/**
 * Optional account: keeps the personal profile the same on several devices. Nothing here runs or
 * talks to the server until someone switches it on. The key stays on this device's IndexedDB.
 */
export type SyncStatus = "off" | "idle" | "syncing" | "offline" | "error" | "gone" | "newer" | "full" | "locked";
export type SyncState = { ready: boolean; status: SyncStatus; key: string | null; last: number };
type Saved = { key: string; rev: string; synced: string; last: number };

const KV = "sync-account";
const API = "/api/sync";
let state: SyncState = { ready: false, status: "off", key: null, last: 0 };
let saved: Saved | null = null;
let access: Access | null = null;
let applying = false;
let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const subs = new Set<() => void>();
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("plumari-sync") : null;

function set(p: Partial<SyncState>) {
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
const SERVER: SyncState = state;
export function useSync() {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => SERVER);
}

async function load() {
  saved = idbAvailable() ? ((await idb.get<Saved>("kv", KV).catch(() => undefined)) ?? null) : null;
  const k = saved && (await parseKey(saved.key));
  access = k ? await derive(k.raw) : null;
  if (!access) saved = null;
  set({ ready: true, key: saved?.key ?? null, last: saved?.last ?? 0, status: saved ? (state.status === "off" ? "idle" : state.status) : "off" });
}
async function persist(s: Saved | null) {
  saved = s;
  if (s) await idb.put("kv", s, KV);
  else await idb.del("kv", KV);
}
const tellTabs = () => channel?.postMessage("account");

/** Called once by the site shell. Does nothing on the network while no account is connected. */
export function startSync() {
  if (started) return;
  started = true;
  load().then(() => saved && syncNow());
  const soon = (ms: number) => {
    if (!saved || state.status === "gone" || state.status === "newer") return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, ms);
  };
  onPrefChange((key) => {
    if (!applying && (key === null || key === "profiles" || isProfileKey(key))) soon(2500);
  });
  document.addEventListener("visibilitychange", () => soon(document.visibilityState === "hidden" ? 0 : 300));
  window.addEventListener("online", () => soon(300));
  channel?.addEventListener("message", () => load());
}

class Http extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** The network lock in the privacy meter also pauses syncing. */
class Locked extends Error {}
const isLocked = () => rawPref("netlock") === "1";

const revOf = (r: Response) => (r.headers.get("ETag") ?? "").replace(/^W\//, "");

async function call(a: Access, method: string, headers: Record<string, string> = {}, body?: BodyInit) {
  if (isLocked()) throw new Locked();
  return fetch(`${API}/${a.id}`, { method, cache: "no-store", credentials: "omit", headers: { Authorization: `Bearer ${a.auth}`, ...headers }, body });
}

/** Only one tab at a time talks to the server. */
const locked = <T,>(f: () => Promise<T>): Promise<T> => (navigator.locks ? (navigator.locks.request("plumari-sync", f) as Promise<T>) : f());

function apply(entries: ReturnType<typeof collectAll>) {
  applying = true;
  try {
    applyAll(entries);
  } finally {
    applying = false;
  }
}

async function round(a: Access) {
  for (let i = 0; i < 6; i++) {
    // Another tab may have synced meanwhile.
    const s = (await idb.get<Saved>("kv", KV)) ?? null;
    if (!s || s.key !== saved?.key) return;
    saved = s;
    const got = await call(a, "GET", s.rev ? { "If-None-Match": s.rev } : {});
    let rev = s.rev;
    let remote: string | null = null;
    let next: ReturnType<typeof collectAll>;
    if (got.status === 200) {
      rev = revOf(got);
      const doc = parseDoc(await unseal(a, new Uint8Array(await got.arrayBuffer())));
      if (doc.v > FORMAT) throw new NewerFormat();
      // From here to apply() nothing waits, so no change made meanwhile can get lost.
      const local = collectAll();
      next = merge(local, doc.entries);
      if (stable(next) !== stable(local)) apply(next);
      remote = stable(doc.entries);
    } else if (got.status === 304) {
      next = collectAll();
      remote = s.synced;
    } else throw new Http(got.status);

    const text = stable(next);
    if (text !== remote) {
      const put = await call(a, "PUT", { "If-Match": rev, "Content-Type": "application/octet-stream" }, await seal(a, { v: FORMAT, entries: next }));
      if (put.status === 412) continue; // someone else was faster: merge again
      if (!put.ok) throw new Http(put.status);
      rev = revOf(put);
    }
    const last = Date.now();
    await persist({ key: s.key, rev, synced: text, last });
    set({ status: "idle", last });
    return;
  }
  throw new Error("busy");
}

export async function syncNow() {
  clearTimeout(timer);
  const a = access;
  if (!a) return;
  if (state.status === "syncing") {
    timer = setTimeout(syncNow, 1500);
    return;
  }
  if (!navigator.onLine) return set({ status: "offline" });
  set({ status: "syncing" });
  try {
    await locked(() => round(a));
    // round() returns early when another tab changed the account; this tab hears about it separately.
    if ((state as SyncState).status === "syncing") set({ status: "idle" });
  } catch (e) {
    if (e instanceof Locked) set({ status: "locked" });
    else if (e instanceof NewerFormat) set({ status: "newer" });
    else if (e instanceof Http) set({ status: e.status === 404 ? "gone" : e.status === 413 ? "full" : "error" });
    else set({ status: e instanceof TypeError ? "offline" : "error" });
  }
}

/** Can this server keep accounts at all? Asked only when someone opens the account settings. */
export async function syncAvailable() {
  try {
    const r = await fetch(API, { cache: "no-store", credentials: "omit" });
    return r.ok && (await r.json()).enabled === true;
  } catch {
    return false;
  }
}

async function create() {
  const k = (await parseKey(await createKey()))!;
  const a = await derive(k.raw);
  const entries = collectAll();
  const put = await call(a, "PUT", { "If-None-Match": "*", "Content-Type": "application/octet-stream" }, await seal(a, { v: FORMAT, entries }));
  if (!put.ok) throw new Http(put.status);
  const last = Date.now();
  await persist({ key: k.key, rev: revOf(put), synced: stable(entries), last });
  access = a;
  set({ status: "idle", key: k.key, last });
  tellTabs();
}

export const createAccount = create;

export type JoinResult = "ok" | "typo" | "unknown" | "failed" | "newer";
/** Connect this device. Where both sides have a setting, the account wins; the rest is added. */
export async function joinAccount(text: string): Promise<JoinResult> {
  const k = await parseKey(text);
  if (!k) return "typo";
  const a = await derive(k.raw);
  try {
    const got = await call(a, "GET");
    if (got.status === 404) return "unknown";
    if (!got.ok) return "failed";
    const doc = parseDoc(await unseal(a, new Uint8Array(await got.arrayBuffer())));
    if (doc.v > FORMAT) return "newer";
    const local = collectAll();
    for (const [id, e] of Object.entries(local)) if (e.d) delete local[id];
    else local[id] = { ...e, t: 1 };
    apply(merge(local, doc.entries));
    await persist({ key: k.key, rev: "", synced: "", last: 0 });
  } catch (e) {
    return e instanceof NewerFormat ? "newer" : "failed";
  }
  access = a;
  set({ status: "idle", key: k.key });
  tellTabs();
  await syncNow();
  return "ok";
}

/** This device only. Settings stay here, the account stays on the server. */
export async function disconnect() {
  clearTimeout(timer);
  await persist(null);
  access = null;
  set({ status: "off", key: null, last: 0 });
  tellTabs();
}

export async function deleteAccount(): Promise<boolean> {
  if (!access) return false;
  const r = await call(access, "DELETE").catch(() => null);
  if (!r || (!r.ok && r.status !== 404)) return false;
  await disconnect();
  return true;
}

/** New key, e.g. after a lost phone: a new record is written, the old one deleted. */
export async function renewKey(): Promise<boolean> {
  const old = access;
  if (!old) return false;
  await syncNow();
  if (state.status !== "idle") return false;
  try {
    await create();
  } catch {
    return false;
  }
  await call(old, "DELETE").catch(() => null);
  return true;
}
