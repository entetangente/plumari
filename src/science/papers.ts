import { useEffect, useRef } from "react";
import { toolById, toolHref } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import type { DocsApi } from "@/platform/documents";

/**
 * Papers and plain texts share one store, as they did before papers had a mode of their own.
 * A plain text has the mode "count", everything else is a paper.
 */
type Has = { mode: string };
export const isPaper = (s: Has) => s.mode !== "count";

export const paperHref = (lang: Locale) => toolHref(lang, toolById("academic-style")!);

/** Shows only the documents that belong here, and always has one of them open. */
export function useKind<S extends Has>(docs: DocsApi<S>, entry: string): DocsApi<S> {
  const { ready, store, active } = docs;
  const paper = entry !== "count";
  const fits = isPaper(active.state) === paper;
  const last = useRef("");
  const entered = useRef(false);
  useEffect(() => {
    if (!ready) return;
    const turn = (mode: string) => store.setQuiet((s) => (s.mode === mode ? s : { ...s, mode }));
    if (!fits) {
      // The same document changes kind only by going back to an older state of it.
      if (active.id === last.current || !active.updated) turn(entry);
      else {
        const mine = store.get().docs.filter((d) => isPaper(d.state) === paper).sort((a, b) => b.updated - a.updated)[0];
        if (mine) store.select(mine.id);
        else store.newDoc();
      }
    }
    // The way in decides which page is open, once.
    if (!entered.current) turn(entry);
    entered.current = true;
    last.current = store.get().active.id;
  }, [ready, active.id, fits]);
  return { ...docs, docs: docs.docs.filter((d) => isPaper(d.state) === paper || d.id === active.id) };
}
