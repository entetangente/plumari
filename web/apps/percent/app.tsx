"use client";

import { Plus, Pin, Trash2, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Stat } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { readPref, writePref } from "@/platform/prefs";
import type { Command } from "@/platform/commands";
import { oneOf } from "@/platform/conform";
import { cents, neutralNum, parseNum } from "@/lib/number";
import { csvCell } from "@/lib/csv";
import { nf } from "@/tools/_shared";
import { GradesPanel, gradeSummary, initialGrades, migrateGrades, type Grades } from "./grades-panel";
import { discount, itemsFromCsv, margin, percent, vat, type Item, type PKind } from "./calc";

/**
 * plumari prozente & preise: percentages, VAT invoices with several rates, chained discounts,
 * margin and markup, grade averages. Results can be pinned to a sheet per document and exported as CSV.
 */
export type Mode = "percent" | "vat" | "discount" | "margin" | "grades";
type St = {
  mode: Mode;
  currency: string;
  p: { kind: PKind; a: string; b: string };
  vat: { kind: "net" | "gross"; items: Item[] };
  disc: { price: string; steps: string[]; off: string };
  mar: { by: "price" | "margin" | "markup"; cost: string; price: string; pct: string };
  grades: Grades;
  pins: { label: string; value: string }[];
};

const APP = "percent";
let seq = 0;
const iid = () => `i${Date.now().toString(36)}${seq++}`;
const initial = (mode: Mode = "percent"): St => ({
  mode,
  currency: readPref("percent:currency", "EUR"),
  p: { kind: "of", a: "19", b: "250" },
  vat: { kind: "net", items: [{ id: "i1", label: "", amount: "100", rate: "19" }] },
  disc: { price: "249,90", steps: ["20"], off: "" },
  mar: { by: "price", cost: "60", price: "99", pct: "40" },
  grades: initialGrades(),
  pins: [],
});

/** Bring stored or shared state up to date. Types are checked by the platform, fixed choices here. */
const migrate = (x: unknown): St => {
  const b = initial();
  const o = { ...b, ...(x as Partial<St>) };
  const p = { ...b.p, ...o.p };
  const v = { ...b.vat, ...o.vat };
  const m = { ...b.mar, ...o.mar };
  return {
    ...o,
    mode: oneOf(o.mode, ["percent", "vat", "discount", "margin", "grades"], "percent"),
    currency: oneOf(o.currency, CURRENCIES, "EUR"),
    p: { ...p, kind: oneOf(p.kind, ["of", "is", "change", "plus", "minus"], "of") },
    vat: { kind: oneOf(v.kind, ["net", "gross"], "net"), items: Array.isArray(v.items) && v.items.length ? v.items : b.vat.items },
    mar: { ...m, by: oneOf(m.by, ["price", "margin", "markup"], "price") },
    grades: migrateGrades(o.grades),
    pins: Array.isArray(o.pins) ? o.pins.filter((q) => typeof q?.label === "string" && typeof q?.value === "string") : [],
  };
};
const CURRENCIES = ["EUR", "CHF", "USD", "GBP"] as const;

