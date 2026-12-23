"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Download, FilePlus2, Loader2, RotateCw, Scan, X } from "lucide-react";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import type { Look } from "@/apps/scan/clean";
import { FULL, type Pt, type Quad } from "@/apps/scan/page-edges";
import type { Setup } from "@/apps/scan/read";
import { renderThumb, type PFile } from "./lib";

/** What came out of reading a file. `key` names the settings it was made with. */
export type Scanned = { key: string; words: number; sure: number; text: string; setup?: Required<Setup>; failed?: boolean };

const S = {
  en: {
    photo: "Photo", drag: "Drag the corners onto the sheet if they do not fit.", corners: ["top left", "top right", "bottom right", "bottom left"], corner: (c: string) => `Corner ${c}, move with the arrow keys`,
    whole: "Whole picture", turn: "Rotate", look: "Look", looks: { page: "Document", photo: "As photographed", bw: "Black and white" },
    result: "Result", views: { page: "Page", text: "Text" }, view: "Show", busy: "Reading the text", busyPage: (i: number, of: number) => `Reading page ${i} of ${of}`,
    words: (n: number) => `${n} ${n === 1 ? "word" : "words"} recognised. The text in the PDF can be searched and marked.`, none: "No printed text found.", had: "This PDF already contains text, nothing had to be recognised.",
    hard: "Parts of this are hard to read, so check the text. Handwriting is not recognised reliably.", fail: "This file could not be read. The original stays as it is.",
    copy: "Copy text", save: "Download PDF", add: "Add photos or PDFs", remove: "Remove", files: "Pages", text: "Recognised text",
  },
  de: {
    photo: "Foto", drag: "Zieh die Ecken auf das Blatt, falls sie nicht passen.", corners: ["oben links", "oben rechts", "unten rechts", "unten links"], corner: (c: string) => `Ecke ${c}, mit den Pfeiltasten verschieben`,
    whole: "Ganzes Bild", turn: "Drehen", look: "Aussehen", looks: { page: "Dokument", photo: "Wie fotografiert", bw: "Schwarz-Weiß" },
    result: "Ergebnis", views: { page: "Seite", text: "Text" }, view: "Anzeigen", busy: "Text wird gelesen", busyPage: (i: number, of: number) => `Seite ${i} von ${of} wird gelesen`,
    words: (n: number) => `${n} ${n === 1 ? "Wort" : "Wörter"} erkannt. Der Text im PDF lässt sich durchsuchen und markieren.`, none: "Kein gedruckter Text gefunden.", had: "Dieses PDF enthält schon Text, es musste nichts erkannt werden.",
    hard: "Manches ist schwer lesbar, prüfe den Text. Handschrift erkennt plumari nicht zuverlässig.", fail: "Diese Datei ließ sich nicht lesen. Das Original bleibt, wie es ist.",
    copy: "Text kopieren", save: "PDF herunterladen", add: "Fotos oder PDFs hinzufügen", remove: "Entfernen", files: "Seiten", text: "Erkannter Text",
  },
};

const keyOf = (f: PFile) => JSON.stringify(f.setup ?? {});
export const isRead = (f: PFile) => f.scan?.key === keyOf(f);

