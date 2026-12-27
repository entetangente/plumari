"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, FileText, Minus, Upload, X } from "lucide-react";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { cn, downloadBlob } from "@/lib/utils";
import { ai } from "@/platform/ai";
import { usePresets } from "@/platform/presets";
import { check, type Result } from "./format/check";
import { correct, fromText, isDocx, isPdf, problem, read, type Problem } from "./format";
import { checkable, demands, guideText, pieces, readGuide, type Reading } from "./format/guide";
import type { Model } from "./format/model";
import { fixQuotes, fixSpaces } from "./format/typing";
import { asFree, useReading, warmUp } from "./format/free";
import { named, textFacts, type Fact } from "./format/facts";
import { isPlan, run, type Outcome } from "./format/plan";
import { oneEach } from "./format/plain";
import { sayWhy, whyNot } from "./format/why";
import { FREE_MAX, RULE_IDS, START, usual, type Free, type RuleId, type Rules } from "./format/rules";
import { phrase, readRule, runOwn, surely, type OwnRule } from "./own-rules";
import { AiHint, AiOffer, FreeAdd, FreeRow } from "./free-view";

export type FormatFile = { name: string; blob: Blob };
/** Where the rules came from, kept with them so people can compare. */
export type Origin = Pick<Reading, "from" | "rest">;