const S = {
  en: {
    modes: { percent: "Percent", vat: "VAT", discount: "Discount", margin: "Margin", grades: "Grades" },
    mode: "Calculation",
    kinds: { of: "X % of Y", is: "X is ? % of Y", change: "Change", plus: "Y + X %", minus: "Y − X %" },
    words: { of: ["", "% of", ""], is: ["", "is what % of", ""], change: ["From", "to", ""], plus: ["", "% added to", ""], minus: ["", "% taken off", ""] },
    result: "Result",
    formula: "How it is calculated",
    pin: "Pin result",
    pins: "Sheet",
    pinsEmpty: "Pin results here to collect them. The sheet is saved with the document.",
    sum: "Sum of amounts",
    exportCsv: "Sheet as CSV",
    currency: "Currency",
    amountIs: "Amounts are",
    net: "Net",
    gross: "Gross",
    item: "Item",
    itemPh: (n: number) => `Item ${n}`,
    amount: "Amount",
    rate: "Rate %",
    vat: "VAT",
    sheetHead: ["Calculation", "Result"],
    addItem: "Add item",
    remove: "Remove",
    totalNet: "Net total",
    totalGross: "Gross total",
    vatAt: (r: string) => `VAT ${r} %`,
    invoiceCsv: "Items as CSV",
    price: "Original price",
    steps: "Discounts in %",
    addStep: "Add discount",
    stepHint: "Several discounts are applied one after another, not added up.",
    off: "Then minus an amount",
    final: "You pay",
    saved: "You save",
    effective: "Effective discount",
    by: "Find",
    byPrice: "Margin from price",
    byMargin: "Price for a margin",
    byMarkup: "Price for a markup",
    cost: "Cost",
    sell: "Selling price (net)",
    marginPct: "Margin %",
    markupPct: "Markup %",
    profit: "Profit",
    margin: "Margin",
    markup: "Markup",
    marginHint: "Margin is profit relative to the price, markup is profit relative to the cost.",
  },
  de: {
    modes: { percent: "Prozent", vat: "MwSt.", discount: "Rabatt", margin: "Marge", grades: "Noten" },
    mode: "Rechnung",
    kinds: { of: "X % von Y", is: "X sind ? % von Y", change: "Veränderung", plus: "Y + X %", minus: "Y − X %" },
    words: { of: ["", "% von", ""], is: ["", "sind wie viel % von", ""], change: ["Von", "auf", ""], plus: ["", "% Aufschlag auf", ""], minus: ["", "% Abzug von", ""] },
    result: "Ergebnis",
    formula: "So wird gerechnet",
    pin: "Ergebnis merken",
    pins: "Rechenblatt",
    pinsEmpty: "Merke dir Ergebnisse, um sie hier zu sammeln. Das Blatt wird mit dem Dokument gespeichert.",
    sum: "Summe der Beträge",
    exportCsv: "Rechenblatt als CSV",
    currency: "Währung",
    amountIs: "Beträge sind",
    net: "Netto",
    gross: "Brutto",
    item: "Position",
    itemPh: (n: number) => `Position ${n}`,
    amount: "Betrag",
    rate: "Satz %",
    vat: "MwSt.",
    sheetHead: ["Rechnung", "Ergebnis"],
    addItem: "Position hinzufügen",
    remove: "Entfernen",
    totalNet: "Summe netto",
    totalGross: "Summe brutto",
    vatAt: (r: string) => `MwSt. ${r} %`,
    invoiceCsv: "Positionen als CSV",
    price: "Ursprünglicher Preis",
    steps: "Rabatte in %",
    addStep: "Rabatt hinzufügen",
    stepHint: "Mehrere Rabatte werden nacheinander abgezogen, nicht addiert.",
    off: "Danach Betrag abziehen",
    final: "Du zahlst",
    saved: "Du sparst",
    effective: "Rabatt insgesamt",
    by: "Gesucht",
    byPrice: "Marge aus Preis",
    byMargin: "Preis für Marge",
    byMarkup: "Preis für Aufschlag",
    cost: "Einkauf",
    sell: "Verkaufspreis (netto)",
    marginPct: "Marge %",
    markupPct: "Aufschlag %",
    profit: "Gewinn",
    margin: "Marge",
    markup: "Aufschlag",
    marginHint: "Die Marge bezieht den Gewinn auf den Preis, der Aufschlag auf den Einkauf.",
  },
};

