"use client";

import { useRef } from "react";
import { flushSync } from "react-dom";
import { Delete } from "lucide-react";
import { Panel } from "@/components/tool/panel";
import { CopyButton } from "@/components/ui/copy-button";
import { Segmented } from "@/components/ui/segmented";
import { useLang } from "@/components/providers/lang";
import { cn } from "@/lib/utils";
import { read, work } from "./expr";
import { plain, show, useKept } from "./format";

const S = {
  de: { title: "Rechner", field: "Rechnung", angle: "Winkel", deg: "Grad", rad: "Bogenmaß", history: "Verlauf", none: "Hier stehen deine letzten Rechnungen. Ein Klick holt eine zurück.", clear: "Verlauf leeren", bad: "Das lässt sich noch nicht ausrechnen.", undefined: "Dafür gibt es kein Ergebnis.", hint: "Du kannst auch einfach tippen. Enter rechnet aus.", keys: "Tasten" },
  en: { title: "Calculator", field: "Calculation", angle: "Angles", deg: "Degrees", rad: "Radians", history: "History", none: "Your last calculations appear here. A click brings one back.", clear: "Clear history", bad: "This cannot be worked out yet.", undefined: "There is no result for this.", hint: "You can simply type, too. Enter works it out.", keys: "Keys" },
};
type Key = { t?: string; label?: React.ReactNode; name?: { de: string; en: string }; look?: keyof typeof LOOK; act?: "equals" | "back" | "clear" };
const LOOK = {
  num: "border-line bg-surface hover:border-cat",
  op: "border-line bg-surface-2 text-[19px] hover:border-cat",
  fn: "border-line bg-surface-2 text-[15px] hover:border-cat",
  go: "border-transparent bg-cat-solid text-[20px] font-bold text-on-cat hover:brightness-110 dark:bg-cat",
};
const fn = (t: string, label: React.ReactNode, de?: string, en?: string): Key => ({ t, label, look: "fn", ...(de && en ? { name: { de, en } } : {}) });
const op = (t: string, de?: string, en?: string, label?: React.ReactNode): Key => ({ t, label, look: "op", ...(de && en ? { name: { de, en } } : {}) });
// The spoken name starts with what stands on the key, so that voice control finds it.
const SCI: Key[] = [
  fn("sin(", "sin", "sin, Sinus", "sin, sine"), fn("cos(", "cos", "cos, Kosinus", "cos, cosine"), fn("tan(", "tan", "tan, Tangens", "tan, tangent"),
  fn("asin(", <span>sin<sup>−1</sup></span>, "sin−1, Arkussinus", "sin−1, inverse sine"), fn("acos(", <span>cos<sup>−1</sup></span>, "cos−1, Arkuskosinus", "cos−1, inverse cosine"), fn("atan(", <span>tan<sup>−1</sup></span>, "tan−1, Arkustangens", "tan−1, inverse tangent"),
  fn("ln(", "ln", "ln, Natürlicher Logarithmus", "ln, natural logarithm"), fn("log(", "lg", "lg, Zehnerlogarithmus", "lg, logarithm to base 10"), fn("e^(", <span>e<sup>x</sup></span>, "ex, e hoch", "ex, e to the power of"),
  fn("√(", "√", "Wurzel", "square root"), fn("^2", "x²", "x², hoch zwei", "x², squared"), fn("^", <span>x<sup>y</sup></span>, "xy, hoch", "xy, to the power of"),
  fn("π", "π", "Pi", "pi"), fn("!", "n!", "n!, Fakultät", "n!, factorial"), fn("%", "%", "Prozent", "percent"),
];
const MAIN: Key[] = [
  { act: "clear", label: "C", look: "op", name: { de: "Alles löschen", en: "Clear all" } }, op("(", "Klammer auf", "open bracket"), op(")", "Klammer zu", "close bracket"), op("÷", "geteilt durch", "divided by"),
  { t: "7" }, { t: "8" }, { t: "9" }, op("×", "mal", "times"), { t: "4" }, { t: "5" }, { t: "6" }, op("-", "minus", "minus", "−"), { t: "1" }, { t: "2" }, { t: "3" }, op("+", "plus", "plus"),
  { t: "0" }, { t: ",", name: { de: "Komma", en: "decimal point" } }, { act: "back", label: <Delete size={19} aria-hidden />, look: "op", name: { de: "Letztes Zeichen löschen", en: "Delete last character" } }, { act: "equals", label: "=", look: "go", name: { de: "ist gleich", en: "equals" } },
];
type Past = { text: string; value: number };
const constants = { e: Math.E };

