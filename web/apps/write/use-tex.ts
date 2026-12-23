"use client";

import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import type { Tex } from "./tex";
import { splitMath } from "./text";

export type Shown = Pick<Tex, "svg" | "mathml">;
const load = () => import("./tex");

const PROBLEMS: Record<string, { en: (w: string) => string; de: (w: string) => string }> = {
  UndefinedControlSequence: { en: (w) => `${w} is not a command plumari knows. Is it spelled correctly?`, de: (w) => `Den Befehl ${w} kennt plumari nicht. Ist er richtig geschrieben?` },
  MissingArgFor: { en: (w) => `Something is missing after ${w}, for example {x}.`, de: (w) => `Nach ${w} fehlt noch etwas, zum Beispiel {x}.` },
  ExtraOpenMissingClose: { en: () => "A closing brace } is missing.", de: () => "Es fehlt eine schließende Klammer }." },
  MissingCloseBrace: { en: () => "A closing brace } is missing.", de: () => "Es fehlt eine schließende Klammer }." },
  ExtraCloseMissingOpen: { en: () => "There is one closing brace } too many.", de: () => "Es gibt eine schließende Klammer } zu viel." },
  ExtraLeftMissingRight: { en: () => "\\left needs a matching \\right.", de: () => "Zu \\left fehlt das passende \\right." },
  MissingLeftExtraRight: { en: () => "\\right needs a matching \\left.", de: () => "Zu \\right fehlt das passende \\left." },
  MissingOrUnrecognizedDelim: { en: (w) => `After ${w} comes a bracket, for example (.`, de: (w) => `Nach ${w} gehört eine Klammer, zum Beispiel (.` },
  UnknownEnv: { en: (w) => `plumari does not know the environment ${w}.`, de: (w) => `Die Umgebung ${w} kennt plumari nicht.` },
  EnvMissingEnd: { en: () => "\\begin needs a matching \\end.", de: () => "Zu \\begin fehlt das passende \\end." },
  EnvBadEnd: { en: () => "\\begin and \\end do not belong together.", de: () => "\\begin und \\end passen nicht zusammen." },
  DoubleExponent: { en: () => "Two powers follow each other. Put braces around the first part: {x^2}^3.", de: () => "Zwei Hochstellungen folgen aufeinander. Setz den ersten Teil in Klammern: {x^2}^3." },
  DoubleSubscripts: { en: () => "Two indices follow each other. Put braces around the first part: {x_1}_2.", de: () => "Zwei Tiefstellungen folgen aufeinander. Setz den ersten Teil in Klammern: {x_1}_2." },
  Misplaced: { en: (w) => `${w || "&"} only works in a table such as matrix or align.`, de: (w) => `${w || "&"} geht nur in einer Tabelle wie matrix oder align.` },
  MissingScript: { en: () => "Something is missing after ^ or _.", de: () => "Nach ^ oder _ fehlt noch etwas." },
  MaxMacroSub1: { en: () => "This formula calls itself again and again.", de: () => "Diese Formel ruft sich immer wieder selbst auf." },
};
const GENERAL = { en: "This formula cannot be set yet.", de: "Diese Formel lässt sich noch nicht setzen." };

function explain(e: unknown, lang: Locale) {
  const x = e as { id?: string; what?: string; message?: string };
  const known = x.id ? PROBLEMS[x.id]?.[lang](x.what ?? "") : undefined;
  return known ?? (x.id && x.message ? `${GENERAL[lang]} (${x.message})` : GENERAL[lang]);
}

/** The formula as it stands, and while it is incomplete the last one that could be set. */
export function useFormula(tex: string, lang: Locale) {
  const [r, setR] = useState<{ tex: string; good?: Shown; error?: unknown }>({ tex: "" });
  useEffect(() => {
    if (!tex.trim()) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const good = await (await load()).typeset(tex);
        if (live) setR({ tex, good });
      } catch (error) {
        if (live) setR((o) => ({ tex, good: o.good, error }));
      }
    }, 60);
    return () => { live = false; clearTimeout(t); };
  }, [tex]);
  if (!tex.trim()) return {};
  return { good: r.good, problem: r.error ? explain(r.error, lang) : undefined };
}

/** Every formula in a text, set. A formula with a mistake stays as it was typed. */
export async function setMath(text: string): Promise<Map<string, Shown>> {
  const out = new Map<string, Shown>();
  const found = splitMath(text).math;
  if (!found.length) return out;
  const { typeset } = await load();
  for (const m of found) {
    const key = mathKey(m.tex, m.display);
    if (!out.has(key)) try { out.set(key, await typeset(m.tex, m.display)); } catch {}
  }
  return out;
}
export const mathKey = (tex: string, display: boolean) => `${display ? "d" : "i"}${tex}`;

export function useMath(text: string, on: boolean) {
  const has = useMemo(() => on && splitMath(text).math.length > 0, [text, on]);
  const [done, setDone] = useState<Map<string, Shown>>(new Map());
  useEffect(() => {
    if (!has) return;
    let live = true;
    void setMath(text).then((m) => live && setDone(m)).catch(() => {});
    return () => { live = false; };
  }, [text, has]);
  return done;
}
