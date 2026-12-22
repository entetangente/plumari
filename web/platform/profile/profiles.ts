"use client";

import type { CatId } from "@/lib/catalog";
import { profileEntries, readPref, removePref, replaceProfileEntries, usePref, writePref, type Entries } from "../prefs";
import { newId } from "./model";

/**
 * Several profiles ("Work", "Private") on one device. The active one lives in the normal
 * settings, so every app just reads its settings as usual. The others wait in profile-store:<id>.
 * Which profile is active stays on the device; the profiles themselves are synced.
 */
export type ProfileInfo = { t: number; d?: 1; name: string; cat: CatId };
export type ProfileMap = Record<string, ProfileInfo>;
/** The first profile exists on every device under the same id, so two devices meet in it. */
export const MAIN = "main";
const STASH = "profile-store:";
const NO_PROFILES: ProfileMap = {};

export const readProfiles = () => readPref<ProfileMap>("profiles", NO_PROFILES);
export const activeProfile = () => readPref("profile", MAIN);

/** All profiles, the first one always included even before anything was named. */
export function profileList(map: ProfileMap): { id: string; name: string; cat: CatId }[] {
  const main = map[MAIN];
  return [
    { id: MAIN, name: main?.name ?? "", cat: main?.cat ?? "text" },
    ...Object.entries(map).filter(([id, p]) => id !== MAIN && !p.d).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, p]) => ({ id, name: p.name, cat: p.cat })),
  ];
}

export function useProfiles() {
  const [map] = usePref<ProfileMap>("profiles", NO_PROFILES);
  const [active] = usePref("profile", MAIN);
  const list = profileList(map);
  return { list, active: list.find((p) => p.id === active) ?? list[0] };
}

function setInfo(id: string, p: { name: string; cat: CatId; d?: 1 }) {
  const map = readProfiles();
  writePref("profiles", { ...map, [id]: { ...p, t: Math.max(Date.now(), (map[id]?.t ?? 0) + 1) } });
}

export function updateProfile(id: string, p: { name?: string; cat?: CatId }) {
  const cur = readProfiles()[id];
  setInfo(id, { name: p.name ?? cur?.name ?? "", cat: p.cat ?? cur?.cat ?? "text" });
}

export function switchProfile(id: string) {
  const from = activeProfile();
  if (id === from) return;
  const next = readPref<Entries>(STASH + id, {});
  writePref(STASH + from, profileEntries());
  writePref("profile", id);
  replaceProfileEntries(next);
  removePref(STASH + id);
}

/** New profile, empty or as a copy of the current one, and switch to it. */
export function createProfile(name: string, cat: CatId, copy: boolean) {
  const id = `p${newId()}`;
  setInfo(id, { name, cat });
  const now = Date.now();
  const entries: Entries = {};
  if (copy) for (const [k, e] of Object.entries(profileEntries())) if (!e.d) entries[k] = { t: now, v: e.v };
  writePref(STASH + id, entries);
  switchProfile(id);
  return id;
}

export function deleteProfile(id: string) {
  if (id === MAIN) return;
  if (activeProfile() === id) switchProfile(MAIN);
  removePref(STASH + id);
  setInfo(id, { name: "", cat: "text", d: 1 });
}

/* ---------- All profiles as one document, for sync ---------- */

export const PROFILES = "@profiles/";

export function collectAll(): Entries {
  const out: Entries = {};
  const active = activeProfile();
  const map = readProfiles();
  for (const [id, p] of Object.entries(map)) out[PROFILES + id] = p.d ? { t: p.t, d: 1 } : { t: p.t, v: { name: p.name, cat: p.cat } };
  for (const { id } of profileList(map)) {
    const e = id === active ? profileEntries() : readPref<Entries>(STASH + id, {});
    for (const [k, v] of Object.entries(e)) out[`${id}/${k}`] = v;
  }
  return out;
}

export function applyAll(entries: Entries) {
  const map: ProfileMap = {};
  const per = new Map<string, Entries>();
  for (const [k, e] of Object.entries(entries)) {
    if (k.startsWith(PROFILES)) {
      const v = (e.v ?? {}) as { name?: unknown; cat?: unknown };
      map[k.slice(PROFILES.length)] = { t: e.t, name: String(v.name ?? ""), cat: (v.cat ?? "text") as CatId, ...(e.d ? { d: 1 as const } : {}) };
    } else {
      const i = k.indexOf("/");
      if (i < 1) continue;
      const id = k.slice(0, i);
      if (!per.has(id)) per.set(id, {});
      per.get(id)![k.slice(i + 1)] = e;
    }
  }
  if (JSON.stringify(map) !== JSON.stringify(readProfiles())) writePref("profiles", map);
  let active = activeProfile();
  if (active !== MAIN && (!map[active] || map[active].d)) {
    // The profile in use here was deleted on another device.
    active = MAIN;
    writePref("profile", MAIN);
  }
  for (const { id } of profileList(map)) {
    const e = per.get(id) ?? {};
    if (id === active) {
      replaceProfileEntries(e);
      removePref(STASH + id);
    } else writePref(STASH + id, e);
  }
  for (const [id, p] of Object.entries(map)) if (p.d) removePref(STASH + id);
}
