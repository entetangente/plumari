"use client";

import { toolById, type CatId } from "@/lib/catalog";
import { useFavorites } from "@/components/providers/favorites";
import { usePrefGroup } from "../prefs";
import type { Collection } from "./model";
import { Bird } from "@/components/brand/bird";
import { CircleUserRound } from "lucide-react";
import { WING } from "@/components/brand/bird-shape";


/** The families someone has gathered tools from, by pins and collections. */
export function useMyFamilies(): Set<CatId> {
  const { favs } = useFavorites();
  const cols = usePrefGroup<Collection>("collection:");
  const out = new Set<CatId>();
  for (const id of [...favs, ...cols.flatMap((c) => c.value.tools)]) {
    const t = toolById(id);
    if (t) out.add(t.cat);
  }
  return out;
}

/**
 * A person's own bird: a feather has colour once they pin a tool of that family.
 * Nobody has pinned anything yet: the full plumari bird, or with `plain` a neutral person.
 */
export function PersonalFeather({ size = 24, className, plain = false }: { size?: number; className?: string; plain?: boolean }) {
  const mine = useMyFamilies();
  // Without pins it would be the logo a second time, right next to the logo.
  if (!mine.size && plain) return <CircleUserRound size={size - 3} strokeWidth={1.8} aria-hidden className={className} />;
  const muted = new Set(mine.size ? WING.filter((c) => !mine.has(c)) : []);
  return <Bird size={size} className={className} decorative feathers={6} muted={muted} />;
}
