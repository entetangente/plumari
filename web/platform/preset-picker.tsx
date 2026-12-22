"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { PS } from "./strings";
import { usePresets } from "./presets";

/** Presets block for the app settings popover: apply, save current, remove. */
export function PresetPicker<T>({ app, current, apply }: { app: string; current: T; apply: (v: T) => void }) {
  const { lang } = useLang();
  const p = PS[lang];
  const { list, save, remove } = usePresets<T>(app);
  const [name, setName] = useState("");
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <span className="text-sm font-semibold">{p.presets}</span>
      {list.length === 0 ? (
        <p className="text-[13px] text-muted">{p.noPresets}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {list.map((x) => (
            <li key={x.name} className="flex items-center rounded-sm border border-line">
              <button type="button" className="h-8 px-2.5 text-sm hover:text-primary" onClick={() => apply(x.value)}>{x.name}</button>
              <button type="button" aria-label={`${x.name} ×`} className="inline-flex size-7 items-center justify-center text-muted hover:text-ink" onClick={() => remove(x.name)}><X size={13} /></button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          save(name.trim(), current);
          setName("");
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={p.presetName} aria-label={p.presetName} className="h-9" />
        <Button size="sm" type="submit" disabled={!name.trim()}>{p.save}</Button>
      </form>
    </div>
  );
}
