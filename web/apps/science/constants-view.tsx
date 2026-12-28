"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/field";
import { CONSTANTS, GROUPS, type Constant } from "./constants";
import { MathLetter } from "./math";
import { raised } from "./units";

const S = {
  de: { search: "Konstante suchen", none: "Keine Konstante gefunden.", exact: "exakt", copy: (n: string) => `${n} kopieren`, note: "Werte nach CODATA 2022 (NIST). „Exakt“ heißt: durch Definition festgelegt. Drei Punkte stehen für weitere Nachkommastellen." },
  en: { search: "Search constants", none: "No constant found.", exact: "exact", copy: (n: string) => `Copy ${n}`, note: "Values from CODATA 2022 (NIST). “Exact” means fixed by definition. Three dots stand for more decimals." },
};
/** Fixed by definition, but with more digits than anyone needs. */
const LONGER = new Set(["hbar", "sigma", "wien", "R", "F", "Vm", "Vm1"]);
const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const digits = (c: Constant, lang: string) => {
  const [m, e] = c.v.split("e");
  const [w, f] = m.split(".");
  const whole = w.length > 4 ? w.replace(/\B(?=(\d{3})+$)/g, "\u202f") : w;
  return `${whole}${f ? `${lang === "de" ? "," : "."}${f}` : ""}${LONGER.has(c.id) ? "…" : ""}${e ? ` · 10${raised(+e)}` : ""}`;
};

export function Constants() {
  const { lang } = useLang();
  const s = S[lang];
  const [q, setQ] = useState("");
  const words = norm(q).split(/\s+/).filter(Boolean);
  const found = CONSTANTS.filter((c) => { const t = norm(`${c.name.de} ${c.name.en} ${c.sym} ${c.words} ${c.unit}`); return words.every((w) => t.includes(w)); });
  return (
    <div className="flex max-w-[820px] flex-col gap-4">
      <div className="relative">
        <Search size={17} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <Input type="search" aria-label={s.search} placeholder={s.search} value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
      </div>
      {(Object.keys(GROUPS) as Constant["group"][]).filter((g) => found.some((c) => c.group === g)).map((g) => (
        <section key={g} className="overflow-hidden rounded-md border border-line bg-surface">
          <h2 className="border-b border-line bg-surface-2 px-5 py-2 text-[14px] font-bold">{GROUPS[g][lang]}</h2>
          <ul>
            {found.filter((c) => c.group === g).map((c) => (
              <li key={c.id} className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line px-4 py-2 last:border-0 sm:grid-cols-[44px_minmax(0,1fr)_minmax(0,1.1fr)_auto]">
                <span className="text-center text-[18px]"><MathLetter n={c.sym} /></span>
                <span className="min-w-0 text-[15px] leading-tight">{c.name[lang]}</span>
                <span className="text-[15px] tabular-nums max-sm:col-start-2 max-sm:row-start-2">{digits(c, lang)}{c.unit === "1" ? "" : ` ${c.unit}`}{c.exact && <span className="ml-2 text-[12px] text-muted">{s.exact}</span>}</span>
                <CopyButton iconOnly size="iconSm" variant="ghost" label={s.copy(c.name[lang])} text={lang === "de" ? c.v.replace(".", ",") : c.v} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!found.length && <p className="text-muted">{s.none}</p>}
      <p className="text-[13px] text-muted">{s.note}</p>
    </div>
  );
}
