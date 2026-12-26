"use client";

import { useState } from "react";
import { Check, ChevronDown, Loader, Minus, X } from "lucide-react";
import { ErrorNote } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ai, type AiState } from "@/platform/ai";
import { say, type Outcome } from "./format/plan";
import type { Free } from "./format/rules";

const S = {
  en: {
    add: "Add", one: "Your own rule", example: "Your own rule, e.g. Formulas must not be italic", how: "Checked like this:", howPlain: "Checked like this (without AI):", howAi: "Checked like this (read by AI):", hint: { off: (gb: string) => `plumari checks simple rules directly, without AI. For freely worded ones there is an AI that runs only on your device. It needs one download of ${gb} GB and 16 GB of memory.`, ready: "plumari checks simple rules directly. Freely worded ones are read by an AI on your device, without internet. It can misread a sentence, so have a quick look at what is checked." }, ok: "met", bad: "not met", open: "not checked",
    reading: "Being read …", wait: "Not read yet.", broken: "Could not be read.", again: "Try again", cannot: "plumari cannot check this. Please look at it yourself.", notWord: "Can only be checked in a Word file.",
    places: (n: number) => (n === 1 ? "Show the place" : `Show ${n} places`), more: (n: number) => `and ${n} more`, del: (x: string) => `Remove rule: ${x}`,
    unread: "plumari does not understand this rule. Try it like this:", list: ["Formulas must be centred and must not be italic", "Figures must be numbered and mentioned in the text", "Sentences must have at most 30 words"],
    offer: (n: number) => `${n === 1 ? "One rule is" : `${n} rules are`} worded freely`, why: (gb: string) => `To understand such sentences, plumari needs an AI (language model). It is downloaded once (${gb} GB, from Hugging Face and GitHub, who see your IP address like with any download) and needs 16 GB of memory. After that everything runs on your device, and your texts never leave it. Without it, plumari still checks all rules in simple words.`,
    get: (gb: string) => `Download (${gb} GB)`, loading: (a: string, b: string) => `Language model: ${a} of ${b} GB loaded. You can go on working.`, stop: "Pause", go: "Continue",
    memory: "This computer has too little memory for that, 16 GB are needed. Rules in simple words work anyway.", disk: (gb: string) => `There is not enough space on the disk. About ${gb} GB are needed.`,
    failed: { network: "The download was interrupted. What is there already is kept.", disk: "The language model could not be saved. Is there enough space on the disk?", start: "The language model did not start on this computer." },
  },
  de: {
    add: "Hinzufügen", one: "Eigene Regel", example: "Eigene Regel, z. B. Formeln dürfen nicht kursiv sein", how: "So wird geprüft:", howPlain: "So wird geprüft (ohne KI):", howAi: "So wird geprüft (von KI gelesen):", hint: { off: (gb: string) => `Einfache Regeln prüft plumari direkt, ohne KI. Für frei formulierte gibt es eine KI, die nur auf deinem Gerät läuft. Sie braucht einmal einen Download von ${gb} GB und 16 GB Arbeitsspeicher.`, ready: "Einfache Regeln prüft plumari direkt. Frei formulierte liest eine KI auf deinem Gerät, ohne Internet. Sie kann einen Satz falsch verstehen, schau deshalb kurz, was geprüft wird." }, ok: "erfüllt", bad: "nicht erfüllt", open: "nicht geprüft",
    reading: "Wird gelesen …", wait: "Noch nicht gelesen.", broken: "Konnte nicht gelesen werden.", again: "Noch einmal versuchen", cannot: "Das kann plumari nicht prüfen. Schau hier bitte selbst nach.", notWord: "Lässt sich nur in einer Word-Datei prüfen.",
    places: (n: number) => (n === 1 ? "Stelle zeigen" : `${n} Stellen zeigen`), more: (n: number) => `und ${n} weitere`, del: (x: string) => `Regel entfernen: ${x}`,
    unread: "Diese Regel versteht plumari nicht. Versuch es zum Beispiel so:", list: ["Formeln müssen zentriert und dürfen nicht kursiv sein", "Abbildungen müssen nummeriert und im Text erwähnt sein", "Sätze dürfen höchstens 30 Wörter haben"],
    offer: (n: number) => `${n === 1 ? "Eine Regel ist" : `${n} Regeln sind`} frei formuliert`, why: (gb: string) => `Um solche Sätze zu verstehen, braucht plumari eine KI (Sprachmodell). Sie wird einmal geladen (${gb} GB, von Hugging Face und GitHub, die dabei wie bei jedem Download deine IP-Adresse sehen) und braucht 16 GB Arbeitsspeicher. Danach läuft alles auf deinem Gerät, deine Texte verlassen es nie. Ohne sie prüft plumari weiter alle Regeln in einfachen Worten.`,
    get: (gb: string) => `Laden (${gb} GB)`, loading: (a: string, b: string) => `Sprachmodell: ${a} von ${b} GB geladen. Du kannst weiterarbeiten.`, stop: "Anhalten", go: "Weiter laden",
    memory: "Dieser Computer hat dafür zu wenig Arbeitsspeicher, nötig sind 16 GB. Regeln in einfachen Worten gehen trotzdem.", disk: (gb: string) => `Auf der Festplatte ist zu wenig Platz. Nötig sind etwa ${gb} GB.`,
    failed: { network: "Der Download wurde unterbrochen. Was schon da ist, bleibt erhalten.", disk: "Das Sprachmodell konnte nicht gespeichert werden. Ist genug Platz auf der Festplatte?", start: "Das Sprachmodell startet auf diesem Computer nicht." },
  },
};
const LOOK = { ok: "bg-ok-soft text-ok", bad: "bg-err-soft text-err", open: "bg-surface-2 text-muted" };

