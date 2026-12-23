"use client";

import { Plus, X } from "lucide-react";
import { Stat } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import type { Locale } from "@/lib/i18n";
import { parseNum } from "@/lib/number";
import { average, bavarian, cut, gradeWord, needed, SCALES, type Module } from "./grades";

export type Grades = { view: "avg" | "convert"; modules: Module[]; target: string; best: string; pass: string; yours: string };
let seq = 0;
const row = (name = "", grade = "", credits = ""): Module => ({ id: `g${Date.now().toString(36)}${seq++}`, name, grade, credits });
export const initialGrades = (): Grades => ({ view: "avg", modules: [row(), row(), row()], target: "", best: "6", pass: "4", yours: "" });

/** Rows and numbers from links and older versions, brought into shape. */
export function migrateGrades(x: Partial<Grades> | undefined): Grades {
  const d = initialGrades();
  const str = (v: unknown, or: string) => (typeof v === "string" ? v.slice(0, 200) : or);
  const list = (Array.isArray(x?.modules) ? x.modules : []).filter((m) => m && typeof m === "object").slice(0, 200);
  return {
    view: x?.view === "convert" ? "convert" : "avg",
    modules: list.length ? list.map((m) => ({ ...row(str(m.name, ""), str(m.grade, ""), str(m.credits, "")) })) : d.modules,
    target: str(x?.target, ""), best: str(x?.best, d.best), pass: str(x?.pass, d.pass), yours: str(x?.yours, ""),
  };
}

const S = {
  en: {
    view: "Grades", avg: "Average", convert: "Convert a grade from abroad",
    module: "Module", ph: (n: number) => `Module ${n}`, grade: "Grade", credits: "ECTS", add: "Add module", remove: "Remove",
    hint: "Leave the grade empty if a module is still ahead of you. Leave out modules without a grade.",
    target: "Grade you are aiming for", result: "Average", none: "Enter at least one grade.",
    onPaper: (g: string) => `On the certificate usually ${g}`, cutHint: "Most examination rules keep the first decimal and drop the rest, without rounding.",
    done: "Graded", open: "Still open", modules: (n: string) => `${n} ${n === "1" ? "module" : "modules"}`, ects: (n: string) => `${n} ECTS`,
    need: "Needed in the open modules", needText: (t: string) => `This average or better gets you to ${t}.`, safe: "Any pass", safeText: (t: string) => `You reach ${t} as long as you pass everything.`, out: "Out of reach", outText: (t: string) => `Even 1.0 in all open modules is not enough for ${t}.`, noOpen: "Add your open modules without a grade to see what you still need.",
    wrong: "Marked rows are not counted. Grades go from 1.0 to 6.0.",
    country: "Country", own: "Other scale", best: "Best possible grade", pass: "Lowest pass", yours: "Your grade", german: "German grade", bad: "Your grade has to lie between the best grade and the lowest pass.",
    formula: "Modified Bavarian formula: 1 + 3 × (best − yours) ÷ (best − lowest pass).", formulaHint: "Your university decides about recognition and rounding. Check the scale on your certificate, some countries use several.",
  },
  de: {
    view: "Noten", avg: "Notenschnitt", convert: "Note aus dem Ausland umrechnen",
    module: "Modul", ph: (n: number) => `Modul ${n}`, grade: "Note", credits: "ECTS", add: "Modul hinzufügen", remove: "Entfernen",
    hint: "Lass die Note leer, wenn ein Modul noch vor dir liegt. Unbenotete Module lässt du weg.",
    target: "Wunschnote für den Abschluss", result: "Notenschnitt", none: "Trag mindestens eine Note ein.",
    onPaper: (g: string) => `Auf dem Zeugnis meist ${g}`, cutHint: "Die meisten Prüfungsordnungen lassen nur die erste Nachkommastelle stehen und streichen den Rest, ohne zu runden.",
    done: "Benotet", open: "Noch offen", modules: (n: string) => `${n} ${n === "1" ? "Modul" : "Module"}`, ects: (n: string) => `${n} ECTS`,
    need: "Nötig in den offenen Modulen", needText: (t: string) => `Mit diesem Schnitt oder einem besseren kommst du auf ${t}.`, safe: "Bestehen reicht", safeText: (t: string) => `Du erreichst ${t}, solange du alles bestehst.`, out: "Nicht mehr erreichbar", outText: (t: string) => `Auch mit 1,0 in allen offenen Modulen reicht es nicht für ${t}.`, noOpen: "Trag offene Module ohne Note ein, dann siehst du, was du noch brauchst.",
    wrong: "Markierte Zeilen zählen nicht mit. Noten gehen von 1,0 bis 6,0.",
    country: "Land", own: "Andere Skala", best: "Bestmögliche Note", pass: "Schlechteste Note zum Bestehen", yours: "Deine Note", german: "Deutsche Note", bad: "Deine Note muss zwischen der besten Note und der schlechtesten zum Bestehen liegen.",
    formula: "Modifizierte bayerische Formel: 1 + 3 × (beste − deine) ÷ (beste − schlechteste zum Bestehen).", formulaHint: "Über Anerkennung und Rundung entscheidet deine Hochschule. Prüfe die Skala auf deinem Zeugnis, manche Länder haben mehrere.",
  },
};

