"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader, Minus, Pencil, X } from "lucide-react";
import { AiSign } from "@/components/brand/ai-sign";
import { LocalAi } from "@/components/tool/local-ai";
import { ErrorNote } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ai, type AiState } from "@/platform/ai";
import { warmUp } from "./format/free";
import { isPlan, leftOut, say, type Outcome } from "./format/plan";
import { sayWhy } from "./format/why";
import type { Free } from "./format/rules";

const S = {
  en: {
    add: "Add", one: "Your own rule", example: "Your own rule, e.g. Sentences at most 30 words", how: "Checked like this:", hint: { off: (gb: string) => `plumari checks simple rules directly. For freely worded ones there is an AI you can download once (${gb} GB, needs 16 GB of memory).`, none: "plumari checks simple rules directly. The AI for freely worded ones is not available on this computer.", ready: "plumari checks simple rules directly, freely worded ones are read by AI. It can misread a sentence, so have a quick look at what is checked." }, ok: "met", bad: "not met", open: "not checked",
    reading: "Being read …", wait: "Not read yet.", broken: "Could not be read.", again: "Try again", left: (x: string) => `Not included, please look yourself: ${x}`, notWord: "Can only be checked in a Word file.",
    places: (n: number) => (n === 1 ? "Show the place" : `Show ${n} places`), more: (n: number) => `and ${n} more`, del: (x: string) => `Remove rule: ${x}`, edit: (x: string) => `Change rule: ${x}`, save: "Change", cancel: "Cancel",
    unread: "plumari does not understand this rule. Try it like this:", list: ["Sentences must have at most 30 words", "Headings must be bold", "Figures must be numbered and mentioned in the text"],
    offer: (n: number) => `${n === 1 ? "One rule is" : `${n} rules are`} worded freely`, why: "An AI can read such sentences. It is downloaded once and needs 16 GB of memory. Without it, plumari still checks all rules in simple words.",
    missing: "They stay unchecked, because the AI for them is not available on this computer. Rules in simple words work anyway.",
    get: (gb: string) => `Download (${gb} GB)`, loading: (a: string, b: string) => `AI: ${a} of ${b} GB loaded. You can go on working.`, stop: "Pause", go: "Continue",
    memory: "This computer has too little memory for that, 16 GB are needed. Rules in simple words work anyway.", disk: (gb: string) => `There is not enough space on the disk. About ${gb} GB are needed.`,
    failed: { network: "The download was interrupted. What is there already is kept.", disk: "The AI could not be saved. Is there enough space on the disk?", start: "The AI did not start on this computer." },
  },
  de: {
    add: "Hinzufügen", one: "Eigene Regel", example: "Eigene Regel, z. B. Sätze höchstens 30 Wörter", how: "So wird geprüft:", hint: { off: (gb: string) => `Einfache Regeln prüft plumari direkt. Für frei formulierte gibt es eine KI, die du einmal lädst (${gb} GB, braucht 16 GB Arbeitsspeicher).`, none: "Einfache Regeln prüft plumari direkt. Die KI für frei formulierte ist auf diesem Computer nicht verfügbar.", ready: "Einfache Regeln prüft plumari direkt, frei formulierte liest die KI. Sie kann einen Satz falsch verstehen, schau deshalb kurz, was geprüft wird." }, ok: "erfüllt", bad: "nicht erfüllt", open: "nicht geprüft",
    reading: "Wird gelesen …", wait: "Noch nicht gelesen.", broken: "Konnte nicht gelesen werden.", again: "Noch einmal versuchen", left: (x: string) => `Nicht dabei, bitte selbst nachsehen: ${x}`, notWord: "Lässt sich nur in einer Word-Datei prüfen.",
    places: (n: number) => (n === 1 ? "Stelle zeigen" : `${n} Stellen zeigen`), more: (n: number) => `und ${n} weitere`, del: (x: string) => `Regel entfernen: ${x}`, edit: (x: string) => `Regel ändern: ${x}`, save: "Ändern", cancel: "Abbrechen",
    unread: "Diese Regel versteht plumari nicht. Versuch es zum Beispiel so:", list: ["Sätze dürfen höchstens 30 Wörter haben", "Überschriften müssen fett sein", "Abbildungen müssen nummeriert und im Text erwähnt sein"],
    offer: (n: number) => `${n === 1 ? "Eine Regel ist" : `${n} Regeln sind`} frei formuliert`, why: "Solche Sätze kann eine KI lesen. Sie wird einmal geladen und braucht 16 GB Arbeitsspeicher. Ohne sie prüft plumari weiter alle Regeln in einfachen Worten.",
    missing: "Das bleibt ungeprüft, denn die KI dafür ist auf diesem Computer nicht verfügbar. Regeln in einfachen Worten gehen trotzdem.",
    get: (gb: string) => `Laden (${gb} GB)`, loading: (a: string, b: string) => `KI: ${a} von ${b} GB geladen. Du kannst weiterarbeiten.`, stop: "Anhalten", go: "Weiter laden",
    memory: "Dieser Computer hat dafür zu wenig Arbeitsspeicher, nötig sind 16 GB. Regeln in einfachen Worten gehen trotzdem.", disk: (gb: string) => `Auf der Festplatte ist zu wenig Platz. Nötig sind etwa ${gb} GB.`,
    failed: { network: "Der Download wurde unterbrochen. Was schon da ist, bleibt erhalten.", disk: "Die KI konnte nicht gespeichert werden. Ist genug Platz auf der Festplatte?", start: "Die KI startet auf diesem Computer nicht." },
  },
};
const LOOK = { ok: "bg-ok-soft text-ok", bad: "bg-err-soft text-err", open: "bg-surface-2 text-muted" };

