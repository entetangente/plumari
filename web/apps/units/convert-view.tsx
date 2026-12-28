"use client";

import { ArrowLeftRight } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { parseNum } from "@/lib/number";
import { QS, convert } from "./lib";
import { S } from "./strings";

export type Pick = { q: string; from: string; to: string; value: string };
export function pickQuantity(id: string) {
  const q = QS.find((k) => k.id === id)!;
  return { q: id, from: q.units[Math.min(2, q.units.length - 1)].id, to: q.units[0].id };
}

/** One value in every unit of its quantity. `only` leaves out the quantities that do not belong where it is shown. */
export function ConvertView({ st, patch, only }: { st: Pick; patch: (p: Partial<Pick>, key?: string) => void; only?: string[] }) {
  const { lang } = useLang();
  const s = S[lang];
  const list = only ? QS.filter((k) => only.includes(k.id)) : QS;
  const q = list.find((k) => k.id === st.q) ?? list[0];
  const v = parseNum(st.value, lang);
  const nf = (n: number) => (Number.isFinite(n) ? n.toLocaleString(lang === "de" ? "de-DE" : "en-GB", { maximumSignificantDigits: 8 }) : "–");
  const res = Number.isFinite(v) ? convert(q, v, st.from, st.to) : NaN;
  const pickQ = (id: string) => patch(pickQuantity(id));
  const name = (id: string) => q.units.find((k) => k.id === id)?.name[lang] ?? id;
  return (
    <>
      <div role="group" aria-label={s.qty} className="flex flex-wrap gap-1.5">
        {list.map((k) => (
          <button key={k.id} type="button" aria-pressed={k.id === st.q} onClick={() => pickQ(k.id)}
            className={cn("h-9 rounded-md border px-3 text-sm", k.id === st.q ? "border-2 border-cat bg-cat-tint font-semibold" : "border-line bg-surface hover:border-control")}>{k.name[lang]}</button>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto_minmax(0,1.3fr)]">
        <Field label={s.value} htmlFor="u-v"><Input id="u-v" inputMode="decimal" value={st.value} onChange={(e) => patch({ value: e.target.value }, "value")} className="h-11 text-lg" /></Field>
        <Field label={s.from} htmlFor="u-f"><Select id="u-f" value={st.from} onChange={(e) => patch({ from: e.target.value })} className="h-11">{q.units.map((k) => <option key={k.id} value={k.id}>{k.name[lang]}</option>)}</Select></Field>
        <Button variant="ghost" size="icon" aria-label={s.swap} onClick={() => patch({ from: st.to, to: st.from })}><ArrowLeftRight size={18} /></Button>
        <Field label={s.to} htmlFor="u-t"><Select id="u-t" value={st.to} onChange={(e) => patch({ to: e.target.value })} className="h-11">{q.units.map((k) => <option key={k.id} value={k.id}>{k.name[lang]}</option>)}</Select></Field>
      </div>
      <Panel kind="output" title={s.result} actions={Number.isFinite(res) ? <CopyButton size="sm" text={nf(res)} /> : null}>
        <p className="px-5 pt-4 pb-1 text-[28px] leading-tight font-bold tabular-nums">{nf(res)} <span className="text-lg font-semibold text-muted">{name(st.to)}</span></p>
        <p className="px-5 pb-4 text-sm text-muted">{Number.isFinite(v) ? s.equals(st.value, name(st.from)) : s.badNumber}</p>
        <table className="w-full border-t border-line text-sm">
          <caption className="sr-only">{s.all}</caption>
          <tbody>
            {q.units.filter((k) => k.id !== st.from).map((k) => {
              const x = Number.isFinite(v) ? convert(q, v, st.from, k.id) : NaN;
              return (
                <tr key={k.id} className={cn("border-b border-line last:border-0", k.id === st.to && "bg-cat-tint")}>
            <td className="px-5 py-1.5 text-right font-mono tabular-nums">{nf(x)}</td>
            <td className="w-1/2 px-2 py-1.5"><button type="button" className="text-left hover:underline" onClick={() => patch({ to: k.id })}>{k.name[lang]}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
      {q.id === "fuel" && <p className="text-[13px] text-muted">{s.fuelNote}</p>}
      {q.id === "type" && <p className="text-[13px] text-muted">{s.typeNote}</p>}
    </>
  );
}
