"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowDownToLine, ClipboardPaste, FileUp, ShieldCheck, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Emblem } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";
import { CATCH_EVENT, detect, resolve, type Match } from "@/platform/content";
import { handOff, type Handoff } from "@/platform/handoff";
import { flowsFor, startFlow, useFlows } from "@/platform/flows";
import { FlowCommands } from "@/platform/flows-section";
import { toolHref } from "@/lib/catalog";
import { Workflow } from "lucide-react";

/**
 * Smart Paste and drop, on every page: paste something outside a text field or drop a file,
 * and plumari says what it is and offers the next steps. Detection runs on this device only.
 * On the start page the suggestion appears under the search (#paste-slot), elsewhere it floats.
 */
const T = {
  en: {
    found: (k: string) => `That looks like ${k}.`,
    files: (n: number, k: string) => `These are ${n} ${k}.`,
    tryIt: "Try it with",
    zone: "Paste or drop anything here",
    zoneSub: "Text, a table, a link, a date, a PDF, images. plumari recognises it on your device and opens the right app.",
    pasteBtn: "Paste",
    pick: "Choose files",
    keys: (mac: boolean) => (mac ? "or press ⌘V anywhere on the page" : "or press Ctrl+V anywhere on the page"),
    clipEmpty: "The clipboard holds no text. Press Ctrl+V or ⌘V instead, or drop a file.",
    samples: { json: "JSON", table: "a table", url: "a link", unit: "350 °F" },
    local: "Recognised on your device",
    drop: "Drop it, plumari will recognise it",
    unknown: "plumari does not know this kind of content yet.",
    close: "Dismiss",
    flow: (n: string) => `Flow: ${n}`,
  },
  de: {
    found: (k: string) => `Das sieht aus wie ${k}.`,
    files: (n: number, k: string) => `Das sind ${n} ${k}.`,
    tryIt: "Ausprobieren mit",
    zone: "Hier etwas einfügen oder Datei hineinziehen",
    zoneSub: "Text, eine Tabelle, ein Link, ein Datum, ein PDF, Bilder. plumari erkennt es auf deinem Gerät und öffnet die passende App.",
    pasteBtn: "Einfügen",
    pick: "Dateien auswählen",
    keys: (mac: boolean) => (mac ? "oder irgendwo auf der Seite ⌘V drücken" : "oder irgendwo auf der Seite Strg+V drücken"),
    clipEmpty: "In der Zwischenablage ist kein Text. Drück stattdessen ⌘V oder Strg+V, oder leg eine Datei ab.",
    samples: { json: "JSON", table: "einer Tabelle", url: "einem Link", unit: "350 °F" },
    local: "Auf deinem Gerät erkannt",
    drop: "Loslassen, plumari erkennt die Datei",
    unknown: "Diese Art von Inhalt kennt plumari noch nicht.",
    close: "Schließen",
    flow: (n: string) => `Ablauf: ${n}`,
  },
};

const SAMPLES = {
  json: '{\n  "projekt": "plumari",\n  "apps": [\n    { "name": "json", "modi": 6 },\n    { "name": "tabellen", "modi": 4 }\n  ]\n}',
  table: "Monat;Umsatz;Kosten\nJanuar;12.400;8.100\nFebruar;13.950;8.420\nMärz;15.200;9.010",
  url: "https://plumari.io",
  unit: "350 °F",
};

type Caught = { match: Match | null; content: Handoff[] };
const CATCH = CATCH_EVENT;

const noop = () => () => {};

/** Files chosen with the button go the same way as dropped ones. */
const CATCH_FILES = "plumari:catch-files";
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * Start page drop zone under the search: says plainly that you can paste or drop here,
 * with buttons for people who would rather click. It hides while a suggestion is showing.
 */
export function SmartPaste() {
  const { lang } = useLang();
  const s = T[lang];
  const mac = useSyncExternalStore(noop, isMac, () => true);
  const [note, setNote] = useState("");
  const paste = async () => {
    setNote("");
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) window.dispatchEvent(new CustomEvent(CATCH, { detail: text }));
      else setNote(s.clipEmpty);
    } catch {
      setNote(s.clipEmpty);
    }
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.onchange = () => i.files?.length && window.dispatchEvent(new CustomEvent(CATCH_FILES, { detail: [...i.files] }));
    i.click();
  };
  return (
    <div id="paste-slot" className="mt-3">
      <div className="paste-zone flex flex-col gap-3 rounded-md border-2 border-dashed border-line-strong bg-surface/70 p-4 transition-colors [#paste-slot:has([data-caught])_&]:hidden [[data-dragging]_&]:border-primary [[data-dragging]_&]:bg-primary/8">
        <div className="flex items-start gap-3">
          <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
            <ArrowDownToLine size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-[16px] font-semibold">{s.zone}</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-muted max-sm:hidden">{s.zoneSub}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={paste}>
            <ClipboardPaste size={16} aria-hidden />
            {s.pasteBtn}
          </Button>
          <Button size="sm" variant="secondary" onClick={pick}>
            <FileUp size={16} aria-hidden />
            {s.pick}
          </Button>
          <span className="text-[13px] text-muted max-sm:hidden">{s.keys(mac)}</span>
        </div>
        {note && <p role="status" className="text-[13px] text-muted">{note}</p>}
        <p className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3 text-[13px] text-muted">
          {s.tryIt}
          {(Object.keys(SAMPLES) as (keyof typeof SAMPLES)[]).map((k) => (
            <button key={k} type="button" onClick={() => window.dispatchEvent(new CustomEvent(CATCH, { detail: SAMPLES[k] }))} className="rounded-[6px] border border-line bg-surface px-2 py-0.5 font-medium text-ink hover:border-line-strong">
              {s.samples[k]}
            </button>
          ))}
        </p>
      </div>
    </div>
  );
}

