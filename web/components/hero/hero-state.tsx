"use client";

import { createContext, useContext, useState } from "react";
import type { CatId } from "@/lib/catalog";

/** Shared between the hero search, the family pills and the feather: which family is "lit". */
const Ctx = createContext<{ active: CatId | null; setActive: (c: CatId | null) => void }>({ active: null, setActive: () => {} });

export function HeroState({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState<CatId | null>(null);
  return <Ctx.Provider value={{ active, setActive }}>{children}</Ctx.Provider>;
}

export const useHero = () => useContext(Ctx);