/** How plumari understood a rule, and whether that came from the model. */
export const Checked = ({ lang, ai: read, what, left = [] }: { lang: Locale; ai?: boolean; what: string; /** parts of the rule that are not checked */ left?: string[] }) => <>{read && <AiSign lang={lang} />}<p className="text-sm text-muted">{S[lang].how} {what}</p>{left.length > 0 && <p className="text-sm">{S[lang].left(left.map((x) => (lang === "de" ? `„${x}“` : `“${x}”`)).join(", "))}</p>}</>;
/** What stands in place of a result while a rule has no plan. */
export const pending = (lang: Locale, plan: Free["plan"], now: boolean, broken: boolean) => (isPlan(plan) ? null : plan ? sayWhy(plan, lang) : now ? S[lang].reading : broken ? S[lang].broken : S[lang].wait);

/** `word`: the file is a Word file. `none`: there is nothing to check yet. */
export function FreeRow({ rule, own, r, from, lang, now, broken, onAgain, onEdit, onRemove }: { rule: Free; /** what is checked, for a rule about words */ own?: string; r?: Outcome; from: "word" | "other" | "none"; lang: Locale; now: boolean; broken: boolean; onAgain: () => void; /** false: nobody here can read it */ onEdit: (text: string) => boolean; onRemove: () => void }) {
  const s = S[lang];
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(false);
  const plan = isPlan(rule.plan) ? rule.plan : null;
  const state = r?.state ?? "open";
  const Icon = now ? Loader : state === "ok" ? Check : state === "bad" ? X : Minus;
  const note = own ? r?.found : !plan ? pending(lang, rule.plan, now, broken) : from === "other" ? s.notWord : r?.found;
  if (edit) return <li aria-label={rule.text}><FreeAdd lang={lang} start={rule.text} onAdd={(t) => { const ok = t === rule.text || onEdit(t); if (ok) setEdit(false); return ok; }} onCancel={() => setEdit(false)} /></li>;
  return (
    <li aria-label={rule.text} className="flex gap-3 px-4 py-3">
      <span className={cn("mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full", LOOK[state])}>
        <Icon size={15} strokeWidth={2.5} aria-hidden className={cn(now && "motion-safe:animate-spin")} />
        <span className="sr-only">{s[state]}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="text-[15px] font-semibold [overflow-wrap:anywhere]">{rule.text}</h3>
        {(own || plan) && <Checked lang={lang} ai={!own && rule.ai} what={own ? `${own}.` : say(plan!, lang)} left={own ? [] : leftOut(plan!, rule.text)} />}
        {note && <p className={cn("text-sm [overflow-wrap:anywhere]", state === "bad" ? "text-err" : "text-muted")}>{note}</p>}
        {r?.note && <p className="text-[13px] text-muted">{r.note}</p>}
        {broken && !rule.plan && !own && <button type="button" onClick={onAgain} className="min-h-7 cursor-pointer self-start text-sm font-semibold text-cat hover:underline">{s.again}</button>}
        {!!r?.places.length && (
          <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="inline-flex min-h-7 cursor-pointer items-center gap-1 self-start text-sm font-semibold text-cat hover:underline">
            {s.places(r.places.length)}
            <ChevronDown size={14} aria-hidden className={cn("transition-transform", show && "rotate-180")} />
          </button>
        )}
        {show && !!r?.places.length && (
          <ul className="flex flex-col gap-1.5 rounded-sm bg-surface-2 p-3 text-sm">
            {r.places.slice(0, 12).map((p, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 [overflow-wrap:anywhere]">
                <span className="min-w-0 flex-1 basis-[220px]">{p.text}{p.where && p.where !== p.text && <span className="text-muted"> · {p.where.slice(0, 60)}</span>}</span>
                {p.value && <span className="text-muted">{p.value}</span>}
              </li>
            ))}
            {r.places.length > 12 && <li className="text-muted">{s.more(r.places.length - 12)}</li>}
          </ul>
        )}
      </div>
      <span className="-mr-1 flex shrink-0"><Button size="iconSm" variant="ghost" aria-label={s.edit(rule.text)} title={s.edit(rule.text)} onClick={() => setEdit(true)}><Pencil size={14} /></Button>
      <Button size="iconSm" variant="ghost" aria-label={s.del(rule.text)} title={s.del(rule.text)} onClick={onRemove}><X size={15} /></Button></span>
    </li>
  );
}

