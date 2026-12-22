"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Download, File as FileIcon, FilePlus2, Folder, FolderDown, FolderPlus, Loader2, LockKeyhole, Search, Trash2, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { ArchiveError, cleanPath, extract, isJunk, newId, openArchive, pack, rows, sniff, type Item, type Source } from "./lib";
import { Preview } from "./preview";
import { S, type Strings } from "./strings";

/** plumari archiv: look into archives, change them, carry single files on to other apps, pack new ones. */
type Format = "zip" | "tar.gz";
type St = { mode: string; name: string; format: Format; source: Source | null; items: Item[]; sel: string | null; toggled: string[] };
const APP = "archive";
const initial = (mode: string = "open"): St => ({ mode, name: "", format: "zip", source: null, items: [], sel: null, toggled: [] });
const MAX_ROWS = 600;
type DirHandle = { getDirectoryHandle: (n: string, o: { create: boolean }) => Promise<DirHandle>; getFileHandle: (n: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<WritableStream<Uint8Array>> }> };
const canUnpack = () => typeof window !== "undefined" && "showDirectoryPicker" in window;
const bare = (n: string) => n.replace(/\.(tar\.gz|[^.]+)$/i, "");

export default function ArchiveApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s: Strings = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate: (x) => {
    const o = { ...initial(entry), ...(x as Partial<St>) };
    return { ...o, items: (Array.isArray(o.items) ? o.items : []).filter((i) => i && typeof i.id === "string" && typeof i.path === "string" && Number.isFinite(i.size)) };
  } });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<{ done: number; all: number } | null>(null);
  const [q, setQ] = useState("");
  // Passwords live only here, never in the stored document. They belong to one source file.
  const [pass, setPass] = useState<{ of: Blob; text: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [passBad, setPassBad] = useState(false);
  const [newPass, setNewPass] = useState("");

  const side = useRef<HTMLDivElement>(null);
  const select = (id: string) => {
    docs.store.setQuiet((o) => ({ ...o, sel: id }));
    // On a phone the preview sits below the list.
    if (window.innerWidth < 1024) requestAnimationFrame(() => side.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const password = pass && pass.of === st.source?.blob ? pass.text : "";
  const locked = !password && st.items.some((i) => i.locked);
  const needle = useDeferredValue(q.trim().toLowerCase());
  const hits = useMemo(() => (needle ? st.items.filter((i) => i.path.toLowerCase().includes(needle)) : st.items), [st.items, needle]);
  // Small archives start open, large ones with closed folders.
  const openAll = !!needle || st.items.length <= 60;
  const list = useMemo(() => rows(hits, (p) => openAll !== st.toggled.includes(p), lang), [hits, openAll, st.toggled, lang]);
  const total = st.items.reduce((a, i) => a + i.size, 0);
  const junk = st.items.filter((i) => isJunk(i.path)).length;
  const sel = st.items.find((i) => i.id === st.sel) ?? null;
  const fail = (e: unknown) => setErr(e instanceof ArchiveError ? s.err[e.code](e.detail) : e instanceof RangeError ? s.err.large() : s.err.broken());

  const load = async (name: string, blob: Blob) => {
    try {
      const a = await openArchive(blob, name);
      const next: St = { ...initial("open"), name: bare(name), source: a.source, items: a.items, format: a.format };
      if (docs.store.get().active.state.items.length) docs.store.newDoc(next, name);
      else docs.store.set((o) => ({ ...o, ...next, mode: o.mode }));
    } catch (e) {
      fail(e);
    }
  };
  const addFile = (f: { name: string; blob: Blob; path?: string; date?: number }) => {
    const path = cleanPath(f.path || f.name);
    if (!path) return;
    const it: Item = { id: newId(), path, size: f.blob.size, date: f.date ?? (f.blob instanceof File ? f.blob.lastModified : Date.now()), blob: f.blob };
    docs.store.set((o) => ({ ...o, items: [...o.items.filter((x) => x.path !== path), it] }));
  };
  const onOpen = async (f: FileIn) => {
    setErr(null);
    setNote("");
    const blob = f.blob ?? new Blob([f.text], { type: f.mime });
    const name = f.name || "text.txt";
    const cur = docs.store.get().active.state;
    const kind = await sniff(blob);
    const archive = /\.(zip|tar|t?gz|jar|apk|cbz)$/i.test(name) || kind === "tar" || kind === "gz";
    // A Word file dropped on an empty page is opened, dropped next to other files it is one of them.
    if (!f.path && (archive || (kind && !cur.items.length))) return load(name, blob);
    addFile({ name, blob, path: f.path });
  };
  const pick = (folder: boolean) => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    if (folder) i.webkitdirectory = true;
    i.onchange = () => {
      for (const f of Array.from(i.files ?? [])) if (!isJunk(f.name)) addFile({ name: f.name, blob: f, path: f.webkitRelativePath });
    };
    i.click();
  };
  const unlock = async () => {
    const probe = st.items.filter((i) => i.locked).sort((a, b) => a.size - b.size)[0];
    if (!probe || !st.source || !typed) return;
    try {
      await extract(probe, st.source, typed);
      setPass({ of: st.source.blob, text: typed });
      setPassBad(false);
      setTyped("");
    } catch {
      setPassBad(true);
    }
  };
  const run = async (f: (step: (n: number) => void) => Promise<string>) => {
    setErr(null);
    setNote("");
    setBusy({ done: 0, all: st.items.length });
    try {
      setNote(await f((n) => setBusy({ done: n, all: st.items.length })));
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") fail(e);
    }
    setBusy(null);
  };
  const file = `${(st.name.trim() || (lang === "de" ? "archiv" : "archive")).replace(/[\\/:*?"<>|]+/g, "-")}.${st.format === "zip" ? "zip" : "tgz"}`;
  const make = (step: (n: number) => void = () => {}) => pack(st.items, st.source, { format: st.format, openWith: password, password: st.format === "zip" ? newPass : "", onProgress: step });
  const save = () => run(async (step) => (downloadBlob(await make(step), file), s.saved));
  const unpack = () =>
    run(async (step) => {
      const root = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker({ mode: "readwrite" });
      let n = 0;
      for (const it of st.items) {
        const parts = it.path.split("/").map((p) => p.replace(/[:*?"<>|]+/g, "-"));
        let dir = root;
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
        const h = await dir.getFileHandle(parts.at(-1)!, { create: true });
        await (await extract(it, st.source, password)).stream().pipeTo(await h.createWritable());
        step(++n);
      }
      return s.unpacked(n);
    });
  const drop = (test: (i: Item) => boolean) => patch({ items: st.items.filter((i) => !test(i)) });
  const ready = st.items.length > 0 && !locked && !busy;

  return (
    <AppFrame
      app={APP}
      docs={docs}
      raw
      accept={["application/zip", "application/gzip", "application/x-tar", ".zip", ".tar", ".tgz", ".gz"]}
      onOpen={onOpen}
      autoTitle={(x) => (x.items.length && x.name ? x.name : null)}
      toTray={async () => (ready ? { name: file, mime: st.format === "zip" ? "application/zip" : "application/gzip", blob: await make() } : null)}
      exports={ready ? [{ id: "save", label: `${s.save} (.${st.format === "zip" ? "zip" : "tgz"})`, run: save }] : []}
      commands={[
        { id: "add", label: s.add, run: () => pick(false) },
        { id: "add-folder", label: s.addFolder, run: () => pick(true) },
      ]}
    >
      <div className="flex flex-col gap-4">
      {err && <ErrorNote>{err}</ErrorNote>}
      {st.items.length === 0 ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center gap-4 rounded-md border-2 border-dashed border-line-strong bg-surface p-8 text-center">
          <h2 className="text-xl font-bold">{st.mode === "pack" ? s.emptyPack : s.emptyOpen}</h2>
          <p className="max-w-[56ch] text-muted">{st.mode === "pack" ? s.emptyPackText : s.emptyOpenText}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {st.mode !== "pack" && <Button variant="primary" onClick={() => { const i = document.createElement("input"); i.type = "file"; i.onchange = () => i.files?.[0] && onOpen({ name: i.files[0].name, text: "", mime: i.files[0].type, blob: i.files[0] }); i.click(); }}>{s.openOther}</Button>}
            <Button variant={st.mode === "pack" ? "primary" : "secondary"} onClick={() => pick(false)}><FilePlus2 size={18} aria-hidden />{s.add}</Button>
            <Button onClick={() => pick(true)}><FolderPlus size={18} aria-hidden />{s.addFolder}</Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            {locked && (
              <form onSubmit={(e) => (e.preventDefault(), unlock())} className="flex flex-wrap items-end gap-3 rounded-md border border-warn/30 bg-warn-soft p-4">
                <p className="flex w-full items-center gap-2 text-[15px] font-semibold"><LockKeyhole size={18} aria-hidden className="text-warn" />{s.locked}</p>
                <Input type="password" autoComplete="off" aria-label={s.password} placeholder={s.password} value={typed} aria-invalid={passBad} onChange={(e) => (setTyped(e.target.value), setPassBad(false))} className="min-w-[160px] flex-1" />
                <Button type="submit" variant="primary" className="h-11" disabled={!typed}>{s.unlock}</Button>
                {passBad && <p role="alert" className="w-full text-sm font-medium text-err">{s.wrong}</p>}
              </form>
            )}
            <Panel title={s.content} meta={s.count(st.items.length, formatBytes(total, lang))} actions={
              <>
                <Button size="iconSm" variant="ghost" aria-label={s.add} title={s.add} onClick={() => pick(false)}><FilePlus2 size={18} /></Button>
                <Button size="iconSm" variant="ghost" aria-label={s.addFolder} title={s.addFolder} onClick={() => pick(true)}><FolderPlus size={18} /></Button>
                <Button size="iconSm" variant="ghost" aria-label={s.clear} title={s.clear} onClick={() => docs.store.set((o) => initial(o.mode))}><Trash2 size={18} /></Button>
              </>
            }>
              {st.items.length > 8 && (
                <div className="relative border-b border-line p-2">
                  <Search size={16} aria-hidden className="absolute top-1/2 left-5 -translate-y-1/2 text-muted" />
                  <Input type="search" aria-label={s.filter} placeholder={s.filter} value={q} onChange={(e) => setQ(e.target.value)} className="h-10 pl-9" />
                </div>
              )}
              <ul className="max-h-[520px] overflow-auto py-1.5">
                {list.slice(0, MAX_ROWS).map((r) => {
                  const on = r.item && r.item.id === sel?.id;
                  return (
                    <li key={r.key} className={cn("group flex items-center pr-1.5 hover:bg-surface-2", on && "bg-cat-tint hover:bg-cat-tint")}>
                      <button type="button" aria-expanded={r.dir?.open} aria-current={on || undefined} style={{ paddingLeft: 12 + r.depth * 18 }}
                        onClick={() => (r.dir ? docs.store.setQuiet((o) => ({ ...o, toggled: o.toggled.includes(r.dir!.path) ? o.toggled.filter((x) => x !== r.dir!.path) : [...o.toggled, r.dir!.path] })) : select(r.item!.id))}
                        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left text-[15px]">
                        {r.dir ? (r.dir.open ? <ChevronDown size={16} aria-hidden className="shrink-0 text-muted" /> : <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />) : <span className="w-4 shrink-0" />}
                        {r.dir ? <Folder size={17} aria-hidden className="shrink-0 text-cat" /> : <FileIcon size={17} aria-hidden className="shrink-0 text-muted" />}
                        <span className={cn("truncate", r.dir && "font-semibold")} title={r.name}>{r.name}</span>
                        <span className="ml-auto shrink-0 pl-3 text-[13px] text-muted tabular-nums">{formatBytes(r.dir ? r.dir.size : r.item!.size, lang)}</span>
                      </button>
                      <Button size="iconSm" variant="ghost" aria-label={r.dir ? s.removeDir(r.name) : `${s.remove}: ${r.name}`} title={s.remove} className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                        onClick={() => drop(r.dir ? (i) => i.path.startsWith(`${r.dir!.path}/`) : (i) => i.id === r.item!.id)}><X size={16} /></Button>
                    </li>
                  );
                })}
                {list.length === 0 && <li className="px-4 py-3 text-[15px] text-muted">{s.noHit}</li>}
                {list.length > MAX_ROWS && <li className="px-4 py-3 text-sm text-muted">{s.more(list.length - MAX_ROWS)}</li>}
              </ul>
              {junk > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2 text-sm"><span className="flex-1">{s.junk(junk)}</span><Button size="sm" onClick={() => drop((i) => isJunk(i.path))}>{s.junkRemove}</Button></div>
              )}
            </Panel>
          </div>
          <div ref={side} className="flex min-w-0 scroll-mt-20 flex-col gap-4">
            {sel ? (
              <Preview s={s} lang={lang} item={sel} source={st.source} password={password} onOpenArchive={load}
                onRename={(v) => { const p = cleanPath(v); if (p && p !== sel.path) patch({ items: st.items.map((i) => (i.id === sel.id ? { ...i, path: p } : i)) }); }} />
            ) : (
              <Panel title={s.preview}><p className="flex min-h-[200px] items-center justify-center p-6 text-center text-[15px] text-muted">{s.pick}</p></Panel>
            )}
            <section className="flex flex-col gap-4 rounded-md border border-line bg-surface p-4">
              <h2 className="text-[15px] font-bold">{s.pack}</h2>
              <div className="flex flex-wrap items-end gap-3">
                <Field label={s.name} htmlFor="ar-name" className="min-w-[180px] flex-1"><Input id="ar-name" value={st.name} placeholder={lang === "de" ? "archiv" : "archive"} onChange={(e) => patch({ name: e.target.value }, "name")} /></Field>
                <Segmented label={s.format} value={st.format} onChange={(v) => patch({ format: v })} options={[{ value: "zip", label: "ZIP" }, { value: "tar.gz", label: "TGZ" }]} />
              </div>
              <Field label={s.newPass} htmlFor="ar-pass" hint={st.format === "zip" ? (newPass ? s.newPassHint : undefined) : s.noPassTar}><Input id="ar-pass" type="password" autoComplete="new-password" disabled={st.format !== "zip"} value={newPass} onChange={(e) => setNewPass(e.target.value)} /></Field>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" disabled={!ready} onClick={save}>{busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Download size={18} aria-hidden />}{s.save}</Button>
                {canUnpack() && <Button disabled={!ready} onClick={unpack}><FolderDown size={18} aria-hidden />{s.folder}</Button>}
                <span role="status" className="text-sm text-muted">{busy ? s.working(busy.done, busy.all) : note}</span>
              </div>
            </section>
          </div>
        </div>
      )}
      </div>
    </AppFrame>
  );
}
