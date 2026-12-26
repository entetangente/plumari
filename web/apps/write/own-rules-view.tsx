"use client";

import { useState } from "react";
import { Check, Minus, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input, Select } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { usePresets } from "@/platform/presets";
import { parse, phrase, sanitizeOwn, type OwnResult, type OwnRule } from "./own-rules";

const S = {
  en: {
    title: "Your own rules", add: "Add your own rule", one: "Write the rule as a sentence", save: "Add", change: "Change", cancel: "Cancel",
    examples: "For example", hint: "Several rules at once: paste them, one per line.",
    list: ["k must be explained as equilibrium constant", "All symbols must be explained", "Write “experiment” instead of “trial”", "Do not use “very”", "“error analysis” must appear", "“yield” only with “number”"],
    unread: "plumari cannot check this. Try it like one of the examples:",
    state: { ok: "met", bad: "not met", unused: "does not occur in the text" },
    define: (x: string) => `Not explained: ${x}`, need: "Missing in the text.", avoid: (n: number) => (n === 1 ? "Occurs once." : `Occurs ${n} times.`), withFar: (x: string) => `“${x}” is missing.`, withNear: (n: number) => (n === 1 ? "Missing in one place." : `Missing in ${n} places.`), unused: "Does not occur in the text.",
    jump: "go to the place in the text", edit: (x: string) => `Change: ${x}`, del: (x: string) => `Remove: ${x}`,
    keep: "Remember rules", name: "Name, for example lab report", ok: "Save", load: "Use a saved set …", copy: "Copy rules",
  },
  de: {
    title: "Eigene Regeln", add: "Eigene Regel hinzufügen", one: "Regel als Satz schreiben", save: "Hinzufügen", change: "Ändern", cancel: "Abbrechen",
    examples: "Zum Beispiel", hint: "Mehrere auf einmal: einfach einfügen, eine pro Zeile.",
    list: ["k muss als Gleichgewichtskonstante erklärt sein", "Alle Formelzeichen müssen erklärt sein", "Statt „Versuch“ „Experiment“ schreiben", "„man“ nicht verwenden", "„Fehlerrechnung“ muss vorkommen", "„Ausbeute“ nur mit „Zahl“"],
    unread: "Das kann plumari nicht prüfen. Versuch es wie in einem der Beispiele:",
    state: { ok: "erfüllt", bad: "nicht erfüllt", unused: "kommt im Text nicht vor" },
    define: (x: string) => `Nicht erklärt: ${x}`, need: "Fehlt im Text.", avoid: (n: number) => (n === 1 ? "Kommt einmal vor." : `Kommt ${n}-mal vor.`), withFar: (x: string) => `„${x}“ fehlt.`, withNear: (n: number) => (n === 1 ? "Fehlt an einer Stelle." : `Fehlt an ${n} Stellen.`), unused: "Kommt im Text nicht vor.",
    jump: "zur Stelle im Text", edit: (x: string) => `Ändern: ${x}`, del: (x: string) => `Entfernen: ${x}`,
    keep: "Regeln merken", name: "Name, zum Beispiel Laborprotokoll", ok: "Merken", load: "Gemerkte Regeln nehmen …", copy: "Regeln kopieren",
  },
};
type Strings = (typeof S)["de"];
const LOOK = { ok: "bg-ok-soft text-ok", bad: "bg-err-soft text-err", unused: "bg-surface-2 text-muted" };

