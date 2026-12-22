"use client";

import { createContext, useContext } from "react";
import type { Locale } from "@/lib/i18n";
import { getDict, type Dict } from "@/lib/dict";

const Ctx = createContext<{ lang: Locale; t: Dict }>({ lang: "en", t: getDict("en") });

export function LangProvider({ lang, children }: { lang: Locale; children: React.ReactNode }) {
  return <Ctx.Provider value={{ lang, t: getDict(lang) }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
