"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { EyeOff, Eraser, Plus, TriangleAlert, Undo2, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, copyText, downloadText, fileText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import type { Command } from "@/platform/commands";
import { DEFAULT_KINDS, KINDS, mask, restore, type Kind } from "./engine";

/**
 * plumari anonymisieren: swap names, addresses, account numbers and the like for placeholders,
 * give the text to a chat or a forum, and put the real values back into the answer.
 * The list of real values never leaves this page and is not stored unless the person turns it on.
 */
type Mode = "hide" | "restore";
type St = { mode: string; text: string; reply: string; kinds: Kind[]; terms: string[]; keep: string[]; note: boolean };
const APP = "mask";
const initial = (mode: string = "hide"): St => ({ mode, text: "", reply: "", kinds: DEFAULT_KINDS, terms: [], keep: [], note: true });

const S = {
  en: {
    step: "Step", modes: { hide: "1. Hide details", restore: "2. Restore the answer" },
    input: "Your text", inPh: "Paste an e-mail, a contract, a log file. Names, addresses, phone numbers, account details and passwords are found as you type.",
    out: "Safe to pass on", found: (n: number) => `${n} ${n === 1 ? "detail" : "details"} hidden`, nothing: "Nothing found yet",
    hideSel: "Hide selection", hint: "Missed something? Select it in your text, then “Hide selection”.",
    warn: "The search is automatic and can miss things. Read the text once before you pass it on.",
    list: "Hidden", keep: "Show again", kept: "Shown on purpose", hideAgain: "Hide again", empty: "Hidden details are listed here. You can show each one again.",
    kinds: { person: "People", company: "Companies", email: "E-mail", phone: "Phone", address: "Addresses", iban: "IBAN", card: "Cards", id: "ID numbers", secret: "Passwords and keys", link: "Links", ip: "IP addresses", date: "Dates", amount: "Amounts", custom: "Own words" } as Record<Kind, string>,
    what: "What to hide", terms: "Own words", termPh: "e.g. a project name", add: "Add", remove: "Remove",
    note: "Add a hint for AI chats", noteText: "Please keep the placeholders in square brackets exactly as they are.",
    next: "Got an answer? Restore it", reply: "Answer with placeholders", replyPh: "Paste the answer here. The real details go back in, even if the chat changed brackets or spelling a little.",
    result: "With real details", used: (a: number, b: number) => `${a} of ${b} placeholders found`, unknown: (l: string) => `Not in your text: ${l}. The chat may have made these up.`,
    noList: "Hide details in a text first. The list for restoring lives in this tab.", back: "To step 1", clear: "Clear", copy: "Copy",
    sample: "Load example", masked: "Anonymised text (.txt)", restored: "Restored text (.txt)",
    sampleText: "Hello Ms. Hughes,\n\nI moved and would like to update my details. My name is Anna Miller, customer no. 4711-2234, born on 03/12/1988. New address: 14 Willow Street, Portland, OR 97204. You can reach me at anna.miller@example.com or (415) 555-2671.\n\nThe refund of $84.50 should go to IBAN DE02 1203 0000 0000 2020 51. My colleague Tom Becker at Northwind Ltd. can confirm the move.\n\nBest regards,\nAnna Miller",
  },
  de: {
    step: "Schritt", modes: { hide: "1. Angaben verbergen", restore: "2. Antwort zurückübersetzen" },
    input: "Dein Text", inPh: "E-Mail, Vertrag oder Logdatei einfügen. Namen, Adressen, Telefonnummern, Kontodaten und Passwörter werden beim Tippen erkannt.",
    out: "Zum Weitergeben", found: (n: number) => `${n} ${n === 1 ? "Angabe" : "Angaben"} verborgen`, nothing: "Noch nichts gefunden",
    hideSel: "Auswahl verbergen", hint: "Etwas übersehen? In deinem Text markieren, dann „Auswahl verbergen“.",
    warn: "Die Suche läuft automatisch und kann etwas übersehen. Lies den Text einmal durch, bevor du ihn weitergibst.",
    list: "Verborgen", keep: "Wieder zeigen", kept: "Absichtlich sichtbar", hideAgain: "Wieder verbergen", empty: "Hier stehen die verborgenen Angaben. Jede lässt sich einzeln wieder zeigen.",
    kinds: { person: "Personen", company: "Firmen", email: "E-Mail", phone: "Telefon", address: "Adressen", iban: "IBAN", card: "Karten", id: "Kennnummern", secret: "Passwörter und Schlüssel", link: "Links", ip: "IP-Adressen", date: "Datumsangaben", amount: "Beträge", custom: "Eigene Wörter" } as Record<Kind, string>,
    what: "Was verborgen wird", terms: "Eigene Wörter", termPh: "z. B. ein Projektname", add: "Hinzufügen", remove: "Entfernen",
    note: "Hinweis für KI-Chats anhängen", noteText: "Bitte lass die Platzhalter in eckigen Klammern genau so stehen.",
    next: "Antwort bekommen? Zurückübersetzen", reply: "Antwort mit Platzhaltern", replyPh: "Antwort hier einfügen. Die echten Angaben kommen wieder hinein, auch wenn der Chat Klammern oder Schreibweise leicht verändert hat.",
    result: "Mit echten Angaben", used: (a: number, b: number) => `${a} von ${b} Platzhaltern gefunden`, unknown: (l: string) => `Nicht aus deinem Text: ${l}. Das hat der Chat vermutlich erfunden.`,
    noList: "Verbirg zuerst Angaben in einem Text. Die Liste zum Zurückübersetzen lebt in diesem Tab.", back: "Zu Schritt 1", clear: "Leeren", copy: "Kopieren",
    sample: "Beispiel laden", masked: "Anonymisierter Text (.txt)", restored: "Zurückübersetzter Text (.txt)",
    sampleText: "Sehr geehrte Frau Weber,\n\nich bin umgezogen und möchte meine Daten ändern. Mein Name ist Anna Schmidt, Kundennummer 4711-2234, geboren am 12.03.1988. Neue Anschrift: Lindenstraße 14a, 10969 Berlin. Sie erreichen mich unter anna.schmidt@example.de oder 0170 1234567.\n\nDie Erstattung von 84,50 € bitte auf IBAN DE02 1203 0000 0000 2020 51. Mein Kollege Tom Becker von der Nordwind Logistik GmbH kann den Umzug bestätigen.\n\nViele Grüße\nAnna Schmidt",
  },
};