/** Reads one file after another. A change of corners, look or direction reads that photo again. */
export function useScan(on: boolean, files: PFile[], onDone: (id: string, blob: Blob | null, r: Scanned) => void) {
  const [step, setStep] = useState<{ id: string; i: number; of: number } | null>(null);
  const next = on ? files.find((f) => !isRead(f)) : undefined;
  const job = next ? `${next.id}|${keyOf(next)}` : "";
  const run = useEffectEvent(async (live: () => boolean) => {
    if (!next) return;
    const key = keyOf(next), src = next.orig ?? next.blob;
    try {
      const { readPicture, textOf } = await import("@/apps/scan/read");
      if (!live()) return;
      const r = await readPicture(src, next.px ? { px: next.px, ...next.setup } : undefined, (i, of) => live() && setStep({ id: next.id, i, of }));
      if (!live()) return;
      const read = !!next.px || r.words > 0;
      onDone(next.id, read ? r.blob : null, { key, words: read ? r.words : -1, sure: r.sure, text: r.pages.map(textOf).filter(Boolean).join("\n\n"), setup: r.setup });
    } catch {
      if (live()) onDone(next.id, null, { key, words: 0, sure: 0, text: "", failed: true });
    }
  });
  useEffect(() => {
    if (!job) return;
    let alive = true;
    const timer = setTimeout(() => void run(() => alive), 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [job]);
  return { done: files.length > 0 && files.every(isRead), step: step && step.id === next?.id ? step : null };
}

export function ScanPanel({ lang, files, state, busy, onSetup, onAdd, onRemove, onSave }: {
  lang: "en" | "de"; files: PFile[]; state: ReturnType<typeof useScan>; busy: boolean;
  onSetup: (id: string, s: Setup) => void; onAdd: () => void; onRemove: (id: string) => void; onSave: () => void;
}) {
  const s = S[lang];
  const [sel, setSel] = useState("");
  const [view, setView] = useState<"page" | "text">("page");
  const f = files.find((x) => x.id === sel) ?? files[0];
  const ready = isRead(f), r = f.scan;
  // The last result stays the starting point while a change is being worked in.
  const used: Setup = { ...r?.setup, ...f.setup };
  const change = (x: Setup) => onSetup(f.id, { ...used, ...x });
  const text = files.map((x) => x.scan?.text).filter(Boolean).join("\n\n");
  const note = !ready || !r ? (state.step && state.step.of > 1 ? s.busyPage(state.step.i, state.step.of) : s.busy) : r.failed ? s.fail : r.words < 0 ? s.had : r.words === 0 ? s.none : r.sure < 72 ? s.hard : s.words(r.words);

  return (
    <div className="flex flex-col gap-4">
      {files.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label={s.files}>
          {files.map((x) => (
            <li key={x.id} className={cn("flex shrink-0 items-center rounded-md border bg-surface", x.id === f.id ? "border-2 border-cat bg-cat-tint" : "border-line")}>
              <button type="button" aria-pressed={x.id === f.id} onClick={() => setSel(x.id)} className="flex items-center gap-2 py-2 pl-3 text-left text-sm font-semibold">
                {!isRead(x) && <Loader2 size={15} className="animate-spin text-cat" aria-label={s.busy} />}
                <span className="max-w-[170px] truncate">{x.name}</span>
              </button>
              <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${x.name}`} onClick={() => onRemove(x.id)}><X size={15} /></Button>
            </li>
          ))}
        </ul>
      )}
      <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-4", f.px && "lg:grid-cols-2")}>
        {!!f.px && (
          <Panel
            title={s.photo}
            actions={
              <>
                <Button size="sm" variant="ghost" onClick={() => change({ quad: FULL })}><Scan size={16} aria-hidden />{s.whole}</Button>
                <Button size="sm" variant="ghost" onClick={() => change({ turn: ((used.turn ?? 0) + 1) % 4 })}><RotateCw size={16} aria-hidden />{s.turn}</Button>
              </>
            }
          >
            <div className="flex flex-col gap-3 p-4">
              <Corners key={f.id} src={f.orig ?? f.blob} quad={used.quad} s={s} onChange={(quad) => change({ quad })} />
              <p className="text-[13px] text-muted">{s.drag}</p>
              <Segmented size="sm" label={s.look} value={used.look ?? "page"} onChange={(look) => change({ look })} options={(["page", "photo", "bw"] as Look[]).map((x) => ({ value: x, label: s.looks[x] }))} />
            </div>
          </Panel>
        )}
        <Panel
          kind="output"
          title={f.px ? s.result : f.name}
          actions={
            <>
              <Button variant="ghost" size="sm" onClick={onAdd}><FilePlus2 size={16} aria-hidden /><span className="sr-only">{s.add}</span></Button>
              <CopyButton size="sm" variant="secondary" text={state.done ? text : ""} label={s.copy} />
              <Button variant="primary" size="sm" disabled={!state.done || busy} onClick={onSave}><Download size={16} aria-hidden />{s.save}</Button>
            </>
          }
        >
          <div className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className={cn("flex min-w-0 flex-1 basis-[220px] items-start gap-2 text-sm", !ready && "font-medium")}>
                {!ready && <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-cat" aria-hidden />}
                {note}
              </p>
              {!!r?.text && <Segmented size="sm" label={s.view} value={view} onChange={setView} options={(["page", "text"] as const).map((x) => ({ value: x, label: s.views[x] }))} />}
            </div>
            {view === "text" && r?.text ? (
              <textarea readOnly value={r.text} aria-label={s.text} className="h-[560px] w-full resize-y rounded-sm border border-line bg-surface p-3 text-[14px] leading-relaxed" />
            ) : (
              <div className="flex max-h-[640px] flex-col items-center gap-3 overflow-y-auto rounded-sm border border-line bg-surface-2 p-2" tabIndex={0} role="region" aria-label={s.result}>
                {Array.from({ length: Math.min(f.pages, 60) }, (_, i) => <Sheet key={i} blob={f.blob} i={i} dim={!ready && !!f.px} label={`${s.views.page} ${i + 1}`} />)}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Sheet({ blob, i, dim, label }: { blob: Blob; i: number; dim: boolean; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const io = new IntersectionObserver(([e]) => {
      // Out of sight for now: at least do not keep showing the page as it was before.
      if (!e.isIntersecting) return void c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
      io.disconnect();
      renderThumb(blob, i, c, 700).catch(() => {});
    }, { rootMargin: "400px" });
    io.observe(c);
    return () => io.disconnect();
  }, [blob, i]);
  return <canvas ref={ref} role="img" aria-label={label} className={cn("h-auto max-w-full bg-white transition-opacity", dim && "opacity-40")} />;
}

/** The photo with the four corners of the sheet, to drag or to move with the arrow keys. */
function Corners({ src, quad, s, onChange }: { src: Blob; quad?: Quad; s: (typeof S)["de"]; onChange: (q: Quad) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Quad | null>(null);
  useEffect(() => {
    if (canvas.current) renderThumb(src, 0, canvas.current, 640).catch(() => {});
  }, [src]);
  const q = draft ?? quad;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const moved = (i: number, p: Pt) => q!.map((c, k) => (k === i ? { x: clamp(p.x), y: clamp(p.y) } : c)) as Quad;
  const at = (e: React.PointerEvent): Pt => {
    const r = box.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const finish = (next: Quad | null) => {
    if (next) onChange(next);
    setDraft(null);
  };
  return (
    <div className="flex justify-center">
      <div ref={box} className="relative inline-block max-w-full touch-none select-none">
        <canvas ref={canvas} role="img" aria-label={s.photo} className="block h-auto max-h-[560px] max-w-full" />
        {q && (
          <>
            <svg aria-hidden viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
              <path d={`M0 0H1V1H0Z M${q.map((p) => `${clamp(p.x)} ${clamp(p.y)}`).join("L")}Z`} fillRule="evenodd" className="fill-black/35" />
              <polygon points={q.map((p) => `${clamp(p.x)},${clamp(p.y)}`).join(" ")} vectorEffect="non-scaling-stroke" strokeWidth={2} className="fill-none stroke-cat" />
            </svg>
            {q.map((p, i) => (
              <button
                key={i}
                type="button"
                aria-label={s.corner(s.corners[i])}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDraft(q);
                }}
                onPointerMove={(e) => draft && e.currentTarget.hasPointerCapture(e.pointerId) && setDraft(moved(i, at(e)))}
                onPointerUp={() => finish(draft)}
                onPointerCancel={() => setDraft(null)}
                onKeyDown={(e) => {
                  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                  if (!d) return;
                  e.preventDefault();
                  const k = e.shiftKey ? 0.03 : 0.006;
                  setDraft(moved(i, { x: p.x + d[0] * k, y: p.y + d[1] * k }));
                }}
                // Letting go of the key works the change in, not every single step.
                onKeyUp={(e) => e.key.startsWith("Arrow") && finish(draft)}
                className="absolute flex size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full active:cursor-grabbing"
                style={{ left: `${clamp(p.x) * 100}%`, top: `${clamp(p.y) * 100}%` }}
              >
                <span aria-hidden className="size-5 rounded-full border-2 border-white bg-cat shadow-md" />
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
