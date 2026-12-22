"use client";

import { useCallback } from "react";
import { usePref } from "@/platform/prefs";

const EMPTY: string[] = [];

/** Pinned tools, in the order the person gave them. Part of the personal profile. */
export function useFavorites() {
  const [favs, set] = usePref<string[]>("favorites", EMPTY);
  const toggle = useCallback((id: string) => set((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])), [set]);
  return { favs, set, toggle, isFav: (id: string) => favs.includes(id) };
}