const box = "h-[320px] overflow-auto p-4 text-[16px] leading-[1.75] whitespace-pre-wrap break-words lg:h-[440px]";

export default function MaskApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), sensitive: true, migrate: (x) => {
    const o = { ...initial(entry), ...(x as Partial<St>) };
    const words = (v: unknown) => (Array.isArray(v) ? v.filter((w): w is string => typeof w === "string") : []);
    return { ...o, kinds: words(o.kinds).filter((k): k is Kind => (KINDS as string[]).includes(k)), terms: words(o.terms), keep: words(o.keep) };
  } });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const area = useRef<HTMLTextAreaElement>(null);
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState("");

  const text = useDeferredValue(st.text);
  const m = useMemo(() => mask(text, { kinds: st.kinds, terms: st.terms, keep: st.keep, lang }), [text, st.kinds, st.terms, st.keep, lang]);
  const r = useMemo(() => restore(st.reply, m.entries), [st.reply, m.entries]);
  const safe = m.text && st.note && m.entries.length ? `${m.text}\n\n${s.noteText}` : m.text;
  const mode = st.mode as Mode;

  const addTerm = (t: string) => {
    const v = t.trim().replace(/\s+/g, " ");
    if (!v) return;
    patch({ terms: st.terms.includes(v) ? st.terms : [...st.terms, v], keep: st.keep.filter((k) => k !== v) });
    setTerm("");
    setPicked("");
  };
  const onOpen = async (f: FileIn) => {
    let t = f.text;
    if (f.mime === "application/pdf" && f.blob) t = await (await import("@/apps/pdf/lib")).pdfText(f.blob, 200).catch(() => "");
    else if (!t && f.blob) t = await fileText(f.blob);
    docs.store.newDoc({ ...initial(), kinds: st.kinds, text: t }, f.name.replace(/\.[^.]+$/, "") || undefined);
  };

  const pieces: React.ReactNode[] = [];
  let at = 0;
  for (const h of m.hits) {
    if (h.from > at) pieces.push(text.slice(at, h.from));
    pieces.push(
      <button key={h.from} type="button" onClick={() => patch({ keep: [...st.keep, h.value], terms: h.kind === "custom" ? st.terms.filter((t) => t.toLowerCase() !== h.value.toLowerCase()) : st.terms })} title={`${s.kinds[h.kind]}: ${h.value} · ${s.keep}`}
        className="rounded-[5px] bg-cat-solid dark:bg-cat px-1.5 py-px font-mono text-[13px] font-semibold text-on-cat hover:brightness-110">
        {h.tag}
      </button>,
    );
    at = h.to;
  }
  pieces.push(text.slice(at));

  const commands: Command[] = [
    { id: "hide-sel", label: s.hideSel, keys: "mod+enter", run: () => addTerm(area.current ? area.current.value.slice(area.current.selectionStart, area.current.selectionEnd) : ""), inInputs: true, disabled: mode !== "hide" },
    { id: "copy-safe", label: `${s.copy}: ${s.out}`, run: () => copyText(safe), disabled: !m.text },
    ...(Object.keys(s.modes) as Mode[]).map((x) => ({ id: `mode-${x}`, label: s.modes[x], run: () => patch({ mode: x }) })),
  ];

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", "text/markdown", "text/csv", "application/json", "application/pdf", ".txt", ".md", ".csv", ".json", ".log", ".eml", ".pdf"]}
      onOpen={onOpen}
      shareSettings={() => ({ kinds: st.kinds, note: st.note })}
      next={mode === "hide" && m.text ? "text" : null}
      toTray={() => (mode === "hide" && m.text ? { name: "anonym.txt", mime: "text/plain", text: m.text } : mode === "restore" && r.text ? { name: "antwort.txt", mime: "text/plain", text: r.text } : null)}
      exports={[
        ...(m.text ? [{ id: "masked", label: s.masked, run: () => downloadText(m.text, "anonym.txt") }] : []),
        ...(st.reply ? [{ id: "restored", label: s.restored, run: () => downloadText(r.text, lang === "de" ? "antwort.txt" : "answer.txt") }] : []),
      ]}
      commands={commands}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.step} value={mode} onChange={(v) => patch({ mode: v })} options={(Object.keys(s.modes) as Mode[]).map((v) => ({ value: v, label: s.modes[v] }))} className="self-start" />

        {mode === "hide" ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <Panel
                title={s.input}
                titleFor="mk-in"
                actions={
                  <>
                    <Button size="sm" variant="ghost" disabled={!picked.trim()} onMouseDown={(e) => e.preventDefault()} onClick={() => addTerm(picked)}><EyeOff size={16} aria-hidden />{s.hideSel}</Button>
                    {st.text ? (
                      <Button size="iconSm" variant="ghost" aria-label={s.clear} title={s.clear} onClick={() => patch({ text: "", terms: [], keep: [] })}><Eraser size={16} /></Button>
                    ) : (
                      <Button size="sm" onClick={() => patch({ text: s.sampleText })}>{s.sample}</Button>
                    )}
                  </>
                }
              >
                <textarea id="mk-in" ref={area} value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} onSelect={(e) => setPicked(e.currentTarget.value.slice(e.currentTarget.selectionStart, e.currentTarget.selectionEnd))} placeholder={s.inPh} spellCheck={false}
                  className={cn(box, "block w-full resize-none bg-surface outline-none placeholder:text-subtle")} />
              </Panel>
              <Panel kind="output" title={s.out} meta={<span role="status">{m.entries.length ? s.found(m.entries.length) : s.nothing}</span>} actions={<CopyButton size="sm" text={safe} />}>
                <div tabIndex={0} className={box}>
                  {text ? pieces : <span className="text-subtle">{s.empty}</span>}
                  {st.note && m.entries.length > 0 && <span className="text-muted">{`\n\n${s.noteText}`}</span>}
                </div>
              </Panel>
            </div>
            {m.entries.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
                <TriangleAlert size={18} aria-hidden className="shrink-0 text-warn" />
                <p className="min-w-[240px] flex-1">{s.warn} {s.hint}</p>
                <Button size="sm" onClick={() => patch({ mode: "restore" })}><Undo2 size={16} aria-hidden />{s.next}</Button>
              </div>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <section className="rounded-md border border-line bg-surface p-4">
                <h2 className="mb-2 text-[15px] font-bold">{s.what}</h2>
                <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                  {KINDS.filter((k) => k !== "custom").map((k) => (
                    <Checkbox key={k} label={s.kinds[k]} className="min-h-9 text-sm" checked={st.kinds.includes(k)} onChange={(e) => patch({ kinds: e.target.checked ? [...st.kinds, k] : st.kinds.filter((x) => x !== k) })} />
                  ))}
                </div>
                <form className="mt-3 flex gap-2 border-t border-line pt-3" onSubmit={(e) => (e.preventDefault(), addTerm(term))}>
                  <Input aria-label={s.terms} value={term} onChange={(e) => setTerm(e.target.value)} placeholder={s.termPh} className="h-10" />
                  <Button type="submit" disabled={!term.trim()}><Plus size={16} aria-hidden />{s.add}</Button>
                </form>
                {st.terms.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {st.terms.map((t) => (
                      <li key={t} className="flex items-center rounded-[6px] bg-cat-tint pl-2.5 text-sm font-medium">{t}<button type="button" aria-label={`${s.remove}: ${t}`} onClick={() => patch({ terms: st.terms.filter((x) => x !== t) })} className="inline-flex size-8 items-center justify-center text-muted hover:text-ink"><X size={14} /></button></li>
                    ))}
                  </ul>
                )}
                <Checkbox label={s.note} className="mt-1 text-sm" checked={st.note} onChange={(e) => patch({ note: e.target.checked })} />
              </section>
              <section className="rounded-md border border-line bg-surface p-4">
                <h2 className="mb-2 text-[15px] font-bold">{s.list}</h2>
                {m.entries.length ? (
                  <ul className="max-h-[320px] divide-y divide-line overflow-auto">
                    {m.entries.map((e) => (
                      <li key={e.tag} className="flex items-center gap-3 py-1.5 text-sm">
                        <span className="w-[46%] truncate font-mono text-[13px] text-cat" title={e.tag}>{e.tag}</span>
                        <span className="min-w-0 flex-1 truncate font-medium" title={e.value}>{e.value}{e.count > 1 && <span className="ml-1.5 text-muted">× {e.count}</span>}</span>
                        <Button size="sm" variant="ghost" onClick={() => patch({ keep: [...st.keep, e.value], terms: st.terms.filter((t) => t.toLowerCase() !== e.value.toLowerCase()) })}>{s.keep}</Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">{s.empty}</p>
                )}
                {st.keep.length > 0 && (
                  <div className="mt-3 border-t border-line pt-3">
                    <h3 className="mb-1.5 text-[13px] font-semibold text-muted">{s.kept}</h3>
                    <ul className="flex flex-wrap gap-1.5">
                      {st.keep.map((k) => (
                        <li key={k}><Button size="sm" title={s.hideAgain} onClick={() => patch({ keep: st.keep.filter((x) => x !== k) })}><EyeOff size={14} aria-hidden /><span className="max-w-[180px] truncate">{k}</span></Button></li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>
          </>
        ) : m.entries.length === 0 ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 rounded-md border border-line bg-surface p-8 text-center">
            <p className="max-w-[44ch] text-muted">{s.noList}</p>
            <Button onClick={() => patch({ mode: "hide" })}>{s.back}</Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <Panel title={s.reply} titleFor="mk-re" actions={st.reply ? <Button size="iconSm" variant="ghost" aria-label={s.clear} title={s.clear} onClick={() => patch({ reply: "" })}><Eraser size={16} /></Button> : null}>
                <textarea id="mk-re" value={st.reply} onChange={(e) => patch({ reply: e.target.value }, "reply")} placeholder={s.replyPh} spellCheck={false} className={cn(box, "block w-full resize-none bg-surface outline-none placeholder:text-subtle")} />
              </Panel>
              <Panel kind="output" title={s.result} meta={st.reply ? <span role="status">{s.used(r.used, m.entries.length)}</span> : null} actions={<CopyButton size="sm" text={r.text} />}>
                <div tabIndex={0} className={box}>
                  {r.parts.map((p, i) => p.tag ? <mark key={i} title={p.tag} className={cn("rounded-[4px] px-1 text-ink", p.known ? "bg-cat-tint" : "bg-warn-soft underline decoration-warn decoration-2 underline-offset-4")}>{p.text}</mark> : <span key={i}>{p.text}</span>)}
                </div>
              </Panel>
            </div>
            {r.unknown.length > 0 && (
              <p role="alert" className="flex items-center gap-2 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm"><TriangleAlert size={18} aria-hidden className="shrink-0 text-warn" />{s.unknown(r.unknown.join(", "))}</p>
            )}
          </>
        )}
      </div>
    </AppFrame>
  );
}
