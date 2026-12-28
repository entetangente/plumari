"use client";

import { useId, useState } from "react";
import { Search } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { CopyButton } from "@/components/ui/copy-button";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { equation, FORMULAS, TOPICS, type Formula, type Subject } from "./formulas";
import { plain, show, typed, useKept } from "./format";
import { MathLetter, MathLine } from "./math";
import { find, wayTo } from "./solve";

const S = {
  de: { search: "Formel suchen", none: "Keine Formel gefunden.", list: "Formeln", subject: "Fach", subjects: { physics: "Physik", chemistry: "Chemie", biology: "Biologie" }, wanted: "Gesucht", missing: (n: string) => `Es fehlt noch: ${n}`, bad: (n: string) => `Keine Zahl: ${n}`, nothing: "Mit diesen Werten gibt es keine Lösung.", way: "Umgestellt", with: "Mit", unit: (n: string) => `Einheit für ${n}` },
  en: { search: "Search formulas", none: "No formula found.", list: "Formulas", subject: "Subject", subjects: { physics: "Physics", chemistry: "Chemistry", biology: "Biology" }, wanted: "Looking for", missing: (n: string) => `Still missing: ${n}`, bad: (n: string) => `Not a number: ${n}`, nothing: "There is no solution for these values.", way: "Rearranged", with: "With", unit: (n: string) => `Unit for ${n}` },
};
const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const hay = new Map(FORMULAS.map((f) => [f.id, norm([f.name.de, f.name.en, f.eq, f.words ?? "", TOPICS[f.topic].de, TOPICS[f.topic].en, ...Object.values(f.vars).flatMap((v) => [v.name.de, v.name.en])].join(" "))]));

