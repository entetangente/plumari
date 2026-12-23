"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Download, FilePlus2, FileText, Loader2, Package, RotateCw, Trash2, X } from "lucide-react";
import { zipSync } from "fflate";
import { useLang } from "@/components/providers/lang";
import { Panel, ErrorNote } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadBlob, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments, useEntryMode } from "@/platform/documents";
import type { Command } from "@/platform/commands";
import { LEVELS, ShrinkPanel, shrunkFiles, useShrink } from "./shrink-panel";
import { ScanPanel, useScan, isRead } from "./scan-panel";
import type { Level } from "./shrink";
import { build, imageToPdf, pageCount, parseRanges, renderThumb, type PFile, type PPage } from "./lib";

/** plumari pdf: merge files, organise pages (order, rotate, remove), split into parts, make smaller, scan (straighten photos, read text). All local. */
type Mode = "merge" | "organize" | "split" | "shrink" | "scan";
type St = { mode: Mode; files: PFile[]; pages: PPage[]; split: "each" | "ranges"; ranges: string; name: string; level: Level; mb: string };
const APP = "pdf";
const initial = (mode = "merge"): St => ({ mode: mode as Mode, files: [], pages: [], split: "ranges", ranges: "1, 2-", name: "plumari", level: "medium", mb: "10" });
let seq = 0;

/** A document from a backup or a link may lack its files; keep only what can really be opened. */
const migrate = (x: unknown): St => {
  const o = { ...initial(), ...(x as Partial<St>) };
  const files = (Array.isArray(o.files) ? o.files : []).filter((f) => f?.blob instanceof Blob && typeof f.id === "string" && typeof f.name === "string" && f.pages > 0);
  const count = new Map(files.map((f) => [f.id, f.pages]));
  return {
    ...o,
    mode: oneOf(o.mode, ["merge", "organize", "split", "shrink", "scan"], "merge"),
    level: oneOf(o.level, LEVELS, "medium"),
    split: oneOf(o.split, ["ranges", "each"], "ranges"),
    files,
    pages: (Array.isArray(o.pages) ? o.pages : []).filter((q) => q && Number.isInteger(q.i) && q.i >= 0 && q.i < (count.get(q.fid) ?? 0) && [0, 90, 180, 270].includes(q.rot)),
  };
};

const S = {
  en: {
    modes: { merge: "Merge", organize: "Pages", split: "Split", shrink: "Make smaller", scan: "Scan" }, mode: "Task",
    dropScan: "Drop photos of paper or scanned PDFs here, or choose them. plumari straightens the page and reads the text, on your device.",
    add: "Add PDFs or images", drop: "Drop PDF files or images here, or choose them. Images become one page each. Everything stays on your device.",
    files: (n: number) => `${n} ${n === 1 ? "file" : "files"}`, pages: (n: number) => `${n} ${n === 1 ? "page" : "pages"}`,
    pagesOf: (n: number, of: number) => `${n} of ${of} pages`,
    up: "Move up", down: "Move down", left: "Move earlier", right: "Move later", rotate: "Rotate", remove: "Remove", clear: "Remove all",
    merge: "Merge and download", save: "Download PDF", fail: "The PDF could not be created from these files.", locked: "This PDF is protected. Remove the protection first, for example by printing it to a new PDF.", broken: "This file is not a readable PDF.",
    moved: (n: number, of: number) => `Now page ${n} of ${of}`,
    split: "How to split", each: "Every page", ranges: "By ranges", rangesLabel: "Page ranges", rangesHint: (n: number) => `For example 1-3, 4, 7-. The document has ${n} pages.`, badRanges: "These ranges do not fit the document.",
    parts: (n: number) => `${n} parts`, zip: "Download parts as ZIP", name: "File name",
    page: (n: number, f: string) => `Page ${n} of ${f}`, dragHint: "Drag pages to reorder, or use the arrows.",
  },
  de: {
    modes: { merge: "Zusammenfügen", organize: "Seiten", split: "Teilen", shrink: "Verkleinern", scan: "Scannen" }, mode: "Aufgabe",
    dropScan: "Fotos von Papier oder eingescannte PDFs hier ablegen oder auswählen. plumari zieht die Seite gerade und liest den Text, auf deinem Gerät.",
    add: "PDFs oder Bilder hinzufügen", drop: "PDF-Dateien oder Bilder hier ablegen oder auswählen. Jedes Bild wird eine Seite. Alles bleibt auf deinem Gerät.",
    files: (n: number) => `${n} ${n === 1 ? "Datei" : "Dateien"}`, pages: (n: number) => `${n} ${n === 1 ? "Seite" : "Seiten"}`,
    pagesOf: (n: number, of: number) => `${n} von ${of} Seiten`,
    up: "Nach oben", down: "Nach unten", left: "Nach vorne", right: "Nach hinten", rotate: "Drehen", remove: "Entfernen", clear: "Alle entfernen",
    merge: "Zusammenfügen und laden", save: "PDF herunterladen", fail: "Aus diesen Dateien ließ sich kein PDF erstellen.", locked: "Dieses PDF ist geschützt. Entferne zuerst den Schutz, zum Beispiel indem du es in ein neues PDF druckst.", broken: "Diese Datei ist kein lesbares PDF.",
    moved: (n: number, of: number) => `Jetzt Seite ${n} von ${of}`,
    split: "Wie teilen", each: "Jede Seite einzeln", ranges: "Nach Bereichen", rangesLabel: "Seitenbereiche", rangesHint: (n: number) => `Zum Beispiel 1-3, 4, 7-. Das Dokument hat ${n} Seiten.`, badRanges: "Diese Bereiche passen nicht zum Dokument.",
    parts: (n: number) => `${n} Teile`, zip: "Teile als ZIP laden", name: "Dateiname",
    page: (n: number, f: string) => `Seite ${n} aus ${f}`, dragHint: "Seiten ziehen, um sie zu sortieren, oder die Pfeile nutzen.",
  },
};

