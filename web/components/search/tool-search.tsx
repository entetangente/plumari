"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useHero } from "@/components/hero/hero-state";
import { useRouter } from "next/navigation";
import { Copy, Search, CornerDownLeft } from "lucide-react";
import { searchNear, searchTools, popularTools, catById, toolHref, type CatId, type Tool } from "@/lib/catalog";
import { pageHref } from "@/lib/slugs";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { cn, copyText } from "@/lib/utils";
import type { Answer } from "@/platform/answers";
import { searchTasks, taskTool, toolLeads } from "@/platform/areas";
import { startTask } from "@/platform/areas-view";
import { CATCH_EVENT, detect } from "@/platform/content";

const COPY = { de: "Kopieren", en: "Copy" }, COPIED = { de: "Kopiert", en: "Copied" };
type Hit = { id: string; cat: CatId; title: string; sub: string; run: () => void; answer?: Answer };
/** Only what may have an answer loads the engines behind it. */
const ASKS = /\d|^#|(?:^|\s)(?:tage|days|uhrzeit|time|kw)(?:\s|$)/i;

/**
 * Combobox search over all tools. Arrow keys move, Enter opens, Escape clears.
 * variant "hero" is the big field on the homepage, "dialog" lives in the ⌘K dialog.
 */
export function ToolSearch({ variant = "hero", autoFocus, onPick }: { variant?: "hero" | "dialog"; autoFocus?: boolean; onPick?: () => void }) {
  const { lang, t } = useLang();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(variant === "dialog");
  const id = useId();
  const listId = `${id}-list`;

  const exact: Tool[] = useMemo(() => (q.trim() ? searchTools(q, lang).slice(0, 7) : variant === "dialog" ? popularTools(6) : []), [q, lang, variant]);
  const recognised = !exact.length && q.trim() ? detect({ text: q }) : null;
  const near = !exact.length && !recognised && q.trim() ? searchNear(q, lang) : [];
  const [found, setFound] = useState<{ q: string; answer: Answer | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const asks = variant === "dialog" && ASKS.test(q);
  useEffect(() => {
    if (!asks) return;
    let on = true;
    void import("@/platform/answers").then((m) => on && setFound({ q, answer: m.answer(q, lang) }));
    return () => {
      on = false;
    };
  }, [asks, q, lang]);
  const answer = asks && found?.q === q ? found.answer : null;

  const go = (tool: Tool) => {
    onPick?.();
    setOpen(false);
    router.push(toolHref(lang, tool));
  };
  const tasks = variant === "dialog" ? searchTasks(q, lang, exact) : [];
  // Guesses are only for those who would get nothing else.
  const tools = exact.length || answer || tasks.length ? exact : near;
  const taskHits: Hit[] = tasks.map(({ task: x, area }) => ({
    id: `task-${x.id}`,
    cat: taskTool(x).cat,
    title: x.text[lang],
    sub: `${area.name[lang]}, ${taskTool(x).name[lang]}`,
    run: () => {
      onPick?.();
      setOpen(false);
      router.push(startTask(x, lang));
    },
  }));
  const toolHits: Hit[] = tools.slice(0, answer ? 3 : 7 - tasks.length).map((x) => ({ id: x.id, cat: x.cat, title: x.name[lang], sub: x.desc[lang], run: () => go(x) }));
  const results: Hit[] = [
    ...(answer ? [{ id: "answer", cat: answer.cat, title: answer.value, sub: answer.note, answer, run: async () => setCopied(await copyText(answer.value)) }] : []),
    ...(toolLeads(q, lang, exact) ? [...toolHits, ...taskHits] : [...taskHits, ...toolHits]),
  ];

  const showList = open && (results.length > 0 || q.trim().length > 0);

  const submit = () => {
    const m = !results.length && detect({ text: q });
    if (m) {
      onPick?.();
      setOpen(false);
      window.dispatchEvent(new CustomEvent(CATCH_EVENT, { detail: q }));
      return setQ("");
    }
    if (results[active]) results[active].run();
    else if (q.trim()) {
      onPick?.();
      router.push(`${pageHref(lang, "tools")}?q=${encodeURIComponent(q.trim())}`);
    }
  };

  const hero = variant === "hero";
  const { setActive: lightFamily } = useHero();
  const lit = hero && showList && results[active] ? results[active].cat : null;
  useEffect(() => {
    if (hero) lightFamily(lit);
  }, [hero, lit, lightFamily]);
  const typed = useTypedExamples(hero && !q, lang === "de" ? EXAMPLES_DE : EXAMPLES_EN);

  return (
    <div className="relative w-full">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className={cn(
          "flex items-center gap-3 bg-surface transition-shadow",
          hero
            ? "shimmer-rim h-[60px] rounded-[14px] pr-2 pl-[18px] shadow-md focus-within:shadow-lg"
            : "h-14 border-b border-line px-4 max-sm:pr-24",
        )}
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          {t.search.label}
        </label>
        <Search size={hero ? 22 : 20} className="shrink-0 text-ink" aria-hidden />
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && results[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          value={q}
          placeholder={hero && typed ? typed : t.search.placeholder}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setCopied(false);
            setOpen(true);
          }}
          onPaste={(e) => {
            // Content instead of a search term: hand it to content recognition, which offers the next steps.
            const text = e.clipboardData.getData("text/plain");
            const m = detect({ text });
            if ((!m || (m.type.id === "text" && !text.includes("\n"))) && (!text.trim() || searchTools(text, lang).length)) return;
            e.preventDefault();
            setQ("");
            onPick?.();
            setTimeout(() => window.dispatchEvent(new CustomEvent(CATCH_EVENT, { detail: text })), 0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => hero && setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Escape" && q) {
              e.preventDefault();
              e.stopPropagation();
              setQ("");
            }
          }}
          className={cn("min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-subtle", hero ? "text-[17px]" : "text-base")}
        />
        {hero && (
          <button type="submit" className="btn-sheen hidden h-11 shrink-0 rounded-[10px] bg-primary px-5 text-[15px] font-semibold text-on-primary transition-colors hover:bg-primary-hover xs:inline-flex xs:items-center">
            {t.search.submit}
          </button>
        )}
      </form>

      {showList && (
        <div
          className={cn(
            hero && "absolute inset-x-0 top-[calc(100%+8px)] z-30 overflow-hidden rounded-[14px] border border-line bg-surface shadow-lg",
          )}
        >
          {near.length > 0 && tools === near && <p className="px-4 pt-3 text-[13px] text-muted" role="status">{t.search.near}</p>}
          {results.length > 0 ? (
            <ul id={listId} role="listbox" aria-label={t.search.label} className="max-h-[min(60vh,420px)] overflow-auto p-2">
              {results.map((hit, i) => (
                <li
                  key={hit.id}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={hit.run}
                  data-cat={hit.cat}
                  className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] px-2.5 py-2", i === active && "bg-cat-tint")}
                >
                  {hit.answer?.swatch ? <span aria-hidden className="tile-shape size-8 shrink-0 border border-line" style={{ background: hit.answer.swatch }} /> : <Emblem cat={hit.cat} size={32} />}
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate font-semibold", hit.answer && "text-[20px] tracking-tight tabular-nums")}>{hit.title}</span>
                    <span className="block truncate text-[13px] text-muted">{hit.sub}</span>
                  </span>
                  {hit.answer ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-cat" role="status">{copied ? COPIED[lang] : <Copy size={16} aria-label={COPY[lang]} />}</span>
                  ) : (
                    <span className="hidden text-[13px] font-semibold text-cat sm:inline">{catById(hit.cat).name}</span>
                  )}
                  {i === active && <CornerDownLeft size={16} className="text-muted" aria-hidden />}
                </li>
              ))}
            </ul>
          ) : (
            <div id={listId} role="listbox" aria-label={t.search.label} className="px-4 py-5">
              {recognised ? (
                <>
                  <p className="font-semibold">{lang === "de" ? `Das sieht aus wie ${recognised.type.name.de}.` : `That looks like ${recognised.type.name.en}.`}</p>
                  <p className="mt-1 text-sm text-muted">{lang === "de" ? "Mit Enter zeigt plumari dir die passenden nächsten Schritte." : "Press Enter and plumari shows the next steps for it."}</p>
                </>
              ) : (
                <>
                  <p className="font-semibold">
                    {t.search.none} „{q.trim()}“
                  </p>
                  <p className="mt-1 text-sm text-muted">{t.search.noneHint}</p>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const EXAMPLES_EN = ["format json", "19 % of 250", "qr code for wi-fi", "compress images", "contrast check", "uuid"];
const EXAMPLES_DE = ["json formatieren", "19 % von 250", "qr-code für wlan", "bilder verkleinern", "kontrast prüfen", "uuid"];

/** Types example searches into the placeholder, so people see what they can ask for. Off with reduced motion. */
function useTypedExamples(on: boolean, list: string[]) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "less") return;
    let i = 0;
    let c = 0;
    let dir = 1;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const word = list[i % list.length];
      c += dir;
      setText(word.slice(0, c) || "\u200b");
      let wait = dir > 0 ? 70 : 30;
      if (dir > 0 && c >= word.length) { dir = -1; wait = 1800; }
      else if (dir < 0 && c <= 0) { dir = 1; i++; wait = 350; }
      timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, 1400);
    return () => clearTimeout(timer);
  }, [on, list]);
  return on ? text : "";
}