/** Choose a formula, fill in what is known, read off the rest. */
export function Formulas({ subject }: { subject?: Subject }) {
  const { lang } = useLang();
  const s = S[lang];
  const [own, setOwn] = useKept<Subject>("formulas:subject", "physics");
  const sub = subject ?? own;
  // What belongs to the subject first stands first, borrowed formulas follow.
  const all = FORMULAS.filter((f) => f.subjects.includes(sub)).sort((a, b) => a.subjects.indexOf(sub) - b.subjects.indexOf(sub));
  const [q, setQ] = useState("");
  const [id, setId] = useKept(`formulas:${sub}`, all[0].id);
  const [ownIds, setOwnIds] = useState<Record<string, string>>({});
  const now = subject ? id : (ownIds[sub] ?? all[0].id);
  const pick = (x: string) => { if (subject) setId(x); else setOwnIds((o) => ({ ...o, [sub]: x })); };
  const words = norm(q).split(/\s+/).filter(Boolean);
  const found = all.filter((f) => words.every((w) => hay.get(f.id)!.includes(w)));
  const topics = [...new Set(found.map((f) => f.topic))];
  const f = all.find((x) => x.id === now) ?? all[0];
  return (
    <div className="flex flex-col gap-4">
      {!subject && <Segmented label={s.subject} value={sub} onChange={setOwn} options={(["physics", "chemistry", "biology"] as const).map((value) => ({ value, label: s.subjects[value] }))} className="self-start" />}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[272px_minmax(0,1fr)]">
        <div className="formula-list flex min-w-0 flex-col overflow-hidden rounded-md border border-line bg-surface">
          <div className="relative border-b border-line p-2">
            <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-muted" />
            <Input type="search" aria-label={s.search} placeholder={s.search} value={q} onChange={(e) => setQ(e.target.value)} className="h-10 pl-9"
              onKeyDown={(e) => { if (e.key === "Enter" && found[0]) pick(found[0].id); }} />
          </div>
          <nav aria-label={s.list} className="max-h-[260px] overflow-y-auto p-2 lg:max-h-[max(420px,calc(100dvh-260px))]">
            {topics.map((t) => (
              <div key={t} className="mb-2">
                <h2 className="px-2 py-1 text-[12px] font-semibold text-muted">{TOPICS[t][lang]}</h2>
                <ul>
                  {found.filter((x) => x.topic === t).map((x) => (
                    <li key={x.id}>
                      <button type="button" aria-current={x.id === f.id ? "true" : undefined} onClick={() => pick(x.id)} className={cn("w-full cursor-pointer rounded-[9px_0_9px_9px] px-2 py-1.5 text-left text-[14px] leading-snug", x.id === f.id ? "bg-cat-tint font-semibold text-cat" : "hover:bg-surface-2")}>{x.name[lang]}</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {!found.length && <p className="px-2 py-3 text-sm text-muted">{s.none}</p>}
          </nav>
        </div>
        <Work key={f.id} f={f} />
      </div>
    </div>
  );
}

type In = { x: string; v: Record<string, string>; u: Record<string, string> };
function Work({ f }: { f: Formula }) {
  const { lang } = useLang();
  const s = S[lang];
  const uid = useId();
  const keys = Object.keys(f.vars);
  const open = keys.filter((k) => wayTo(f, k));
  const [st, set] = useKept<In>(`formula:${f.id}`, { x: open[0], v: Object.fromEntries(keys.flatMap((k) => (f.vars[k].start !== undefined ? [[k, plain(Number(f.vars[k].start), lang)]] : []))), u: {} });
  const unit = (k: string) => st.u[k] ?? f.vars[k].units[0];
  const known = keys.filter((k) => k !== st.x);
  const values = Object.fromEntries(known.map((k) => [k, typed(st.v[k] ?? "", lang)]));
  const missing = known.filter((k) => !(st.v[k] ?? "").trim());
  const bad = known.filter((k) => !missing.includes(k) && !Number.isFinite(values[k]));
  const given = Object.fromEntries(known.map((k) => [k, { v: values[k], unit: unit(k) }]));
  const result = missing.length || bad.length ? NaN : find(f, st.x, given, unit(st.x));
  const way = wayTo(f, st.x)!;
  const { left, right } = equation(f);
  const direct = left.k === "var" && left.n === st.x;
  const label = (u: string) => (u === "1" ? "–" : u);
  const names = (l: string[]) => l.map((k) => f.vars[k].name[lang]).join(", ");

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Panel>
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <h2 className="text-[19px] font-bold">{f.name[lang]}</h2>
          <div className="overflow-x-auto py-1 text-[25px]" tabIndex={0} role="group" aria-label={f.name[lang]}><MathLine sides={[left, right]} lang={lang} /></div>
          {f.note && <p className="text-[13px] text-muted">{f.note[lang]}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold">{s.wanted}</span>
            <Segmented size="sm" label={s.wanted} value={st.x} options={open.map((value) => ({ value, label: <span className="inline-flex items-center" title={f.vars[value].name[lang]}><span aria-hidden><MathLetter n={value} /></span><span className="sr-only">{f.vars[value].name[lang]}</span></span> }))}
              // The value just found stays, so the way back can be tried at once.
              onChange={(x) => set((o) => ({ ...o, x, v: Number.isFinite(result) ? { ...o.v, [o.x]: plain(result, lang, 8) } : o.v }))} />
          </div>
          <div className="flex flex-col gap-2.5">
            {known.map((k) => (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(90px,150px)_118px] items-center gap-2">
                <label htmlFor={`${uid}${k}`} className="flex min-w-0 items-center gap-2 text-[15px]"><span className="w-10 shrink-0 text-center text-[17px]"><MathLetter n={k} /></span><span className="min-w-0 leading-tight">{f.vars[k].name[lang]}</span></label>
                <Input id={`${uid}${k}`} inputMode="decimal" autoComplete="off" value={st.v[k] ?? ""} aria-invalid={bad.includes(k) || undefined} onChange={(e) => { const v = e.target.value; set((o) => ({ ...o, v: { ...o.v, [k]: v } })); }} className="h-10 text-right tabular-nums" />
                {unitField(k)}
              </div>
            ))}
          </div>
        </div>
      </Panel>
      <Panel kind="output" title={<span className="flex items-center gap-2"><MathLetter n={st.x} />{f.vars[st.x].name[lang]}</span>} actions={Number.isFinite(result) ? <CopyButton size="sm" text={plain(result, lang)} /> : null}>
        <div className="flex flex-col gap-3 px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <p role="status" className={cn("min-w-0 flex-1 [overflow-wrap:anywhere]", Number.isFinite(result) ? "text-[30px] leading-tight font-bold tabular-nums" : "text-[15px] text-muted")}>
              {Number.isFinite(result) ? show(result, lang) : bad.length ? s.bad(names(bad)) : missing.length ? s.missing(names(missing)) : s.nothing}
            </p>
            <div className="w-[118px]">{unitField(st.x)}</div>
          </div>
          {!direct && (
            <div className="border-t border-line pt-3">
              <p className="text-[13px] font-semibold text-muted">{s.way}</p>
              <div className="overflow-x-auto py-1 text-[20px]" tabIndex={0} role="group" aria-label={s.way}><MathLine sides={[{ k: "var", n: st.x }, way]} lang={lang} /></div>
            </div>
          )}
          {f.fixed && (
            <p className="text-[13px] text-muted">
              {s.with}{" "}
              {Object.entries(f.fixed).map(([n, [v, u, name]], i) => <span key={n}>{i > 0 && ", "}<MathLetter n={n} /> = {show(v, lang, 9)}{u === "1" ? "" : ` ${u}`} ({name[lang]})</span>)}
            </p>
          )}
        </div>
      </Panel>
    </div>
  );

  function unitField(k: string) {
    const { units, name } = f.vars[k];
    if (units.length === 1) return <span className="block px-3 text-[15px] text-muted">{units[0] === "1" ? "" : units[0]}</span>;
    return <Select aria-label={s.unit(name[lang])} value={unit(k)} onChange={(e) => { const u = e.target.value; set((o) => ({ ...o, u: { ...o.u, [k]: u } })); }} className="h-10">{units.map((u) => <option key={u} value={u}>{label(u)}</option>)}</Select>;
  }
}
