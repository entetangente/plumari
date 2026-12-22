"use client";

import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Pin, PinOff, Plus, TriangleAlert, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Stat } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { conform } from "@/platform/conform";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { afterFixed, inflation, loan, readText, saving, typed, type Loan, type LoanSolve, type Saving, type SaveSolve } from "./engine";
import { LineChart, type Series } from "./chart";
import { S, type Strings } from "./strings";

/** plumari finanzen: loans with a real schedule, saving with a goal, inflation. Two versions can be compared. */
type Mode = "loan" | "save" | "inflation";
type LoanIn = Record<"amount" | "rate" | "payment" | "years" | "repay" | "fixed" | "extra" | "later", string> & { by: LoanSolve; start: string; once: { month: string; amount: string }[] };
type SaveIn = Record<"start" | "monthly" | "rate" | "years" | "goal" | "grow" | "inflation" | "tax" | "free", string> & { solve: SaveSolve };
type St = { mode: string; cur: string; loan: LoanIn; save: SaveIn; infl: { amount: string; rate: string; years: string }; keptLoan: LoanIn | null; keptSave: SaveIn | null; read: boolean };
const APP = "finance";
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const initial = (mode: string = "loan", lang = "en"): St => {
  const k = (a: string, b: string) => (lang === "de" ? a : b);
  return {
    mode, cur: k("EUR", "USD"),
    loan: { amount: k("250.000", "250,000"), rate: k("3,8", "3.8"), by: "repay", repay: "2", payment: k("1.200", "1,200"), years: "20", fixed: "10", extra: "0", later: "5", start: thisMonth(), once: [] },
    save: { solve: "final", start: k("1.000", "1,000"), monthly: "150", rate: "5", years: "20", goal: k("100.000", "100,000"), grow: "0", inflation: "2", tax: "0", free: "0" },
    infl: { amount: k("1.000", "1,000"), rate: "2", years: "20" }, keptLoan: null, keptSave: null, read: false,
  };
};
const PRIMARY = "var(--s-calc)", SECOND = "var(--s-dev)", QUIET = "var(--muted)";

const CURRENCIES = ["EUR", "CHF", "USD", "GBP"];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
function cleanLoan(base: LoanIn, x: unknown): LoanIn {
  const l = conform(base, x), once = (x as Partial<LoanIn> | null)?.once;
  if (!["payment", "term", "repay"].includes(l.by)) l.by = base.by;
  if (!MONTH.test(l.start)) l.start = base.start;
  return { ...l, once: Array.isArray(once) ? once.slice(0, 200).map((o) => conform({ month: "", amount: "" }, o)) : [] };
}
function cleanSave(base: SaveIn, x: unknown): SaveIn {
  const v = conform(base, x);
  return ["final", "monthly", "years", "rate"].includes(v.solve) ? v : { ...v, solve: base.solve };
}
function clean(x: unknown, d: St): St {
  const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
  return {
    mode: typeof o.mode === "string" ? o.mode : d.mode, cur: CURRENCIES.includes(o.cur!) ? o.cur! : d.cur, read: o.read === true,
    loan: cleanLoan(d.loan, o.loan), save: cleanSave(d.save, o.save), infl: conform(d.infl, o.infl),
    keptLoan: o.keptLoan ? cleanLoan(d.loan, o.keptLoan) : null, keptSave: o.keptSave ? cleanSave(d.save, o.keptSave) : null,
  };
}

/** "3 years 4 months" from a number of months. */
const span = (s: Strings, months: number) => s.endIn(Math.floor(months / 12), Math.round(months % 12));
const monthsFrom = (start: string, month: string) => {
  const [a, b] = start.split("-").map(Number), [c, d] = month.split("-").map(Number);
  return (c - a) * 12 + (d - b) + 1;
};

