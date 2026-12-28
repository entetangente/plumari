"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Dialog, DropdownMenu, Popover } from "radix-ui";
import { ChevronLeft, ChevronRight, Download, Ellipsis, FolderOpen, History, RotateCcw, CopyPlus, Inbox, Keyboard, Link2, Maximize2, Minimize2, Plus, Redo2, Settings2, Trash2, Undo2, X, ArrowDownToLine, Send, Workflow } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { cn, copyText, fileText } from "@/lib/utils";
import { PS, type PStrings } from "./strings";
import { docTitle, type DocsApi, type Version } from "./documents";
import { formatKeys, isMac, keyId, ownKeys, PLATFORM_KEYS, SINGLE_KEYS, useCommands, type Command, type PlatformCommand } from "./commands";
import { useKeys } from "./profile/model";
import { KeyRecorder } from "./profile/key-recorder";
import { AppDefaults } from "./profile/app-defaults";
import { usePref } from "./prefs";
import { shareUrl } from "./share";
import { accepts, addToTray, clearTray, removeFromTray, trayItemText, useTray, type TrayItem } from "./tray";
import { useFocusMode } from "./focus";
import { takeHandoff, takeSetup } from "./handoff";
import { detect, nextSteps, resolve } from "./content";
import { handOff } from "./handoff";
import { usePathname, useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { clearTrail, extendTrail, flowTitle, getFlow, getRun, saveFlow, setRun, updateLastStep, useFlowState, type Run, type Step as FlowStep } from "./flows";
import { appForTool } from "@/lib/catalog";
import { toolIdFromSlug } from "@/lib/slugs";

/** Links to share lead to the website. The desktop app switches them off (scripts/sync-web.mjs there). */
const LINKS = false as boolean;
export type Result = { name: string; mime: string; text?: string; blob?: Blob };
/** Apps that work on a pile of files. All others get the one selected result. */
const TAKES_MANY = new Set(["images", "pdf", "archive", "convert"]);
export type ExportFormat = { id: string; label: string; run: () => void };
/** A file handed to an app. Text formats arrive as text, binary ones (images, PDF) as blob. */
export type FileIn = { name: string; text: string; mime: string; blob?: Blob; /** where the file sat in a dropped folder */ path?: string };
/** Whether a file is read as text for the app (FileIn.text); every file also keeps its blob. */
export const isText = (mime: string, name: string) => !/officedocument|opendocument|zip/.test(mime) && (/^text\/|json|xml|yaml|toml|svg|csv|css|javascript|typescript/.test(mime) || /\.(json|csv|tsv|txt|md|ya?ml|xml|toml|svg|css|html?|jsx?|tsx?|mjs|py|rb|go|rs|java|kt|swift|php|sql|ini|env|sh|log|diff|patch|bib|ris|tex)$/i.test(name));

/**
 * Shared frame for every plumari app: document tabs, undo/redo, open, export, share link,
 * tray, focus mode and the shortcut overlay. The app renders its workspace as children.
 */
export function AppFrame<S>({
  app,
  docs,
  autoTitle,
  accept,
  onOpen,
  exports = [],
  share,
  shareSettings,
  toTray,
  commands = [],
  settings,
  next,
  results,
  hold = false,
  raw = false,
  tabsIn,
  bar,
  children,
}: {
  /** where the open documents are listed instead of the bar; null while that place is not there yet */
  tabsIn?: HTMLElement | null;
  bar?: React.ReactNode;
  app: string;
  docs: DocsApi<S>;
  autoTitle?: (s: S) => string | null | undefined;
  /** mime patterns this app can open from files or the tray */
  accept: string[];
  /** open content as a new document (files, tray, OS file handler) */
  onOpen: (f: FileIn) => void | Promise<void>;
  exports?: ExportFormat[];
  /** state to put into a share link; null hides the button */
  share?: () => unknown;
  /** the part of the state that is setup, not content; enables "Link with settings only" */
  shareSettings?: () => unknown;
  /** what "Send to tray" passes on; null when there is no result */
  toTray?: () => Result | null | Promise<Result | null>;
  commands?: Command[];
  settings?: React.ReactNode;
  /** content type of the current result (see content.ts); shows "next step" actions in other apps */
  next?: string | null;
  /** every result, for apps that take several files at once; without it toTray counts */
  results?: () => Result[] | Promise<Result[]>;
  /** the result is unfinished or needs a look, so a running flow must not go on by itself */
  hold?: boolean;
  /** hand over every file as a blob, untouched, and take any type (for apps that work on files as such) */
  raw?: boolean;
  children: React.ReactNode;
}) {
  const { lang } = useLang();
  const p = PS[lang];
  const mac = useSyncExternalStore(() => () => {}, isMac, () => false);
  const [focus, setFocus] = useFocusMode();
  const [keysOpen, setKeysOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; n: number; action?: { label: string; run: () => void } } | null>(null);
  const [singleKeys, setSingleKeys] = usePref(SINGLE_KEYS, true);
  const [dragging, setDragging] = useState(false);
  const fileId = useId();
  const pick = () => document.getElementById(fileId)?.click();
  const tray = useTray();
  const { docs: list, active, store } = docs;
  const toolId = toolIdFromSlug(usePathname().split("/").filter(Boolean).pop() ?? app);
  useKeys(); // show a person's own shortcuts as soon as they change
  const kbd = (id: PlatformCommand) => {
    const k = ownKeys(id, PLATFORM_KEYS[id]);
    return k ? formatKeys(k, mac) : "";
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.action ? 9000 : 3200);
    return () => clearTimeout(t);
  }, [toast]);
  const say = (text: string, action?: { label: string; run: () => void }) => setToast((t) => ({ text, action, n: (t?.n ?? 0) + 1 }));

  // Files the OS hands over when plumari is installed as an app (manifest file_handlers).
  const openRef = useRef(onOpen);
  useEffect(() => {
    openRef.current = async (f) => {
      const before = store.get().active;
      await onOpen(f);
      if (before.updated === 0) store.dropDraft(before.id);
    };
  });
  /** Read a file and hand it to the app. A damaged file is named instead of failing silently. */
  const open = async (name: string, mime: string, blob: Blob, path?: string) => {
    try {
      await openRef.current({ name, text: !raw && isText(mime, name) ? await fileText(blob) : "", mime, blob, path });
      return true;
    } catch {
      say(p.cantOpen(name));
      return false;
    }
  };
  /** A running flow may go on by itself only after content really arrived at this step, and all of it. */
  const received = (n: number, all: boolean) => {
    const r = getRun();
    if (n && r && getFlow(r.flow)?.steps[r.i]?.tool === toolId) setRun({ ...r, got: all });
  };
  const readFiles = async (files: FileList | File[]) => {
    const skipped: string[] = [];
    let ok = 0;
    for (const f of Array.from(files)) {
      const mime = f.type || guessMime(f.name);
      const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
      if (!raw && !accepts(accept.filter((a) => !a.startsWith(".")), mime) && !accept.includes(ext)) {
        skipped.push(f.name);
        continue;
      }
      if (await open(f.name, mime, f, dropPaths.get(f) ?? (f.webkitRelativePath || undefined))) ok++;
    }
    received(ok, skipped.length === 0 && ok === files.length);
    if (skipped.length) say(p.cantOpen(skipped.slice(0, 3).join(", ") + (skipped.length > 3 ? ` +${skipped.length - 3}` : "")));
  };

  // Content handed over from another page (Smart Paste, next step, a running flow).
  // A running flow also brings the settings remembered for this step, once, when the step begins.
  const applyQuiet = (patch: Record<string, unknown>) =>
    docs.store.setQuiet((st) => (st && typeof st === "object" ? ({ ...st, ...Object.fromEntries(Object.entries(patch).filter(([k]) => k in (st as object))) } as S) : st));
  useEffect(() => {
    if (!docs.ready) return;
    const list = takeHandoff(app);
    const setup = takeSetup(app);
    let r = getRun();
    const f = r && getFlow(r.flow);
    if (r && f?.steps[r.i]?.tool !== toolId) {
      // Back or forward within the flow follows along; any other app ends it.
      const i = f ? f.steps.findIndex((x) => x.tool === toolId) : -1;
      r = i >= 0 && !list.length ? { flow: r.flow, i } : null;
      setRun(r);
    }
    const st = r?.fresh ? f!.steps[r.i] : null;
    let blank = "";
    if (r?.fresh) {
      setRun({ ...r, fresh: false });
      // Each run gets its own document, so nothing from earlier work ends up in the result.
      if (docs.active.updated > 0) docs.store.newDoc();
      blank = docs.store.get().active.id;
    }
    const fs = st ? { ...(st.settings ?? {}), ...(st.mode ? { mode: st.mode } : {}) } : null;
    if (!list.length) {
      // After the page has put the app into its own mode.
      if (fs) queueMicrotask(() => applyQuiet(fs));
      else if (!r) clearTrail();
      if (!fs && setup) {
        // A chosen task starts on a clean page, earlier work stays in its own tab.
        if (docs.active.updated > 0) docs.store.newDoc();
        queueMicrotask(() => {
          const old = docs.store.get().active.state as Record<string, unknown>;
          const plain = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
          applyQuiet(Object.fromEntries(Object.entries(setup).map(([k, v]) => [k, plain(v) && plain(old[k]) ? { ...(old[k] as object), ...(v as object) } : v])));
        });
      }
      return;
    }
    (async () => {
      // Apps with settings that start work at once (images) should have them before the files.
      if (fs) applyQuiet(fs);
      // Every scan is a document of its own; other tasks may add files to what is already open.
      if (!st && (list[0].mode === "scan" || list[0].fresh) && docs.active.updated > 0) {
        docs.store.newDoc();
        if (list[0].fresh) blank = docs.store.get().active.id;
      }
      let ok = 0;
      for (const h of list) {
        if (h.blob) ok += (await open(h.name, h.mime || guessMime(h.name), h.blob)) ? 1 : 0;
        else {
          await openRef.current({ name: h.name, text: h.text, mime: h.mime });
          ok++;
        }
      }
      // Some apps open every file as a new document and leave the empty one behind.
      if (blank && docs.store.get().active.id !== blank) docs.store.close(blank);
      const mode = list[0].mode;
      applyQuiet({ ...(mode ? { mode } : {}), ...(fs ?? {}) });
      if (r) received(ok, ok === list.length);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, docs.ready]);
  // Paste anywhere outside a text field: content this app understands opens as a new document.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el?.isContentEditable) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => raw || accepts(accept, f.type || guessMime(f.name)));
      if (files.length) {
        e.preventDefault();
        readFiles(files);
        return setToast((t) => ({ text: p.pastedIn, n: (t?.n ?? 0) + 1 }));
      }
      const text = e.clipboardData?.getData("text/plain") ?? "";
      const m = detect({ text });
      if (!m || !m.type.actions.some((x) => appForTool(x.tool)?.app.id === app)) return;
      e.preventDefault();
      openRef.current({ name: "", text: m.text ?? text, mime: m.type.mime });
      setToast((t) => ({ text: p.pastedIn, n: (t?.n ?? 0) + 1 }));
    };
    window.addEventListener("paste", onPaste, true);
    return () => window.removeEventListener("paste", onPaste, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, p]);
  useEffect(() => {
    const lq = (window as unknown as { launchQueue?: { setConsumer: (f: (p: { files: FileSystemFileHandle[] }) => void) => void } }).launchQueue;
    lq?.setConsumer(async (params) => {
      for (const h of params.files) {
        const f = await h.getFile();
        const mime = f.type || guessMime(f.name);
        await open(f.name, mime, f);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw]);

  const closeDoc = (d: (typeof list)[number]) => {
    const name = title(d);
    store.close(d.id);
    if (d.updated > 0) say(p.closed(name), { label: p.reopen, run: store.reopen });
  };

  const doShare = async (settingsOnly = false) => {
    const get = settingsOnly ? shareSettings : share;
    if (!get) return;
    const url = shareUrl(app, get(), settingsOnly);
    if (!url) return say(p.shareTooLong);
    say((await copyText(url)) ? p.shared : p.copyFailed);
  };
  const doTray = async () => {
    const it = await toTray?.();
    if (!it) return;
    try {
      await addToTray({ ...it, from: app });
      say(p.sent);
    } catch {
      say(p.trayFailed);
    }
  };

  const saveVersion = (name = "") => {
    const v = store.saveVersion(name);
    say(p.versionSaved(v.name));
  };

  const all: Command[] = useMemo(
    () => [
      { id: "undo", label: p.undo, keys: PLATFORM_KEYS.undo, group: p.docs, run: store.undo, disabled: !docs.canUndo },
      { id: "redo", label: p.redo, keys: PLATFORM_KEYS.redo, group: p.docs, run: store.redo, disabled: !docs.canRedo },
      { id: "redo-y", label: p.redo, keys: "mod+y", group: p.docs, run: store.redo, disabled: !docs.canRedo },
      { id: "new", label: p.newDoc, keys: PLATFORM_KEYS.new, group: p.docs, run: () => store.newDoc() },
      { id: "reopen", label: p.reopenDoc, group: p.docs, run: store.reopen, disabled: !docs.canReopen },
      { id: "open", label: p.open, keys: PLATFORM_KEYS.open, group: p.docs, run: () => pick() },
      ...(exports[0] ? [{ id: "export", label: `${p.export}: ${exports[0].label}`, keys: PLATFORM_KEYS.export, group: p.docs, run: exports[0].run }] : []),
      ...exports.slice(1).map((e) => ({ id: `export-${e.id}`, label: `${p.export}: ${e.label}`, group: p.docs, run: e.run })),
      ...(LINKS && share ? [{ id: "share", label: p.share, keys: PLATFORM_KEYS.share, group: p.docs, run: () => doShare() }] : []),
      ...(LINKS && shareSettings ? [{ id: "share-settings", label: p.shareSettings, group: p.docs, run: () => doShare(true) }] : []),
      { id: "version", label: p.saveVersion, keys: PLATFORM_KEYS.version, group: p.docs, run: () => saveVersion(), inInputs: true },
      ...(toTray ? [{ id: "tray", label: p.send, keys: PLATFORM_KEYS.tray, group: p.docs, run: doTray }] : []),
      ...commands,
      { id: "focus", label: focus ? p.focusOff : p.focus, keys: PLATFORM_KEYS.focus, group: p.docs, run: () => setFocus(!focus) },
      { id: "keys", label: p.keys, keys: PLATFORM_KEYS.keys, group: p.docs, run: () => setKeysOpen(true) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p, docs.canUndo, docs.canRedo, docs.canReopen, exports, commands, focus, share, shareSettings, toTray, store],
  );
  useCommands(all, app);

  const router = useRouter();
  const steps = next ? nextSteps(next, { app }) : [];
  const [allSteps, setAllSteps] = useState(false);
  const here = (): FlowStep => {
    const st = active.state as { mode?: unknown };
    return { tool: toolId, app, mode: typeof st?.mode === "string" ? st.mode : undefined, settings: (shareSettings?.() as Record<string, unknown> | undefined) ?? undefined };
  };
  /** Pass the result on to another app; the way is remembered for "Save as flow". */
  const passOn = async (to: { tool: string; mode?: string }, run?: Run) => {
    const r = resolve({ tool: to.tool, mode: to.mode, label: { en: "", de: "" } }, lang);
    const target = r?.app ?? `tool:${to.tool}`;
    let list: Result[] = [];
    try {
      const one = results && TAKES_MANY.has(target) ? await results() : await toTray?.();
      list = Array.isArray(one) ? one : one ? [one] : [];
    } catch {}
    if (!r || !list.length) return say(p.noResult);
    if (run) setRun(run);
    extendTrail(here(), { tool: to.tool, app: r.app ?? to.tool, mode: to.mode });
    handOff(list.map((it) => ({ app: target, name: it.name, mime: it.mime, text: it.text ?? "", blob: it.blob, mode: to.mode })));
    router.push(r.href);
  };
  const goNext = (i: number) => passOn(steps[i]);

  // Flow state of this tab: a running flow, or the way taken so far.
  const fl = useFlowState();
  const runFlow = fl.run ? getFlow(fl.run.flow) : null;
  const runHere = !!(runFlow && fl.run && runFlow.steps[fl.run.i]?.tool === toolId);
  const runNext = runHere ? runFlow!.steps[fl.run!.i + 1] : undefined;
  const canSave = !fl.run && fl.trail.length >= 2 && fl.trail[fl.trail.length - 1].tool === toolId;
  const [naming, setNaming] = useState(false);
  const [flowName, setFlowName] = useState("");
  const continueRun = async () => {
    if (!runNext || !fl.run) return;
    await passOn(runNext, { flow: fl.run.flow, i: fl.run.i + 1, fresh: true });
  };
  // Steps without a decision pass their result on as soon as it is complete.
  const goesOn = !!(runNext && runFlow!.steps[fl.run!.i].auto && fl.run!.got && next && !hold);
  const contRef = useRef(continueRun);
  useEffect(() => {
    contRef.current = continueRun;
  });
  useEffect(() => {
    if (!goesOn) return;
    const t = setTimeout(() => contRef.current(), 700);
    return () => clearTimeout(t);
  }, [goesOn]);
  const endRun = () => {
    setRun(null);
    clearTrail();
  };
  const doSaveFlow = () => {
    const stepsNow = updateLastStep(here().settings, here().mode);
    const f = saveFlow(flowName, stepsNow);
    setNaming(false);
    setFlowName("");
    clearTrail();
    say(p.flowSaved(f.name));
  };

  const takeTrayItem = async (it: TrayItem) => onOpen(isText(it.mime, it.name) ? { name: it.name, text: await trayItemText(it), mime: it.mime } : { name: it.name, text: "", mime: it.mime, blob: it.blob });
  const usable = tray.filter((t) => raw || accepts(accept, t.mime));
  const title = (d: (typeof list)[number]) => docTitle(d, autoTitle, p.untitled);
  const tabs = (
    <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto p-0.5 [scrollbar-width:none] max-sm:basis-full">
      <ul aria-label={p.docs} className="flex items-center gap-1">
      {list.map((d) => (
        <DocTab key={d.id} title={title(d)} active={d.id === active.id} onSelect={() => store.select(d.id)} onClose={() => closeDoc(d)} onRename={(t) => store.rename(d.id, t)} p={p} />
      ))}
      </ul>
      <Button variant="ghost" size="iconSm" aria-label={p.newDoc} title={hint(p.newDoc, kbd("new"))} onClick={() => store.newDoc()}>
        <Plus size={18} />
      </Button>
    </div>
  );

  return (
    <div
      className="app-frame relative flex flex-col gap-3"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragging(false);
        // Folders: walk them and hand over every file inside.
        const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
        if (entries.some((x) => x.isDirectory)) filesFromEntries(entries).then(readFiles);
        else readFiles(e.dataTransfer.files);
      }}
    >
      {/* Document bar */}
      <div className="doc-bar flex min-h-12 flex-wrap items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-1">
        {tabsIn === undefined ? tabs : <div className="flex min-w-0 flex-1 items-center">{tabsIn && createPortal(tabs, tabsIn)}{bar}</div>}
        <div className="flex flex-wrap items-center gap-0.5">
          <IconBtn label={p.undo} keys={kbd("undo")} onClick={store.undo} disabled={!docs.canUndo}><Undo2 size={18} /></IconBtn>
          <IconBtn label={p.redo} keys={kbd("redo")} onClick={store.redo} disabled={!docs.canRedo}><Redo2 size={18} /></IconBtn>
          <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
          <IconBtn label={p.open} keys={kbd("open")} onClick={() => pick()}><FolderOpen size={18} /></IconBtn>
          {exports.length > 0 && (
            <ExportMenu exports={exports}>
              <Button variant="ghost" size="iconSm" aria-label={p.export} title={hint(p.export, kbd("export"))}><Download size={18} /></Button>
            </ExportMenu>
          )}
          {tray.length > 0 && (
            <TrayPopover items={tray} usable={usable} p={p} onUse={takeTrayItem} />
          )}
          {focus && <IconBtn label={p.focusOff} keys={kbd("focus")} onClick={() => setFocus(false)} pressed><Minimize2 size={18} /></IconBtn>}
          <MoreMenu
            p={p}
            dot={!!active.versions?.length}
            groups={[
              [
                { id: "versions", label: p.versions, icon: <History size={17} />, keys: kbd("version"), panel: (
                  <VersionsPanel versions={active.versions ?? []} p={p} onSave={saveVersion}
                    onRestore={(v) => { store.restoreVersion(v.id); say(p.restored(v.name)); }}
                    onOpen={(v) => store.versionAsDoc(v.id)} onDelete={(v) => store.deleteVersion(v.id)} />
                ) },
                toTray && { id: "send", label: p.send, icon: <Send size={16} />, keys: kbd("tray"), run: doTray },
                LINKS && share && { id: "share", label: shareSettings ? p.shareDoc : p.share, icon: <Link2 size={17} />, keys: kbd("share"), run: () => doShare() },
                LINKS && shareSettings && { id: "share-settings", label: p.shareSettings, icon: <Link2 size={17} />, run: () => doShare(true) },
              ],
              [
                { id: "settings", label: p.settings, icon: <Settings2 size={17} />, panel: (
                  <>
                    <Field label={p.docName} htmlFor={`${fileId}-name`}>
                      <Input id={`${fileId}-name`} value={active.title ?? ""} placeholder={title(active)} onChange={(e) => store.rename(active.id, e.target.value, true)} className="h-10" />
                    </Field>
                    <Checkbox label={p.autosave} checked={docs.autosave} onChange={(e) => store.setAutosave(e.target.checked)} />
                    <p className="text-[13px] leading-snug text-muted">{docs.autosave ? p.autosaveOn : p.autosaveOff}</p>
                    {shareSettings && <AppDefaults app={app} current={shareSettings} />}
                    {settings}
                  </>
                ) },
                !focus && { id: "focus", label: p.focus, icon: <Maximize2 size={16} />, keys: kbd("focus"), run: () => setFocus(true), wide: true },
                { id: "keys", label: p.keys, icon: <Keyboard size={17} />, keys: kbd("keys"), run: () => setKeysOpen(true), wide: true },
              ],
            ]}
          />
        </div>
      </div>

      {docs.fromShare && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-cat/30 bg-cat-tint px-4 py-2.5 text-sm">
          <Link2 size={16} aria-hidden className="text-cat" />
          <span className="flex-1">{docs.fromShare === "settings" ? p.sharedSettings : p.sharedIn}</span>
          <Button size="sm" variant="ghost" onClick={store.dismissShare}><X size={16} aria-hidden />OK</Button>
        </div>
      )}

      {docs.saveFailed && (
        <p role="alert" className="rounded-md border border-err/30 bg-err-soft px-4 py-2.5 text-sm font-medium text-err">{p.saveFailed}</p>
      )}

      <div className="min-w-0">{children}</div>

      {/* Stays in view, so it is always clear where you are in the flow and how it goes on. */}
      {runHere && runFlow && fl.run && (
        <div role="region" aria-label={p.flowStepLabel} className="flow-bar sticky bottom-3 z-30 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-primary/40 bg-surface px-4 py-3 text-sm shadow-lg">
          <Workflow size={18} aria-hidden className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1 basis-[200px]">
            <p className="font-semibold">{p.flowRunning(runFlow.name, fl.run.i + 1, runFlow.steps.length)}</p>
            <p role="status" className="text-muted">{runFlow.steps[fl.run.i].task?.[lang] ?? (runNext ? p.flowSettings : p.flowLast)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {runNext && !goesOn && (
              <Button size="sm" variant="primary" onClick={continueRun} className="h-auto min-h-9 py-1.5 text-left whitespace-normal">
                {p.flowContinue(resolve({ tool: runNext.tool, mode: runNext.mode, label: { en: "", de: "" } }, lang)?.appName ?? runNext.app)}
              </Button>
            )}
            {!runNext && exports.length > 0 && (
              <ExportMenu exports={exports}>
                <Button size="sm" variant="primary"><Download size={16} aria-hidden />{p.flowSaveResult}</Button>
              </ExportMenu>
            )}
            <Button size="sm" variant="ghost" onClick={endRun} aria-label={p.flowEnd} title={p.flowEnd}><X size={16} aria-hidden /><span className="max-sm:hidden">{p.flowEnd}</span></Button>
          </div>
        </div>
      )}

      {!runHere && (steps.length > 0 || canSave) && (
        <nav aria-label={p.nextStep} className="next-bar flex flex-wrap items-center gap-2 rounded-md border border-dashed border-line-strong px-3 py-2">
          <span className="mr-1 text-sm font-semibold">{p.nextStep}</span>
          {(allSteps || steps.length === 4 ? steps : steps.slice(0, 3)).map((x, i) => {
              const r = resolve(x, lang);
              return (
                <Button key={i} size="sm" variant="secondary" onClick={() => goNext(i)} className="h-auto min-h-9 max-w-full shrink flex-wrap gap-x-1.5 py-1.5 text-left whitespace-normal">
                  {x.label[lang]}
                  {r && <span className="font-normal text-muted">{r.appName}</span>}
                </Button>
              );
            })}
          {!allSteps && steps.length > 4 && <Button size="sm" variant="ghost" onClick={() => setAllSteps(true)}>{p.moreSteps(steps.length - 3)}</Button>}
          {canSave &&
            (naming ? (
              <form
                className="ml-auto flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  doSaveFlow();
                }}
              >
                <input autoFocus value={flowName} onChange={(e) => setFlowName(e.target.value)} placeholder={flowTitle(fl.trail)} aria-label={p.flowName}
                  className="h-9 w-56 rounded-sm border border-line bg-bg px-2.5 text-sm outline-none focus-visible:border-cat" />
                <Button size="sm" type="submit" variant="ink">{p.save}</Button>
              </form>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setNaming(true)} className="ml-auto gap-1.5" title={p.flowSaveHint}>
                <Workflow size={16} aria-hidden />
                {p.flowSave(fl.trail.length)}
              </Button>
            ))}
        </nav>
      )}

      <input id={fileId} type="file" multiple hidden accept={raw ? undefined : accept.join(",")} onChange={(e) => e.target.files && (readFiles(e.target.files), (e.target.value = ""))} />

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-cat bg-cat-tint/90 text-base font-semibold text-cat">
          <ArrowDownToLine size={20} className="mr-2" aria-hidden />
          {p.dropToOpen}
        </div>
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
        {toast && (
          <span key={toast.n} className="pop-in rounded-md bg-ink px-4 py-2.5 text-sm font-medium text-bg shadow-lg">
            {toast.text}
            {toast.action && (
              <button type="button" className="pointer-events-auto -my-1 ml-4 min-h-8 rounded-[6px] px-2 font-semibold underline underline-offset-4 hover:no-underline focus-visible:outline-bg" onClick={() => (toast.action!.run(), setToast(null))}>{toast.action.label}</button>
            )}
          </span>
        )}
      </div>

      <Dialog.Root open={keysOpen} onOpenChange={setKeysOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="overlay-fade fixed inset-0 z-50 bg-[#0b0918]/45 backdrop-blur-[2px]" />
          <Dialog.Content className="dialog-pop fixed top-[12vh] left-1/2 z-50 max-h-[76vh] w-[min(480px,calc(100vw-32px))] -translate-x-1/2 overflow-auto rounded-lg border border-line bg-surface p-6 shadow-lg">
            <Dialog.Title className="mb-1 text-lg font-bold">{p.keys}</Dialog.Title>
            <Dialog.Description className="mb-4 text-sm text-muted">{p.palette}: {formatKeys("mod+k", mac)}. {p.keysHint}</Dialog.Description>
            <dl className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 text-[15px]">
              {all
                .filter((c) => c.keys && c.id !== "redo-y")
                .map((c) => (
                  <div key={c.id} className="contents">
                    <dt>{c.label}</dt>
                    <dd className="justify-self-end"><KeyRecorder id={keyId(c.id, app)} label={c.label} fallback={c.keys!} /></dd>
                  </div>
                ))}
            </dl>
            <Checkbox className="mt-4" label={p.singleKeys} checked={singleKeys} onChange={(e) => setSingleKeys(e.target.checked)} />
            <Dialog.Close asChild>
              <Button className="mt-4 w-full">OK</Button>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function ExportMenu({ exports, children }: { exports: ExportFormat[]; children: ReactNode }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="menu-pop z-50 min-w-[200px] rounded-md border border-line bg-surface p-1 shadow-lg">
          {exports.map((e) => (
            <DropdownMenu.Item key={e.id} onSelect={e.run} className="flex h-9 cursor-pointer items-center rounded-sm px-3 text-sm outline-none data-[highlighted]:bg-surface-2">
              {e.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function VersionsPanel<S>({ versions, p, onSave, onRestore, onOpen, onDelete }: {
  versions: Version<S>[];
  p: PStrings;
  onSave: (name: string) => void;
  onRestore: (v: Version<S>) => void;
  onOpen: (v: Version<S>) => void;
  onDelete: (v: Version<S>) => void;
}) {
  const [name, setName] = useState("");
  const { lang } = useLang();
  const when = (t: number) => new Date(t).toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(name);
          setName("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={p.versionName} aria-label={p.versionName}
          className="h-9 min-w-0 flex-1 rounded-sm border border-line bg-bg px-2.5 text-sm outline-none focus-visible:border-cat" />
        <Button size="sm" type="submit">{p.saveVersion}</Button>
      </form>
      {versions.length === 0 ? (
        <p className="text-[13px] leading-snug text-muted">{p.noVersions}</p>
      ) : (
        <ul className="-mx-1 flex max-h-[300px] flex-col overflow-auto">
          {versions.map((v) => (
            <li key={v.id} className="group flex items-center gap-1 rounded-sm px-1 py-1 hover:bg-surface-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{v.name}</p>
                <p className="text-[12px] text-muted">{when(v.at)}</p>
              </div>
              <IconBtn label={p.restore} onClick={() => onRestore(v)}><RotateCcw size={16} /></IconBtn>
              <IconBtn label={p.openAsDoc} onClick={() => onOpen(v)}><CopyPlus size={16} /></IconBtn>
              <IconBtn label={p.deleteVersion} onClick={() => onDelete(v)}><Trash2 size={16} /></IconBtn>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type MoreItem = { id: string; label: string; icon: ReactNode; keys?: string; /** left out on phones */ wide?: boolean } & ({ run: () => void; panel?: undefined } | { panel: ReactNode; run?: undefined });

/** Everything that is not needed all the time, by name instead of as one more unlabelled icon. */
function MoreMenu({ groups, p, dot }: { groups: (MoreItem | false | null | undefined)[][]; p: PStrings; dot: boolean }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<string | null>(null);
  const items = groups.map((g) => g.filter((x): x is MoreItem => !!x));
  const shown = at ? items.flat().find((x) => x.id === at) : undefined;
  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setAt(null); }}>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="iconSm" aria-label={p.more} title={p.more} className="relative">
          <Ellipsis size={18} />
          {dot && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-cat" />}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} aria-label={shown?.label ?? p.more} className={cn("menu-pop z-50 max-w-[calc(100vw-24px)] rounded-md border border-line bg-surface shadow-lg", shown ? "w-[340px] p-4" : "w-[290px] p-1")}>
          {shown?.panel ? (
            <div className="flex flex-col gap-3">
              <button type="button" autoFocus onClick={() => setAt(null)} aria-label={`${p.back}: ${shown.label}`} className="-mt-1 -ml-2 flex h-9 items-center gap-1.5 self-start rounded-sm pr-3 pl-1.5 text-sm font-semibold hover:bg-surface-2">
                <ChevronLeft size={17} aria-hidden />
                {shown.label}
              </button>
              {shown.panel}
            </div>
          ) : (
            items.map((g, i) => (
              <ul key={i} className={cn(i > 0 && "mt-1 border-t border-line pt-1")}>
                {g.map((x) => (
                  <li key={x.id} className={cn(x.wide && "max-sm:hidden")}>
                    <button
                      type="button"
                      onClick={() => {
                        if (x.panel) return setAt(x.id);
                        setOpen(false);
                        x.run?.();
                      }}
                      className="flex h-10 w-full items-center gap-3 rounded-sm px-3 text-left text-sm hover:bg-surface-2 focus-visible:bg-surface-2"
                    >
                      <span aria-hidden className="flex w-[18px] justify-center text-muted">{x.icon}</span>
                      <span className="flex-1 truncate">{x.label}</span>
                      {x.panel ? <ChevronRight size={15} aria-hidden className="text-subtle" /> : x.keys && <kbd aria-hidden className="font-mono text-[11px] text-muted max-sm:hidden">{x.keys}</kbd>}
                    </button>
                  </li>
                ))}
              </ul>
            ))
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const hint = (label: string, keys?: string) => (keys ? `${label} (${keys})` : label);

function IconBtn({ label, keys, children, pressed, className, ...rest }: { label: string; keys?: string; pressed?: boolean } & React.ComponentProps<"button">) {
  return (
    <Button variant="ghost" size="iconSm" aria-label={label} aria-pressed={pressed} title={hint(label, keys)} className={cn(pressed && "bg-cat-tint text-cat", className)} {...rest}>
      {children}
    </Button>
  );
}

function DocTab({ title, active, onSelect, onClose, onRename, p }: { title: string; active: boolean; onSelect: () => void; onClose: () => void; onRename: (t: string) => void; p: PStrings }) {
  const [editing, setEditing] = useState(false);
  return (
    <li className={cn("group flex h-9 max-w-[220px] shrink-0 items-center rounded-sm transition-colors", active ? "bg-cat-tint text-ink shadow-[inset_0_-2px_0_var(--cat)]" : "text-muted hover:bg-surface-2 hover:text-ink")}>
      {editing ? (
        <input
          autoFocus
          defaultValue={title}
          onFocus={(e) => e.currentTarget.select()}
          aria-label={p.rename}
          className="h-8 w-36 rounded-[6px] border border-line bg-surface px-2 text-sm text-ink outline-none"
          onBlur={(e) => {
            // An automatic title stays automatic unless it was really changed.
            if (e.target.value.trim() !== title) onRename(e.target.value);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.currentTarget.value = title;
              e.currentTarget.blur();
            }
          }}
        />
      ) : (
        <button aria-current={active || undefined} onClick={onSelect} onDoubleClick={() => setEditing(true)} onKeyDown={(e) => e.key === "F2" && setEditing(true)} title={`${title} · ${p.renameHint}`} className="h-full truncate pr-1 pl-3 text-sm font-medium">
          {title}
        </button>
      )}
      <button aria-label={p.closeDoc(title)} onClick={onClose} className={cn("mr-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-[6px] text-muted hover:bg-surface hover:text-ink", !active && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100")}>
        <X size={14} />
      </button>
    </li>
  );
}

function TrayPopover({ items, usable, p, onUse }: { items: TrayItem[]; usable: TrayItem[]; p: PStrings; onUse: (t: TrayItem) => void }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="iconSm" aria-label={`${p.tray} (${items.length})`} title={p.tray} className="relative">
          <Inbox size={18} />
          {items.length > 0 && <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-cat-solid dark:bg-cat px-1 text-[10px] font-bold text-on-cat">{items.length}</span>}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="menu-pop z-50 w-[340px] rounded-md border border-line bg-surface p-2 shadow-lg">
          <div className="flex items-center justify-between px-2 py-1.5">
            <span className="font-semibold">{p.tray}</span>
            {items.length > 0 && <Button size="sm" variant="ghost" onClick={clearTray}><Trash2 size={15} aria-hidden />{p.trayClear}</Button>}
          </div>
          {items.length === 0 ? (
            <p className="px-2 pb-2 text-[13px] leading-snug text-muted">{p.trayEmpty}</p>
          ) : (
            <ul className="flex max-h-[320px] flex-col gap-1 overflow-auto">
              {items.map((it) => (
                <li key={it.id} className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{it.name}</span>
                    <span className="block truncate text-[12px] text-muted">{it.from} · {it.mime}</span>
                  </span>
                  {usable.includes(it) && <Button size="sm" onClick={() => onUse(it)}>{p.trayUse}</Button>}
                  <Button size="iconSm" variant="ghost" aria-label={p.trayRemove} onClick={() => removeFromTray(it.id)}><X size={15} /></Button>
                </li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function guessMime(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const m: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", avif: "image/avif", gif: "image/gif", json: "application/json", csv: "text/csv", tsv: "text/tab-separated-values", txt: "text/plain", bib: "text/plain", ris: "text/plain", tex: "text/plain", css: "text/css", md: "text/markdown", yaml: "application/yaml", yml: "application/yaml", xml: "application/xml", svg: "image/svg+xml", toml: "application/toml", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", zip: "application/zip", tar: "application/x-tar", gz: "application/gzip", tgz: "application/gzip", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg", opus: "audio/ogg", flac: "audio/flac", heic: "image/heic", heif: "image/heif", tif: "image/tiff", tiff: "image/tiff", bmp: "image/bmp", avi: "video/x-msvideo", wmv: "video/x-ms-wmv", flv: "video/x-flv", mpg: "video/mpeg", mpeg: "video/mpeg", "3gp": "video/3gpp", wma: "audio/x-ms-wma", aif: "audio/aiff", aiff: "audio/aiff", aac: "audio/aac", html: "text/html", htm: "text/html", rtf: "application/rtf", epub: "application/epub+zip", odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", srt: "application/x-subrip", vtt: "text/vtt" };
  return m[ext] ?? "application/octet-stream";
}

const dropPaths = new WeakMap<File, string>();
/** Recursively collect the files of dropped folders (hidden files skipped). */
async function filesFromEntries(entries: FileSystemEntry[]): Promise<File[]> {
  const out: File[] = [];
  const walk = async (en: FileSystemEntry): Promise<void> => {
    if (en.name.startsWith(".")) return;
    if (en.isFile) {
      const f = await new Promise<File>((res, rej) => (en as FileSystemFileEntry).file(res, rej));
      dropPaths.set(f, en.fullPath.replace(/^\//, ""));
      out.push(f);
    }
    if (en.isDirectory) {
      const reader = (en as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const b of batch) await walk(b);
      }
    }
  };
  for (const en of entries) await walk(en);
  return out;
}
