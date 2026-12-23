"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { renderThumb } from "@/apps/pdf/lib";
import type { Found } from "./pdf";
import type { S } from "./strings";

/** Where a table came from: the PDF, everything found in it, and which part is being looked at. */
export type Source = { blob: Blob; name: string; pages: number; list: Found[]; pick: number; show: boolean };
type Strings = (typeof S)["en"];

const label = (f: Found, s: Strings) => {
  const rows = s.rows(Math.max(0, f.grid.length - (f.header ? 1 : 0)));
  if (f.kind === "all") return `${s.pdf.allText} (${rows})`;
  if (f.kind === "text") return `${s.pdf.text}: ${f.title} (${rows})`;
  return `${f.title ? f.title.slice(0, 60) : s.pdf.table}, ${s.pdf.page(f.page, f.page + f.pages - 1)} (${rows})`;
};

/** One line above the table: which part of the PDF this is, the original next to it, and saving. */
export function SourceBar({ src, s, onPick, onShow, onWord, onExcel }: { src: Source; s: Strings; onPick: (i: number) => void; onShow: () => void; onWord: () => void; onExcel: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-cat/30 bg-cat-tint px-4 py-2.5">
      <FileText size={18} aria-hidden className="shrink-0 text-cat" />
      {src.list.length > 1 ? (
        <Select aria-label={s.pdf.which} value={src.pick} onChange={(e) => onPick(Number(e.target.value))} className="h-9 min-w-0 flex-1 basis-[220px] truncate text-sm sm:max-w-[420px]">
          {src.list.map((f, i) => (
            <option key={i} value={i}>{label(f, s)}</option>
          ))}
        </Select>
      ) : (
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{src.name}</p>
      )}
      <Button size="sm" variant="ghost" aria-pressed={src.show} onClick={onShow}>
        <PanelLeft size={16} aria-hidden />
        {src.show ? s.pdf.hide : s.pdf.show}
      </Button>
      <div className="ml-auto flex gap-2">
        <Button size="sm" onClick={onExcel}>{s.pdf.excel}</Button>
        <Button size="sm" variant="primary" onClick={onWord}>{s.pdf.word}</Button>
      </div>
    </div>
  );
}

/** The pages the table comes from, to compare. */
export function Original({ src, s }: { src: Source; s: Strings }) {
  const f = src.list[src.pick];
  const from = f?.page || 1;
  const count = f?.page ? f.pages : src.pages;
  return (
    <div tabIndex={0} role="region" aria-label={s.pdf.original(src.name)} className="flex max-h-[420px] flex-col gap-3 overflow-y-auto rounded-md border border-line bg-surface-2 p-2 lg:max-h-[676px]">
      {Array.from({ length: count }, (_, i) => (
        <Page key={from + i} blob={src.blob} n={from + i} label={s.pdf.page(from + i, from + i)} />
      ))}
    </div>
  );
}

function Page({ blob, n, label }: { blob: Blob; n: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let live = true;
    // Long documents are drawn page by page as they come into view.
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      renderThumb(blob, n - 1, c, 760).then(() => live && setDone(true), () => {});
    }, { rootMargin: "400px" });
    io.observe(c);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [blob, n]);
  return <canvas ref={ref} role="img" aria-label={label} className={done ? "h-auto w-full bg-white" : "aspect-[1/1.414] w-full bg-white"} />;
}