export default function PercentApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry as Mode), migrate });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const set = docs.store.set;
  const up = <K extends keyof St>(k: K, v: Partial<St[K]>, key?: string) => set((o) => ({ ...o, [k]: o[k] && typeof o[k] === "object" && !Array.isArray(o[k]) ? { ...(o[k] as object), ...v } : v }), key);
  const f = nf(lang, 4);
  const money = (() => {
    const m = new Intl.NumberFormat(lang, { style: "currency", currency: st.currency });
    return (v: number) => (Number.isFinite(v) ? m.format(cents(v)) : "–");
  })();
  const pct = (v: number, sign = false) => (Number.isFinite(v) ? `${sign && v > 0 ? "+" : ""}${nf(lang, 2).format(v)} %` : "–");

  /* ---- percent ---- */
  const num = (v: string) => parseNum(v, lang);
  const bad = (v: string) => (v.trim() !== "" && !Number.isFinite(num(v))) || undefined;
  const x = num(st.p.a);
  const y = num(st.p.b);
  const pRes = percent(st.p.kind, x, y);
  const pText = st.p.kind === "is" || st.p.kind === "change" ? pct(pRes, st.p.kind === "change") : Number.isFinite(pRes) ? f.format(pRes) : "–";
  const pFormula = {
    of: `${f.format(x)} ÷ 100 × ${f.format(y)}`,
    is: `${f.format(x)} ÷ ${f.format(y)} × 100`,
    change: `(${f.format(y)} − ${f.format(x)}) ÷ |${f.format(x)}| × 100`,
    plus: `${f.format(y)} × (1 + ${f.format(x)} ÷ 100)`,
    minus: `${f.format(y)} × (1 − ${f.format(x)} ÷ 100)`,
  }[st.p.kind];
  const w = s.words[st.p.kind];

  /* ---- vat ---- */
  const bill = vat(st.vat.items, st.vat.kind, lang);

  /* ---- discount ---- */
  const price = num(st.disc.price);
  const disc = discount(price, st.disc.steps.map(num), num(st.disc.off));

  /* ---- margin ---- */
  const mar = margin(st.mar.by, num(st.mar.cost), num(st.mar.price), num(st.mar.pct));

  const main: { label: string; value: string } =
    st.mode === "percent"
      ? { label: `${s.kinds[st.p.kind]}: ${st.p.a} · ${st.p.b}`, value: pText }
      : st.mode === "vat"
        ? { label: s.totalGross, value: money(bill.gross) }
        : st.mode === "discount"
          ? { label: `${s.final} (${st.disc.price})`, value: money(disc.final) }
          : st.mode === "grades"
            ? gradeSummary(st.grades, lang)
            : { label: `${s.sell} (${st.mar.cost})`, value: money(mar.sell) };

  const pinIt = () => up("pins", [...st.pins, main] as never);
  const q = (v: string) => csvCell(v, ";");
  const sheetCsv = () => [`${s.sheetHead[0]};${s.sheetHead[1]}`, ...st.pins.map((p) => `${q(p.label)};${q(p.value)}`)].join("\n");
  // Decimal comma in German, so the file opens as numbers in a German Excel.
  const plain = (v: number) => (lang === "de" ? v.toFixed(2).replace(".", ",") : v.toFixed(2));
  const itemsCsv = () =>
    [
      [s.item, s.net, s.rate, s.vat, s.gross].join(";"),
      ...bill.valid.map((r, i) => [q(r.label || s.itemPh(i + 1)), plain(r.net), nf(lang, 4).format(r.pct), plain(r.tax), plain(r.gross)].join(";")),
    ].join("\n");
  // Numbers go into a link in a form that reads the same in both languages.
  const shareState = (): St => {
    const n = (v: string) => neutralNum(v, lang);
    return {
      ...st,
      p: { ...st.p, a: n(st.p.a), b: n(st.p.b) },
      vat: { ...st.vat, items: st.vat.items.map((i) => ({ ...i, amount: n(i.amount), rate: n(i.rate) })) },
      disc: { price: n(st.disc.price), steps: st.disc.steps.map(n), off: n(st.disc.off) },
      grades: { ...st.grades, modules: st.grades.modules.map((m) => ({ ...m, grade: n(m.grade), credits: n(m.credits) })), target: n(st.grades.target), best: n(st.grades.best), pass: n(st.grades.pass), yours: n(st.grades.yours) },
      mar: { ...st.mar, cost: n(st.mar.cost), price: n(st.mar.price), pct: n(st.mar.pct) },
    };
  };

  const commands: Command[] = [
    { id: "pin", label: s.pin, keys: "mod+enter", run: pinIt, inInputs: true },
    ...(Object.keys(s.modes) as Mode[]).map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => up("mode", m as never) })),
  ];

  const onOpen = (file: FileIn) => {
    // A CSV with an amount column becomes invoice items.
    const items = itemsFromCsv(file.text, lang).map((it) => ({ ...it, id: iid() }));
    if (items.length) docs.store.newDoc({ ...initial("vat"), vat: { kind: "net", items } }, file.name.replace(/\.[^.]+$/, ""));
  };

  const numIn = "h-12 font-mono text-lg";

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/csv", ".csv", "text/plain"]}
      onOpen={onOpen}
      share={shareState}
      shareSettings={() => ({ mode: st.mode, currency: st.currency })}
      next={st.pins.length || st.mode === "vat" ? "table" : null}
      toTray={() => (st.pins.length ? { name: "rechenblatt.csv", mime: "text/csv", text: sheetCsv() } : st.mode === "vat" ? { name: "positionen.csv", mime: "text/csv", text: itemsCsv() } : null)}
      exports={[
        ...(st.pins.length ? [{ id: "sheet", label: s.exportCsv, run: () => downloadText(sheetCsv(), "rechenblatt.csv", "text/csv") }] : []),
        ...(st.mode === "vat" ? [{ id: "items", label: s.invoiceCsv, run: () => downloadText(itemsCsv(), "positionen.csv", "text/csv") }] : []),
      ]}
      commands={commands}
      settings={
        <Field label={s.currency} htmlFor="cur">
          <Select id="cur" value={st.currency} onChange={(e) => (up("currency", e.target.value as never), writePref("percent:currency", e.target.value))} className="h-10">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <Segmented label={s.mode} value={st.mode} onChange={(m) => up("mode", m as never)} options={(Object.keys(s.modes) as Mode[]).map((m) => ({ value: m, label: s.modes[m] }))} />
        </div>
        {st.mode === "grades" ? <GradesPanel g={st.grades} lang={lang} up={(p, key) => up("grades", p, key)} /> : <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-5 rounded-md border border-line bg-surface p-5 sm:p-6">
            {st.mode === "percent" && (
              <>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={s.mode}>
                  {(Object.keys(s.kinds) as PKind[]).map((k) => (
                    <label key={k} className={`inline-flex h-10 cursor-pointer items-center rounded-sm border px-3.5 text-[15px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${st.p.kind === k ? "border-2 border-cat bg-cat-tint font-semibold" : "border-line hover:border-line-strong"}`}>
                      <input type="radio" name="pk" className="sr-only" checked={st.p.kind === k} onChange={() => up("p", { kind: k })} />
                      {s.kinds[k]}
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-lg">
                  {w[0] && <span>{w[0]}</span>}
                  <Input aria-label="X" inputMode="decimal" value={st.p.a} aria-invalid={bad(st.p.a)} onChange={(e) => up("p", { a: e.target.value }, "pa")} className={`${numIn} w-32`} />
                  <span>{w[1]}</span>
                  <Input aria-label="Y" inputMode="decimal" value={st.p.b} aria-invalid={bad(st.p.b)} onChange={(e) => up("p", { b: e.target.value }, "pb")} className={`${numIn} w-32`} />
                  {w[2] && <span>{w[2]}</span>}
                </div>
              </>
            )}

            {st.mode === "vat" && (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-semibold">{s.amountIs}</span>
                  <Segmented size="sm" label={s.amountIs} value={st.vat.kind} onChange={(k) => up("vat", { kind: k })} options={[{ value: "net", label: s.net }, { value: "gross", label: s.gross }]} />
                </div>
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left">
                    <thead>
                      <tr className="text-[13px] text-muted">
                        <th className="min-w-36 pb-2 font-semibold">{s.item}</th>
                        <th className="w-36 pb-2 font-semibold">{s.amount}</th>
                        <th className="w-24 pb-2 font-semibold">{s.rate}</th>
                        <th className="w-32 pb-2 text-right font-semibold">{st.vat.kind === "net" ? s.gross : s.net}</th>
                        <th className="w-10"><span className="sr-only">{s.remove}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {st.vat.items.map((it, i) => {
                        const r = bill.rows[i];
                        const upd = (p: Partial<Item>, key: string) => up("vat", { items: st.vat.items.map((x) => (x.id === it.id ? { ...x, ...p } : x)) }, `${key}${it.id}`);
                        return (
                          <tr key={it.id} className="border-t border-line">
                            <td className="py-2 pr-2"><Input aria-label={s.item} value={it.label} placeholder={s.itemPh(i + 1)} onChange={(e) => upd({ label: e.target.value }, "l")} className="h-10" /></td>
                            <td className="py-2 pr-2"><Input aria-label={s.amount} inputMode="decimal" value={it.amount} aria-invalid={bad(it.amount)} onChange={(e) => upd({ amount: e.target.value }, "a")} className="h-10 font-mono" /></td>
                            <td className="py-2 pr-2">
                              <Input aria-label={s.rate} list="vat-rates" inputMode="decimal" value={it.rate} aria-invalid={bad(it.rate)} onChange={(e) => upd({ rate: e.target.value }, "r")} className="h-10 font-mono" />
                            </td>
                            <td className="py-2 text-right font-mono tabular-nums">{money(st.vat.kind === "net" ? r.gross : r.net)}</td>
                            <td className="py-2 pl-1">
                              <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${it.label || s.itemPh(i + 1)}`} disabled={st.vat.items.length === 1} onClick={() => up("vat", { items: st.vat.items.filter((x) => x.id !== it.id) })}><X size={16} /></Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <datalist id="vat-rates">{[19, 7, 0, 20, 10, 8.1, 2.6].map((r) => <option key={r} value={String(r)} />)}</datalist>
                </div>
                <Button size="sm" className="self-start" onClick={() => up("vat", { items: [...st.vat.items, { id: iid(), label: "", amount: "", rate: st.vat.items.at(-1)?.rate ?? "19" }] })}><Plus size={16} aria-hidden />{s.addItem}</Button>
              </>
            )}

            {st.mode === "discount" && (
              <>
                <Field label={s.price} htmlFor="d-price"><Input id="d-price" inputMode="decimal" value={st.disc.price} aria-invalid={bad(st.disc.price)} onChange={(e) => up("disc", { price: e.target.value }, "dp")} className={`${numIn} max-w-xs`} /></Field>
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1.5 text-sm font-semibold">{s.steps}</legend>
                  {st.disc.steps.map((d, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input aria-label={`${s.steps} ${i + 1}`} inputMode="decimal" value={d} aria-invalid={bad(d)} onChange={(e) => up("disc", { steps: st.disc.steps.with(i, e.target.value) }, `ds${i}`)} className="h-11 w-28 font-mono" />
                      <span className="text-muted">%</span>
                      <span className="ml-2 font-mono text-sm text-muted">−{money(disc.cuts[i])}</span>
                      {st.disc.steps.length > 1 && <Button size="iconSm" variant="ghost" aria-label={s.remove} onClick={() => up("disc", { steps: st.disc.steps.filter((_, j) => j !== i) })}><X size={16} /></Button>}
                    </div>
                  ))}
                  <Button size="sm" className="self-start" onClick={() => up("disc", { steps: [...st.disc.steps, "10"] })}><Plus size={16} aria-hidden />{s.addStep}</Button>
                  <p className="text-[13px] text-muted">{s.stepHint}</p>
                </fieldset>
                <Field label={s.off} htmlFor="d-off"><Input id="d-off" inputMode="decimal" value={st.disc.off} aria-invalid={bad(st.disc.off)} onChange={(e) => up("disc", { off: e.target.value }, "do")} className="h-11 max-w-[180px] font-mono" placeholder="0" /></Field>
              </>
            )}

            {st.mode === "margin" && (
              <>
                <Segmented label={s.by} value={st.mar.by} onChange={(b) => up("mar", { by: b })} options={[{ value: "price", label: s.byPrice }, { value: "margin", label: s.byMargin }, { value: "markup", label: s.byMarkup }]} className="self-start" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={s.cost} htmlFor="m-cost"><Input id="m-cost" inputMode="decimal" value={st.mar.cost} aria-invalid={bad(st.mar.cost)} onChange={(e) => up("mar", { cost: e.target.value }, "mc")} className={numIn} /></Field>
                  {st.mar.by === "price" ? (
                    <Field label={s.sell} htmlFor="m-price"><Input id="m-price" inputMode="decimal" value={st.mar.price} aria-invalid={bad(st.mar.price)} onChange={(e) => up("mar", { price: e.target.value }, "mp")} className={numIn} /></Field>
                  ) : (
                    <Field label={st.mar.by === "margin" ? s.marginPct : s.markupPct} htmlFor="m-pct"><Input id="m-pct" inputMode="decimal" value={st.mar.pct} aria-invalid={bad(st.mar.pct)} onChange={(e) => up("mar", { pct: e.target.value }, "mq")} className={numIn} /></Field>
                  )}
                </div>
                <p className="text-[13px] text-muted">{s.marginHint}</p>
              </>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3" aria-live="polite">
            {st.mode === "percent" && (
              <>
                <Stat big label={s.result} value={pText} />
                <Stat label={s.formula} value={<span className="text-base font-normal">{Number.isFinite(pRes) ? `${pFormula} = ${pText.replace(" %", "")}` : "–"}</span>} />
              </>
            )}
            {st.mode === "vat" && (
              <>
                <Stat big label={s.totalGross} value={money(bill.gross)} />
                <div className="grid grid-cols-2 gap-3">
                  <Stat label={s.totalNet} value={money(bill.net)} />
                  {bill.rates.map((r) => <Stat key={r.pct} label={s.vatAt(nf(lang, 2).format(r.pct))} value={money(r.tax)} />)}
                </div>
              </>
            )}
            {st.mode === "discount" && (
              <>
                <Stat big label={s.final} value={money(disc.final)} />
                <div className="grid grid-cols-2 gap-3">
                  <Stat label={s.saved} value={money(disc.saved)} />
                  <Stat label={s.effective} value={pct(disc.effective)} />
                </div>
              </>
            )}
            {st.mode === "margin" && (
              <>
                <Stat big label={st.mar.by === "price" ? s.margin : s.sell} value={st.mar.by === "price" ? pct(mar.margin) : money(mar.sell)} />
                <div className="grid grid-cols-2 gap-3">
                  <Stat label={s.profit} value={money(mar.profit)} />
                  {st.mar.by === "margin" || st.mar.by === "price" ? <Stat label={s.markup} value={pct(mar.markup)} /> : <Stat label={s.margin} value={pct(mar.margin)} />}
                </div>
              </>
            )}
            <Button onClick={pinIt} title="⌘/Ctrl + Enter"><Pin size={16} aria-hidden />{s.pin}</Button>
          </div>
        </div>}

        {st.mode !== "grades" && <Panel
          title={s.pins}
          actions={st.pins.length > 0 ? <Button size="sm" variant="ghost" onClick={() => up("pins", [] as never)}><Trash2 size={15} aria-hidden />{lang === "de" ? "Leeren" : "Clear"}</Button> : undefined}
        >
          {st.pins.length === 0 ? (
            <p className="p-4 text-sm text-muted">{s.pinsEmpty}</p>
          ) : (
            <ul className="divide-y divide-line">
              {st.pins.map((p, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-muted">{p.label}</span>
                  <span className="font-mono font-semibold tabular-nums">{p.value}</span>
                  <Button size="iconSm" variant="ghost" aria-label={s.remove} onClick={() => up("pins", st.pins.filter((_, j) => j !== i) as never)}><X size={15} /></Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>}
      </div>
    </AppFrame>
  );
}
