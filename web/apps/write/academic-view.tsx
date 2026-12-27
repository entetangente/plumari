"use client";

import { useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { check, group, type Kind, type Reason, type Verdict } from "./academic";
import { MarkedText, useJump, type Mark } from "./marked";
import { runOwn, type OwnRule } from "./own-rules";
import { OwnRules } from "./own-rules-view";

export const S = {
  en: {
    title: "Academic style",
    empty: "Paste your text here to see whether it sounds academic.",
    verdict: {
      short: ["Still too short", "The check needs at least 50 words."],
      academic: ["Sounds academic", "Many specialist terms, hardly any everyday language."],
      mixed: ["Partly academic", "There are specialist terms, but some passages sound like everyday language."],
      plain: ["Factual, few specialist terms", "Little everyday language, but also few specialist terms."],
      casual: ["Sounds like everyday language", "Many everyday expressions, few specialist terms."],
    } as Record<Verdict, [string, string]>,
    rate: (n: string) => `Specialist terms: ${n} per 100 words`,
    kinds: { casual: "Everyday language", vague: "Vague or judging", claim: "Reference missing?", short: "Abbreviation not explained", person: "I, we, you", term: "Specialist terms" } as Record<Kind, string>,
    hint: { claim: "Who found this out? Name the source.", short: "Write it out in full the first time.", person: "Whether this is allowed depends on your subject.", term: "Do your readers know these words? Explain the rare ones." } as Partial<Record<Kind, string>>,
    why: { "-": "leave out", "#": "say how much or when", "?": "show why", "~": "judges instead of describing", "@": "speaks to the reader", _: "write it out", "!": "use a full stop" } as Record<Reason, string>,
    jump: "go to the place in the text",
    clean: "Nothing stands out.",
    more: (n: number) => `${n} more`, less: "Show less",
    note: "These are hints from word lists on this device, not a grade. Quotes and the list of references are left out. What counts as a specialist term is an estimate.",
  },
  de: {
    title: "Wissenschaftlicher Stil",
    empty: "Füge hier deinen Text ein, dann siehst du, ob er wissenschaftlich klingt.",
    verdict: {
      short: ["Noch zu kurz", "Die Prüfung braucht mindestens 50 Wörter."],
      academic: ["Klingt wissenschaftlich", "Viele Fachwörter, kaum Alltagssprache."],
      mixed: ["Teils wissenschaftlich", "Fachwörter sind da, aber manche Stellen klingen nach Alltag."],
      plain: ["Sachlich, wenig Fachsprache", "Wenig Alltagssprache, aber auch wenige Fachwörter."],
      casual: ["Klingt nach Alltagssprache", "Viele alltägliche Ausdrücke, wenige Fachwörter."],
    } as Record<Verdict, [string, string]>,
    rate: (n: string) => `Fachwörter: ${n} pro 100 Wörter`,
    kinds: { casual: "Umgangssprache", vague: "Ungenau oder wertend", claim: "Fehlt hier ein Beleg?", short: "Abkürzung nicht erklärt", person: "Ich, wir, man", term: "Fachwörter" } as Record<Kind, string>,
    hint: { claim: "Wer hat das herausgefunden? Nenn die Quelle.", short: "Beim ersten Mal ausschreiben.", person: "Ob das erlaubt ist, hängt von deinem Fach ab.", term: "Kennen deine Leser diese Wörter? Erkläre die seltenen." } as Partial<Record<Kind, string>>,
    why: { "-": "weglassen", "#": "sagen, wie viel oder wann", "?": "begründen", "~": "wertet, statt zu beschreiben", "@": "spricht die Leser an", _: "ausschreiben", "!": "Punkt setzen" } as Record<Reason, string>,
    jump: "zur Stelle im Text",
    clean: "Nichts Auffälliges gefunden.",
    more: (n: number) => `${n} weitere`, less: "Weniger zeigen",
    note: "Das sind Hinweise aus Wortlisten auf deinem Gerät, keine Bewertung. Zitate und das Literaturverzeichnis bleiben außen vor. Was als Fachwort zählt, ist geschätzt.",
  },
};
type Strings = (typeof S)["de"];
/** What counts in every text, not only in papers. */
const EVERY: Kind[] = ["casual", "vague", "short"];
const NO_RULES: OwnRule[] = [];
const ALONE = {
  en: {
    style: { title: "Style", empty: "Paste your text here to see what sounds too casual or vague.", note: "These are hints from word lists on this device, not a grade. Quotes are left out." },
    rules: { title: "Your own rules", empty: "Paste your text here. plumari then checks it against your rules.", note: "Decide what plumari looks out for in your text." },
  },
  de: {
    style: { title: "Stil", empty: "Füge hier deinen Text ein, dann siehst du, was umgangssprachlich oder ungenau klingt.", note: "Das sind Hinweise aus Wortlisten auf deinem Gerät, keine Bewertung. Zitate bleiben außen vor." },
    rules: { title: "Eigene Regeln", empty: "Füge hier deinen Text ein, dann prüft plumari ihn nach deinen Regeln.", note: "Leg fest, worauf plumari in deinem Text achten soll." },
  },
};
const PROBLEMS: Kind[] = ["casual", "vague", "claim", "short", "person"];

export const LOOK: Record<Kind, string> = {
  casual: "bg-warn-soft decoration-warn decoration-2",
  vague: "bg-warn-soft decoration-warn decoration-dotted decoration-2",
  claim: "bg-warn-soft decoration-warn decoration-dashed decoration-2",
  short: "bg-warn-soft decoration-warn decoration-dotted decoration-2",
  person: "bg-transparent decoration-control decoration-dotted decoration-2",
  term: "bg-cat-tint decoration-cat decoration-1",
};

const OWN = "bg-err-soft decoration-err decoration-2";

export function AcademicView({ only, value, text, lang, rules: given, onText, onRules }: { only?: "style" | "rules"; /** what is in the field, and the slightly older text the marks belong to */ value: string; text: string; lang: Locale; rules: OwnRule[]; onText: (text: string, key?: string) => void; onRules: (r: OwnRule[]) => void }) {
  const s = S[lang];
  const alone = only && ALONE[lang][only];
  const rules = only === "style" ? NO_RULES : given;
  const r = useMemo(() => {
    const all = check(text, lang);
    return only ? { ...all, marks: only === "rules" ? [] : all.marks.filter((h) => EVERY.includes(h.kind)) } : all;
  }, [text, lang, only]);
  const own = useMemo(() => runOwn(r.text, rules, lang), [r, rules, lang]);
  const marks = useMemo(() => {
    // The own rules come first: they are what this paper is measured by.
    const out: Mark[] = [];
    for (const a of own.flatMap((x) => x.at).sort((a, b) => a.from - b.from || b.to - a.to)) if (a.from >= (out.at(-1)?.to ?? 0)) out.push({ ...a, look: OWN });
    let i = 0;
    const rest = r.marks.filter((h) => {
      while (i < out.length && out[i].to <= h.from) i++;
      return i >= out.length || out[i].from >= h.to;
    }).map((h) => ({ from: h.from, to: h.to, look: LOOK[h.kind] }));
    return [...out, ...rest].sort((a, b) => a.from - b.from);
  }, [own, r]);
  const { box, jump } = useJump();
  const mine = <OwnRules rules={rules} results={text.trim() ? own : undefined} lang={lang} onRules={onRules} onJump={jump} />;
  const empty = !text.trim();
  const groups = [...PROBLEMS, "term" as const].map((kind) => ({ kind, items: group(r.text, r.marks, kind) })).filter((g) => g.items.length);
  const [head, sub] = s.verdict[r.verdict];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <MarkedText id="w-academic" box={box} title={alone?.title ?? s.title} lang={r.lang} value={value} text={r.text} marks={marks} placeholder={alone?.empty ?? s.empty} onText={onText} />
      <div className="flex min-w-0 flex-col gap-3">
        {!empty && !only && <div role="status" className="flex flex-col gap-1 rounded-md border-2 border-cat bg-cat-tint p-4">
          <p className="text-xl font-bold">{head}</p>
          <p className="text-sm">{sub}</p>
          {r.verdict !== "short" && <p className="text-[13px] text-muted">{s.rate(new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(r.terms))}</p>}
        </div>}
        {only === "rules" && !rules.length && <p className="text-sm text-muted">{alone?.note}</p>}
        {only !== "style" && mine}
        {!empty && only !== "rules" && !groups.some((g) => g.kind !== "term" && g.kind !== "person") && (only || r.verdict !== "short") && !own.some((x) => x.state === "bad") && <p className="text-sm text-muted">{s.clean}</p>}
        {groups.map((g) => <Group key={g.kind} {...g} s={s} lang={r.lang} onJump={jump} />)}
        {!empty && only !== "rules" && <p className="text-[13px] text-muted">{alone?.note ?? s.note}</p>}
      </div>
    </div>
  );
}