const S = {
  en: {
    file: "What should be checked?", drop: "Drop a Word file or a PDF here", choose: "Choose a file", other: "Another file", remove: "Remove file", own: "or write or paste a text. It is then checked here.", ownText: "Your text", reading: "Reading the file …",
    guide: "What is required?", guideHint: "Paste what your guide says, for example from your university or your company.", example: "Times New Roman 12 pt, line spacing 1.5, justified. Formulas must be centred …", take: "Take over rules", pick: "Read guide from a file", isGuide: (n: string) => `Is “${n}” the guide itself, not your paper?`, fromIt: "Read the rules from it", noRules: "No rules were found in this file.", usual: "Start with common rules", nothing: "No rule recognised in this text. Add the rules by hand or start with the common ones.",
    rules: "Rules", add: "Add a rule …", again: "Paste a guide", keep: "Remember rules", name: "Name, e.g. History seminar", save: "Save", saved: "Remembered rules", drop1: "Delete", clear: "Remove all", cancel: "Cancel",
    names: { fonts: "Font", line: "Line spacing", align: "Alignment", hyphen: "Hyphenation", margins: "Margins", paper: "Paper size", pageNumbers: "Page numbers", headings: "Headings", foot: "Footnotes", quote: "Indented quotations", length: "Length", toc: "Table of contents", parts: "Required parts", quotes: "Quotation marks", spaces: "No double spaces" } as Record<RuleId, string>,
    ok: "met", bad: "not met", open: "not checked", size: "Size in pt", fontName: "Font", or: "or", orMore: "Add another allowed font", lineLabel: "Line spacing",
    align: { justify: "Justified", left: "Aligned left" }, paper: { a4: "A4", letter: "US Letter" }, numbers: { any: "anywhere", center: "centred", right: "right" }, marks: { de: "„German“", en: "“English”" }, side: { top: "Top", bottom: "Bottom", left: "Left", right: "Right" }, least: "at least", units: { pages: "Pages", words: "Words", chars: "Characters" }, from: "from", to: "to", level: "Level",
    removeRule: (n: string) => `Remove rule: ${n}`, places: (n: number) => `Show ${n === 1 ? "the place" : `${n} places`}`, more: (n: number) => `and ${n} more`, source: "In the guide", rest: (n: number) => `${n === 1 ? "One sentence" : `${n} sentences`} plumari cannot check`, restHint: "Please look at these yourself. What can be checked and applies to you, for example the length, you can add as a rule above.",
    sum: (a: number, b: number) => `${a} of ${b} rules met`, waiting: "Choose a file, then you see what fits.", openSum: (n: number) => `${n} could not be checked`, all: "Everything fits.",
    fix: "Save corrected copy", fixText: "Correct in the text", fixHint: "Your file stays as it is. The copy goes to your downloads.", include: "Correct this", doneFile: (n: string) => `Saved as ${n}`, left: "Still to do by hand:", none: "The copy meets every rule that was checked.", pdf: "A PDF can only be checked. With the Word file plumari can also correct it.", look: "Look through the copy in Word before you hand it in. Page breaks may have moved.",
    err: { old: "This is an old .doc file. Save it in Word as .docx, then it works.", locked: "This file has a password. Remove it first, then it can be checked.", broken: "This file cannot be read. Open it in Word and save it again as an ordinary Word document (.docx).", scan: "This PDF only holds pictures of pages, so no fonts can be read from it." } as Record<Problem, string>,
    note: "Title pages, code and formulas are left alone.",
  },
  de: {
    file: "Was soll geprüft werden?", drop: "Zieh eine Word-Datei oder ein PDF hierher", choose: "Datei auswählen", other: "Andere Datei", remove: "Datei entfernen", own: "oder schreib oder füg einen Text ein, dann wird er hier geprüft.", ownText: "Dein Text", reading: "Datei wird gelesen …",
    guide: "Was ist vorgegeben?", guideHint: "Füg ein, was in deinem Leitfaden steht, zum Beispiel von deiner Hochschule oder deiner Firma.", example: "Schriftart Times New Roman 12 pt, Zeilenabstand 1,5, Blocksatz. Formeln müssen zentriert sein …", take: "Regeln übernehmen", pick: "Leitfaden als Datei öffnen", isGuide: (n: string) => `Ist „${n}“ der Leitfaden selbst und nicht deine Arbeit?`, fromIt: "Vorgaben daraus übernehmen", noRules: "In dieser Datei wurden keine Vorgaben gefunden.", usual: "Mit üblichen Vorgaben anfangen", nothing: "In diesem Text wurde keine Regel erkannt. Füg die Regeln von Hand hinzu oder fang mit den üblichen an.",
    rules: "Regeln", add: "Regel hinzufügen …", again: "Leitfaden einfügen", keep: "Regeln merken", name: "Name, z. B. Seminar Geschichte", save: "Speichern", saved: "Gemerkte Regeln", drop1: "Löschen", clear: "Alle entfernen", cancel: "Abbrechen",
    names: { fonts: "Schrift", line: "Zeilenabstand", align: "Ausrichtung", hyphen: "Silbentrennung", margins: "Seitenränder", paper: "Papierformat", pageNumbers: "Seitenzahlen", headings: "Überschriften", foot: "Fußnoten", quote: "Eingerückte Zitate", length: "Umfang", toc: "Inhaltsverzeichnis", parts: "Pflichtteile", quotes: "Anführungszeichen", spaces: "Keine doppelten Leerzeichen" } as Record<RuleId, string>,
    ok: "erfüllt", bad: "nicht erfüllt", open: "nicht geprüft", size: "Größe in pt", fontName: "Schriftart", or: "oder", orMore: "Weitere erlaubte Schrift", lineLabel: "Zeilenabstand",
    align: { justify: "Blocksatz", left: "Linksbündig" }, paper: { a4: "A4", letter: "US Letter" }, numbers: { any: "egal wo", center: "mittig", right: "rechts" }, marks: { de: "„deutsch“", en: "“englisch”" }, side: { top: "Oben", bottom: "Unten", left: "Links", right: "Rechts" }, least: "mindestens", units: { pages: "Seiten", words: "Wörter", chars: "Zeichen" }, from: "von", to: "bis", level: "Ebene",
    removeRule: (n: string) => `Regel entfernen: ${n}`, places: (n: number) => (n === 1 ? "Stelle zeigen" : `${n} Stellen zeigen`), more: (n: number) => `und ${n} weitere`, source: "Im Leitfaden", rest: (n: number) => `${n === 1 ? "Einen Satz" : `${n} weitere Sätze`} prüft plumari nicht`, restHint: "Schau hier bitte selbst nach. Was sich prüfen lässt und für dich gilt, zum Beispiel der Umfang, kannst du oben als Regel hinzufügen.",
    sum: (a: number, b: number) => `${a} von ${b} Regeln erfüllt`, waiting: "Wähle eine Datei, dann siehst du, was passt.", openSum: (n: number) => `${n} nicht prüfbar`, all: "Alles passt.",
    fix: "Korrigierte Kopie speichern", fixText: "Im Text korrigieren", fixHint: "Deine Datei bleibt, wie sie ist. Die Kopie landet bei deinen Downloads.", include: "Mit korrigieren", doneFile: (n: string) => `Gespeichert als ${n}`, left: "Das bleibt für dich zu tun:", none: "Die Kopie erfüllt jede geprüfte Regel.", pdf: "Ein PDF lässt sich nur prüfen. Mit der Word-Datei kann plumari es auch korrigieren.", look: "Sieh die Kopie vor der Abgabe in Word durch. Seitenumbrüche können sich verschoben haben.",
    err: { old: "Das ist eine alte .doc-Datei. Speichere sie in Word als .docx, dann klappt es.", locked: "Diese Datei hat ein Passwort. Entferne es zuerst, dann lässt sie sich prüfen.", broken: "Diese Datei lässt sich nicht lesen. Öffne sie in Word und speichere sie noch einmal als normales Word-Dokument (.docx).", scan: "Dieses PDF besteht nur aus Bildern von Seiten, daraus lassen sich keine Schriften lesen." } as Record<Problem, string>,
    note: "Deckblatt, Code und Formeln bleiben, wie sie sind.",
  },
};
type Strings = (typeof S)["de"];
const FONTS = ["Times New Roman", "Arial", "Calibri", "Cambria", "Garamond", "Georgia", "Helvetica", "Verdana", "Aptos", "Book Antiqua", "Palatino Linotype"];