const typing = (el: EventTarget | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement)?.isContentEditable;

export function ContentCatcher() {
  const { lang } = useLang();
  const s = T[lang];
  const router = useRouter();
  const path = usePathname();
  const [c, setC] = useState<Caught | null>(null);
  const [dragging, setDragging] = useState(false);
  const flows = useFlows();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setC(null);
  }

  useEffect(() => {
    const fromText = (text: string) => {
      const m = detect({ text });
      if (!m) return false;
      setC({ match: m, content: [{ app: "", name: "", mime: m.type.mime, text: m.text ?? text }] });
      return true;
    };
    const fromFiles = (files: File[]) => {
      if (!files.length) return false;
      const m = detect({ file: { name: files[0].name, type: files[0].type } });
      const same = m ? files.filter((f) => detect({ file: { name: f.name, type: f.type } })?.type.id === m.type.id) : [];
      setC({ match: m, content: same.map((f) => ({ app: "", name: f.name, mime: f.type, text: "", blob: f })) });
      return true;
    };
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || typing(e.target)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length ? fromFiles(files) : fromText(e.clipboardData?.getData("text/plain") ?? "")) e.preventDefault();
    };
    let depth = 0;
    const isFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const onEnter = (e: DragEvent) => {
      if (!isFiles(e)) return;
      depth++;
      setDragging(!(e.target as HTMLElement)?.closest?.(".app-frame"));
    };
    const onOver = (e: DragEvent) => {
      if (!isFiles(e)) return;
      e.preventDefault(); // otherwise the browser would open the file and leave plumari
      setDragging(!(e.target as HTMLElement)?.closest?.(".app-frame"));
    };
    const onLeave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      if (!isFiles(e)) return;
      e.preventDefault();
      if ((e.target as HTMLElement)?.closest?.(".app-frame")) return;
      fromFiles([...(e.dataTransfer?.files ?? [])]);
    };
    const onCatch = (e: Event) => fromText((e as CustomEvent<string>).detail);
    const onFiles = (e: Event) => fromFiles((e as CustomEvent<File[]>).detail);
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener(CATCH, onCatch);
    window.addEventListener(CATCH_FILES, onFiles);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener(CATCH, onCatch);
      window.removeEventListener(CATCH_FILES, onFiles);
    };
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-dragging", dragging);
  }, [dragging]);

  useEffect(() => {
    if (!c) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setC(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [c]);

  if (!mounted) return <FlowCommands />;
  // Earlier pages can stay mounted but hidden, so only a visible slot counts.
  const slot = [...document.querySelectorAll<HTMLElement>("#paste-slot")].find((el) => el.offsetParent !== null) ?? null;
  const m = c?.match;
  const go = (i: number) => {
    if (!c || !m) return;
    const r = resolve(m.type.actions[i], lang);
    if (!r) return;
    const target = r.app ?? `tool:${m.type.actions[i].tool}`;
    handOff(c.content.map((h) => ({ ...h, app: target, mode: m.type.actions[i].mode })));
    setC(null);
    router.push(r.href);
  };

  const card = c && (
    <div
      data-caught
      role="status"
      data-cat={m?.type.cat ?? "everyday"}
      className={cn(
        "pop-in flex flex-col gap-3 rounded-md border border-cat/30 bg-cat-tint p-3",
        slot ? "mt-0" : "fixed inset-x-3 bottom-4 z-50 mx-auto max-w-[640px] bg-surface shadow-lg sm:bottom-6",
      )}
    >
      <div className="flex items-start gap-3">
        <Emblem cat={m?.type.cat ?? "everyday"} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">
            {m ? (c.content.length > 1 ? s.files(c.content.length, (m.type.many ?? m.type.name)[lang]) : s.found(m.type.name[lang])) : s.unknown}
          </p>
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <ShieldCheck size={14} className="text-ok" aria-hidden />
            {s.local}
            {c.content.length === 1 && c.content[0].blob ? <span className="truncate">{c.content[0].name}</span> : null}
          </p>
        </div>
        <Button size="iconSm" variant="ghost" aria-label={s.close} onClick={() => setC(null)}><X size={16} /></Button>
      </div>
      {m && (
        <div className="flex flex-wrap gap-2">
          {m.type.actions.slice(0, slot ? 4 : 3).map((x, i) => (
            <Button key={i} size="sm" variant={i === 0 ? "cat" : "secondary"} autoFocus={i === 0} onClick={() => go(i)} className="h-auto min-h-9 max-w-full shrink py-1.5 text-left whitespace-normal">
              {x.label[lang]}
            </Button>
          ))}
          {flowsFor(m.type.id, flows).slice(0, 2).map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant="ink"
              onClick={() => {
                const tool = startFlow(f, c.content);
                setC(null);
                if (tool) router.push(toolHref(lang, tool));
              }}
            >
              <Workflow size={15} aria-hidden />
              {s.flow(f.name)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <>
      <FlowCommands />
      {card && (slot ? createPortal(card, slot) : card)}
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-[60] flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary/8 backdrop-blur-[1px]">
          <span className="flex items-center gap-2 rounded-md bg-surface px-4 py-3 text-base font-semibold shadow-lg">
            <ArrowDownToLine size={20} aria-hidden className="text-primary" />
            {s.drop}
          </span>
        </div>
      )}
    </>
  );
}
