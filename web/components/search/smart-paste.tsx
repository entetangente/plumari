"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowDownToLine, ClipboardPaste, FileUp, ShieldCheck, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Emblem } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";
import { CATCH_EVENT, detect, detectFiles, detectPaste, resolve, type Match } from "@/platform/content";
import { lookInside } from "@/platform/inspect";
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
    looking: "plumari is taking a look inside.",
    tryIt: "Try it with",
    zone: "Paste or drop anything here",
    zoneTouch: "Paste something or choose a file",
    zoneSub: "Text, a table, a link, a date, a PDF, images. plumari recognises it on your device and opens the right app.",
    pasteBtn: "Paste",
    pick: "Choose files",
    keys: (mac: boolean) => (mac ? "or press ⌘V anywhere on the page" : "or press Ctrl+V anywhere on the page"),
    clipEmpty: "Nothing arrived from the clipboard. Press Ctrl+V or ⌘V instead, or choose a file.",
    clipEmptyTouch: "Nothing arrived from the clipboard. Hold the search field above and tap Paste, or choose a file.",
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
    looking: "plumari sieht kurz hinein.",
    tryIt: "Ausprobieren mit",
    zone: "Hier etwas einfügen oder Datei hineinziehen",
    zoneTouch: "Etwas einfügen oder Datei auswählen",
    zoneSub: "Text, eine Tabelle, ein Link, ein Datum, ein PDF, Bilder. plumari erkennt es auf deinem Gerät und öffnet die passende App.",
    pasteBtn: "Einfügen",
    pick: "Dateien auswählen",
    keys: (mac: boolean) => (mac ? "oder irgendwo auf der Seite ⌘V drücken" : "oder irgendwo auf der Seite Strg+V drücken"),
    clipEmpty: "Aus der Zwischenablage kam nichts an. Drück stattdessen Strg+V oder ⌘V, oder wähle eine Datei.",
    clipEmptyTouch: "Aus der Zwischenablage kam nichts an. Halte das Suchfeld oben gedrückt und tippe auf „Einsetzen“ oder „Einfügen“, oder wähle eine Datei.",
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

type Caught = { match: Match | null; content: Handoff[]; /** still looking inside the files, so no buttons yet */ looking?: boolean };
const CATCH = CATCH_EVENT;

const noop = () => () => {};

/** Files chosen with the button go the same way as dropped ones. */
const CATCH_FILES = "plumari:catch-files";
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Text or a copied picture, such as a screenshot. One call only, because Safari asks each time. */
async function readClipboard(): Promise<{ text: string; files: File[] }> {
  if (!navigator.clipboard.read) return { text: await navigator.clipboard.readText(), files: [] };
  const files: File[] = [];
  let text = "";
  for (const item of await navigator.clipboard.read()) {
    if (item.types.includes("text/plain")) text += await (await item.getType("text/plain")).text();
    else {
      const type = item.types.find((x) => x.startsWith("image/"));
      if (type) files.push(new File([await item.getType(type)], `bild.${type.split("/")[1].replace("jpeg", "jpg").replace("svg+xml", "svg")}`, { type }));
    }
  }
  return { text, files: text.trim() ? [] : files };
}

/**
 * Start page drop zone under the search: says plainly that you can paste or drop here,
 * with buttons for people who would rather click. It hides while a suggestion is showing.
 */
/**
 * Slots React has taken over. Putting the card into server HTML that is still waiting for hydration
 * makes React throw that part of the page away, and the card with it.
 */
const readySlots = new Set<HTMLElement>();
const slotListeners = new Set<() => void>();
let slotVersion = 0;
const slotsChanged = () => {
  slotVersion++;
  slotListeners.forEach((f) => f());
};
const watchSlots = (f: () => void) => {
  slotListeners.add(f);
  return () => void slotListeners.delete(f);
};

