"use client";

import { Check, RotateCcw } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { defaultKey } from "../documents";
import { removePref, usePref } from "../prefs";

const T = {
  en: { save: "Use for new documents", hint: "New documents in this app start with the settings you have now.", on: "New documents start with your own settings.", update: "Update", reset: "Reset" },
  de: { save: "Für neue Dokumente merken", hint: "Neue Dokumente in dieser App starten dann mit deinen jetzigen Einstellungen.", on: "Neue Dokumente starten mit deinen eigenen Einstellungen.", update: "Aktualisieren", reset: "Zurücksetzen" },
};

/** In the settings of every app: keep the current setup as the default for new documents. */
export function AppDefaults({ app, current }: { app: string; current: () => unknown }) {
  const { lang } = useLang();
  const s = T[lang];
  const [own, set] = usePref<unknown>(defaultKey(app), null);
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="text-[13px] leading-snug text-muted">{own ? s.on : s.hint}</p>
      <div className="flex gap-2">
        <Button size="sm" onClick={() => set(current())}><Check size={15} aria-hidden />{own ? s.update : s.save}</Button>
        {!!own && <Button size="sm" variant="ghost" onClick={() => removePref(defaultKey(app))}><RotateCcw size={15} aria-hidden />{s.reset}</Button>}
      </div>
    </div>
  );
}