const NO_FREE: Free[] = [];
/** Rules about words can be written here too. They are read anew each time, there is nothing to keep. */
function aboutWords(f: Free, lang: Locale): OwnRule | null {
  const r = f.plan ? null : readRule(f.text, lang);
  return r && r.t !== "plan" && r.t !== "file" && (!f.guide || surely(r, f.text)) ? r : null;
}
type Loaded = { blob: Blob; model?: Model; err?: Problem };

/** Plain text says less than a Word file, but it does say what is written. */
const ofText = new WeakMap<Model, Fact[]>();
const shown = (model: Model | null | undefined) => {
  if (!model || model.facts || model.from !== "text") return model?.facts;
  if (!ofText.has(model)) ofText.set(model, textFacts(model.paras.map((p) => p.text).join("\n")));
  return ofText.get(model);
};
/** How the rules in people's own words turn out. Undefined: cannot be told yet, or not from this file. */
export function judge(free: Free[], model: Model | null | undefined, lang: Locale): (Outcome | undefined)[] {
  const known = shown(model);
  return free.map((f) => {
    const own = aboutWords(f, lang);
    if (own && model) {
      const text = model.paras.map((p) => p.text).join("\n\n");
      const [r] = runOwn(text, [own], lang);
      return { state: r.state === "unused" ? "open" as const : r.state, found: r.missing.join(", "), places: r.at.map((a) => ({ text: text.slice(Math.max(0, text.lastIndexOf(" ", a.from - 25)), a.to + 30).replace(/\s+/g, " ").trim(), where: "", value: "" })) };
    }
    return isPlan(f.plan) && known ? run(f.plan, named(f.text, known), lang) : undefined;
  });
}

