"use client";

import { Check, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { check, type Side, type Verdict } from "./check";
import { ReadError } from "./expr";
import { show, useKept } from "./format";
import { MathLetter, MathLine } from "./math";
import { dimText, fromSI, isNone, nameOf, parseUnit, type Dim } from "./units";

const S = {
  de: {
    title: "Gleichung", examples: "Beispiele", ok: "Die Einheit stimmt", bad: "Die Einheit stimmt nicht", unit: "Einheit des Ergebnisses", open: "Welche Einheit gehört dazu?",
    left: "Links", right: "Rechts", none: "ohne Einheit", factor: (u: string) => `Rechts fehlt der Faktor ${u}.`, sum: (a: string, b: string) => `Hier werden ${a} und ${b} zusammengezählt. Das geht nur mit gleichen Einheiten.`,
    fn: (f: string, d: string) => `${f}(…) braucht eine Zahl ohne Einheit, hier steht ${d}.`, exp: "Im Exponenten darf nur eine Zahl ohne Einheit stehen.",
    numbers: (a: string, b: string) => `Die Zahlen passen aber nicht zusammen: links ${a}, rechts ${b}.`, numbersOk: "Auch die Zahlen passen zusammen.",
    letters: "So liest plumari die Buchstaben", also: "Oder:", unknown: "Einheit eintragen", badUnit: "Diese Einheit kennt plumari nicht.",
    scaled: (l: string) => `Zum Rechnen erst in Grundeinheiten umwandeln: ${l}.`, after: "Buchstaben direkt nach einer Zahl", asUnits: "Einheiten", asSymbols: "Formelzeichen",
    limit: "Geprüft werden nur die Einheiten. Ein fehlender Zahlenfaktor wie ½ fällt dabei nicht auf.",
    errors: { syntax: "Hier fehlt noch etwas in der Gleichung.", number: "Eine Zahl ist nicht lesbar", bracket: "Eine Klammer ist nicht geschlossen oder zu viel.", name: "Diese Einheit kennt plumari nicht" },
  },
  en: {
    title: "Equation", examples: "Examples", ok: "The unit is right", bad: "The unit is wrong", unit: "Unit of the result", open: "Which unit belongs to it?",
    left: "Left", right: "Right", none: "no unit", factor: (u: string) => `The right side lacks the factor ${u}.`, sum: (a: string, b: string) => `This adds ${a} and ${b}. That only works with the same units.`,
    fn: (f: string, d: string) => `${f}(…) needs a number without a unit, but gets ${d}.`, exp: "An exponent has to be a number without a unit.",
    numbers: (a: string, b: string) => `But the numbers do not agree: left ${a}, right ${b}.`, numbersOk: "The numbers agree as well.",
    letters: "How plumari reads the letters", also: "Or:", unknown: "Enter a unit", badUnit: "plumari does not know this unit.",
    scaled: (l: string) => `Convert to base units before you calculate: ${l}.`, after: "Letters right after a number", asUnits: "Units", asSymbols: "Symbols",
    limit: "Only the units are checked. A missing number such as ½ goes unnoticed.",
    errors: { syntax: "Something is still missing in the equation.", number: "A number cannot be read", bracket: "A bracket is missing or one too many.", name: "plumari does not know this unit" },
  },
};
const EXAMPLES = ["F = m·a", "E = ½·m·v", "p·V = n·R·T", "15 N = 5 kg · 3 m/s²"];

export function UnitCheck() {
  const { lang } = useLang();
  const s = S[lang];
  const [text, setText] = useKept("unit-check:text", "E = ½·m·v²");
  const [own, setOwn] = useKept<Record<string, string>>("unit-check:own", {});
  const [letters, setLetters] = useKept<"auto" | "units" | "symbols">("unit-check:letters", "auto");
  let v: Verdict | null = null, error: ReadError | null = null;
  if (text.trim()) try { v = check(text, own, lang, letters); } catch (e) { if (!(e instanceof ReadError)) throw e; error = e; }

  const say = (d: Dim) => { const n = nameOf(d); return isNone(d) ? s.none : n ? `${n} = ${dimText(d)}` : dimText(d); };
  const name = (d: Dim) => (isNone(d) ? s.none : nameOf(d) ?? dimText(d));
  const trouble = (x: Side) => {
    const t = x.trouble!;
    return t.why === "sum" ? s.sum(name(t.da), name(t.db)) : t.why === "fn" ? s.fn(t.f, name(t.d)) : s.exp;
  };
  const scaled = v?.letters.filter((l) => l.scaled && parseUnit(l.unit)) ?? [];
  const good = v?.state === "ok" && v.numbers?.ok !== false;
  const inUnit = (x: number, d: Dim) => `${show(fromSI(x, { text: "", f: 1, d }), lang)}${isNone(d) ? "" : ` ${name(d)}`}`;
  return (
    <div className="flex max-w-[820px] flex-col gap-4">
      <Panel title={s.title} titleFor="sc-units">
        <Input id="sc-units" value={text} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} onChange={(e) => { setText(e.target.value); setLetters("auto"); }} className="h-14 rounded-none border-0 px-5 text-[21px] focus-visible:ring-0" />
        {v && <div className="overflow-x-auto border-t border-line px-5 py-4 text-[24px]" tabIndex={0} role="group" aria-label={s.title}><MathLine sides={v.sides.map((x) => x.node)} lang={lang} /></div>}
      </Panel>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">{s.examples}</span>
        {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => { setText(e); setOwn({}); setLetters("auto"); }} className="h-8 cursor-pointer rounded-md border border-line bg-surface px-2.5 hover:border-cat">{e}</button>)}
      </div>
      {error && <ErrorNote>{s.errors[error.why]}{error.what && (error.why === "number" || error.why === "name") ? `: ${error.what}` : ""}</ErrorNote>}
      {v && (
        <div role="status" className={cn("flex gap-3 rounded-md border-2 bg-surface px-5 py-4", v.state === "open" || v.state === "unit" ? "border-line" : good ? "border-ok" : "border-err")}>
          {(v.state === "ok" || v.state === "bad" || v.state === "sum") && <span className={cn("mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full", good ? "bg-ok-soft text-ok" : "bg-err-soft text-err")}>{good ? <Check size={18} strokeWidth={2.6} aria-hidden /> : <X size={18} strokeWidth={2.6} aria-hidden />}</span>}
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-[19px] font-bold">{v.state === "ok" ? s.ok : v.state === "unit" ? s.unit : v.state === "open" ? s.open : s.bad}</p>
            {v.state === "sum" ? v.sides.filter((x) => x.trouble).map((x, i) => <p key={i} className="text-[15px]">{trouble(x)}</p>)
              : v.state === "ok" || v.state === "unit" ? <p className="font-mono text-[15px]">{say(v.sides[0].dim!)}</p>
              : v.state === "bad" && (
                <>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 font-mono text-[15px]">
                    {v.sides.map((x, i) => <div key={i} className="contents"><dt className="font-sans text-muted">{i ? s.right : s.left}</dt><dd>{say(x.dim!)}</dd></div>)}
                  </dl>
                  <p className="text-[15px]">{s.factor(dimText(v.off!))}</p>
                </>
              )}
            {v.numbers && <p className="text-[15px]">{v.numbers.ok ? s.numbersOk : s.numbers(inUnit(v.numbers.left, v.sides[0].dim!), inUnit(v.numbers.right, v.sides[0].dim!))}</p>}
            {v.state === "ok" && scaled.length > 0 && <p className="text-[15px]">{s.scaled(scaled.map((l) => { const u = parseUnit(l.unit)!; return u.off ? `${l.unit} + ${show(u.off, lang)} = K` : `1 ${l.unit} = ${show(u.f, lang)} ${nameOf(u.d) ?? dimText(u.d)}`; }).join(", "))}</p>}
          </div>
        </div>
      )}
      {v?.unsure || letters !== "auto" ? (
        <div className="flex flex-wrap items-center gap-3 text-sm"><span>{s.after}</span>
          <Segmented size="sm" label={s.after} value={letters === "auto" ? (v?.sides.some((x) => JSON.stringify(x.node).includes('"qty"')) ? "units" : "symbols") : letters} onChange={(x) => setLetters(x)} options={[{ value: "units", label: s.asUnits }, { value: "symbols", label: s.asSymbols }]} />
        </div>
      ) : null}
      {v && v.letters.length > 0 && (
        <Panel title={s.letters}>
          <ul>
            {v.letters.map((l) => (
              <li key={l.name} className="grid grid-cols-[52px_minmax(0,1fr)_150px] items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                <span className="text-center text-[19px]"><MathLetter n={l.name} /></span>
                <div className="min-w-0">
                  <label htmlFor={`sc-u-${l.name}`} className="text-[15px]">{l.meaning?.[lang] || (l.unit.trim() && !l.dim ? s.badUnit : l.dim ? "" : s.unknown)}<span className="sr-only"> {l.name}</span></label>
                  {l.others.length > 0 && (
                    <p className="flex flex-wrap gap-x-2 text-[13px] text-muted">{s.also}
                      {l.others.map((o) => <button key={o.unit} type="button" onClick={() => setOwn({ ...own, [l.name]: o.unit })} className="min-h-6 cursor-pointer underline decoration-line-strong underline-offset-4 hover:text-ink">{o.name[lang]}</button>)}
                    </p>
                  )}
                </div>
                <Input id={`sc-u-${l.name}`} value={l.unit} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={(l.unit.trim() !== "" && !l.dim) || undefined} onChange={(e) => setOwn({ ...own, [l.name]: e.target.value })} className="h-10 font-mono" />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="text-[13px] text-muted">{s.limit}</p>
    </div>
  );
}