export function Group({ kind, items, s, lang, onJump }: { kind: Kind; items: ReturnType<typeof group>; s: Strings; lang: Locale; onJump: (key: string, at: number[]) => void }) {
  const [all, setAll] = useState(false);
  const chips = kind === "term" || kind === "person" || kind === "short";
  const few = chips ? 8 : 5;
  const shown = all || items.length <= few + 1 ? items : items.slice(0, few);
  const total = items.reduce((n, x) => n + x.at.length, 0);
  return (
    <section aria-label={s.kinds[kind]} className="rounded-md border border-line bg-surface p-4">
      <h2 className="flex items-baseline justify-between gap-2 text-[15px] font-bold">{s.kinds[kind]}<span className="text-[13px] font-semibold text-muted">{total}</span></h2>
      {s.hint[kind] && <p className="text-[13px] text-muted">{s.hint[kind]}</p>}
      <ul className={cn("mt-2 flex", chips ? "flex-wrap gap-1.5" : "flex-col")}>
        {shown.map((x) => {
          const go = () => onJump(`${kind}:${x.word}`, x.at);
          const count = x.at.length > 1 && <span className="text-muted">{x.at.length}×</span>;
          const place = <span className="sr-only">, {s.jump}</span>;
          return chips ? (
            <li key={x.word}><button type="button" onClick={go} className={cn("inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[6px] px-2 text-left text-sm font-semibold hover:underline", kind === "term" ? "bg-cat-tint" : "bg-surface-2")}><span lang={lang}>{x.word}</span> {count}{place}</button></li>
          ) : (
            <li key={x.word}>
              <button type="button" onClick={go} className="-mx-2 flex min-h-8 w-[calc(100%+16px)] cursor-pointer flex-wrap items-baseline gap-x-2 rounded-sm px-2 py-1 text-left text-sm hover:bg-surface-2">
                <span lang={lang} className="font-semibold">{x.word}</span>{count}
                {x.use ? <span className="ml-auto text-right"><span aria-hidden className="text-muted">→ </span><span lang={lang}>{x.use}</span></span> : x.why && <span className="ml-auto text-right text-muted">{s.why[x.why]}</span>}{place}
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length < items.length || all ? <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-7 cursor-pointer text-sm font-semibold text-cat hover:underline">{all ? s.less : s.more(items.length - shown.length)}</button> : null}
    </section>
  );
}