function Thumb({ file, index, rot, label }: { file: PFile; index: number; rot: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let live = true;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      renderThumb(file.blob, index, c, 140).then(() => live && setDone(true)).catch(() => {});
    }, { rootMargin: "200px" });
    io.observe(c);
    return () => {
      live = false;
      io.disconnect();
    };
  }, [file.blob, index]);
  return (
    <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-[6px] border border-line bg-white">
      <canvas ref={ref} role="img" aria-label={label} className={`max-h-full max-w-full transition-transform duration-200 ${done ? "" : "opacity-0"}`} style={{ transform: `rotate(${rot}deg)${rot % 180 ? " scale(.75)" : ""}` }} />
    </div>
  );
}

export default function PdfApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const set = docs.store.set;
  const patch = (p: Partial<St>, key?: string) => set((o) => ({ ...o, ...p }), key);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [drag, setDrag] = useState<number | null>(null);
  const total = st.pages.length;
  const fileOf = (id: string) => st.files.find((f) => f.id === id)!;

  const addBlobs = async (list: { name: string; blob: Blob }[]) => {
    const add: PFile[] = [];
    setErr(null);
    const failed: string[] = [];
    // Images become one page each, so photos and scans can be put together into one PDF.
    const pdfs: { name: string; blob: Blob; px?: number }[] = [];
    for (const f of list) {
      if (f.blob.type === "application/pdf" || /\.pdf$/i.test(f.name)) pdfs.push(f);
      else if (f.blob.type.startsWith("image/")) {
        try {
          pdfs.push({ name: f.name, ...(await imageToPdf(f.blob)) });
        } catch {
          failed.push(`${f.name}: ${s.broken}`);
        }
      }
    }
    for (const f of pdfs) {
      try {
        add.push({ id: `pf${Date.now().toString(36)}${seq++}`, name: f.name, blob: f.blob, pages: await pageCount(f.blob), px: f.px });
      } catch (e) {
        failed.push(`${f.name}: ${/encrypt/i.test(String(e)) ? s.locked : s.broken}`);
      }
    }
    if (failed.length) setErr(failed.join(" "));
    if (add.length) set((o) => ({ ...o, files: [...o.files, ...add], pages: [...o.pages, ...add.flatMap((f) => Array.from({ length: f.pages }, (_, i) => ({ fid: f.id, i, rot: 0 })))] }));
  };
  const onOpen = (f: FileIn) => f.blob && addBlobs([{ name: f.name, blob: f.blob }]);
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.accept = "application/pdf,.pdf,image/png,image/jpeg,image/webp";
    i.onchange = () => i.files && addBlobs(Array.from(i.files).map((f) => ({ name: f.name, blob: f })));
    i.click();
  };

  const moveFile = (i: number, d: -1 | 1) => {
    const files = [...st.files];
    [files[i], files[i + d]] = [files[i + d], files[i]];
    const order = new Map(files.map((f, k) => [f.id, k]));
    patch({ files, pages: [...st.pages].sort((a, b) => order.get(a.fid)! - order.get(b.fid)!) });
  };
  const removeFile = (id: string) => patch({ files: st.files.filter((f) => f.id !== id), pages: st.pages.filter((p) => p.fid !== id) });
  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= total || from === to) return;
    const pages = [...st.pages];
    const [p] = pages.splice(from, 1);
    pages.splice(to, 0, p);
    patch({ pages });
    setSaid(s.moved(to + 1, total));
    // Keep the keyboard on the page that was moved, so it can travel further with the same key.
    const dir = to > from ? "right" : "left";
    requestAnimationFrame(() => {
      const li = document.querySelector<HTMLElement>(`[data-page="${p.fid}-${p.i}"]`);
      (li?.querySelector<HTMLButtonElement>(`[data-dir=${dir}]:not(:disabled)`) ?? li?.querySelector<HTMLButtonElement>("[data-dir]:not(:disabled)"))?.focus();
    });
  };

  const safe = (st.name.trim() || "plumari").replace(/[\\/:*?"<>|]+/g, "-");
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await f();
    } catch {
      setErr(s.fail);
    }
    setBusy(false);
  };
  // Merging puts the files one after another, but respects pages removed or turned under "Pages".
  const mergedPages = st.mode === "merge" ? st.files.flatMap((f) => st.pages.filter((p) => p.fid === f.id)) : st.pages;
  const pagesOf = (id: string) => st.pages.filter((p) => p.fid === id).length;
  const save = () => run(async () => downloadBlob(await build(st.files, mergedPages), `${safe}.pdf`));
  const groups = st.split === "each" ? st.pages.map((_, i) => [i]) : parseRanges(st.ranges, total);
  const splitZip = () =>
    run(async () => {
      if (!groups) return;
      const out: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const [k, g] of groups.entries()) {
        const b = await build(st.files, g.map((i) => st.pages[i]));
        const label = g.length === 1 ? `${g[0] + 1}` : `${g[0] + 1}-${g[g.length - 1] + 1}`;
        out[`${safe}-${String(k + 1).padStart(2, "0")}_${lang === "de" ? "s" : "p"}${label}.pdf`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
      }
      downloadBlob(new Blob([zipSync(out) as BlobPart], { type: "application/zip" }), `${safe}-${lang === "de" ? "teile" : "parts"}.zip`);
    });

  const shrinking = st.mode === "shrink";
  const small = useShrink(shrinking, st.files, st.pages, st.level, st.mb);
  const saveSmall = () =>
    run(async () => {
      const list = shrunkFiles(small.rows, lang);
      if (list.length === 1) return downloadBlob(list[0].blob, list[0].name);
      const out: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (const f of list) out[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
      downloadBlob(new Blob([zipSync(out) as BlobPart], { type: "application/zip" }), lang === "de" ? "pdfs-klein.zip" : "pdfs-small.zip");
    });

  const scanning = st.mode === "scan";
  const scan = useScan(scanning, st.files, (id, blob, r) =>
    docs.store.setQuiet((o) => ({ ...o, files: o.files.map((f) => (f.id === id ? { ...f, ...(blob ? { blob, orig: f.orig ?? f.blob } : {}), scan: r } : f)) })));
  // Scanning is offered once there is a picture, so that the tasks stay few for everyone else.
  const modes = (["merge", "organize", "split", "shrink", "scan"] as Mode[]).filter((m) => m !== "scan" || scanning || st.files.some((f) => f.px));

  const canSave = shrinking ? small.done : scanning ? scan.done : total > 0;
  const saveNow = shrinking ? saveSmall : st.mode === "split" ? splitZip : save;
  const oneFile = shrinking ? st.files.length === 1 : st.mode !== "split";
  const commands: Command[] = [
    { id: "save", label: st.mode === "split" ? s.zip : s.save, keys: "mod+enter", run: saveNow, disabled: !canSave, inInputs: true },
    { id: "add", label: s.add, run: pick },
  ];

  return (
    <AppFrame
      shareSettings={() => ({ mode: st.mode, split: st.split, ranges: st.ranges, name: st.name, level: st.level, mb: st.mb })}
      app={APP}
      docs={docs}
      next={canSave && oneFile ? (st.files.some((f) => isRead(f) && f.scan!.words > 0) ? "readpdf" : "pdf") : null}
      accept={["application/pdf", ".pdf", "image/png", "image/jpeg", "image/webp", "image/avif", "image/gif"]}
      onOpen={onOpen}
      exports={canSave ? (shrinking ? shrunkFiles(small.rows, lang).slice(0, 1).map((f) => ({ id: "small", label: oneFile ? f.name : s.zip, run: saveSmall })) : st.mode === "split" ? [{ id: "zip", label: s.zip, run: splitZip }] : [{ id: "pdf", label: `${safe}.pdf`, run: save }]) : []}
      hold={busy || !!err}
      toTray={async () => (!canSave || !oneFile ? null : shrinking ? { ...shrunkFiles(small.rows, lang)[0], mime: "application/pdf" } : { name: `${safe}.pdf`, mime: "application/pdf", blob: await build(st.files, mergedPages) })}
      commands={commands}
      autoTitle={(x) => (x.files.length ? `${x.files[0].name.replace(/\.pdf$/i, "")}${x.files.length > 1 ? ` +${x.files.length - 1}` : ""}` : null)}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={modes.map((m) => ({ value: m, label: s.modes[m] }))} />
          {!shrinking && <Field label={s.name} htmlFor="pdf-name" className="ml-auto">
            <div className="flex items-center gap-1"><Input id="pdf-name" value={st.name} onChange={(e) => patch({ name: e.target.value }, "name")} className="h-10 w-44" /><span className="text-muted">.pdf</span></div>
          </Field>}
        </div>
        <p aria-live="polite" className="sr-only">{said}</p>
        {err && <ErrorNote>{err}</ErrorNote>}

        {st.files.length === 0 ? (
          <button type="button" onClick={pick} className="flex h-[280px] w-full flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed border-line-strong bg-surface p-6 text-center text-muted hover:border-cat hover:bg-cat-tint">
            <FilePlus2 size={32} className="text-cat" aria-hidden />
            <span className="max-w-[40ch]">{scanning ? s.dropScan : s.drop}</span>
          </button>
        ) : shrinking ? (
          <ShrinkPanel lang={lang} state={small} level={st.level} mb={st.mb} onLevel={(level) => patch({ level })} onMb={(mb) => patch({ mb }, "mb")} onAdd={pick} onRemove={removeFile} onSave={saveSmall} busy={busy} />
        ) : scanning ? (
          <ScanPanel lang={lang} files={st.files} state={scan} busy={busy} onAdd={pick} onRemove={removeFile} onSave={save}
            onSetup={(id, setup) => patch({ files: st.files.map((f) => (f.id === id ? { ...f, setup } : f)) }, `scan-${id}`)} />
        ) : st.mode === "merge" ? (
          <Panel
            kind="output"
            title={s.files(st.files.length)}
            meta={<span>{s.pages(total)}</span>}
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={pick}><FilePlus2 size={16} aria-hidden /><span className="max-sm:sr-only">{s.add}</span></Button>
                <Button variant="primary" size="sm" disabled={busy || !total} onClick={save}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />}{s.merge}</Button>
              </>
            }
          >
            <ol className="divide-y divide-line">
              {st.files.map((f, i) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-6 text-right font-mono text-sm text-subtle">{i + 1}</span>
                  <div className="w-10 shrink-0"><Thumb file={f} index={0} rot={0} label={s.page(1, f.name)} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{f.name}</p>
                    <p className="text-[13px] text-muted">{formatBytes(f.blob.size, lang)} · {pagesOf(f.id) === f.pages ? s.pages(f.pages) : s.pagesOf(pagesOf(f.id), f.pages)}</p>
                  </div>
                  <Button size="iconSm" variant="ghost" aria-label={`${s.up}: ${f.name}`} disabled={i === 0} onClick={() => moveFile(i, -1)}><ArrowUp size={16} /></Button>
                  <Button size="iconSm" variant="ghost" aria-label={`${s.down}: ${f.name}`} disabled={i === st.files.length - 1} onClick={() => moveFile(i, 1)}><ArrowDown size={16} /></Button>
                  <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${f.name}`} onClick={() => removeFile(f.id)}><X size={16} /></Button>
                </li>
              ))}
            </ol>
          </Panel>
        ) : (
          <Panel
            kind="output"
            title={s.pages(total)}
            meta={st.mode === "organize" ? <span className="hidden md:inline">{s.dragHint}</span> : groups ? <span role="status">{s.parts(groups.length)}</span> : null}
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={pick}><FilePlus2 size={16} aria-hidden /><span className="max-sm:sr-only">{s.add}</span></Button>
                <Button variant="ghost" size="sm" onClick={() => patch({ files: [], pages: [] })}><Trash2 size={16} aria-hidden /><span className="max-sm:sr-only">{s.clear}</span></Button>
                {st.mode === "organize" ? (
                  <Button variant="primary" size="sm" disabled={busy || !total} onClick={save}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />}{s.save}</Button>
                ) : (
                  <Button variant="primary" size="sm" disabled={busy || !groups} onClick={splitZip}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Package size={16} aria-hidden />}{s.zip}</Button>
                )}
              </>
            }
          >
            {st.mode === "split" && (
              <div className="flex flex-wrap items-end gap-4 border-b border-line p-4">
                <Segmented size="sm" label={s.split} value={st.split} onChange={(v) => patch({ split: v })} options={[{ value: "ranges", label: s.ranges }, { value: "each", label: s.each }]} />
                {st.split === "ranges" && (
                  <Field label={s.rangesLabel} htmlFor="pdf-r" hint={groups ? s.rangesHint(total) : undefined}>
                    <Input id="pdf-r" value={st.ranges} onChange={(e) => patch({ ranges: e.target.value }, "ranges")} aria-invalid={!groups} className="h-10 w-56 font-mono" />
                  </Field>
                )}
                {!groups && <p role="alert" className="text-sm font-medium text-err">{s.badRanges}</p>}
              </div>
            )}
            <ol className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-4 p-4">
              {st.pages.map((p, k) => {
                const f = fileOf(p.fid);
                const gi = st.mode === "split" && groups ? groups.findIndex((g) => g.includes(k)) : -1;
                return (
                  <li
                    key={`${p.fid}-${p.i}`}
                    data-page={`${p.fid}-${p.i}`}
                    draggable={st.mode === "organize"}
                    onDragStart={() => setDrag(k)}
                    onDragOver={(e) => st.mode === "organize" && drag !== null && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (drag !== null) movePage(drag, k);
                      setDrag(null);
                    }}
                    onDragEnd={() => setDrag(null)}
                    className={`group flex flex-col gap-1.5 rounded-sm p-1.5 transition-colors ${drag === k ? "opacity-40" : ""} ${st.mode === "organize" ? "cursor-grab hover:bg-surface-2" : ""} ${gi >= 0 ? "bg-cat-tint" : ""}`}
                  >
                    <Thumb file={f} index={p.i} rot={p.rot} label={s.page(p.i + 1, f.name)} />
                    <div className="flex items-center justify-between gap-1 text-[12px]">
                      <span className="font-mono font-semibold">{k + 1}</span>
                      {gi >= 0 && <span className="font-semibold text-cat">#{gi + 1}</span>}
                      <span className="truncate text-muted" title={f.name}>{st.files.length > 1 ? f.name.replace(/\.pdf$/i, "") : `${s.pages(1).replace(/^1 /, "")} ${p.i + 1}`}</span>
                    </div>
                    {st.mode === "organize" && (
                      <div className="flex justify-between">
                        <Button size="iconSm" variant="ghost" className="size-8" data-dir="left" aria-label={`${s.left}: ${k + 1}`} disabled={k === 0} onClick={() => movePage(k, k - 1)}><ArrowLeft size={15} /></Button>
                        <Button size="iconSm" variant="ghost" className="size-8" aria-label={`${s.rotate}: ${k + 1}`} onClick={() => patch({ pages: st.pages.with(k, { ...p, rot: (p.rot + 90) % 360 }) })}><RotateCw size={15} /></Button>
                        <Button size="iconSm" variant="ghost" className="size-8" aria-label={`${s.remove}: ${k + 1}`} onClick={() => patch({ pages: st.pages.filter((_, j) => j !== k) })}><Trash2 size={15} /></Button>
                        <Button size="iconSm" variant="ghost" className="size-8" data-dir="right" aria-label={`${s.right}: ${k + 1}`} disabled={k === total - 1} onClick={() => movePage(k, k + 1)}><ArrowRight size={15} /></Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </Panel>
        )}
        {st.files.length > 0 && st.mode !== "merge" && !shrinking && !scanning && (
          <p className="flex items-center gap-2 text-[13px] text-muted"><FileText size={14} aria-hidden />{st.files.map((f) => f.name).join(", ")}</p>
        )}
      </div>
    </AppFrame>
  );
}
