"use client";

import { Check, Equal, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { show, typed, useKept } from "./format";
import { balance, fracText, molarMass, parseReaction, ReactionError, value, writeReaction, type Equation, type Species } from "./reaction";

const S = {
  de: {
    title: "Reaktionsgleichung", hint: "Schreib zum Beispiel Fe + O2 -> Fe2O3. Ladungen gehen mit ^, etwa SO4^2-.", examples: "Beispiele",
    ok: "Richtig ausgeglichen", simpler: (n: string) => `Richtig ausgeglichen, aber alle Zahlen lassen sich durch ${n} teilen`, bad: "Noch nicht ausgeglichen", right: "So stimmt sie", take: "Übernehmen",
    missing: (e: string) => `Kommt nur auf einer Seite vor: ${e}. Es fehlt ein Stoff, oder eine Formel stimmt nicht.`, none: "Mit diesen Stoffen lässt sich die Gleichung nicht ausgleichen. Es fehlt ein Stoff, oder eine Formel stimmt nicht.", many: "Hier gibt es mehr als eine Lösung, weil mehrere Reaktionen zugleich ablaufen können. Trag die Zahlen selbst ein, plumari prüft sie.",
    side: (x: string) => `${x} steht auf der falschen Seite oder wird nicht gebraucht.`,
    atoms: "Atome zählen", what: "Teilchen", left: "Links", rightSide: "Rechts", charge: "Ladung", fits: "gleich", differs: "verschieden",
    mass: "Mengen ausrechnen", massNote: "Trag bei einem Stoff ein, wie viel du hast. Die anderen Mengen gelten, wenn alles vollständig reagiert.", substance: "Stoff", molar: "Molare Masse", amount: "Menge", unit: "Einheit", from: "Bekannter Stoff",
    limit: "Geprüft wird, ob Atome und Ladung auf beiden Seiten gleich sind. Ob die Reaktion wirklich abläuft, kann plumari nicht sagen.",
    errors: { empty: "", arrow: "Es fehlt ein Pfeil zwischen den beiden Seiten. Schreib -> oder =.", side: "Auf einer Seite steht noch nichts.", element: (x: string) => `Ein Element ${x} gibt es nicht. Groß- und Kleinschreibung zählt: CO2 statt co2.`, bracket: (x: string) => `Bei ${x} passen die Klammern nicht.`, syntax: (x: string) => (x ? `${x} ist nicht lesbar.` : "Zwischen zwei Pluszeichen fehlt ein Stoff.") },
  },
  en: {
    title: "Reaction equation", hint: "Type for example Fe + O2 -> Fe2O3. Write charges with ^, as in SO4^2-.", examples: "Examples",
    ok: "Correctly balanced", simpler: (n: string) => `Correctly balanced, but every number can be divided by ${n}`, bad: "Not balanced yet", right: "This is right", take: "Use this",
    missing: (e: string) => `Only on one side: ${e}. A substance is missing, or a formula is wrong.`, none: "The equation cannot be balanced with these substances. One is missing, or a formula is wrong.", many: "There is more than one solution here, because several reactions can run at once. Enter the numbers yourself, plumari checks them.",
    side: (x: string) => `${x} is on the wrong side or not needed.`,
    atoms: "Counting atoms", what: "Particle", left: "Left", rightSide: "Right", charge: "Charge", fits: "equal", differs: "different",
    mass: "Work out amounts", massNote: "Enter how much you have of one substance. The other amounts hold if everything reacts completely.", substance: "Substance", molar: "Molar mass", amount: "Amount", unit: "Unit", from: "Known substance",
    limit: "plumari checks whether atoms and charge are the same on both sides. It cannot say whether the reaction really takes place.",
    errors: { empty: "", arrow: "There is no arrow between the two sides. Type -> or =.", side: "One side is still empty.", element: (x: string) => `There is no element ${x}. Capital letters matter: CO2, not co2.`, bracket: (x: string) => `The brackets in ${x} do not match.`, syntax: (x: string) => (x ? `${x} cannot be read.` : "A substance is missing between two plus signs.") },
  },
};
const EXAMPLES = ["Fe + O2 -> Fe2O3", "C3H8 + 5 O2 -> 3 CO2 + 4 H2O", "MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O"];

function Formula({ s, state = true }: { s: Species; state?: boolean }) {
  return <span className="whitespace-nowrap">{s.parts.map((p, i) => (p.at === "sub" ? <sub key={i}>{p.t}</sub> : p.at === "sup" ? <sup key={i}>{p.t}</sup> : <span key={i}>{p.t}</span>))}{state && s.state && <span className="text-[0.7em] text-muted"> ({s.state})</span>}</span>;
}
function Line({ eq, coefs }: { eq: Equation; coefs: string[] }) {
  const k = eq.left.length;
  const side = (l: Species[], from: number) => l.map((s, i) => <span key={i}>{i > 0 && " + "}{coefs[from + i] !== "1" && <b className="text-cat">{coefs[from + i]} </b>}<Formula s={s} /></span>);
  return <p className="text-[23px] leading-relaxed">{side(eq.left, 0)} {eq.both ? "⇌" : "→"} {side(eq.right, k)}</p>;
}

export function Reaction() {
  const { lang } = useLang();
  const s = S[lang];
  const [text, setText] = useKept("reaction:text", EXAMPLES[0]);
  const [known, setKnown] = useKept("reaction:known", { at: 0, v: "", unit: "g" });
  let eq: Equation | null = null, error = "";
  try { eq = parseReaction(text); } catch (e) {
    if (!(e instanceof ReactionError)) throw e;
    const t = s.errors[e.p.why];
    error = typeof t === "string" ? t : t(e.p.what ?? "");
  }
  const b = eq && balance(eq);
  const all = eq ? [...eq.left, ...eq.right] : [];
  const best = b?.best?.map(String);
  const why = b?.why && !b.ok ? (b.why.kind === "missing" ? s.missing(b.why.elements.join(", ")) : b.why.kind === "side" ? s.side(b.why.at.map((i) => all[i].key).join(", ")) : s[b.why.kind]) : "";

  // Amounts use the numbers that are right, not the ones that were typed.
  const nums = b?.ok ? all.map((x) => value(x.coef)) : (b?.best?.map(Number) ?? null);
  const real = all.map((x, i) => ({ x, i, m: molarMass(x) })).filter((r) => r.m > 0);
  const at = real.some((r) => r.i === known.at) ? known.at : (real[0]?.i ?? 0);
  const v = typed(known.v, lang);
  const mol = nums && real.length && v > 0 ? (known.unit === "mol" ? v : (known.unit === "mg" ? v / 1000 : v) / molarMass(all[at])) / nums[at] : NaN;

  return (
    <div className="flex max-w-[820px] flex-col gap-4">
      <Panel title={s.title} titleFor="sc-react">
        <Input id="sc-react" value={text} aria-describedby="sc-react-hint" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setText(e.target.value)} className="h-14 rounded-none border-0 px-5 text-[19px] focus-visible:ring-0" />
        {eq && <div className="border-t border-line px-5 py-3"><Line eq={eq} coefs={all.map((x) => fracText(x.coef))} /></div>}
      </Panel>
      <p id="sc-react-hint" className="text-[13px] text-muted">{s.hint}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">{s.examples}</span>
        {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => setText(e)} className="min-h-8 cursor-pointer rounded-md border border-line bg-surface px-2.5 text-left hover:border-cat">{e}</button>)}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {eq && b && (
        <div role="status" className={cn("flex gap-3 rounded-md border-2 bg-surface px-5 py-4", b.ok ? "border-ok" : "border-warn")}>
          <span className={cn("mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full", b.ok ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn")}>{b.ok ? <Check size={18} strokeWidth={2.6} aria-hidden /> : <X size={18} strokeWidth={2.6} aria-hidden />}</span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-[19px] font-bold">{b.ok ? (b.common > 1n ? s.simpler(String(b.common)) : s.ok) : s.bad}</p>
            {why && <p className="text-[15px]">{why}</p>}
            {best && (!b.ok || b.common > 1n) && (
              <>
                <p className="text-[13px] font-semibold text-muted">{s.right}</p>
                <Line eq={eq} coefs={best} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="cat" onClick={() => setText(writeReaction(eq, b.best!))}>{s.take}</Button>
                  <CopyButton size="sm" variant="secondary" text={writeReaction(eq, b.best!)} />
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {eq && b && (
        <Panel title={s.atoms}>
          <table className="w-full text-[15px]">
            <thead><tr className="border-b border-line text-left text-[13px] text-muted"><th scope="col" className="px-5 py-2 font-semibold">{s.what}</th><th scope="col" className="px-3 py-2 text-right font-semibold">{s.left}</th><th scope="col" className="w-12"><span className="sr-only">=</span></th><th scope="col" className="px-3 py-2 font-semibold">{s.rightSide}</th></tr></thead>
            <tbody>
              {b.rows.map((r) => {
                const same = r.left.n === r.right.n && r.left.d === r.right.d;
                const sign = (t: string) => (r.what === "" && !t.startsWith("-") && t !== "0" ? `+${t}` : t.replace("-", "−"));
                return (
                  <tr key={r.what} className={cn("border-b border-line last:border-0", !same && "bg-warn-soft")}>
                    <th scope="row" className="px-5 py-1.5 text-left font-semibold">{r.what || s.charge}</th>
                    <td className="px-3 py-1.5 text-right font-mono tabular-nums">{sign(fracText(r.left))}</td>
                    <td className="text-center">{same ? <Equal size={15} className="inline text-ok" aria-hidden /> : <span aria-hidden className="font-bold text-warn">≠</span>}<span className="sr-only">{same ? s.fits : s.differs}</span></td>
                    <td className="px-3 py-1.5 font-mono tabular-nums">{sign(fracText(r.right))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
      )}
      {nums && real.length > 0 && (
        <details className="group rounded-md border border-line bg-surface">
          <summary className="cursor-pointer px-5 py-3 text-[15px] font-bold">{s.mass}</summary>
          <div className="flex flex-col gap-3 border-t border-line px-5 py-4">
            <p className="text-sm text-muted">{s.massNote}</p>
            <div className="flex flex-wrap gap-2">
              <Select aria-label={s.from} value={at} onChange={(e) => setKnown({ ...known, at: +e.target.value })} className="h-10 w-auto min-w-32">{real.map((r) => <option key={r.i} value={r.i}>{r.x.key}</option>)}</Select>
              <Input aria-label={s.amount} inputMode="decimal" value={known.v} onChange={(e) => setKnown({ ...known, v: e.target.value })} className="h-10 w-32 text-right" />
              <Select aria-label={s.unit} value={known.unit} onChange={(e) => setKnown({ ...known, unit: e.target.value })} className="h-10 w-24">{["g", "mg", "mol"].map((u) => <option key={u}>{u}</option>)}</Select>
            </div>
            <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={s.mass}>
              <table className="w-full min-w-[440px] text-[15px]">
                <thead><tr className="border-b border-line text-left text-[13px] text-muted">{[s.substance, s.molar, "mol", "g"].map((h, i) => <th key={h} scope="col" className={cn("py-1.5 font-semibold", i && "text-right")}>{h}</th>)}</tr></thead>
                <tbody>
                  {real.map((r) => (
                    <tr key={r.i} className={cn("border-b border-line last:border-0", r.i === at && "font-semibold")}>
                      <th scope="row" className="py-1.5 text-left font-[inherit]"><Formula s={r.x} state={false} /></th>
                      <td className="py-1.5 text-right tabular-nums">{show(r.m, lang, 6)} g/mol</td>
                      <td className="py-1.5 text-right tabular-nums">{show(mol * nums[r.i], lang, 5)}</td>
                      <td className="py-1.5 text-right tabular-nums">{show(mol * nums[r.i] * r.m, lang, 5)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      )}
      <p className="text-[13px] text-muted">{s.limit}</p>
    </div>
  );
}
