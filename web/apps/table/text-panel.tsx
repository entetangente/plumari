"use client";

import { useRef } from "react";
import { ClipboardPaste } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Panel } from "@/components/tool/panel";
import { cn } from "@/lib/utils";
import { MAX_TEXT, type Split, type Way } from "./text";
import type { S } from "./strings";

type Strings = (typeof S)["en"];
/** The text a table was made from, and how it was divided if someone chose that by hand. */
export type FromText = { raw: string; way?: Way };

/** Pasted text. It stays next to its table and can still be changed there. */
export function TextField({ raw, left, small, s, onChange }: { raw: string; /** lines that are not in the table */ left: number; small: boolean; s: Strings; onChange: (raw: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) return onChange(t);
    } catch {
      // Not every browser hands out the clipboard; the field takes the shortcut.
    }
    ref.current?.focus();
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
    <Panel
      title={s.fromText.title}
      titleFor="tbl-text"
      actions={!raw && <Button size="sm" onClick={paste}><ClipboardPaste size={16} aria-hidden />{s.fromText.paste}</Button>}
    >
      <textarea
        ref={ref}
        id="tbl-text"
        value={raw}
        maxLength={MAX_TEXT}
        placeholder={s.fromText.placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cn("code-area block w-full resize-y bg-surface p-4 outline-none", small ? "h-[180px] lg:h-[420px]" : "h-[320px]")}
      />
    </Panel>
    {small && <p className="text-sm text-muted">{left > 0 && <strong className="font-medium text-ink">{s.fromText.left(left)} </strong>}{s.fromText.check}</p>}
    </div>
  );
}

/** One line above the table: how the text was divided, and saving. */
export function TextBar({ list, way, s, onWay, onWord, onExcel }: { list: Split[]; way: Way; s: Strings; onWay: (w: Way) => void; onWord: () => void; onExcel: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-cat/30 bg-cat-tint px-4 py-2.5">
      <label className="flex min-w-0 flex-1 basis-[260px] items-center gap-3 text-sm font-medium">
        <span className="shrink-0">{s.fromText.split}</span>
        <Select value={way} onChange={(e) => onWay(e.target.value as Way)} className="h-9 min-w-0 flex-1 truncate text-sm sm:max-w-[320px]">
          {list.map((x) => (
            <option key={x.way} value={x.way}>{s.fromText.ways[x.way]}</option>
          ))}
        </Select>
      </label>
      <div className="ml-auto flex gap-2">
        <Button size="sm" onClick={onExcel}>{s.pdf.excel}</Button>
        <Button size="sm" variant="primary" onClick={onWord}>{s.pdf.word}</Button>
      </div>
    </div>
  );
}