export function FormatView({ file, text, rules, origin, lang, onFile, onText, onRules }: { file?: FormatFile; text: string; rules: Rules; origin?: Origin; lang: Locale; onFile: (f?: FormatFile) => void; onText: (t: string) => void; onRules: (r: Rules, o?: Origin, key?: string) => void }) {
  const s = S[lang];
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [skip, setSkip] = useState<Partial<Record<RuleId, true>>>({});
  const [done, setDone] = useState<{ name: string; blob: Blob; rules: Rules; after: Result[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState(false);
  const blob = file?.blob, name = file?.name ?? "";
  useEffect(() => {
    if (!blob) return;
    let live = true;
    read(blob, name, lang).then((model) => live && setLoaded({ blob, model }), (e) => live && setLoaded({ blob, err: problem(e) }));
    return () => {
      live = false;
    };
  }, [blob, name, lang]);
  const now = blob && loaded?.blob === blob ? loaded : null;
  const own = useMemo(() => (!blob && text.trim() ? fromText(text) : null), [blob, text]);
  const model = blob ? now?.model : own;
  const results = useMemo(() => (model ? check(model, rules, lang) : []), [model, rules, lang]);
  const set = RULE_IDS.filter((id) => rules[id] !== undefined);
  const todo = results.filter((r) => r.fix && !skip[r.id]).map((r) => r.id);
  const free = rules.free ?? NO_FREE;
  const setFree = (list: Free[], key?: string) => {
    const next = { ...rules, free: list };
    if (!list.length) delete (next as Rules).free;
    onRules(next, origin, key);
  };
  const words = useMemo(() => (rules.free ?? NO_FREE).map((f) => aboutWords(f, lang)), [rules.free, lang]);
  const reading = useReading(free.filter((_, i) => !words[i]), (text, got) => setFree(free.map((f) => (f.text === text && !f.plan ? { ...f, ...got } : f)), "free-read"));
  const known = useMemo(() => shown(model), [model]);
  const outcomes = useMemo(() => judge(rules.free ?? NO_FREE, model, lang), [rules.free, model, lang]);
  // What a guide says beyond formatting is listed at the end, an own rule keeps its place and says why.
  const rows = free.map((f, i) => ({ f, r: outcomes[i], i })).filter(({ f, i }) => words[i] || !(f.guide && ((f.plan && !isPlan(f.plan)) || (!f.plan && reading.state.is === "none"))));
  const rest = [...new Set([...(origin?.rest ?? []), ...free.filter((_, i) => !rows.some((x) => x.i === i)).map((f) => f.text)])];
  const unread = free.filter((f, i) => !f.plan && !words[i]).length;
  const add = (line: string): boolean => {
    const all = oneEach(line);
    if (all.length < 2) return addOne(line);
    setFree([...free, ...all.filter((x) => !free.some((f) => f.text === x)).map((x) => asFree(x))].slice(0, FREE_MAX));
    return true;
  };
  const addOne = (text: string): boolean => {
    if (free.some((f) => f.text === text) || free.length >= FREE_MAX) return true;
    const r = readRule(text, lang, reading.state.is !== "none");
    if (r?.t === "file") {
      onRules({ ...rules, ...r.rules }, { from: { ...origin?.from, ...readGuide(text, lang).from }, rest: origin?.rest ?? [] });
      return true;
    }
    if (!r && reading.state.is === "none") return false;
    setFree([...free, asFree(text)]);
    return true;
  };
  const change = (i: number, text: string): boolean => {
    if (free.some((f, k) => k !== i && f.text === text)) return true;
    const next = asFree(text);
    if (!next.plan && !aboutWords(next, lang) && reading.state.is === "none") return false;
    setFree(free.toSpliced(i, 1, next));
    return true;
  };
  const judged = [...results, ...outcomes.filter((o) => o !== undefined)].filter((r) => r.state !== "open");
  const open = results.length + rows.length - judged.length - unread;
  const met = judged.filter((r) => r.state === "ok").length;
  const pdf = !!file && isPdf(file.name, file.blob.type);
  const saved = done && done.blob === blob && done.rules === rules ? done : null;

  const fixNow = async () => {
    if (!file) {
      const lines = (f: (l: string) => string) => (t: string) => t.split("\n").map(f).join("\n");
      let out = text;
      if (todo.includes("spaces")) out = lines(fixSpaces)(out);
      if (todo.includes("quotes")) out = lines((l) => fixQuotes(l, rules.quotes!))(out);
      return onText(out);
    }
    setBusy(true);
    try {
      const { blob: copy, after } = await correct(file.blob, rules, todo, lang);
      const as = `${file.name.replace(/\.[^.]+$/, "")}-${lang === "de" ? "korrigiert" : "corrected"}.docx`;
      downloadBlob(copy, as);
      setDone({ name: as, blob: file.blob, rules, after });
    } catch (e) {
      setLoaded({ blob: file.blob, err: problem(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-4">
        <Source file={file} own={!!own} s={s} onFile={onFile} />
        {now?.err && <ErrorNote>{s.err[now.err]}</ErrorNote>}
        {!(set.length || free.length) || guide ? (
          <Guide s={s} lang={lang} file={file} onPaper={() => onFile(undefined)} onCancel={set.length || free.length ? () => setGuide(false) : undefined} onRules={(r, o) => { onRules(r, o); setGuide(false); }} />
        ) : (
          <Panel title={s.rules} actions={<Button size="sm" variant="ghost" onClick={() => setGuide(true)}>{s.again}</Button>}>
            <ul className="divide-y divide-line">
              {set.map((id) => (
                <Row key={id} id={id} rules={rules} r={results.find((x) => x.id === id)} s={s} lang={lang} from={origin?.from?.[id]} skipped={!!skip[id]} onSkip={(v) => setSkip((o) => ({ ...o, [id]: v || undefined }))} onChange={(r, key) => onRules(r, origin, key)} />
              ))}
              {rows.map(({ f, r, i }) => (
                <FreeRow key={f.text} rule={f} own={words[i] ? phrase(words[i], lang) : undefined} r={r} from={!model ? "none" : known ? "word" : "other"} lang={lang} now={reading.now === f.text} broken={reading.broken.has(f.text)} onAgain={reading.again} onEdit={(text) => change(i, text)} onRemove={() => setFree(free.filter((_, k) => k !== i))} />
              ))}
            </ul>
            <AiOffer state={reading.state} rules={unread} lang={lang} />
            <FreeAdd lang={lang} onAdd={add} />
            {(!unread || reading.state.is === "ready") && <AiHint state={reading.state} lang={lang} />}
            <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
              {set.length < RULE_IDS.length && (
                <Select aria-label={s.add} value="" onChange={(e) => { const id = e.target.value as RuleId; if (START[id]) onRules({ ...rules, [id]: START[id](lang) }, origin); }} className="h-9 w-auto min-w-[200px] text-sm">
                  <option value="">{s.add}</option>
                  {RULE_IDS.filter((id) => rules[id] === undefined).map((id) => <option key={id} value={id}>{s.names[id]}</option>)}
                </Select>
              )}
              <Keep rules={rules} s={s} />
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onRules({}, undefined)}>{s.clear}</Button>
            </div>
          </Panel>
        )}
        {!guide && !!(set.length || free.length) && !!rest.length && (
          <details className="rounded-md border border-line bg-surface px-4 py-3 text-sm">
            <summary className="cursor-pointer font-semibold">{s.rest(rest.length)}</summary>
            <p className="mt-2 text-muted">{s.restHint}</p>
            <ul className="mt-1 list-disc pl-5">{rest.map((x) => { const why = whyNot(x); return <li key={x} className="py-0.5 [overflow-wrap:anywhere]">{x}{why && <span className="block text-muted">{sayWhy(why, lang)}</span>}</li>; })}</ul>
          </details>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div role="status" className="flex flex-col gap-1 rounded-md border-2 border-cat bg-cat-tint p-4">
          {blob && !now ? <p>{s.reading}</p> : !model || !(set.length || free.length) ? <p className="text-sm">{!model ? s.waiting : s.guideHint}</p> : (
            <>
              <p className="text-xl font-bold">{s.sum(met, judged.length)}</p>
              {judged.length > 0 && met === judged.length && <p className="text-sm">{s.all}</p>}
              {open > 0 && <p className="text-sm text-muted">{s.openSum(open)}</p>}
            </>
          )}
        </div>
        {todo.length > 0 && (
          <>
            <Button variant="primary" disabled={busy} onClick={fixNow}>{file ? s.fix : s.fixText}</Button>
            {file && <p className="text-[13px] text-muted">{s.fixHint} {s.note}</p>}
          </>
        )}
        {pdf && met < judged.length && <p className="text-[13px] text-muted">{s.pdf}</p>}
        {saved && (
          <div role="status" className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4 text-sm">
            <p className="font-semibold [overflow-wrap:anywhere]">{s.doneFile(saved.name)}</p>
            {saved.after.some((r) => r.state === "bad") ? (
              <>
                <p>{s.left}</p>
                <ul className="list-disc pl-5">{saved.after.filter((r) => r.state === "bad").map((r) => <li key={r.id}>{s.names[r.id]}: {r.found}</li>)}</ul>
              </>
            ) : <p>{s.none}</p>}
            <p className="text-muted">{s.look}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Source({ file, own, s, onFile }: { file?: FormatFile; own: boolean; s: Strings; onFile: (f?: FormatFile) => void }) {
  const pick = useRef<HTMLInputElement>(null);
  // Dropped files arrive through the frame of the app, this only opens the picker.
  const input = (
    <input ref={pick} type="file" accept=".docx,.docm,.dotx,.doc,.pdf" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => {
      const f = e.target.files?.[0];
      if (f) onFile({ name: f.name, blob: f });
      e.target.value = "";
    }} />
  );
  const open = () => pick.current?.click();
  if (file || own)
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-cat/30 bg-cat-tint px-4 py-2.5">
        <FileText size={18} aria-hidden className="shrink-0 text-cat" />
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{file?.name ?? s.ownText}</p>
        <Button size="sm" onClick={open}>{file ? s.other : s.choose}</Button>
        {file && <Button size="iconSm" variant="ghost" aria-label={s.remove} title={s.remove} onClick={() => onFile(undefined)}><X size={16} /></Button>}
        {input}
      </div>
    );
  return (
    <Panel title={s.file}>
      <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-[14px_0_14px_14px] bg-cat-tint text-cat"><Upload size={22} aria-hidden /></span>
        <p className="text-[15px]">{s.drop}</p>
        <Button onClick={open}>{s.choose}</Button>
        <p className="text-[13px] text-muted">{s.own}</p>
        {input}
      </div>
    </Panel>
  );
}

const APP = "write-format";
function Guide({ s, lang, file, onPaper, onRules, onCancel }: { s: Strings; lang: Locale; /** what is to be checked; people also drop the guide there */ file?: FormatFile; /** that file was the guide, so there is no paper yet */ onPaper: () => void; onRules: (r: Rules, o?: Origin) => void; onCancel?: () => void }) {
  const [draft, setDraft] = useState("");
  const [none, setNone] = useState(false);
  const { list, remove } = usePresets<Rules>(APP);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  /** A whole guide explains more than it asks for. Only what asks for something that shows in a file is a rule. */
  /** Of a whole guide, only what shows in a file becomes a row. The rest stays readable in one list. */
  const rows = (rest: string[]) => {
    // "Tabellen: Tabellen sind …" is said twice.
    const asks = rest.flatMap(oneEach).filter(demands).map((x) => x.replace(/^(\p{L}+): (?=\1)/u, ""));
    const some = asks.filter((x) => checkable(x) || !!aboutWords(asFree(x, true), lang)).slice(0, FREE_MAX);
    return { free: some.map((x) => asFree(x, true)), left: asks.filter((x) => !some.includes(x)) };
  };
  const takeFile = async (f: FormatFile, wasPaper = false) => {
    setBusy(true);
    setBad("");
    setNone(false);
    try {
      const { rules, from, rest } = readGuide(guideText(await read(f.blob, f.name, lang)), lang);
      const { free, left } = rows(rest);
      if (!Object.keys(rules).length && !free.some((x) => isPlan(x.plan))) return setBad(s.noRules);
      if (wasPaper) onPaper();
      onRules({ ...rules, ...(free.length && { free }) }, { from, rest: left });
    } catch (e) {
      setBad(s.err[problem(e)]);
    } finally {
      setBusy(false);
    }
  };
  const take = () => {
    const { rules, from, rest } = readGuide(draft, lang);
    // A few notes are rules of one's own: each keeps its row, also the ones that cannot be checked.
    const { free, left } = pieces(draft) > 20 ? rows(rest) : { free: rest.flatMap(oneEach).slice(0, FREE_MAX).map((x) => asFree(x, pieces(draft) > 8)), left: rest.slice(FREE_MAX) };
    // Without a model on this computer, sentences no pattern can read stay a list for people.
    const some = Object.keys(rules).length > 0 || free.some((f) => f.plan || aboutWords(f, lang)) || (free.length > 0 && !!ai());
    if (some) onRules({ ...rules, ...(free.length && { free }) }, { from, rest: left });
    else setNone(true);
  };
  return (
    <Panel title={s.guide} titleFor="w-guide">
      <div className="flex flex-col gap-3 p-4">
        {file && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-cat/30 bg-cat-tint px-3 py-2.5">
            <p className="min-w-0 text-sm [overflow-wrap:anywhere]">{s.isGuide(file.name)}</p>
            <Button size="sm" disabled={busy} onClick={() => takeFile(file, true)}>{busy ? s.reading : s.fromIt}</Button>
          </div>
        )}
        <p id="w-guide-hint" className="text-sm text-muted">{s.guideHint}</p>
        <textarea id="w-guide" onFocus={warmUp} aria-describedby="w-guide-hint" value={draft} onChange={(e) => { setDraft(e.target.value); setNone(false); }} placeholder={s.example} className="block min-h-32 w-full resize-y rounded-sm border border-control bg-surface p-3 text-[15px] leading-relaxed placeholder:text-subtle" />
        {none && <ErrorNote>{s.nothing}</ErrorNote>}
        {bad && <ErrorNote>{bad}</ErrorNote>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!draft.trim()} onClick={take}>{s.take}</Button>
          <Button disabled={busy} onClick={() => pick.current?.click()}>{busy && !file ? s.reading : s.pick}</Button>
          <Button onClick={() => onRules(usual(lang))}>{s.usual}</Button>
          <input ref={pick} type="file" data-guide accept=".docx,.docm,.dotx,.pdf" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void takeFile({ name: f.name, blob: f });
            e.target.value = "";
          }} />
          {onCancel && <Button variant="ghost" onClick={onCancel}>{s.cancel}</Button>}
        </div>
        {list.length > 0 && (
          <div className="flex flex-col gap-1.5 border-t border-line pt-3">
            <h3 className="text-sm font-semibold">{s.saved}</h3>
            <ul className="flex flex-wrap gap-1.5">
              {list.map((x) => (
                <li key={x.name} className="flex items-center rounded-sm border border-line">
                  <button type="button" className="h-9 cursor-pointer px-3 text-sm font-medium hover:text-primary" onClick={() => onRules(x.value)}>{x.name}</button>
                  <button type="button" aria-label={`${s.drop1}: ${x.name}`} className="inline-flex size-8 cursor-pointer items-center justify-center text-muted hover:text-ink" onClick={() => remove(x.name)}><X size={14} /></button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}

function Keep({ rules, s }: { rules: Rules; s: Strings }) {
  const { save } = usePresets<Rules>(APP);
  const [name, setName] = useState<string | null>(null);
  if (name === null) return <Button size="sm" variant="ghost" onClick={() => setName("")}>{s.keep}</Button>;
  return (
    <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save(name.trim(), rules); setName(null); }}>
      <Input autoFocus aria-label={s.name} placeholder={s.name} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="h-9 w-52 text-sm" />
      <Button size="sm" type="submit" disabled={!name.trim()}>{s.save}</Button>
    </form>
  );
}

const LOOK = { ok: "bg-ok-soft text-ok", bad: "bg-err-soft text-err", open: "bg-surface-2 text-muted" };
function Row({ id, rules, r, s, lang, from, skipped, onSkip, onChange }: { id: RuleId; rules: Rules; r?: Result; s: Strings; lang: Locale; from?: string; skipped: boolean; onSkip: (v: boolean) => void; onChange: (r: Rules, key?: string) => void }) {
  const [show, setShow] = useState(false);
  const places = r?.places.filter((p) => p.text || p.where) ?? [];
  const Icon = r?.state === "ok" ? Check : r?.state === "bad" ? X : Minus;
  return (
    <li aria-label={s.names[id]} className="flex gap-3 px-4 py-3">
      <span className={cn("mt-1.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full", LOOK[r?.state ?? "open"])}>
        <Icon size={15} strokeWidth={2.5} aria-hidden />
        <span className="sr-only">{s[r?.state ?? "open"]}</span>
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h3 className="min-w-[150px] text-[15px] font-semibold">{s.names[id]}</h3>
          <Edit id={id} rules={rules} s={s} onChange={onChange} />
        </div>
        {r?.found && <p className={cn("text-sm [overflow-wrap:anywhere]", r.state === "bad" ? "text-err" : "text-muted")}>{r.found}</p>}
        {r?.note && <p className="text-[13px] text-muted">{r.note}</p>}
        {(places.length > 0 || r?.fix || from) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {(places.length > 0 || from) && (
              <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="inline-flex min-h-7 cursor-pointer items-center gap-1 text-sm font-semibold text-cat hover:underline">
                {places.length ? s.places(places.length) : s.source}
                <ChevronDown size={14} aria-hidden className={cn("transition-transform", show && "rotate-180")} />
              </button>
            )}
            {r?.fix && (
              <label className="inline-flex min-h-7 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={!skipped} onChange={(e) => onSkip(!e.target.checked)} className="size-4 cursor-pointer accent-[var(--primary)]" />
                {s.include}
              </label>
            )}
          </div>
        )}
        {show && (
          <div className="flex flex-col gap-2 rounded-sm bg-surface-2 p-3 text-sm">
            {from && <p><span className="text-muted">{s.source}: </span><q lang={lang}>{from}</q></p>}
            {places.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {places.slice(0, 12).map((p, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-3 [overflow-wrap:anywhere]">
                    <span className="min-w-0 flex-1 basis-[220px]">{p.text || p.where}{p.text && p.where && p.where !== p.text && <span className="text-muted"> · {p.where.slice(0, 60)}</span>}</span>
                    {p.value && <span className="text-muted">{p.value}</span>}
                  </li>
                ))}
                {places.length > 12 && <li className="text-muted">{s.more(places.length - 12)}</li>}
              </ul>
            )}
          </div>
        )}
      </div>
      <Button size="iconSm" variant="ghost" aria-label={s.removeRule(s.names[id])} title={s.removeRule(s.names[id])} onClick={() => { const next = { ...rules }; delete next[id]; onChange(next); }}><X size={15} /></Button>
    </li>
  );
}

function Edit({ id, rules, s, onChange }: { id: RuleId; rules: Rules; s: Strings; onChange: (r: Rules, key?: string) => void }) {
  const patch = <K extends RuleId>(k: K, v: Rules[K]) => onChange({ ...rules, [k]: v }, `rule-${k}`);
  const box = "h-9 px-2 text-sm";
  const field = (label: string, value: string, set: (v: string) => void, w = "w-16", visible = true) => (
    <label key={label} className="inline-flex items-center gap-1.5 text-sm">
      <span className={visible ? "text-muted" : "sr-only"}>{label}</span>
      <Input value={value} onChange={(e) => set(e.target.value)} className={cn(box, w)} />
    </label>
  );
  const choice = <T extends string>(label: string, value: T, options: Record<T, string>, set: (v: T) => void) => (
    <Select aria-label={label} value={value} onChange={(e) => set(e.target.value as T)} className={cn(box, "w-auto pr-8")}>
      {(Object.keys(options) as T[]).map((k) => <option key={k} value={k}>{options[k]}</option>)}
    </Select>
  );
  switch (id) {
    case "fonts":
      return (
        <div className="flex flex-wrap items-center gap-2">
          <datalist id="w-fonts">{FONTS.map((f) => <option key={f} value={f} />)}</datalist>
          {rules.fonts!.map((f, i) => {
            const set = (p: Partial<typeof f>) => patch("fonts", rules.fonts!.map((x, k) => (k === i ? { ...x, ...p } : x)));
            return (
              <span key={i} className="inline-flex items-center gap-1.5 text-sm">
                {i > 0 && <span className="text-muted">{s.or}</span>}
                <Input aria-label={s.fontName} list="w-fonts" value={f.name} onChange={(e) => set({ name: e.target.value })} className={cn(box, "w-40")} />
                <Input aria-label={s.size} value={f.size} onChange={(e) => set({ size: e.target.value })} className={cn(box, "w-14")} />
                {rules.fonts!.length > 1 && <button type="button" aria-label={`${s.drop1}: ${f.name}`} onClick={() => patch("fonts", rules.fonts!.filter((_, k) => k !== i))} className="inline-flex size-7 cursor-pointer items-center justify-center text-muted hover:text-ink"><X size={13} /></button>}
              </span>
            );
          })}
          {rules.fonts!.length < 6 && <Button size="sm" variant="ghost" title={s.orMore} onClick={() => patch("fonts", [...rules.fonts!, { name: "", size: rules.fonts!.at(-1)?.size ?? "" }])}>+ {s.or}<span className="sr-only">: {s.orMore}</span></Button>}
        </div>
      );
    case "line":
      return field(s.lineLabel, rules.line!, (v) => patch("line", v), "w-16", false);
    case "align":
      return choice(s.names.align, rules.align!, s.align, (v) => patch("align", v));
    case "paper":
      return choice(s.names.paper, rules.paper!, s.paper, (v) => patch("paper", v));
    case "pageNumbers":
      return choice(s.names.pageNumbers, rules.pageNumbers!, s.numbers, (v) => patch("pageNumbers", v));
    case "quotes":
      return choice(s.names.quotes, rules.quotes!, s.marks, (v) => patch("quotes", v));
    case "margins": {
      const m = rules.margins!;
      return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {(["top", "bottom", "left", "right"] as const).map((k) => field(s.side[k], m[k], (v) => patch("margins", { ...m, [k]: v }), "w-14"))}
          <span className="text-sm text-muted">cm</span>
          <label className="inline-flex min-h-7 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={m.least} onChange={(e) => patch("margins", { ...m, least: e.target.checked })} className="size-4 cursor-pointer accent-[var(--primary)]" />{s.least}</label>
        </div>
      );
    }
    case "headings": {
      const h = rules.headings!;
      return <div className="flex flex-wrap items-center gap-x-3 gap-y-2">{([1, 2, 3] as const).map((n) => field(`${s.level} ${n}`, h[`h${n}`], (v) => patch("headings", { ...h, [`h${n}`]: v }), "w-14"))}<span className="text-sm text-muted">pt</span></div>;
    }
    case "foot":
    case "quote": {
      const v = rules[id]!;
      return <div className="flex flex-wrap items-center gap-x-3 gap-y-2">{field(s.size, v.size, (x) => patch(id, { ...v, size: x }), "w-14")}{field(s.lineLabel, v.line, (x) => patch(id, { ...v, line: x }), "w-14")}</div>;
    }
    case "length": {
      const l = rules.length!;
      return <div className="flex flex-wrap items-center gap-x-3 gap-y-2">{field(s.from, l.min, (v) => patch("length", { ...l, min: v }), "w-20")}{field(s.to, l.max, (v) => patch("length", { ...l, max: v }), "w-20")}{choice(s.names.length, l.unit, s.units, (unit) => patch("length", { ...l, unit }))}</div>;
    }
    case "parts":
      return <Input aria-label={s.names.parts} value={rules.parts!} onChange={(e) => patch("parts", e.target.value)} className={cn(box, "min-w-0 flex-1 basis-[240px]")} />;
    default:
      return null;
  }
}

export { isDocx, isPdf };
