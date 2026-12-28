"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, FilePlus2, FileText, Film, Image as Picture, Loader2, Music, Package, RefreshCw, Table2, Trash2, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { bareName, ConvertError, extOf, isKind, isTarget, KNOWN_EXT, LABEL, LOSSY, OLD_OFFICE, QUALITIES, recognise, TARGETS, type Kind, type Known, type Made, type Note, type Quality, type Target, type Why } from "./formats";
import { S } from "./strings";

/** plumari umwandeln: any file into any format that makes sense for it, many at once, on the device. */
type Item = { id: string; name: string; blob: Blob; known: Known };
type St = { mode: string; items: Item[]; to: Partial<Record<Kind, Target>>; quality: Quality };
type Out = { sig: string } & ({ files: Made[]; notes: Note[] } | { why: Why });
const APP = "convert";
/** So many formats are one click away, the others sit in the list next to them. */
const FIRST = 4;
const initial = (mode: string = "convert"): St => ({ mode, items: [], to: {}, quality: "high" });
const migrate = (x: unknown): St => {
  const o = (x ?? {}) as Partial<St>, to: St["to"] = {};
  for (const [k, v] of Object.entries(o.to ?? {})) if (isKind(k) && isTarget(v) && TARGETS[k].includes(v)) to[k] = v;
  return { mode: "convert", to, quality: oneOf(o.quality, QUALITIES, "high"), items: (Array.isArray(o.items) ? o.items : []).filter((i) => i?.blob instanceof Blob && typeof i.id === "string" && typeof i.name === "string" && isKind(i.known?.kind) && typeof i.known.ext === "string") };
};
const ICON: Record<Kind, typeof Film> = { image: Picture, motion: Film, video: Film, audio: Music, doc: FileText, pdf: FileText, slides: FileText, table: Table2, data: Table2, subs: FileText };
/** What a result is, for the next step. */
const TYPE: Partial<Record<Target, string>> = { pdf: "pdf", docx: "word", xlsx: "sheet", csv: "table", tsv: "table", json: "json", md: "markdown", txt: "text", mp4: "video", webm: "video", mov: "video", mkv: "video", mp3: "audio", wav: "audio", m4a: "audio", flac: "audio", ogg: "audio", jpg: "image", png: "image", webp: "image", gif: "image" };
let seq = 0;
const newId = () => `cv${Date.now().toString(36)}${seq++}`;

/** Files that would get the same name are numbered. */
async function zipped(files: Made[]) {
  const { zipSync } = await import("fflate");
  const all: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const f of files) {
    let name = f.name;
    for (let i = 2; Object.hasOwn(all, name); i++) name = f.name.replace(/(\.\w+)$/, `-${i}$1`);
    all[name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: /text|json|xml|yaml|toml|bmp|wav|aiff/.test(f.blob.type) ? 6 : 0 }];
  }
  return new Blob([zipSync(all) as BlobPart], { type: "application/zip" });
}