export function SmartPaste() {
  const slotRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = slotRef.current;
    if (!el) return;
    readySlots.add(el);
    slotsChanged();
    return () => {
      readySlots.delete(el);
      slotsChanged();
    };
  }, []);
  const { lang } = useLang();
  const s = T[lang];
  const mac = useSyncExternalStore(noop, isMac, () => true);
  const [note, setNote] = useState("");
  const paste = async () => {
    const empty = matchMedia("(pointer: coarse)").matches ? s.clipEmptyTouch : s.clipEmpty;
    setNote("");
    try {
      const { text, files } = await readClipboard();
      if (files.length) window.dispatchEvent(new CustomEvent(CATCH_FILES, { detail: files }));
      else if (text.trim()) window.dispatchEvent(new CustomEvent(CATCH, { detail: text }));
      else setNote(empty);
    } catch {
      setNote(empty);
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
    <div ref={slotRef} id="paste-slot" className="mt-3">
      <div className="paste-zone flex flex-col gap-3 rounded-md border-2 border-dashed border-line-strong bg-surface/70 p-4 transition-colors [#paste-slot:has([data-caught])_&]:hidden [[data-dragging]_&]:border-primary [[data-dragging]_&]:bg-primary/8">
        <div className="flex items-start gap-3">
          <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-sm bg-primary/10 text-primary">
            <ArrowDownToLine size={19} />
          </span>
          <div className="min-w-0">
            <p className="text-[16px] font-semibold"><span className="pointer-coarse:hidden">{s.zone}</span><span className="pointer-fine:hidden">{s.zoneTouch}</span></p>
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
  useSyncExternalStore(watchSlots, () => slotVersion, () => 0);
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
    // Only the latest drop may show its card, and only once.
    let asked = 0;
    const fromText = (text: string) => {
      asked++;
      const m = detectPaste(text);
      if (!m) return false;
      setC({ match: m, content: [{ app: "", name: "", mime: m.type.mime, text: m.text ?? text }] });
      return true;
    };
    const fromFiles = (files: File[]) => {
      if (!files.length) return false;
      const m = detectFiles(files);
      const same = m?.type.id === "mixed" ? files : m ? files.filter((f) => detect({ file: { name: f.name, type: f.type } })?.type.id === m.type.id) : [];
      const caught = (match: Match | null, list: File[]): Caught => ({ match, content: list.map((f) => ({ app: "", name: f.name, mime: f.type, text: "", blob: f })) });
      const turn = ++asked;
      const first = caught(m, same);
      const inside = lookInside(files);
      if (!inside) {
        setC(first);
        return true;
      }
      // Whether a PDF is an invoice shows only inside it. That takes a moment, so the buttons wait
      // instead of changing under someone's finger.
      const wait: Caught = { ...first, looking: true };
      setC(wait);
      let shown = false;
      const show = () => {
        if (!shown && turn === asked) setC((now) => (now === wait ? first : now));
        shown = true;
      };
      const timer = setTimeout(show, 2500);
      void inside.then((better) => {
        clearTimeout(timer);
        if (!better) return show();
        if (turn !== asked) return;
        // Closed in the meantime means closed.
        setC((now) => (now === wait || now === first ? caught(better, files) : now));
        shown = true;
      });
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
            {c.looking ? s.looking : m ? (c.content.length > 1 ? s.files(c.content.length, (m.type.many ?? m.type.name)[lang]) : s.found(m.type.name[lang])) : s.unknown}
          </p>
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <ShieldCheck size={14} className="text-ok" aria-hidden />
            {s.local}
            {c.content.length === 1 && c.content[0].blob ? <span className="truncate">{c.content[0].name}</span> : null}
          </p>
        </div>
        <Button size="iconSm" variant="ghost" aria-label={s.close} onClick={() => setC(null)}><X size={16} /></Button>
      </div>
      {m && !c.looking && (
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
              className="h-auto min-h-9 max-w-full shrink py-1.5 text-left whitespace-normal"
              onClick={() => {
                const tool = startFlow(f, c.content);
                setC(null);
                if (tool) router.push(toolHref(lang, tool));
              }}
            >
              <Workflow size={15} aria-hidden className="shrink-0" />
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
      {card && (slot ? readySlots.has(slot) && createPortal(card, slot) : card)}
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
