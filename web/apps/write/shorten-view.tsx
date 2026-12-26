"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import type { Locale } from "@/lib/i18n";
import { MarkedText, useJump } from "./marked";
import type { OwnRule } from "./own-rules";
import { apply, shorten, type Idea, type Part } from "./shorten";

export const S = {
  en: {
    title: "Shorten", empty: "Paste your text here to see what can be shorter and where a specialist term fits.",
    words: (n: string) => `${n} words`, saves: (n: number) => (n === 1 ? "1 word less is possible" : `${n} words less are possible`), maybe: (n: number) => (n === 1 ? "1 more word may be unnecessary" : `${n} more words may be unnecessary`), none: "No roundabout wording found.", longest: "Your longest sentences are listed below. That is where cutting pays most.",
    parts: { short: "Say it shorter", maybe: "Perhaps unnecessary", term: "Specialist terms that fit", split: "Longest sentences" } as Record<Part, string>,
    hint: { maybe: "Does the sentence say the same without it? Then leave it out.", term: "Only take a term if it means the same here.", split: "Two short sentences are easier to read. If a comma is marked, you can split there." } as Partial<Record<Part, string>>,
    take: "Take", takeAll: "Take all", out: "leave out", lead: "leave out, start with the statement", rebuild: (x: string) => `rebuild with “${x}”`, long: (n: string) => `${n} words`,
    jump: "go to the place in the text", more: (n: number) => `${n} more`, less: "Show less", copy: "Copy text",
    note: "The suggestions come from word lists on this device. plumari does not understand your text, so read every sentence again. Quotes, formulas and the list of references stay as they are.",
  },
  de: {
    title: "Kürzen", empty: "Füge hier deinen Text ein, dann siehst du, was kürzer geht und wo ein Fachbegriff passt.",
    words: (n: string) => `${n} Wörter`, saves: (n: number) => (n === 1 ? "1 Wort weniger ist möglich" : `${n} Wörter weniger sind möglich`), maybe: (n: number) => (n === 1 ? "1 weiteres Wort ist vielleicht entbehrlich" : `${n} weitere Wörter sind vielleicht entbehrlich`), none: "Keine umständlichen Stellen gefunden.", longest: "Unten stehen deine längsten Sätze. Dort lohnt sich Kürzen am meisten.",
    parts: { short: "Kürzer sagen", maybe: "Vielleicht entbehrlich", term: "Passende Fachbegriffe", split: "Längste Sätze" } as Record<Part, string>,
    hint: { maybe: "Sagt der Satz ohne das Wort dasselbe? Dann lass es weg.", term: "Nimm einen Begriff nur, wenn er hier dasselbe bedeutet.", split: "Zwei kurze Sätze liest man leichter. Ist ein Komma markiert, kannst du dort teilen." } as Partial<Record<Part, string>>,
    take: "Übernehmen", takeAll: "Alle übernehmen", out: "weglassen", lead: "weglassen und mit der Aussage beginnen", rebuild: (x: string) => `umbauen mit „${x}“`, long: (n: string) => `${n} Wörter`,
    jump: "zur Stelle im Text", more: (n: number) => `${n} weitere`, less: "Weniger zeigen", copy: "Text kopieren",
    note: "Die Vorschläge kommen aus Wortlisten auf deinem Gerät. plumari versteht deinen Text nicht, lies deshalb jeden Satz noch einmal. Zitate, Formeln und das Literaturverzeichnis bleiben, wie sie sind.",
  },
};
type Strings = (typeof S)["de"];
export const PARTS: Part[] = ["short", "maybe", "term", "split"];
export const LOOK: Record<Part, string> = {
  short: "bg-warn-soft decoration-warn decoration-2",
  term: "bg-cat-tint decoration-cat decoration-2",
  maybe: "bg-warn-soft decoration-warn decoration-dotted decoration-2",
  split: "bg-transparent decoration-control decoration-dotted decoration-2",
};
type Line = { key: string; word: string; ideas: Idea[] };

export function linesOf(r: ReturnType<typeof shorten>, part: Part) {
  const out = new Map<string, Line>();
  for (const h of r.ideas) if (h.part === part) {
    const word = h.name ?? r.text.slice(h.from, h.to).trim().replace(/\s+/g, " ");
    const key = part === "split" ? String(h.from) : `${word.toLowerCase()}>${(h.put ?? h.tip ?? "").toLowerCase()}>${h.put === undefined}`;
    (out.get(key) ?? out.set(key, { key, word, ideas: [] }).get(key)!).ideas.push(h);
  }
  return [...out.values()];
}

