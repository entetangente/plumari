import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Check, FileText, Search } from "lucide-react";
import { Dialog } from "radix-ui";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { CATEGORIES, toolHref, type CatId } from "@/lib/catalog";
import { searchTools } from "@/platform/search";
import { AREAS } from "@/platform/areas";
import { areaHref } from "@/platform/areas-view";
import { detect, resolve, type Match } from "@/platform/content";
import { readPref, usePref, writePref } from "@/platform/prefs";
import { cn } from "@/lib/utils";
import { LiveBird } from "~/live-bird";
import { DEFAULT_SHORTCUT, SHORTCUT } from "~/look";
import { cheer, linux, native, setShortcut } from "~/native";
import { OPENED } from "~/opened";
import { door, placeName, placesInCat, SCIENCE } from "~/places";
import { push } from "~/router";
import { useKeys } from "~/settings";
import { family, S } from "~/strings";

/** "open" while the tour is to be seen. Nobody who already works with plumari gets it unasked. */
const WELCOME = "app-welcome";
const TOUR = "plumari:tour";
export const startWelcome = () => {
  writePref(WELCOME, "open");
  window.dispatchEvent(new Event(TOUR));
};
/** Under Wayland the system asks the person for the shortcut. New people get that question when the tour has come to it. */
export const startKeys = () => void (linux && native && readPref<string>(WELCOME, "") === "open" ? 0 : listenToKeys());
const listenToKeys = () => setShortcut(readPref(SHORTCUT, DEFAULT_SHORTCUT));

/** The quick window says so when it was called, and the tour notices. */
export const QUICK = "plumari-quick";

/** Has to run before the page opens its stores: every earlier version made them at its first start. */
export async function welcomeNewcomers() {
  if (readPref(WELCOME, "") || localStorage.length) return;
  const known = await indexedDB.databases?.().catch(() => null);
  if (known && !known.some((d) => d.name === "plumari")) startWelcome();
}

export function Welcome() {
  const [state, setState] = usePref<string>(WELCOME, "");
  // Whoever comes with a file has something to do. The tour waits for the next start.
  const [later, setLater] = useState(false);
  useEffect(() => {
    const wait = () => setLater(true);
    const come = () => setLater(false); // asked for in the help
    window.addEventListener(OPENED, wait);
    window.addEventListener(TOUR, come);
    return () => {
      window.removeEventListener(OPENED, wait);
      window.removeEventListener(TOUR, come);
    };
  }, []);
  if (state !== "open" || later) return null;
  return <Tour onEnd={() => { setState("done"); listenToKeys(); }} />;
}