function In({ id, label, value, unit, hint, onChange, bad, className }: { id: string; label: string; value: string; unit?: string; hint?: string; onChange: (v: string) => void; bad?: boolean; className?: string }) {
  return (
    <Field label={label} htmlFor={id} hint={hint} className={cn("min-w-0", className)}>
      <span className="relative"><Input id={id} inputMode="decimal" value={value} aria-invalid={bad || undefined} onChange={(e) => onChange(e.target.value)} className={cn("tabular-nums", unit && "pr-10")} />{unit && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">{unit}</span>}</span>
    </Field>
  );
}

export default function FinanceApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s: Strings = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry, lang), migrate: (x) => clean(x, initial(entry, lang)) });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const mode = (["loan", "save", "inflation"].includes(st.mode) ? st.mode : "loan") as Mode;
  const L = (p: Partial<LoanIn>, key?: string) => patch({ loan: { ...st.loan, ...p } }, key);
  const V = (p: Partial<SaveIn>, key?: string) => patch({ save: { ...st.save, ...p } }, key);
  const [open, setOpen] = useState<number[]>([]);

  const cash = useMemo(() => new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-US", { style: "currency", currency: st.cur }), [lang, st.cur]);
  const whole = useMemo(() => new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-US", { style: "currency", currency: st.cur, maximumFractionDigits: 0 }), [lang, st.cur]);
  const pct = (n: number, d = 2) => (n / 100).toLocaleString(lang, { style: "percent", maximumFractionDigits: d });
  const sym = cash.formatToParts(1).find((p) => p.type === "currency")!.value;
  const delta = (d: number, f: (n: number) => string) => (Math.abs(d) < 0.005 ? null : s.than(`${d > 0 ? "+" : "−"}${f(Math.abs(d))}`));

  const toLoan = (i: LoanIn): Loan => {
    const big = (v: string) => typed(v, lang), small = (v: string) => typed(v, lang, true);
    return { amount: big(i.amount), rate: small(i.rate), by: i.by, payment: big(i.payment), years: small(i.years), repay: small(i.repay), fixed: small(i.fixed) || 0, extra: big(i.extra) || 0, start: i.start, once: i.once.map((o) => ({ month: /^\d{4}-\d{2}$/.test(o.month) ? monthsFrom(i.start, o.month) : 0, amount: big(o.amount) || 0 })) };
  };
  const toSave = (i: SaveIn): Saving => {
    const big = (v: string) => typed(v || "0", lang), small = (v: string) => typed(v || "0", lang, true);
    return { solve: i.solve, start: big(i.start), monthly: big(i.monthly), rate: small(i.rate), years: small(i.years), goal: big(i.goal), grow: small(i.grow), inflation: small(i.inflation), tax: small(i.tax), free: big(i.free) };
  };
  const li = toLoan(st.loan);
  const lr = loan(li);
  const bare = !lr.error && lr.extra > 0 ? loan({ ...li, extra: 0, once: [] }) : null;
  const keptLoan = st.keptLoan ? loan(toLoan(st.keptLoan)) : null;
  const si = toSave(st.save);
  const sr = saving(si);
  const keptSave = st.keptSave ? saving(toSave(st.keptSave)) : null;
  const later = typed(st.loan.later, lang, true);

  const date = (n: number) => { const [y, m] = st.loan.start.split("-").map(Number); return new Date(y, m - 1 + n - 1, 1); };
  const my = (d: Date) => d.toLocaleDateString(lang, { month: "short", year: "numeric" });
  const loanYears = (() => {
    const out: { y: number; from: number; to: number; paid: number; interest: number; principal: number; extra: number; left: number }[] = [];
    for (const m of lr.months) {
      const y = Math.ceil(m.n / 12);
      if (!out[y - 1]) out.push({ y, from: m.n, to: m.n, paid: 0, interest: 0, principal: 0, extra: 0, left: 0 });
      const r = out[y - 1];
      r.to = m.n; r.paid += m.payment; r.interest += m.interest; r.principal += m.principal; r.extra += m.extra; r.left = m.left;
    }
    return out;
  })();

  const loanChart = () => {
    const longest = Math.max(lr.months.length, bare?.months.length ?? 0, keptLoan?.months.length ?? 0);
    const x = Array.from({ length: Math.ceil(longest / 12) + 1 }, (_, i) => i);
    const line = (r: typeof lr, amount: number) => x.map((y) => (y === 0 ? amount : (r.months[y * 12 - 1]?.left ?? (y === Math.ceil(r.months.length / 12) ? 0 : null))));
    const series: Series[] = [{ name: s.debt, color: PRIMARY, values: line(lr, li.amount), area: true }];
    if (keptLoan && !keptLoan.error) series.push({ name: s.kept, color: QUIET, values: line(keptLoan, toLoan(st.keptLoan!).amount), dashed: true });
    else if (bare && !bare.error) series.push({ name: s.without, color: QUIET, values: line(bare, li.amount), dashed: true });
    return <LineChart x={x} series={series} label={s.debt} xLabel={(v) => String(date(1).getFullYear() + Math.floor((date(1).getMonth() + v * 12) / 12))} money={(n) => whole.format(n)} lang={lang} mark={li.fixed > 0 ? { x: li.fixed, label: st.loan.fixed && s.fixed.replace(/ (in Jahren|for \(years\))$/, "") } : undefined} />;
  };
  const saveChart = () => {
    const x = sr.rows.map((r) => r.n);
    const series: Series[] = [{ name: s.value, color: PRIMARY, values: sr.rows.map((r) => r.value), area: true }, { name: s.paid, color: SECOND, values: sr.rows.map((r) => r.paid) }];
    if (keptSave && !keptSave.error) series.push({ name: s.kept, color: QUIET, values: x.map((_, i) => keptSave.rows[i]?.value ?? keptSave.rows.at(-1)!.value), dashed: true });
    return <LineChart x={x} series={series} label={s.value} xLabel={(v) => s.yearN(v.toLocaleString(lang, { maximumFractionDigits: 1 })).replace(/^\S+ /, x.length > 12 ? "" : "$&")} money={(n) => whole.format(n)} lang={lang} />;
  };

  const ii = { amount: typed(st.infl.amount, lang), rate: typed(st.infl.rate, lang, true), years: typed(st.infl.years, lang, true) };
  const iOk = Object.values(ii).every(Number.isFinite) && ii.years > 0 && ii.years <= 200 && ii.rate > -100;
  const ir = iOk ? inflation(ii.amount, ii.rate, ii.years) : null;

  const csv = () => {
    const n = (v: number) => v.toFixed(2).replace(".", lang === "de" ? "," : ".");
    const sep = lang === "de" ? ";" : ",";
    const rows = mode === "loan"
      ? [[s.monthCol, s.paidCol, s.intPart, s.principal, s.extraCol, s.debt], ...lr.months.map((m) => { const d = date(m.n); return [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, n(m.payment), n(m.interest), n(m.principal), n(m.extra), n(m.left)]; })]
      : [[s.year, s.paid, s.gains, s.balance, s.real], ...sr.rows.map((r) => [String(+r.n.toFixed(2)), n(r.paid), n(r.value - r.paid), n(r.value), n(r.real)])];
    return rows.map((r) => r.join(sep)).join("\r\n");
  };
  const hasTable = (mode === "loan" && !lr.error) || (mode === "save" && !sr.error);
  const onOpen = (f: FileIn) => {
    const r = readText(f.text);
    if (!r) return;
    const show = (v: unknown) => (typeof v === "number" ? v.toLocaleString(lang, { maximumFractionDigits: 3 }) : (v as string));
    const vals = Object.fromEntries(Object.entries(r.value).map(([k, v]) => [k, show(v)]));
    const next = (o: St): St => (r.mode === "loan" ? { ...o, mode: "loan", read: true, loan: { ...initial("loan", lang).loan, fixed: "0", ...vals } } : { ...o, mode: "save", read: true, save: { ...initial("save", lang).save, ...vals } });
    if (docs.active.updated === 0) docs.store.set(next);
    else docs.store.newDoc(next(initial(r.mode, lang)));
  };
  const errText = (e: string) => (e === "never" ? s.never : e === "unreachable" ? s.unreachable : s.input);
  const isBad = (v: string) => v.trim() !== "" && !Number.isFinite(typed(v, lang));

  const pinned = mode === "loan" ? st.keptLoan : st.keptSave;
  const pinBtn = mode !== "inflation" && (
    <Button size="sm" variant={pinned ? "ghost" : "secondary"} onClick={() => patch(mode === "loan" ? { keptLoan: pinned ? null : st.loan } : { keptSave: pinned ? null : st.save })}>{pinned ? <PinOff size={16} aria-hidden /> : <Pin size={16} aria-hidden />}{pinned ? s.drop : s.compare}</Button>
  );
  const th = "px-3 py-2 text-right font-semibold whitespace-nowrap first:text-left";
  const td = "px-3 py-1.5 text-right tabular-nums whitespace-nowrap first:text-left";
  const follow = afterFixed(li, lr, later);

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", ".txt"]}
      onOpen={onOpen}
      share={() => ({ ...st, read: false })}
      next={hasTable ? "table" : null}
      toTray={() => (hasTable ? { name: `${s.modes[mode]}.csv`, mime: "text/csv", text: csv() } : null)}
      exports={hasTable ? [{ id: "csv", label: s.csv, run: () => downloadText("\uFEFF" + csv(), `${s.modes[mode].toLowerCase().replace(/\s+/g, "-")}.csv`, "text/csv") }] : []}
      commands={(["loan", "save", "inflation"] as const).map((m) => ({ id: `mode-${m}`, label: s.modes[m], run: () => patch({ mode: m }) }))}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented label={s.mode} value={mode} onChange={(v) => patch({ mode: v })} options={(["loan", "save", "inflation"] as const).map((v) => ({ value: v, label: s.modes[v] }))} />
          <Select aria-label={s.currency} value={st.cur} onChange={(e) => patch({ cur: e.target.value })} className="h-10 w-[104px]">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>
        </div>
        {st.read && mode !== "inflation" && <p className="flex items-center gap-2 rounded-md bg-cat-tint px-4 py-2.5 text-sm"><span className="flex-1">{s.read}</span><Button size="iconSm" variant="ghost" aria-label="OK" onClick={() => docs.store.setQuiet((o) => ({ ...o, read: false }))}><X size={16} /></Button></p>}
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <section className="flex min-w-0 flex-col gap-4 rounded-md border border-line bg-surface p-4 sm:p-5">
            {mode === "loan" && (
              <>
                <div className="grid grid-cols-2 items-end gap-3">
                  <In id="fi-a" label={s.amount} unit={sym} value={st.loan.amount} bad={!(li.amount > 0)} onChange={(v) => L({ amount: v }, "amount")} />
                  <In id="fi-r" label={s.rate} unit="%" value={st.loan.rate} bad={!(li.rate >= 0)} onChange={(v) => L({ rate: v }, "rate")} />
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-semibold">{s.by}</span>
                  <Segmented label={s.by} value={st.loan.by} onChange={(by) => L({ by })} options={(["repay", "payment", "term"] as const).map((v) => ({ value: v, label: s.bys[v] }))} className="self-start" />
                  {st.loan.by === "repay" && <In id="fi-t" label={s.repay} unit="%" value={st.loan.repay} onChange={(v) => L({ repay: v }, "repay")} />}
                  {st.loan.by === "payment" && <In id="fi-p" label={s.payment} unit={sym} value={st.loan.payment} onChange={(v) => L({ payment: v }, "payment")} />}
                  {st.loan.by === "term" && <In id="fi-y" label={s.years} value={st.loan.years} onChange={(v) => L({ years: v }, "years")} />}
                </div>
                <div className="grid grid-cols-2 items-start gap-3">
                  <In id="fi-f" label={s.fixed} hint={s.fixedHint} value={st.loan.fixed} onChange={(v) => L({ fixed: v }, "fixed")} />
                  <Field label={s.start} htmlFor="fi-s"><Input id="fi-s" type="month" value={st.loan.start} onChange={(e) => e.target.value && L({ start: e.target.value }, "start")} /></Field>
                </div>
                <In id="fi-x" label={s.extra} unit={sym} value={st.loan.extra} bad={isBad(st.loan.extra)} onChange={(v) => L({ extra: v }, "extra")} />
                <div className="flex flex-col gap-2 border-t border-line pt-3">
                  <span className="text-sm font-semibold">{s.once}</span>
                  {st.loan.once.map((o, i) => (
                    <div key={i} className="flex gap-2">
                      <Input type="month" aria-label={`${s.when} ${i + 1}`} value={o.month} min={st.loan.start} onChange={(e) => L({ once: st.loan.once.map((q, k) => (k === i ? { ...q, month: e.target.value } : q)) }, `om${i}`)} className="min-w-0 flex-1" />
                      <Input inputMode="decimal" aria-label={`${s.sum} ${i + 1}`} value={o.amount} onChange={(e) => L({ once: st.loan.once.map((q, k) => (k === i ? { ...q, amount: e.target.value } : q)) }, `oa${i}`)} className="min-w-0 flex-1 tabular-nums" />
                      <Button variant="ghost" size="icon" className="size-11" aria-label={`${s.remove} ${i + 1}`} onClick={() => L({ once: st.loan.once.filter((_, k) => k !== i) })}><X size={16} /></Button>
                    </div>
                  ))}
                  <Button size="sm" className="self-start" onClick={() => { const d = date(25); L({ once: [...st.loan.once, { month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, amount: lang === "de" ? "10.000" : "10,000" }] }); }}><Plus size={16} aria-hidden />{s.addOnce}</Button>
                </div>
                <p className="text-[13px] text-muted">{s.note}</p>
              </>
            )}
            {mode === "save" && (
              <>
                <div className="flex flex-col gap-2"><span className="text-sm font-semibold">{s.solve}</span><Segmented label={s.solve} value={st.save.solve} onChange={(solve) => V({ solve })} options={(["final", "monthly", "years", "rate"] as const).map((v) => ({ value: v, label: s.solves[v] }))} className="self-start" /></div>
                <div className="grid grid-cols-2 items-end gap-3">
                  {st.save.solve !== "final" && <In id="fs-g" label={s.goal} unit={sym} value={st.save.goal} className="col-span-2" onChange={(v) => V({ goal: v }, "goal")} />}
                  <In id="fs-s" label={s.begin} unit={sym} value={st.save.start} onChange={(v) => V({ start: v }, "start")} />
                  {st.save.solve !== "monthly" && <In id="fs-m" label={s.perMonth} unit={sym} value={st.save.monthly} onChange={(v) => V({ monthly: v }, "monthly")} />}
                  {st.save.solve !== "rate" && <In id="fs-r" label={s.ret} unit="%" value={st.save.rate} onChange={(v) => V({ rate: v }, "rate")} />}
                  {st.save.solve !== "years" && <In id="fs-y" label={s.years.replace(/^Laufzeit/, "Dauer").replace(/^Term/, "Duration")} value={st.save.years} onChange={(v) => V({ years: v }, "years")} />}
                </div>
                <details className="border-t border-line pt-3">
                  <summary className="cursor-pointer text-[15px] font-semibold">{s.more}</summary>
                  <div className="mt-3 grid grid-cols-2 items-end gap-3">
                    <In id="fs-d" label={s.grow} unit="%" value={st.save.grow} onChange={(v) => V({ grow: v }, "grow")} />
                    <In id="fs-i" label={s.infl} unit="%" value={st.save.inflation} onChange={(v) => V({ inflation: v }, "infl")} />
                    <In id="fs-t" label={s.tax} unit="%" value={st.save.tax} onChange={(v) => V({ tax: v }, "tax")} />
                    <In id="fs-f" label={s.free} unit={sym} value={st.save.free} onChange={(v) => V({ free: v }, "free")} />
                  </div>
                </details>
                <p className="text-[13px] text-muted">{s.warnRate}</p>
              </>
            )}
            {mode === "inflation" && (
              <div className="grid grid-cols-2 items-end gap-3">
                <In id="in-a" label={s.iAmount} unit={sym} value={st.infl.amount} className="col-span-2" onChange={(v) => patch({ infl: { ...st.infl, amount: v } }, "ia")} />
                <In id="in-r" label={s.infl} unit="%" value={st.infl.rate} onChange={(v) => patch({ infl: { ...st.infl, rate: v } }, "ir")} />
                <In id="in-y" label={s.iYears} value={st.infl.years} onChange={(v) => patch({ infl: { ...st.infl, years: v } }, "iy")} />
              </div>
            )}
          </section>

          <div className="flex min-w-0 flex-col gap-4">
            {mode === "loan" && (lr.error ? <Problem text={errText(lr.error)} /> : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Stat big label={s.monthly} value={cash.format(lr.payment)} sub={keptLoan && delta(lr.payment - keptLoan.payment, (n) => cash.format(n))} />
                  <Stat label={s.end} value={my(date(lr.months.length))} sub={<>{span(s, lr.months.length)}{keptLoan && !keptLoan.error && lr.months.length !== keptLoan.months.length && <><br />{s.than(`${lr.months.length > keptLoan.months.length ? "+" : "−"}${span(s, Math.abs(lr.months.length - keptLoan.months.length))}`)}</>}</>} />
                  <Stat label={s.interest} value={whole.format(lr.interest)} sub={keptLoan && !keptLoan.error && delta(lr.interest - keptLoan.interest, (n) => whole.format(n))} />
                  {lr.leftAtFixed != null && <Stat label={s.left(st.loan.fixed)} value={whole.format(lr.leftAtFixed)} sub={keptLoan?.leftAtFixed != null && delta(lr.leftAtFixed - keptLoan.leftAtFixed, (n) => whole.format(n))} />}
                </div>
                {bare && !bare.error && <p className="rounded-md bg-ok-soft px-4 py-3 text-[15px] font-medium">{s.saves(whole.format(bare.interest - lr.interest), span(s, bare.months.length - lr.months.length))}</p>}
                <Panel kind="output" title={s.chart} actions={pinBtn}>
                  <div className="flex flex-col gap-5 p-4">
                    {loanChart()}
                    <Parts title={s.parts} total={whole.format(lr.total)} parts={[{ name: s.loanPart, v: li.amount, color: SECOND }, { name: s.intPart, v: lr.interest, color: PRIMARY }]} money={(n) => whole.format(n)} pct={(n) => pct(n, 0)} />
                  </div>
                </Panel>
                {!!lr.leftAtFixed && (
                  <div className="flex flex-wrap items-end gap-4 rounded-md border border-line bg-surface p-4">
                    <In id="fi-l" label={s.followRate} unit="%" value={st.loan.later} className="w-[200px]" onChange={(v) => L({ later: v }, "later")} />
                    <p className="min-w-[220px] flex-1 text-[15px]">{follow != null ? s.follow(pct(later), cash.format(follow), cash.format(lr.payment)) : s.input}</p>
                  </div>
                )}
              </>
            ))}
            {mode === "save" && (sr.error ? <Problem text={errText(sr.error)} /> : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {si.solve !== "final" && sr.solved != null && <Stat big label={si.solve === "monthly" ? s.needM : si.solve === "years" ? s.needY : s.needR} value={si.solve === "monthly" ? cash.format(sr.solved) : si.solve === "years" ? span(s, Math.round(sr.solved * 12)) : pct(sr.solved)} />}
                  <Stat big={si.solve === "final"} label={si.tax > 0 ? s.after : s.final} value={whole.format(sr.net)} sub={keptSave && !keptSave.error && delta(sr.net - keptSave.net, (n) => whole.format(n))} />
                  <Stat label={s.paid} value={whole.format(sr.paid)} />
                  <Stat label={s.gains} value={whole.format(sr.net - sr.paid)} sub={sr.tax > 0 ? `${s.tax}: ${whole.format(sr.tax)}` : undefined} />
                  <Stat label={s.real} value={whole.format(sr.real)} sub={`${s.infl}: ${pct(si.inflation)}`} />
                </div>
                <Panel kind="output" title={s.chart} actions={pinBtn}><div className="p-4">{saveChart()}</div></Panel>
              </>
            ))}
            {mode === "inflation" && (!ir ? <Problem text={s.input} /> : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Stat big label={s.worth(st.infl.years)} value={cash.format(ir.worth)} />
                  <Stat label={s.needed} value={cash.format(ir.needed)} />
                  <Stat label={s.loss} value={pct(ir.loss * 100, 1)} />
                  {ir.half != null && <Stat label={s.half} value={span(s, Math.round(ir.half * 12))} />}
                </div>
                <Panel kind="output" title={s.power}><div className="p-4"><LineChart x={Array.from({ length: Math.floor(ii.years) + 1 }, (_, i) => i)} series={[{ name: s.power, color: PRIMARY, area: true, values: Array.from({ length: Math.floor(ii.years) + 1 }, (_, i) => ii.amount / (1 + ii.rate / 100) ** i) }]} label={s.power} xLabel={(v) => String(v)} money={(n) => cash.format(n)} lang={lang} /></div></Panel>
              </>
            ))}
          </div>
        </div>

        {hasTable && (
          <Panel title={s.table}>
            <div tabIndex={0} role="region" aria-label={s.table} className="max-h-[480px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface-2 text-muted">
                  {mode === "loan" ? <tr><th className={th}>{s.year}</th><th className={th}>{s.paidCol}</th><th className={th}>{s.intPart}</th><th className={th}>{s.principal}</th>{lr.extra > 0 && <th className={th}>{s.extraCol}</th>}<th className={th}>{s.debt}</th></tr>
                    : <tr><th className={th}>{s.year}</th><th className={th}>{s.paid}</th><th className={th}>{s.gains}</th><th className={th}>{s.balance}</th><th className={th}>{s.real}</th></tr>}
                </thead>
                <tbody className="divide-y divide-line">
                  {mode === "loan" ? loanYears.map((r) => (
                    <Fragment key={r.y}>
                      <tr className="font-medium">
                        <td className={td}><button type="button" aria-expanded={open.includes(r.y)} onClick={() => setOpen((o) => (o.includes(r.y) ? o.filter((v) => v !== r.y) : [...o, r.y]))} className="inline-flex min-h-8 items-center gap-1.5">{open.includes(r.y) ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}{r.y}<span className="font-normal text-muted">{my(date(r.to))}</span></button></td>
                        <td className={td}>{cash.format(r.paid)}</td><td className={td}>{cash.format(r.interest)}</td><td className={td}>{cash.format(r.principal)}</td>{lr.extra > 0 && <td className={td}>{cash.format(r.extra)}</td>}<td className={td}>{cash.format(r.left)}</td>
                      </tr>
                      {open.includes(r.y) && lr.months.slice(r.from - 1, r.to).map((m) => (
                        <tr key={m.n} className="bg-surface-2 text-muted"><td className={cn(td, "pl-9")}>{my(date(m.n))}</td><td className={td}>{cash.format(m.payment)}</td><td className={td}>{cash.format(m.interest)}</td><td className={td}>{cash.format(m.principal)}</td>{lr.extra > 0 && <td className={td}>{cash.format(m.extra)}</td>}<td className={td}>{cash.format(m.left)}</td></tr>
                      ))}
                    </Fragment>
                  )) : sr.rows.slice(1).map((r) => <tr key={r.n}><td className={td}>{r.n.toLocaleString(lang, { maximumFractionDigits: 1 })}</td><td className={td}>{cash.format(r.paid)}</td><td className={td}>{cash.format(r.value - r.paid)}</td><td className={td}>{cash.format(r.value)}</td><td className={td}>{cash.format(r.real)}</td></tr>)}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>
    </AppFrame>
  );
}

function Problem({ text }: { text: string }) {
  return <p role="alert" className="flex items-start gap-2 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-[15px]"><TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0 text-warn" />{text}</p>;
}
function Parts({ title, total, parts, money, pct }: { title: string; total: string; parts: { name: string; v: number; color: string }[]; money: (n: number) => string; pct: (n: number) => string }) {
  const sum = parts.reduce((a, p) => a + p.v, 0) || 1;
  return (
    <div>
      <p className="mb-2 flex justify-between text-sm"><span className="font-semibold">{title}</span><span className="font-semibold tabular-nums">{total}</span></p>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>{parts.filter((p) => p.v > 0).map((p) => <span key={p.name} style={{ width: `${(p.v / sum) * 100}%`, background: p.color }} />)}</div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">{parts.map((p) => <li key={p.name} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: p.color }} />{p.name} <span className="text-muted tabular-nums">{money(p.v)}, {pct((p.v / sum) * 100)}</span></li>)}</ul>
    </div>
  );
}