export function ShortenView({ text, lang, rules, onText }: { text: string; lang: Locale; rules: OwnRule[]; onText: (text: string, key?: string) => void }) {
  const s = S[lang];
  const late = useDeferredValue(text);
  const r = useMemo(() => shorten(late, lang, rules), [late, lang, rules]);
  const marks = useMemo(() => r.ideas.map((h) => ({ from: h.from, to: h.to, look: h.part === "split" && !h.cut ? "bg-transparent no-underline" : LOOK[h.part] })), [r]);
  const { box, jump } = useJump();

  /** The same wording several times is one line. */
  const lines = (part: Part) => linesOf(r, part);
  // The places belong to the text they were found in, not to one that is being typed.
  const take = (ideas: Idea[]) => { if (late === text) onText(apply(r.text, ideas)); };
  const has = (part: Part) => r.ideas.some((h) => h.part === part);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <MarkedText id="w-shorten" box={box} title={s.title} lang={r.lang} value={text} text={r.text} marks={marks} placeholder={s.empty} onText={onText} actions={text.trim() && <CopyButton size="sm" variant="secondary" label={s.copy} text={text} />} />
      {!!late.trim() && <div className="flex min-w-0 flex-col gap-3">
        <div role="status" className="flex flex-col gap-1 rounded-md border-2 border-cat bg-cat-tint p-4">
          <p className="text-xl font-bold">{s.words(new Intl.NumberFormat(lang).format(r.words))}</p>
          <p className="text-sm">{r.saves ? s.saves(r.saves) : !has("short") ? s.none : null}{r.maybe > 0 && <span className="block">{s.maybe(r.maybe)}</span>}{!has("short") && !has("maybe") && has("split") && <span className="block">{s.longest}</span>}</p>
        </div>
        {PARTS.map((part) => <Section key={part} part={part} lines={lines(part)} s={s} lang={r.lang} onJump={jump} onTake={take} />)}
        <p className="text-[13px] text-muted">{s.note}</p>
      </div>}
    </div>
  );
}

export function Section({ part, lines, s, lang, onJump, onTake }: { part: Part; lines: Line[]; s: Strings; lang: Locale; onJump: (key: string, at: number[]) => void; onTake: (ideas: Idea[]) => void }) {
  const [all, setAll] = useState(false);
  if (!lines.length) return null;
  const few = part === "split" ? 3 : 6;
  const shown = all || lines.length <= few + 1 ? lines : lines.slice(0, few);
  const ready = lines.flatMap((x) => x.ideas).filter((h) => h.put !== undefined);
  return (
    <section aria-label={s.parts[part]} className="rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-bold">{s.parts[part]}</h2>
        {part === "short" && ready.length > 1 && <Button size="sm" onClick={() => onTake(ready)}>{s.takeAll}</Button>}
      </div>
      {s.hint[part] && <p className="text-[13px] text-muted">{s.hint[part]}</p>}
      <ul className="mt-2 flex flex-col gap-1">
        {shown.map(({ key, word, ideas }) => {
          const h = ideas[0];
          const note = part === "split" ? s.long(h.tip!) : h.put === undefined ? (h.tip === "!" ? s.lead : h.tip!.startsWith("!") ? h.tip!.slice(1) : s.rebuild(h.tip!)) : h.cut ? s.out : null;
          return (
            <li key={key} className="flex items-start gap-2 text-sm">
              <button type="button" onClick={() => onJump(`${part}:${key}`, ideas.map((x) => x.from))} className="-mx-2 min-h-8 min-w-0 flex-1 cursor-pointer rounded-sm px-2 py-1 text-left [overflow-wrap:anywhere] hover:bg-surface-2">
                <span lang={lang} className={note === s.out ? "line-through decoration-control" : undefined}>{word}</span>
                {ideas.length > 1 && <span className="text-muted"> {ideas.length}×</span>}
                {note ? <span className="block text-muted">{note}</span> : <span className="block font-semibold"><span aria-hidden className="text-muted">→ </span><span lang={lang}>{h.put}</span></span>}
                <span className="sr-only">, {s.jump}</span>
              </button>
              {h.put !== undefined && <Button size="iconSm" aria-label={`${s.take}: ${word}`} title={s.take} onClick={() => onTake(ideas)}><Check size={16} aria-hidden /></Button>}
            </li>
          );
        })}
      </ul>
      {shown.length < lines.length || all ? <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-7 cursor-pointer text-sm font-semibold text-cat hover:underline">{all ? s.less : s.more(lines.length - shown.length)}</button> : null}
    </section>
  );
}