/** One line as long as nobody uses it; the check itself stays the main thing. */
export function OwnRules({ rules, results, lang, onRules, onJump }: { rules: OwnRule[]; results?: OwnResult[]; lang: Locale; onRules: (r: OwnRule[]) => void; onJump: (key: string, at: number[]) => void }) {
  const s = S[lang];
  /** The rule being written: a new one, or the number of the one to change. */
  const [open, setOpen] = useState<"new" | number | null>(null);
  const { list, save } = usePresets<OwnRule[]>("write-own");
  const [name, setName] = useState<string | null>(null);

  if (!rules.length && open === null) return (
    <button type="button" onClick={() => setOpen("new")} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 self-start text-sm font-semibold text-cat hover:underline"><Plus size={16} aria-hidden />{s.add}</button>
  );
  const found = (r: OwnResult) => {
    if (r.state === "unused") return s.unused;
    if (r.state === "ok") return null;
    switch (r.rule.t) {
      case "define": case "formulas": return s.define(r.missing.join(", "));
      case "need": return s.need;
      case "avoid": return s.avoid(r.at.length);
      case "with": return r.rule.near ? s.withNear(r.at.length) : s.withFar(r.rule.mate);
    }
  };
  const done = (made: OwnRule[], more = false) => {
    onRules(typeof open === "number" ? rules.toSpliced(open, 1, ...made) : [...rules, ...made.filter((m) => !rules.some((r) => phrase(r, "de") === phrase(m, "de")))]);
    if (!more) setOpen(null);
  };

  return (
    <section aria-label={s.title} className="rounded-md border border-line bg-surface p-4">
      <h2 className="text-[15px] font-bold">{s.title}</h2>
      {rules.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2.5">
          {rules.map((rule, i) => {
            const text = phrase(rule, lang);
            if (open === i) return <li key={i}><Write s={s} lang={lang} start={text} onDone={done} onCancel={() => setOpen(null)} /></li>;
            const r = results?.[i];
            const Icon = r?.state === "ok" ? Check : r?.state === "bad" ? X : Minus;
            const note = r && found(r);
            return (
              <li key={i} className="flex items-start gap-2 text-sm">
                {r && <span className={cn("mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full", LOOK[r.state])}><Icon size={13} strokeWidth={2.5} aria-hidden /><span className="sr-only">{s.state[r.state]}</span></span>}
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p>{text}</p>
                  {note && (r.at.length ? <button type="button" onClick={() => onJump(`own:${i}`, r.at.map((a) => a.from))} className="min-h-6 cursor-pointer text-left text-err hover:underline">{note}<span className="sr-only"> {s.jump}</span></button> : <p className={r.state === "bad" ? "text-err" : "text-muted"}>{note}</p>)}
                </div>
                <span className="-my-1 -mr-1.5 flex shrink-0">
                  <button type="button" aria-label={s.edit(text)} onClick={() => setOpen(i)} className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm text-muted hover:bg-surface-2 hover:text-ink"><Pencil size={14} aria-hidden /></button>
                  <button type="button" aria-label={s.del(text)} onClick={() => { setOpen(null); onRules(rules.toSpliced(i, 1)); }} className="inline-flex size-7 cursor-pointer items-center justify-center rounded-sm text-muted hover:bg-surface-2 hover:text-ink"><X size={15} aria-hidden /></button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {open === "new" ? (
        <div className="mt-2 flex flex-col gap-3">
          <Write s={s} lang={lang} start="" onDone={done} onCancel={() => setOpen(null)} />
          {!rules.length && list.length > 0 && (
            <Select aria-label={s.load} value="" onChange={(e) => { const p = list[Number(e.target.value)]; if (p) done(sanitizeOwn(p.value)); }} className="h-9 text-sm">
              <option value="">{s.load}</option>
              {list.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
            </Select>
          )}
        </div>
      ) : name !== null ? (
        <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save(name.trim(), rules); setName(null); }}>
          <Input autoFocus aria-label={s.name} placeholder={s.name} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="h-9 min-w-0 flex-1 text-sm" />
          <Button size="sm" type="submit" disabled={!name.trim()}>{s.ok}</Button>
        </form>
      ) : (
        <div className="mt-2 -ml-3 flex flex-wrap items-center">
          <Button size="sm" variant="ghost" className="text-cat hover:text-cat" onClick={() => setOpen("new")}><Plus size={16} aria-hidden />{s.add}</Button>
          <Button size="sm" variant="ghost" onClick={() => setName("")}>{s.keep}</Button>
          <CopyButton size="sm" variant="ghost" label={s.copy} text={() => rules.map((r) => phrase(r, lang)).join("\n")} />
        </div>
      )}
    </section>
  );
}

function Write({ s, lang, start, onDone, onCancel }: { s: Strings; lang: Locale; start: string; onDone: (r: OwnRule[], more?: boolean) => void; onCancel: () => void }) {
  const [text, setText] = useState(start);
  const [bad, setBad] = useState(false);
  const fresh = !start;
  const add = (value: string) => {
    const lines = value.split("\n").filter((l) => l.trim());
    const read = lines.map(parse);
    const made = read.filter((r) => r !== null);
    // What was not understood stays in the field, so that it can be put another way.
    const rest = lines.filter((_, i) => !read[i]);
    if (!rest.length) return made.length ? onDone(made) : undefined;
    setText(rest.join("\n"));
    setBad(true);
    if (made.length && fresh) onDone(made, true);
  };
  return (
    <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); add(text); }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
      <textarea
        autoFocus
        rows={2}
        aria-label={s.one}
        aria-invalid={bad || undefined}
        placeholder={s.one}
        value={text}
        maxLength={6000}
        onChange={(e) => { setText(e.target.value); setBad(false); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); add(text); } }}
        className="block w-full resize-y rounded-sm border border-control bg-surface px-3 py-2 text-sm placeholder:text-subtle"
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" type="submit" disabled={!text.trim()}>{fresh ? s.save : s.change}</Button>
        <Button size="sm" variant="ghost" type="button" onClick={onCancel}>{s.cancel}</Button>
      </div>
      <p role="status" className="text-[13px]">{bad && <span className="text-err">{s.unread}</span>}</p>
      {(fresh || bad) && (
        <div className="flex flex-col gap-1">
          {!bad && <p className="text-[13px] text-muted">{s.examples}</p>}
          <ul className="flex flex-col">
            {s.list.map((x) => <li key={x}><button type="button" onClick={() => { setText(x); setBad(false); }} className="min-h-7 cursor-pointer text-left text-sm text-cat hover:underline" lang={lang}>{x}</button></li>)}
          </ul>
          {fresh && <p className="text-[13px] text-muted">{s.hint}</p>}
        </div>
      )}
    </form>
  );
}