/** `word`: the file is a Word file. `none`: there is nothing to check yet. */
export function FreeRow({ rule, r, from, lang, now, broken, onAgain, onRemove }: { rule: Free; r?: Outcome; from: "word" | "other" | "none"; lang: Locale; now: boolean; broken: boolean; onAgain: () => void; onRemove: () => void }) {
  const s = S[lang];
  const [show, setShow] = useState(false);
  const plan = rule.plan && rule.plan !== "other" ? rule.plan : null;
  const state = r?.state ?? "open";
  const Icon = now ? Loader : state === "ok" ? Check : state === "bad" ? X : Minus;
  const note = rule.plan === "other" ? s.cannot : !plan ? (now ? s.reading : broken ? s.broken : s.wait) : from === "other" ? s.notWord : r?.found;
  return (
    <li aria-label={rule.text} className="flex gap-3 px-4 py-3">
      <span className={cn("mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full", LOOK[state])}>
        <Icon size={15} strokeWidth={2.5} aria-hidden className={cn(now && "motion-safe:animate-spin")} />
        <span className="sr-only">{s[state]}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="text-[15px] font-semibold [overflow-wrap:anywhere]">{rule.text}</h3>
        {plan && <p className="text-sm text-muted">{rule.ai ? s.howAi : ai() ? s.howPlain : s.how} {say(plan, lang)}</p>}
        {note && <p className={cn("text-sm [overflow-wrap:anywhere]", state === "bad" ? "text-err" : "text-muted")}>{note}</p>}
        {r?.note && <p className="text-[13px] text-muted">{r.note}</p>}
        {broken && !rule.plan && <button type="button" onClick={onAgain} className="min-h-7 cursor-pointer self-start text-sm font-semibold text-cat hover:underline">{s.again}</button>}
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
      <Button size="iconSm" variant="ghost" aria-label={s.del(rule.text)} title={s.del(rule.text)} onClick={onRemove}><X size={15} /></Button>
    </li>
  );
}

const inGb = (n: number, lang: Locale, digits = 1) => new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n / 1e9);

/** What is checked with AI and what without, in small print. Silent while the offer below says the same. */
export function AiHint({ state, lang }: { state: AiState; lang: Locale }) {
  const s = S[lang];
  if (state.is !== "ready" && (state.is !== "off" || state.need)) return null;
  return <p className="px-3 pb-3 text-[13px] text-muted">{state.is === "ready" ? s.hint.ready : s.hint.off(inGb(state.bytes, lang))}</p>;
}

/** One line to write a rule of one's own. False from onAdd: nobody here can read it. */
export function FreeAdd({ lang, onAdd }: { lang: Locale; onAdd: (text: string) => boolean }) {
  const s = S[lang];
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <form className="flex flex-col gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; if (onAdd(text.trim())) setText(""); else setBad(true); }}>
      <div className="flex gap-2">
        <Input aria-label={s.one} placeholder={s.example} value={text} maxLength={300} onChange={(e) => { setText(e.target.value); setBad(false); }} className="h-9 min-w-0 flex-1 text-sm" />
        <Button size="sm" type="submit" disabled={!text.trim()}>{s.add}</Button>
      </div>
      {bad && <div role="alert" className="text-sm"><p>{s.unread}</p><ul className="mt-1 list-disc pl-5 text-muted">{s.list.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    </form>
  );
}

/** Offers the model, and only when a rule needs it. Nothing is fetched before the click. */
export function AiOffer({ state, rules, lang }: { state: AiState; rules: number; lang: Locale }) {
  const s = S[lang];
  if (!rules || state.is === "none" || state.is === "ready") return null;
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
          {state.is === "off" && <p className="text-muted">{s.why(gb(state.bytes))}</p>}
          <Button size="sm" onClick={() => ai()?.load()}>{state.is === "failed" ? s.go : s.get(gb(state.bytes))}</Button>
        </>
      )}
    </div>
  );
}
