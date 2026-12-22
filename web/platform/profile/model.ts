"use client";

import type { CatId } from "@/lib/catalog";
import { HOME_ORDER, type SectionId } from "./home-order";
import { usePref, readPref, removePref, writePref, rawPref } from "../prefs";

export type { SectionId };

/** What a person can set for themselves. Every part is one entry of the profile. */
export type Theme = "system" | "light" | "dark";
export type Accent = "plumari" | CatId;
export type Look = { theme?: Theme; accent?: Accent; contrast?: "normal" | "more"; motion?: "system" | "less" };

export type Home = { hero?: "full" | "compact"; order?: SectionId[]; hidden?: SectionId[] };

/** cmd: command id (or "app:command") to keys. open: tool id to keys. "" switches a shortcut off. */
export type Keys = { cmd?: Record<string, string>; open?: Record<string, string> };
export type Collection = { name: string; cat: CatId; tools: string[]; pos: number };

const LOOK: Look = {};
const HOME: Home = {};
const KEYS: Keys = {};
export const useLook = () => usePref<Look>("look", LOOK);
export const useHome = () => usePref<Home>("home", HOME);
export const useKeys = () => usePref<Keys>("keys", KEYS);
export const readKeys = () => readPref<Keys>("keys", KEYS);

export function patchLook(p: Look) {
  writePref("look", { ...readPref<Look>("look", LOOK), ...p });
}

/** Saved order first, sections that are new since then at their default place. */
export function sectionOrder(home: Home): SectionId[] {
  const out = (home.order ?? []).filter((x, i, a) => HOME_ORDER.includes(x) && a.indexOf(x) === i);
  HOME_ORDER.forEach((id, i) => {
    if (out.includes(id)) return;
    const prev = HOME_ORDER.slice(0, i).reverse().find((x) => out.includes(x));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, id);
  });
  return out;
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** The theme used to be a plain string of its own. */
export function migrateTheme() {
  const old = rawPref("theme");
  if ((old === "dark" || old === "light") && !readPref<Look>("look", LOOK).theme) patchLook({ theme: old });
  if (old !== null) removePref("theme");
}