const inGb = (n: number, lang: Locale, digits = 1) => new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n / 1e9);

/** What is checked with AI and what without, in small print. Silent while the offer below says the same. */
export function AiHint({ state, lang }: { state: AiState; lang: Locale }) {
  const s = S[lang];
  const text = state.is === "ready" ? s.hint.ready : state.is === "none" ? state.sure && s.hint.none : state.is === "off" && !state.need && s.hint.off(inGb(state.bytes, lang));
  return text ? <div className="px-3 pb-3 text-[13px]"><p className="text-muted">{text}</p>{state.is !== "none" && <LocalAi lang={lang} bytes={state.bytes} className="mt-2" />}</div> : null;
}

/** One line to write a rule of one's own. False from onAdd: nobody here can read it. */
export function FreeAdd({ lang, start = "", onAdd, onCancel }: { lang: Locale; /** a rule to be changed */ start?: string; onAdd: (text: string) => boolean; onCancel?: () => void }) {
  const s = S[lang];
  const [text, setText] = useState(start);
  const [bad, setBad] = useState(false);
  return (
    <form className={cn("flex flex-col gap-2 p-3", !onCancel && "border-t border-line")} onKeyDown={(e) => { if (e.key === "Escape" && onCancel) { e.stopPropagation(); onCancel(); } }} onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; if (onAdd(text.trim())) setText(""); else setBad(true); }}>
      <div className="flex gap-2">
        <Input autoFocus={!!onCancel} onFocus={warmUp} aria-label={onCancel ? s.edit(start) : s.one} placeholder={s.example} value={text} maxLength={300} onChange={(e) => { setText(e.target.value); setBad(false); }} className="h-9 min-w-0 flex-1 text-sm" />
        <Button size="sm" type="submit" disabled={!text.trim()}>{onCancel ? s.save : s.add}</Button>
        {onCancel && <Button size="sm" type="button" variant="ghost" onClick={onCancel}>{s.cancel}</Button>}
      </div>
      {bad && <div role="alert" className="text-sm"><p>{s.unread}</p><ul className="mt-1 list-disc pl-5 text-muted">{s.list.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    </form>
  );
}

/** Offers the model, and only when a rule needs it. Nothing is fetched before the click. */
export function AiOffer({ state, rules, lang }: { state: AiState; rules: number; lang: Locale }) {
  const s = S[lang];
  if (!rules || state.is === "ready" || (state.is === "none" && !state.sure)) return null;
  if (state.is === "none") return <div className="flex flex-col gap-2 border-t border-line p-4 text-sm"><h3 className="font-semibold">{s.offer(rules)}</h3><p className="text-muted">{s.missing}</p></div>;
  const gb = (n: number, digits?: number) => inGb(n, lang, digits);
  if (state.is === "loading") return (
    <div className="flex flex-col gap-2 border-t border-line p-4 text-sm">
      <div className="flex flex-wrap items-center gap-3"><p className="min-w-0 flex-1">{s.loading(gb(state.done), gb(state.bytes))}</p><Button size="sm" variant="ghost" onClick={() => ai()?.stop()}>{s.stop}</Button></div>
      <div role="progressbar" aria-label={s.loading(gb(state.done), gb(state.bytes))} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor((state.done / state.bytes) * 100)} className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-cat" style={{ width: `${(state.done / state.bytes) * 100}%` }} /></div>
    </div>
  );
  return (
    <div className="flex flex-col items-start gap-2 border-t border-line p-4 text-sm">
      {state.is === "failed" ? <ErrorNote>{s.failed[state.why]}</ErrorNote> : <h3 className="font-semibold">{s.offer(rules)}</h3>}
      {state.is === "off" && state.need ? <p className="text-muted">{state.need === "memory" ? s.memory : s.disk(gb(state.bytes * 1.1, 0))}</p> : (
        <>
          {state.is === "off" && <><p className="text-muted">{s.why}</p><LocalAi lang={lang} bytes={state.bytes} /></>}
          <Button size="sm" onClick={() => ai()?.load()}>{state.is === "failed" ? s.go : s.get(gb(state.bytes))}</Button>
        </>
      )}
    </div>
  );
}