export default function ConvertApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const [outs, setOuts] = useState<Record<string, Out>>({});
  const [bad, setBad] = useState<string[]>([]);
  const [looking, setLooking] = useState(0);
  const [busy, setBusy] = useState<{ ids: string[]; now: string; p: number } | null>(null);
  const [zipping, setZipping] = useState(false);
  const stop = useRef<() => void>(() => {});
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      stop.current();
    };
  }, []);

  const kinds = (Object.keys(TARGETS) as Kind[]).filter((k) => st.items.some((i) => i.known.kind === k));
  const of = (k: Kind) => st.items.filter((i) => i.known.kind === k);
  /** Without a choice: the first format that at least one of the files does not have yet. */
  const target = (k: Kind): Target => st.to[k] ?? TARGETS[k].find((t) => of(k).some((i) => i.known.same !== t)) ?? TARGETS[k][0];
  const sigOf = (i: Item) => { const t = target(i.known.kind); return LOSSY.has(t) ? `${t} ${st.quality}` : t; };
  // Turning a JPG into a JPG only loses quality, unless it should become smaller.
  const idle = (i: Item) => i.known.same === target(i.known.kind) && !(LOSSY.has(i.known.same) && st.quality !== "high");
  const outOf = (i: Item) => (outs[i.id]?.sig === sigOf(i) ? outs[i.id] : undefined);
  const todo = st.items.filter((i) => !idle(i) && !outOf(i));
  const made = st.items.flatMap((i) => { const o = outOf(i); return o && "files" in o ? o.files : []; });
  const good = st.items.filter((i) => { const o = outOf(i); return o && "files" in o; }).length;
  const wanted = st.items.filter((i) => !idle(i)).length;
  const lossy = kinds.some((k) => LOSSY.has(target(k)));

  const addFile = async (name: string, blob: Blob) => {
    setLooking((n) => n + 1);
    try {
      const known = await recognise(blob, name);
      if (!known) return setBad((b) => [...b.filter((x) => x !== name), name]);
      docs.store.set((o) => ({ ...o, items: [...o.items, { id: newId(), name, blob, known }] }));
    } finally {
      setLooking((n) => n - 1);
    }
  };
  const onOpen = (f: FileIn) => addFile(f.name || "text.txt", f.blob ?? new Blob([f.text], { type: f.mime }));
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.onchange = async () => {
      setBad([]);
      for (const f of Array.from(i.files ?? [])) await addFile(f.name, f);
    };
    i.click();
  };
  const go = async () => {
    if (busy || !todo.length) return;
    const list = todo.map((i) => ({ i, to: target(i.known.kind), sig: sigOf(i) })), ids = list.map((x) => x.i.id);
    let on = true;
    const { run } = await import("./run");
    for (const { i, to, sig } of list) {
      if (!on || !live.current) break;
      let end = () => {};
      stop.current = () => { on = false; end(); };
      const say = (p: number) => live.current && setBusy({ ids, now: i.id, p: Math.round(Math.min(1, Math.max(0, p)) * 100) });
      say(0);
      let out: Out;
      try {
        out = { sig, ...(await run({ blob: i.blob, name: i.name, known: i.known, to, quality: st.quality, lang, onProgress: say, onStop: (f) => { end = f; if (!on) f(); } })) };
      } catch (e) {
        out = { sig, why: e instanceof ConvertError ? e.why : "other" };
      }
      if (!live.current) return;
      // A file that was stopped can simply be started again.
      if (on) setOuts((o) => ({ ...o, [i.id]: out }));
    }
    stop.current = () => {};
    if (live.current) setBusy(null);
  };
  const save = async (files: Made[], name: string) => {
    if (files.length === 1) return downloadBlob(files[0].blob, files[0].name);
    setZipping(true);
    try {
      downloadBlob(await zipped(files), name);
    } finally {
      setZipping(false);
    }
  };
  const saveAll = () => save(made, s.zipName);
  const drop = (id?: string) => {
    if (!id) setBad([]);
    docs.store.set((o) => ({ ...o, items: id ? o.items.filter((x) => x.id !== id) : [] }));
  };

  const types = new Set(made.map((f) => TYPE[extOf(f.name) as Target] ?? ""));
  const next = !busy && types.size === 1 ? [...types][0] || null : null;
  const start = () => { void go(); };

  return (
    <AppFrame
      app={APP}
      docs={docs}
      raw
      accept={["*/*", ...KNOWN_EXT.map((e) => `.${e}`)]}
      onOpen={onOpen}
      autoTitle={(x) => (x.items.length ? `${bareName(x.items[0].name)}${x.items.length > 1 ? ` +${x.items.length - 1}` : ""}` : null)}
      shareSettings={() => ({ to: st.to, quality: st.quality })}
      next={next}
      hold={!!busy || todo.length > 0 || bad.length > 0 || good < wanted}
      results={() => made.map((f) => ({ name: f.name, mime: f.blob.type, blob: f.blob }))}
      toTray={() => (made[0] ? { name: made[0].name, mime: made[0].blob.type, blob: made[0].blob } : null)}
      exports={made.length ? [{ id: "save", label: made.length > 1 ? s.zip : s.save, run: saveAll }] : []}
      commands={[
        { id: "go", label: s.go(todo.length), keys: "mod+enter", run: start, disabled: !todo.length || !!busy, inInputs: true },
        { id: "add", label: s.add, run: pick },
      ]}
    >
      <div className="flex flex-col gap-4">
        {bad.length > 0 && (
          <ErrorNote>
            {bad.map((n) => <span key={n} className="block [overflow-wrap:anywhere]"><strong>{n}</strong>: {OLD_OFFICE.test(extOf(n)) ? s.old : s.unknown}</span>)}
          </ErrorNote>
        )}
        {!st.items.length ? (
          <button type="button" onClick={pick} className="flex min-h-[340px] flex-col items-center justify-center gap-4 rounded-md border-2 border-dashed border-line-strong bg-surface p-8 text-center hover:bg-surface-2">
            {looking ? <Loader2 size={32} className="animate-spin text-cat" aria-hidden /> : <RefreshCw size={32} className="text-cat" aria-hidden />}
            <span className="text-xl font-bold">{looking ? s.reading : s.drop}</span>
            <span className="max-w-[52ch] text-muted">{s.dropText}</span>
            <span className="inline-flex h-10 items-center gap-2 rounded-sm bg-primary px-4 text-[15px] font-semibold text-on-primary"><FilePlus2 size={18} aria-hidden />{s.choose}</span>
          </button>
        ) : (
          <>
            {kinds.map((k) => {
              const list = of(k), to = target(k), first = TARGETS[k].slice(0, FIRST), rest = TARGETS[k].slice(FIRST), many = s.kinds[k][list.length === 1 ? 0 : 1], Icon = ICON[k];
              const choose = (t: Target) => docs.store.set((o) => ({ ...o, to: { ...o.to, [k]: t } }));
              return (
                <Panel key={k} title={`${list.length} ${many}`}>
                  <fieldset disabled={!!busy} className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                    <Segmented<string> label={s.to(many)} value={to} onChange={(t) => choose(t as Target)} options={first.map((t) => ({ value: t, label: LABEL[t] }))} />
                    {rest.length > 0 && (
                      <Select aria-label={`${s.to(many)}: ${s.more}`} value={rest.includes(to) ? to : ""} onChange={(e) => e.target.value && choose(e.target.value as Target)} className={cn("w-auto min-w-[120px]", rest.includes(to) && "border-cat font-semibold")}>
                        <option value="">{s.more}</option>
                        {rest.map((t) => <option key={t} value={t}>{LABEL[t]}</option>)}
                      </Select>
                    )}
                  </fieldset>
                  <ul className="divide-y divide-line">
                    {list.map((i) => {
                      const o = outOf(i), files = o && "files" in o ? o.files : null, size = files?.reduce((a, f) => a + f.blob.size, 0) ?? 0;
                      const now = busy?.now === i.id, waits = !now && !o && !!busy?.ids.includes(i.id) && !idle(i);
                      const label = files ? (files.length === 1 ? files[0].name : `${bareName(i.name)}.zip`) : i.name;
                      return (
                        <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pr-2 pl-4">
                          {files ? <Check size={18} aria-hidden className="shrink-0 text-ok" /> : now ? <Loader2 size={18} aria-hidden className="shrink-0 animate-spin text-cat" /> : <Icon size={18} aria-hidden className="shrink-0 text-muted" />}
                          <span className="min-w-0 flex-1 truncate text-[15px]" title={i.name}>{files?.length === 1 ? files[0].name : i.name}</span>
                          <span className="shrink-0 text-[13px] text-muted tabular-nums">
                            {now ? s.working(busy!.p) : waits ? s.waiting : files ? `${files.length > 1 ? `${s.parts(files.length)}, ` : ""}${formatBytes(i.blob.size, lang)} → ${formatBytes(size, lang)}` : idle(i) ? s.same : formatBytes(i.blob.size, lang)}
                          </span>
                          {files && <Button size="sm" disabled={zipping} aria-label={s.saveName(label)} onClick={() => save(files, label)}><Download size={16} aria-hidden /><span className="max-sm:hidden">{s.save}</span></Button>}
                          <Button size="iconSm" variant="ghost" disabled={!!busy} aria-label={s.remove(i.name)} title={s.remove(i.name)} onClick={() => drop(i.id)}><X size={16} /></Button>
                          {now && <span role="progressbar" aria-label={i.name} aria-valuenow={busy!.p} aria-valuemin={0} aria-valuemax={100} className="h-1 w-full overflow-hidden rounded-full bg-surface-2"><span className="block h-full bg-cat-solid transition-[width] dark:bg-cat" style={{ width: `${busy!.p}%` }} /></span>}
                          {o && "why" in o && <p role="alert" className="w-full pl-[30px] text-sm font-medium text-err">{s.errors[o.why]}</p>}
                          {o && "notes" in o && o.notes.map((n) => <p key={n} className="w-full pl-[30px] text-sm text-muted">{s.notes[n]}</p>)}
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              );
            })}
            <section className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface p-4">
              {busy ? <Button size="lg" onClick={() => stop.current()}><X size={18} aria-hidden />{s.stop}</Button>
                : todo.length || !made.length ? <Button size="lg" variant="primary" disabled={!todo.length} onClick={start}><RefreshCw size={18} aria-hidden />{s.go(todo.length)}</Button>
                  : null}
              {made.length > 0 && !busy && <Button size="lg" variant={todo.length ? "secondary" : "primary"} disabled={zipping} onClick={saveAll}>{zipping ? <Loader2 size={18} className="animate-spin" aria-hidden /> : made.length > 1 ? <Package size={18} aria-hidden /> : <Download size={18} aria-hidden />}{made.length > 1 ? s.zip : s.save}</Button>}
              {lossy && (
                <Select aria-label={s.quality} value={st.quality} disabled={!!busy} onChange={(e) => docs.store.set((o) => ({ ...o, quality: oneOf(e.target.value, QUALITIES, "high") }))} className="h-12 w-auto">
                  {QUALITIES.map((q) => <option key={q} value={q}>{`${s.quality}: ${s.qualities[q]}`}</option>)}
                </Select>
              )}
              <span role="status" className="text-sm text-muted">{!busy && good > 0 && !todo.length ? s.done(good, wanted) : ""}</span>
              <span className="ml-auto flex gap-1">
                <Button variant="ghost" disabled={!!busy} onClick={pick}><FilePlus2 size={18} aria-hidden />{s.add}</Button>
                <Button variant="ghost" size="icon" disabled={!!busy} aria-label={s.clear} title={s.clear} onClick={() => drop()}><Trash2 size={18} /></Button>
              </span>
            </section>
          </>
        )}
      </div>
    </AppFrame>
  );
}
