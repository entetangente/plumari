import { useEffect, useRef } from "react";
import { toolById, toolHref } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import type { DocsApi } from "@/platform/documents";
import { handOff } from "@/platform/handoff";
import { idb, idbAvailable } from "@/platform/idb";
import { push } from "~/router";

/**
 * Papers and plain texts share one store, as they did before papers had a mode of their own.
 * A plain text has the mode "count", everything else is a paper.
 */
type Has = { mode: string };
export const isPaper = (s: Has) => s.mode !== "count";

const TOOL: Record<string, string> = { academic: "academic-style", shorten: "shorten-text", format: "format-check", cite: "citation", formula: "latex-formula" };
export const paperHref = (mode: string, lang: Locale) => toolHref(lang, toolById(TOOL[mode] ?? "academic-style")!);

/** Shows only the documents that belong here, and always has one of them open. */
export function useKind<S extends Has>(docs: DocsApi<S>, entry: string): DocsApi<S> {
  const { ready, store, active } = docs;
  const paper = entry !== "count";
  const fits = isPaper(active.state) === paper;
  const last = useRef("");
  const entered = useRef(false);
  useEffect(() => {
    if (!ready || moving) return;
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

/** Set while a document is on its way over, so that it is not turned back in the last moment. */
let moving = false;

/** A paper that was opened among the plain texts moves over. */
export async function moveToPapers<S extends Has & { text: string; tex: string; file?: { name: string; blob: Blob } }>(docs: DocsApi<S>, lang: Locale, to = docs.store.get().active.state.mode) {
  if (to === "count") return;
  // A file is the paper itself, not only something to check the layout of.
  const mode = to === "format" ? "academic" : to;
  const { store } = docs;
  moving = true;
  try {
    store.setQuiet((s) => (s.mode === mode ? s : { ...s, mode }));
    const { active, autosave } = store.get();
    // The desk reads the documents from the device, so this one has to be there first.
    if (autosave && idbAvailable()) await idb.put("docs", active).catch(() => {});
    else {
      const { file, tex, text } = active.state;
      handOff([{ app: "write", name: file?.name ?? "", mime: file?.blob.type || "text/plain", text: file ? "" : tex || text, blob: file?.blob }]);
    }
    push(paperHref(mode, lang));
  } finally {
    moving = false;
  }
}