function Tour({ onEnd }: { onEnd: () => void }) {
  const { lang } = useLang();
  const s = S[lang].welcome;
  const [step, setStep] = useState(0);
  const [lit, setLit] = useState<Match | null>(null);
  const [called, setCalled] = useState(false);
  const [cat, setCat] = useState<CatId>("files");
  const steps = [s.drop, s.find, s.quick, s.home];
  const last = step === steps.length - 1;
  const leave = (to: string) => { onEnd(); push(to); };

  useEffect(() => {
    if (step !== 2) return;
    listenToKeys();
    const bc = new BroadcastChannel(QUICK);
    bc.onmessage = () => {
      setCalled(true);
      cheer("happy");
    };
    return () => bc.close();
  }, [step]);

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onEnd()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby="tour-text"
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className="welcome fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-auto bg-bg outline-none"
        >
          <div aria-hidden className="bg-glow bg-glow-hero nest-glow pointer-events-none" />
          <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-10 h-10" />
          <div className="relative w-full max-w-[600px] px-8 py-14">
            <div className="flex items-center gap-6">
              <LiveBird size={84} lit={step === 0 ? lit?.type.cat : step === 1 ? cat : null} className="welcome-bird shrink-0" />
              <div className="min-w-0">
                <Dialog.Title className="text-[32px] leading-[1.1] font-bold tracking-[-0.04em]">{steps[step].title}</Dialog.Title>
                <p id="tour-text" className="mt-2 text-[16px] leading-relaxed text-muted">{steps[step].text}</p>
              </div>
            </div>
            <div key={step} className="quick-in mt-9 h-[240px]">
              {step === 0 && <TryDrop found={lit} onFound={(m) => { setLit(m); cheer("happy"); }} />}
              {step === 1 && <TryFind cat={cat} onCat={setCat} />}
              {step === 2 && <TryKeys called={called} />}
              {last && (
                <div>
                  <p className="text-[17px] font-bold">{s.first}</p>
                  <div className="mt-3 grid grid-cols-3 gap-3">
                    {AREAS.map((a) => (
                      <button key={a.id} type="button" onClick={() => leave(areaHref(lang, a))} className="tile-shape h-16 border border-line bg-surface text-[16px] font-semibold hover:border-primary hover:text-primary">{a.name[lang]}</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => leave(toolHref(lang, SCIENCE))} className="tile-shape mt-3 flex h-14 w-full items-center justify-center gap-3 border border-line bg-surface px-4 hover:border-primary hover:text-primary">
                    <span className="text-[16px] font-semibold">{placeName(SCIENCE, lang)}</span>
                    <span className="text-[14px] text-muted">{s.paper}</span>
                  </button>
                  <p className="mt-5 text-[14px] leading-relaxed text-muted">{s.later}</p>
                </div>
              )}
            </div>
            <div className="mt-8 flex items-center gap-4">
              <button type="button" onClick={onEnd} className={cn("text-[14px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline", last && "invisible")}>{s.skip}</button>
              <span role="img" aria-label={s.at(step + 1, steps.length)} className="mx-auto flex gap-2">
                {steps.map((x, i) => <span key={x.title} className={cn("h-2.5 rounded-[5px_0_5px_5px] transition-all duration-300", i === step ? "w-7 bg-primary" : "w-2.5 bg-line-strong")} />)}
              </span>
              <Button variant="primary" onClick={() => (last ? onEnd() : setStep(step + 1))}>{last ? s.go : s.next}</Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** A made-up sheet to pull onto the field, or to click. A file of one's own works just as well. */
function TryDrop({ found, onFound }: { found: Match | null; onFound: (m: Match | null) => void }) {
  const { lang } = useLang();
  const s = S[lang];
  const [name, setName] = useState(s.welcome.sample);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [over, setOver] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const field = useRef<HTMLDivElement>(null);
  const inside = (x: number, y: number) => {
    const b = field.current!.getBoundingClientRect();
    return x > b.left && x < b.right && y > b.top && y < b.bottom;
  };
  const take = (n: string, type: string) => {
    setName(n);
    setOver(false);
    onFound(detect({ file: { name: n, type } }));
  };
  const rows = found?.type.actions.slice(0, 3).filter((x) => resolve(x, lang)) ?? [];
  return (
    <div className="flex items-stretch gap-6">
      {!found && (
        <button
          type="button"
          onClick={() => take(s.welcome.sample, "application/pdf")}
          onPointerDown={(e) => {
            from.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!from.current) return;
            setAt({ x: e.clientX - from.current.x, y: e.clientY - from.current.y });
            setOver(inside(e.clientX, e.clientY));
          }}
          onPointerUp={() => {
            from.current = null;
            setAt(null);
          }}
          onPointerCancel={() => {
            from.current = null;
            setAt(null);
            setOver(false);
          }}
          style={at ? { transform: `translate(${at.x}px, ${at.y}px) rotate(-3deg)` } : undefined}
          className={cn("tour-sheet relative z-10 flex h-[150px] w-[120px] shrink-0 touch-none flex-col items-center justify-center gap-3 self-center border border-line bg-surface shadow-md", at ? "cursor-grabbing" : "cursor-grab transition-transform")}
        >
          <FileText size={34} strokeWidth={1.6} aria-hidden className="text-primary" />
          <span className="text-[13px] font-semibold">{s.welcome.sample}</span>
        </button>
      )}
      <div
        ref={field}
        data-cat={found?.type.cat}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) take(f.name, f.type);
        }}
        className={cn("nest shimmer-rim relative min-h-[240px] min-w-0 flex-1 transition-shadow", over && "shadow-[0_0_0_5px_color-mix(in_oklab,var(--primary)_20%,transparent)]")}
      >
        {found || name !== s.welcome.sample ? (
          <div role="status" className="p-5">
            <p className="truncate font-mono text-[14px]">{name}</p>
            <p className="mt-1 text-[15px] font-semibold">{found ? s.looks(found.type.name[lang]) : s.unknown}</p>
            <ul className="mt-3 border-t border-line pt-2">
              {rows.map((x, i) => (
                <li key={x.label.en} style={{ ["--i" as string]: i }} className="nest-row flex items-center gap-3 px-1 py-1.5 text-[15px] font-semibold"><Emblem cat={found!.type.cat} size={26} />{x.label[lang]}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="absolute inset-0 flex items-center justify-center text-[16px] font-semibold text-muted">{over ? s.drop : s.welcome.here}</p>
        )}
      </div>
    </div>
  );
}

/** The six areas as in the sidebar, and the search beside them. Both work, but nothing opens yet. */
function TryFind({ cat, onCat }: { cat: CatId; onCat: (c: CatId) => void }) {
  const { lang } = useLang();
  const s = S[lang];
  const [q, setQ] = useState("");
  const find = useDeferredValue(q.trim());
  const tools = (find ? [...new Set(searchTools(find, lang).map(door))] : placesInCat(cat)).slice(0, 4);
  return (
    <div className="flex h-full gap-6">
      <ul className="flex w-[180px] shrink-0 flex-col justify-between">
        {CATEGORIES.map((c) => (
          <li key={c.id}>
            <button type="button" aria-pressed={!find && c.id === cat} onClick={() => { setQ(""); onCat(c.id); }} className={cn("tile-shape flex h-9 w-full items-center gap-3 px-2 text-left text-[15px] font-semibold", !find && c.id === cat ? "bg-surface shadow-sm" : "hover:bg-surface")}>
              <Emblem cat={c.id} size={24} />{family(c.id, lang)}
            </button>
          </li>
        ))}
      </ul>
      <div className="min-w-0 flex-1">
        <div className="relative">
          <Search size={17} aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <Input aria-label={s.help.find} className="pl-10" value={q} placeholder={s.welcome.findEg} onChange={(e) => {
            setQ(e.target.value);
            const first = searchTools(e.target.value.trim(), lang)[0];
            if (e.target.value.trim() && first) onCat(first.cat);
          }} />
        </div>
        <ul key={find || cat} aria-live="polite" className="mt-3">
          {tools.map((t, i) => <li key={t.id} style={{ ["--i" as string]: i }} className="nest-row flex items-center gap-3 px-1 py-2 text-[15px] font-semibold"><Emblem cat={t.cat} size={26} /><span className="truncate">{placeName(t, lang)}</span></li>)}
        </ul>
        {!tools.length && <p role="status" className="px-1 text-[14px] text-muted">{s.nothing}</p>}
      </div>
    </div>
  );
}

function TryKeys({ called }: { called: boolean }) {
  const { lang } = useLang();
  const s = S[lang];
  const keys = useKeys(s.space);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-7">
      <div className="flex items-center gap-3">
        {keys.map((k) => (
          <kbd key={k} className={cn("tile-shape inline-flex h-16 min-w-16 items-center justify-center border border-b-4 bg-surface px-5 font-sans text-[20px] font-semibold transition-colors duration-300", called ? "border-primary text-primary" : "border-line-strong")}>{k}</kbd>
        ))}
      </div>
      <p role="status" className={cn("flex items-center gap-2 text-[15px] font-semibold", called ? "text-ok" : "text-muted")}>{called && <Check size={18} aria-hidden />}{called ? s.welcome.called : s.welcome.press}</p>
    </div>
  );
}