export function gradeSummary(g: Grades, lang: Locale) {
  const f = (v: number, d = 2) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const s = S[lang];
  if (g.view === "convert") {
    const v = bavarian(parseNum(g.best, lang), parseNum(g.pass, lang), parseNum(g.yours, lang));
    return { label: `${s.german} (${g.yours})`, value: Number.isFinite(v) ? f(cut(v, 2)) : "–" };
  }
  const a = average(g.modules, lang);
  return { label: s.result, value: Number.isFinite(a.avg) ? f(cut(a.avg, 2)) : "–" };
}

export function GradesPanel({ g, lang, up }: { g: Grades; lang: Locale; up: (p: Partial<Grades>, key?: string) => void }) {
  const s = S[lang];
  const f = (v: number, d = 1) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const n = (v: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(v);
  const num = (v: string) => parseNum(v, lang);
  const a = average(g.modules, lang);
  const target = num(g.target);
  const need = Number.isFinite(target) ? needed(a, target) : null;
  const best = num(g.best), pass = num(g.pass), yours = num(g.yours);
  const german = bavarian(best, pass, yours);
  const scale = SCALES.find((x) => x.best === best && x.pass === pass);
  const amount = (v: number) => (a.weighted ? s.ects(n(v)) : s.modules(n(v)));
  const view = <Segmented size="sm" label={s.view} value={g.view} onChange={(v) => up({ view: v })} options={[{ value: "avg", label: s.avg }, { value: "convert", label: s.convert }]} className="self-start" />;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-5 rounded-md border border-line bg-surface p-5 sm:p-6">
        {view}
        {g.view === "avg" ? (
          <>
            <div className="flex flex-col gap-2">
              <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_72px_72px_36px] gap-2 text-[13px] font-semibold text-muted"><span>{s.module}</span><span>{s.grade}</span><span>{s.credits}</span></div>
              {g.modules.map((m, i) => {
                const bad = a.wrong.includes(m.id) || undefined;
                const set = (p: Partial<Module>, k: string) => up({ modules: g.modules.map((x) => (x.id === m.id ? { ...x, ...p } : x)) }, `${k}${m.id}`);
                const nr = `${i + 1}`;
                return (
                  <div key={m.id} className="grid grid-cols-[minmax(0,1fr)_72px_72px_36px] items-center gap-2">
                    <Input aria-label={`${s.module} ${nr}`} value={m.name} placeholder={s.ph(i + 1)} onChange={(e) => set({ name: e.target.value }, "n")} className="h-10" />
                    <Input aria-label={`${s.grade} ${nr}`} inputMode="decimal" value={m.grade} aria-invalid={bad} onChange={(e) => set({ grade: e.target.value }, "g")} className="h-10 font-mono" />
                    <Input aria-label={`${s.credits} ${nr}`} inputMode="decimal" value={m.credits} aria-invalid={bad} onChange={(e) => set({ credits: e.target.value }, "c")} className="h-10 font-mono" />
                    <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${m.name || s.ph(i + 1)}`} disabled={g.modules.length === 1} onClick={() => up({ modules: g.modules.filter((x) => x.id !== m.id) })}><X size={16} /></Button>
                  </div>
                );
              })}
            </div>
            <Button size="sm" className="self-start" onClick={() => up({ modules: [...g.modules, row("", "", g.modules.at(-1)?.credits ?? "")] })}><Plus size={16} aria-hidden />{s.add}</Button>
            <p className="text-[13px] text-muted">{a.wrong.length ? s.wrong : s.hint}</p>
          </>
        ) : (
          <>
            <Field label={s.country} htmlFor="g-land" className="max-w-xs">
              <Select id="g-land" value={scale?.id ?? ""} onChange={(e) => { const x = SCALES.find((q) => q.id === e.target.value); up(x ? { best: String(x.best), pass: String(x.pass) } : { best: "", pass: "" }); }}>
                {SCALES.map((x) => <option key={x.id} value={x.id}>{x[lang]}</option>)}
                <option value="">{s.own}</option>
              </Select>
            </Field>
            <div className="grid items-end gap-4 sm:grid-cols-3">
              <Field label={s.best} htmlFor="g-best"><Input id="g-best" inputMode="decimal" value={g.best} onChange={(e) => up({ best: e.target.value }, "best")} className="font-mono" /></Field>
              <Field label={s.pass} htmlFor="g-pass"><Input id="g-pass" inputMode="decimal" value={g.pass} onChange={(e) => up({ pass: e.target.value }, "pass")} className="font-mono" /></Field>
              <Field label={s.yours} htmlFor="g-yours"><Input id="g-yours" inputMode="decimal" value={g.yours} aria-invalid={(g.yours.trim() !== "" && !Number.isFinite(german)) || undefined} onChange={(e) => up({ yours: e.target.value }, "yours")} className="font-mono" /></Field>
            </div>
            <p className="text-[13px] text-muted">{s.formula}</p>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-3" aria-live="polite">
        {g.view === "avg" ? (
          <>
            <Stat big label={s.result} value={Number.isFinite(a.avg) ? f(cut(a.avg, 2), 2) : "–"} sub={Number.isFinite(a.avg) ? `${s.onPaper(f(cut(a.avg)))}, ${gradeWord(cut(a.avg), lang)}` : s.none} />
            <div className="grid grid-cols-2 gap-3">
              <Stat label={s.done} value={amount(a.weight)} />
              <Stat label={s.open} value={amount(a.open)} />
            </div>
            <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
              <Field label={s.target} htmlFor="g-target"><Input id="g-target" inputMode="decimal" value={g.target} placeholder={f(2)} onChange={(e) => up({ target: e.target.value }, "target")} className="h-10 w-28 font-mono" /></Field>
              {need ? (
                <div>
                  <p className="text-[13px] font-semibold text-muted">{s.need}</p>
                  <p className="text-xl font-bold tabular-nums">{need.state === "open" ? f(need.max, 2) : need.state === "safe" ? s.safe : s.out}</p>
                  <p className="text-sm">{(need.state === "open" ? s.needText : need.state === "safe" ? s.safeText : s.outText)(f(target))}</p>
                </div>
              ) : Number.isFinite(target) && <p className="text-sm text-muted">{s.noOpen}</p>}
            </div>
            <p className="text-[13px] text-muted">{s.cutHint}</p>
          </>
        ) : (
          <>
            <Stat big label={s.german} value={Number.isFinite(german) ? f(cut(german, 2), 2) : "–"} sub={Number.isFinite(german) ? gradeWord(cut(german), lang) : g.yours.trim() ? s.bad : undefined} />
            <p className="text-[13px] text-muted">{s.formulaHint}</p>
          </>
        )}
      </div>
    </div>
  );
}
