"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { RotateCcw } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { cn } from "@/lib/utils";
import { canonical, formatKeys, isMac, isReserved, keysFromEvent, PLATFORM_KEYS } from "../commands";
import { readKeys, useKeys, type Keys } from "./model";

const T = {
  en: { press: "Press keys…", none: "off", set: "Set", reset: "Back to default", reserved: "The browser needs this one.", taken: "Already used for something else.", needMod: "Please add Ctrl, ⌘ or Alt.", hint: "Escape cancels, Backspace switches it off" },
  de: { press: "Tasten drücken…", none: "aus", set: "Festlegen", reset: "Zurück zum Standard", reserved: "Das braucht der Browser selbst.", taken: "Schon für etwas anderes vergeben.", needMod: "Bitte mit Strg, ⌘ oder Alt.", hint: "Escape bricht ab, Entf (⌫) schaltet das Kürzel aus" },
};

/** All shortcuts that work everywhere, with the person's own changes. */
function taken(all: Keys, id: string, kind: "cmd" | "open"): string[] {
  const shared = Object.entries(PLATFORM_KEYS).filter(([k]) => !(kind === "cmd" && k === id)).map(([k, d]) => all.cmd?.[k] ?? d);
  const own = Object.entries(all.cmd ?? {}).filter(([k]) => !(kind === "cmd" && k === id) && !(k in PLATFORM_KEYS)).map(([, v]) => v);
  const open = Object.entries(all.open ?? {}).filter(([k]) => !(kind === "open" && k === id)).map(([, v]) => v);
  return [...shared, ...own, ...open].filter(Boolean).map(canonical);
}

/** Shows a shortcut. Click it and press the keys you want instead. */
export function KeyRecorder({ id, label, fallback, kind = "cmd" }: { id: string; label: string; fallback?: string; kind?: "cmd" | "open" }) {
  const { lang } = useLang();
  const s = T[lang];
  const mac = useSyncExternalStore(() => () => {}, isMac, () => false);
  const [all, setAll] = useKeys();
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState("");
  const own = all[kind]?.[id];
  const keys = own === undefined ? fallback : own;

  useEffect(() => {
    if (!rec) return;
    const save = (v: string | undefined) => {
      setAll((k) => {
        const next = { ...(k[kind] ?? {}) };
        if (v === undefined || (fallback && v === canonical(fallback))) delete next[id];
        else next[id] = v;
        return { ...k, [kind]: next };
      });
      setRec(false);
    };
    const onKey = (e: KeyboardEvent) => {
      const bare = !e.metaKey && !e.ctrlKey && !e.altKey;
      if (e.key === "Tab") return setRec(false);
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === "Escape") return setRec(false);
      if (bare && (e.key === "Backspace" || e.key === "Delete")) return save(kind === "open" ? undefined : "");
      const k = keysFromEvent(e);
      if (!k) return;
      if (isReserved(k)) return setErr(s.reserved);
      if (bare && k !== "?" && !/^f\d+$/.test(k)) return setErr(s.needMod);
      if (taken(readKeys(), id, kind).includes(k)) return setErr(s.taken);
      save(k);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [rec, id, kind, fallback, setAll, s]);

  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
      {rec && <span role="status" className={cn("text-[12px]", err ? "text-err" : "text-muted")}>{err || s.hint}</span>}
      {own !== undefined && !rec && fallback && (
        <button type="button" aria-label={`${s.reset}: ${label}`} title={s.reset} onClick={() => setAll((k) => ({ ...k, [kind]: Object.fromEntries(Object.entries(k[kind] ?? {}).filter(([x]) => x !== id)) }))} className="inline-flex size-7 items-center justify-center rounded-[6px] text-muted hover:bg-surface-2 hover:text-ink">
          <RotateCcw size={14} />
        </button>
      )}
      <button
        type="button"
        aria-pressed={rec}
        aria-label={`${label}: ${keys ? formatKeys(keys, mac) : s.none}. ${s.set}`}
        onClick={() => {
          setErr("");
          setRec((r) => !r);
        }}
        onBlur={() => setRec(false)}
        className={cn(
          "min-h-7 min-w-12 rounded-[6px] border px-2 font-mono text-[12px] transition-colors",
          rec ? "border-primary bg-primary-soft text-primary" : own !== undefined ? "border-primary/50 bg-surface text-ink" : "border-line bg-surface-2 text-ink hover:border-line-strong",
        )}
      >
        {rec ? s.press : keys ? formatKeys(keys, mac) : kind === "open" ? s.set : s.none}
      </button>
    </span>
  );
}