export function Calculator() {
  const { lang } = useLang();
  const s = S[lang];
  const [text, setText] = useKept("calc:text", "");
  const [deg, setDeg] = useKept("calc:deg", true);
  const [past, setPast] = useKept<Past[]>("calc:past", []);
  const field = useRef<HTMLInputElement>(null);
  /** a result stands in the field: a digit starts afresh, an operator goes on with it */
  const fresh = useRef(false);
  const pos = useRef<number | null>(null);
  const dec = lang === "de" ? "," : ".";

  let value: number | null = null;
  try { if (text.trim()) value = work(read(text, { lang, letters: "symbols" }).node, constants, deg); } catch { value = null; }

  /** New text with the caret behind what was put in, at once, so that fast typing goes on in the field. */
  const write = (t: string, at: number) => {
    flushSync(() => setText(t));
    pos.current = at;
    field.current?.focus();
    field.current?.setSelectionRange(at, at);
  };
  const put = (t: string) => {
    const f = field.current;
    const keep = !fresh.current || /^[-+×÷^!%]/.test(t);
    fresh.current = false;
    // Without a caret in the field the key goes to the end.
    const active = document.activeElement === f && f;
    const from = keep ? (active ? active.selectionStart ?? text.length : pos.current ?? text.length) : 0;
    const to = keep ? (active ? active.selectionEnd ?? from : from) : text.length;
    write(text.slice(0, from) + t + text.slice(to), from + t.length);
  };
  const equals = () => {
    if (value === null || !Number.isFinite(value)) return;
    const v = value;
    setPast((p) => [{ text: text.trim(), value: v }, ...p.filter((x) => x.text !== text.trim())].slice(0, 30));
    const r = plain(v, lang);
    write(r, r.length);
    fresh.current = true;
  };
  const back = () => {
    fresh.current = false;
    const at = pos.current ?? text.length;
    // A function name goes as a whole, as it came.
    const n = /(?:a?(?:sin|cos|tan)|ln|log|√|e\^)\($/.exec(text.slice(0, at))?.[0].length ?? 1;
    write(text.slice(0, Math.max(0, at - n)) + text.slice(at), Math.max(0, at - n));
  };

  const act = { equals, back, clear: () => { fresh.current = false; write("", 0); } };
  const button = (k: Key) => (
    <button key={k.name?.[lang] ?? String(k.t)} type="button" aria-label={k.name?.[lang]} onMouseDown={(e) => e.preventDefault()} onClick={() => (k.act ? act[k.act]() : put(k.t === "," ? dec : k.t!))}
      className={cn("flex h-12 min-w-0 cursor-pointer items-center justify-center rounded-sm border text-[17px] font-medium transition-colors active:translate-y-px", LOOK[k.look ?? "num"])}>
      {k.t === "," ? dec : k.label ?? k.t}
    </button>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-w-0 flex-col gap-3">
        <Panel kind="output" title={s.title} titleFor="sc-calc" actions={<Segmented size="sm" label={s.angle} value={deg ? "deg" : "rad"} onChange={(v) => setDeg(v === "deg")} options={[{ value: "deg", label: s.deg }, { value: "rad", label: s.rad }]} />}>
          <input id="sc-calc" ref={field} value={text} autoComplete="off" autoCorrect="off" spellCheck={false} aria-describedby="sc-calc-out"
            onChange={(e) => { fresh.current = false; pos.current = e.target.selectionStart; setText(e.target.value); }}
            onSelect={(e) => (pos.current = e.currentTarget.selectionStart)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || (e.key === "=" && !e.metaKey && !e.ctrlKey)) { e.preventDefault(); equals(); }
              else if (e.key === "Escape") { e.preventDefault(); setText(""); }
              else if (fresh.current && /^[\d.,(√πa-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) { e.currentTarget.select(); fresh.current = false; }
            }}
            className="w-full bg-transparent px-5 pt-5 pb-1 text-right font-mono text-[22px] outline-none" />
          <p id="sc-calc-out" role="status" className="min-h-[58px] px-5 pb-4 text-right font-mono text-[34px] leading-tight font-bold tabular-nums [overflow-wrap:anywhere]">
            {!text.trim() ? <span className="text-subtle">0</span> : value === null ? <span className="font-sans text-[15px] font-normal text-muted">{s.bad}</span> : Number.isFinite(value) ? show(value, lang, 12) : <span className="font-sans text-[15px] font-normal text-muted">{s.undefined}</span>}
          </p>
        </Panel>
        <div role="group" aria-label={s.keys} className="grid grid-cols-1 gap-3 sm:grid-cols-[3fr_4fr]">
          <div className="grid grid-cols-3 gap-1.5">{SCI.map(button)}</div>
          <div className="grid grid-cols-4 gap-1.5">{MAIN.map(button)}</div>
        </div>
        <p className="text-[13px] text-muted">{s.hint}</p>
      </div>
      <Panel title={s.history} actions={past.length ? <button type="button" className="px-2 text-sm text-muted underline-offset-4 hover:underline" onClick={() => setPast([])}>{s.clear}</button> : null}>
        {past.length ? (
          <ul className="max-h-[440px] overflow-y-auto py-1">
            {past.map((p) => (
              <li key={p.text} className="flex items-center gap-1 pr-2 hover:bg-surface-2">
                <button type="button" onClick={() => { fresh.current = false; write(p.text, p.text.length); }} className="min-w-0 flex-1 cursor-pointer px-4 py-2 text-left font-mono text-[13px]">
                  <span className="block truncate text-muted">{p.text}</span>
                  <span className="block truncate text-[15px] font-semibold">{show(p.value, lang, 12)}</span>
                </button>
                <CopyButton iconOnly size="iconSm" variant="ghost" text={plain(p.value, lang)} />
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-3 text-sm text-muted">{s.none}</p>}
      </Panel>
    </div>
  );
}
