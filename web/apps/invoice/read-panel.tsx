"use client";

import { useEffect, useRef, useState } from "react";
import { FileDown } from "lucide-react";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { pdfLines, renderThumb } from "@/apps/pdf/lib";
import { ibanOk, type Invoice } from "./parse";
import type { S } from "./strings";
import { readAmount } from "./text";

type Strings = (typeof S)["de"];
type Props = { v: Invoice; pdf?: Blob; scan: boolean; s: Strings; lang: Locale; onSave: () => void; onChange: (v: Invoice, field: string) => void };

/** An ordinary PDF invoice: the values plumari found, open to correction, next to the page they come from. */
export function ReadPanel({ v, pdf, scan, s, lang, onSave, onChange }: Props) {
  const amount = (n: number) => (Number.isFinite(n) ? new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) : "");
  // The tax list came from the page and no longer fits once an amount is changed by hand.
  const sum = (k: "net" | "tax" | "gross" | "payable") => (t: string) => {
    const n = readAmount(t);
    if (Object.is(n, v.sums[k])) return;
    onChange({ ...v, taxes: [], sums: { ...v.sums, [k]: n, ...(k === "gross" ? { payable: n, prepaid: 0 } : {}) } }, k);
  };
  return (
    <Panel
      kind="output"
      title={`${s.types[v.type] ?? s.types["380"]} ${v.number}`}
      meta={<span className="truncate">{s.read}</span>}
      actions={<Button size="sm" variant="primary" onClick={onSave}><FileDown size={16} aria-hidden />{s.asTable}</Button>}
    >
      <div className="grid gap-6 p-5 md:grid-cols-[260px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-snug text-muted">{scan ? s.scanHint : s.readHint}</p>
          <Text id="iv-seller" label={s.seller} value={v.seller.name} onDone={(t) => onChange({ ...v, seller: { ...v.seller, name: t } }, "seller")} />
          <Text id="iv-number" label={s.invoiceNo} value={v.number} onDone={(t) => onChange({ ...v, number: t }, "number")} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-1 xl:grid-cols-2">
            <Field label={s.date} htmlFor="iv-date"><Input id="iv-date" type="date" className="px-2" value={v.date} onChange={(e) => onChange({ ...v, date: e.target.value }, "date")} /></Field>
            <Field label={s.due} htmlFor="iv-due"><Input id="iv-due" type="date" className="px-2" value={v.due} onChange={(e) => onChange({ ...v, due: e.target.value }, "due")} /></Field>
          </div>
          <Text id="iv-gross" label={`${s.amount} (${v.currency})`} value={amount(v.sums.gross)} decimal onDone={sum("gross")} />
          {v.sums.prepaid > 0 && <Text id="iv-due" label={s.payable} value={amount(v.sums.payable)} decimal onDone={sum("payable")} />}
          <div className="grid grid-cols-2 gap-3">
            <Text id="iv-net" label={s.net} value={amount(v.sums.net)} decimal onDone={sum("net")} />
            <Text id="iv-tax" label={s.vat} value={amount(v.sums.tax)} decimal onDone={sum("tax")} />
          </div>
          <Text id="iv-iban" label="IBAN" value={v.pay.iban.replace(/(.{4})/g, "$1 ").trim()} bad={!!v.pay.iban && !ibanOk(v.pay.iban)} onDone={(t) => onChange({ ...v, pay: { ...v.pay, iban: t.replace(/\s/g, "").toUpperCase() } }, "iban")} />
        </div>
        {pdf && <Pages pdf={pdf} label={s.pageOf} />}
      </div>
    </Panel>
  );
}

/** Takes the value over when the field is left or Enter is pressed, so half a number is never checked. */
function Text({ id, label, value, onDone, decimal, bad }: { id: string; label: string; value: string; onDone: (t: string) => void; decimal?: boolean; bad?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const done = () => {
    if (draft !== null && draft.trim() !== value) onDone(draft.trim());
    setDraft(null);
  };
  return (
    <Field label={label} htmlFor={id}>
      <Input id={id} value={draft ?? value} inputMode={decimal ? "decimal" : undefined} autoComplete="off" spellCheck={false} aria-invalid={bad || undefined} className={decimal ? "tabular-nums" : undefined} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} />
    </Field>
  );
}

function Pages({ pdf, label }: { pdf: Blob; label: (n: number) => string }) {
  const [n, setN] = useState(1);
  useEffect(() => {
    let on = true;
    pdfLines(pdf, 0).then((d) => on && setN(Math.min(d.pages, 6)), () => {});
    return () => {
      on = false;
    };
  }, [pdf]);
  return (
    <div className="flex max-h-[760px] flex-col gap-3 overflow-y-auto rounded-sm border border-line bg-surface-2 p-2" tabIndex={0} role="region" aria-label={label(1)}>
      {Array.from({ length: n }, (_, i) => <Page key={i} pdf={pdf} i={i} label={label(i + 1)} />)}
    </div>
  );
}

function Page({ pdf, i, label }: { pdf: Blob; i: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    // Drawn wider than shown, so small print stays readable.
    if (ref.current) renderThumb(pdf, i, ref.current, 900).catch(() => {});
  }, [pdf, i]);
  return <canvas ref={ref} role="img" aria-label={label} className="h-auto w-full bg-white" />;
}
