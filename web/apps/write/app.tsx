"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/components/providers/lang";
import { Panel, Stat } from "@/components/tool/panel";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadBlob, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments } from "@/platform/documents";
import { usePref } from "@/platform/prefs";
import { bibliography, htmlOf, markdownOf, plain, readSources, source, STYLES, type Lang, type Source, type Style } from "./cite";
import { looksLikeSources } from "./looks-like-sources";
import { AcademicView } from "./academic-view";
import { CitePanel } from "./cite-panel";
import { png, pictureSvg } from "./formula-files";
import { FormatView, isDocx, isPdf, type FormatFile, type Origin } from "./format-view";
import { sanitize, type Rules } from "./format/rules";
import { sanitizeOwn, type OwnRule } from "./own-rules";
import { ShortenView } from "./shorten-view";
import { MarkedText, type Mark } from "./marked";
import { FixAll, type Done } from "./fix-all-view";
import { FormulaPanel } from "./formula-panel";
import { looksLikeTex } from "./looks-like-tex";
import { mathKey, setMath, useMath, type Shown } from "./use-tex";
import { analyse, markdown, scoreLabel } from "./text";
import { useKind } from "~/science/papers";

/** plumari schreiben: a writing desk with live counts, goals, readability, Markdown preview and the sources of a paper. */
type View = "write" | "analyse" | "preview" | "cite" | "formula";
const MODES = ["count", "academic", "shorten", "format", "cite", "formula"] as const;
type Mode = (typeof MODES)[number];
/** What "Prüfen" can check. All but "general" are modes, so that each can be a tool of its own; "format" works on a file. */
type Check = "general" | "style" | "rules" | "shorten" | "format";
const CHECKS: Check[] = ["general", "style", "rules", "shorten", "format"];
const WAY: Record<string, Partial<St>> = { cite: { view: "cite" }, formula: { view: "formula" }, shorten: { view: "analyse", check: "shorten" }, format: { view: "analyse", check: "format" } };
/** What is on the screen, in the words of the modes. */
const shownMode = (x: St): Mode => {
  if (x.mode !== "count") return x.mode;
  if (x.view === "cite" || x.view === "formula") return x.view;
  if (x.view !== "analyse" || !x.check || x.check === "general") return "count";
  return x.check === "style" || x.check === "rules" ? "academic" : x.check;
};
export type St = { mode: Mode; tex: string; view: View; check?: Check; text: string; goal: string; sources: Source[]; style: Style; citeLang: Lang | ""; file?: FormatFile; rules?: Rules; origin?: Origin; own?: OwnRule[] };
const APP = "write";
const NO_RULES: Rules = {};
const NO_OWN: OwnRule[] = [];
export const initial = (mode: St["mode"] = "count"): St => ({ mode, tex: "", view: "write", text: "", goal: "", sources: [], style: "apa", citeLang: "" });

/** A file and rules may come from a link or a backup. */
const format = (o: Partial<St>): Pick<St, "file" | "rules" | "origin"> => {
  const list = (x: unknown) => (Array.isArray(x) ? x.filter((t): t is string => typeof t === "string").slice(0, 200) : []);
  const from = Object.fromEntries(Object.entries(o.origin?.from ?? {}).filter(([, v]) => typeof v === "string"));
  return {
    file: o.file?.blob instanceof Blob && typeof o.file.name === "string" ? { name: o.file.name, blob: o.file.blob } : undefined,
    rules: o.rules ? sanitize(o.rules) : undefined,
    origin: o.origin ? { from, rest: list(o.origin.rest) } : undefined,
  };
};

export const migrate = (x: unknown): St => {
  // The academic check used to be a setting of the analysis (0.3.0).
  const { focus, ...rest } = (x ?? {}) as Partial<St> & { focus?: string };
  const o = { ...initial(), ...rest };
  const mode = oneOf(o.mode, MODES, "count");
  return { ...o, mode: focus === "academic" && mode === "count" && o.view === "analyse" ? "academic" : mode, ...format(o), own: o.own ? sanitizeOwn(o.own) : undefined, sources: (Array.isArray(o.sources) ? o.sources : []).filter((q) => q && typeof q === "object").slice(0, 2000).map(source), style: oneOf(o.style, STYLES, "apa"), citeLang: oneOf(o.citeLang, ["", "de", "en"], ""), view: oneOf<View>(o.view, ["write", "analyse", "preview", "cite", "formula"], "write"), check: oneOf(o.check, CHECKS, "general") };
};

const S = {
  en: {
    focus: "Check for", focuses: { general: "Readability", style: "Style", rules: "Your own rules", shorten: "Shorten", format: "Formatting" },
    view: "View", views: { write: "Write", analyse: "Check", preview: "Preview", cite: "Sources", formula: "Formulas" }, wordFile: "Word equation (.docx)", refs: "References",
    placeholder: "Start typing or paste a text. Markdown works: # heading, **bold**, - list.",
    text: "Your text",
    words: "Words", chars: "Characters", noSpace: "without spaces", sentences: "Sentences", paras: "Paragraphs", read: "Reading time", speak: "Speaking time",
    min: "min", sec: "s",
    goal: "Word goal", goalOf: (a: string, b: string) => `${a} of ${b} words`,
    score: "Readability", scoreHint: "Flesch reading ease, 0 hard to 100 easy. Needs at least 10 words.",
    avg: "Words per sentence",
    long: "Long sentences (over 25 words)", noLong: "No sentence is longer than 25 words.",
    filler: "Filler words", noFiller: "No filler words found.",
    top: "Most used words",
    empty: "Write something to see the result.",
  },
  de: {
    focus: "Prüfen auf", focuses: { general: "Lesbarkeit", style: "Stil", rules: "Eigene Regeln", shorten: "Kürzen", format: "Formatierung" },
    view: "Ansicht", views: { write: "Schreiben", analyse: "Prüfen", preview: "Vorschau", cite: "Quellen", formula: "Formeln" }, wordFile: "Word-Formel (.docx)", refs: "Literaturverzeichnis",
    placeholder: "Einfach lostippen oder Text einfügen. Markdown geht auch: # Überschrift, **fett**, - Liste.",
    text: "Dein Text",
    words: "Wörter", chars: "Zeichen", noSpace: "ohne Leerzeichen", sentences: "Sätze", paras: "Absätze", read: "Lesezeit", speak: "Sprechzeit",
    min: "Min.", sec: "Sek.",
    goal: "Wortziel", goalOf: (a: string, b: string) => `${a} von ${b} Wörtern`,
    score: "Lesbarkeit", scoreHint: "Flesch-Index, 0 schwer bis 100 leicht. Braucht mindestens 10 Wörter.",
    avg: "Wörter pro Satz",
    long: "Lange Sätze (über 25 Wörter)", noLong: "Kein Satz ist länger als 25 Wörter.",
    filler: "Füllwörter", noFiller: "Keine Füllwörter gefunden.",
    top: "Häufigste Wörter",
    empty: "Schreib etwas, dann erscheint hier das Ergebnis.",
  },
};

export default function WriteApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const every = useDocuments<St>(APP, { initial: () => initial(), migrate });
  const docs = useKind(every, "count");
  // Whoever came for one of the checks finds it open, once.
  const came = useRef(false);
  useEffect(() => {
    if (!docs.ready || came.current || docs.active.state.mode !== "count") return;
    came.current = true;
    const at = WAY[entry ?? ""];
    if (at && !docs.store.get().fromShare) docs.store.setQuiet((o) => ({ ...o, ...at }));
  }, [docs, entry]);
  const kept = docs.active.state;
  const st = { ...kept, mode: shownMode(kept) };
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const [saved, setLast] = usePref<Rules>("write:rules", NO_RULES);
  const last = useMemo(() => sanitize(saved), [saved]);
  const [savedOwn, setLastOwn] = usePref<OwnRule[]>("write:own-rules", NO_OWN);
  const lastOwn = useMemo(() => sanitizeOwn(savedOwn), [savedOwn]);
  const own = st.own ?? lastOwn;
  const text = useDeferredValue(st.text);
  const a = useMemo(() => analyse(text, lang), [text, lang]);
  const math = useMath(text, st.view === "preview" && st.mode === "count");
  const html = useMemo(() => (st.view === "preview" ? markdown(text, (t, d) => math.get(mathKey(t, d))?.svg) : ""), [text, st.view, math]);
  const f = new Intl.NumberFormat(lang);
  const f1 = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const time = (wpm: number) => {
    const secs = Math.round((a.words / wpm) * 60);
    return secs < 60 ? `${secs} ${s.sec}` : `${Math.floor(secs / 60)} ${s.min}${secs % 60 ? ` ${secs % 60} ${s.sec}` : ""}`;
  };
  const [done, setDone] = useState<Done | null>(null);
  const goal = parseInt(st.goal, 10);
  const progress = goal > 0 ? Math.min(1, a.words / goal) : 0;

  const formatting = st.mode === "format";
  const academic = st.mode === "academic";
  const shortening = st.mode === "shorten";
  const long: Mark[] = [];
  if (st.mode === "count" && st.view === "analyse") {
    let at = 0;
    for (const ls of a.longSentences) {
      const from = text.indexOf(ls, at);
      if (from < 0) continue;
      at = from + ls.length;
      long.push({ from, to: at, look: "bg-warn-soft decoration-warn decoration-2" });
    }
  }
  const setText = (v: string, key?: string) => patch({ text: v }, key);

  const citeLang: Lang = st.citeLang || lang;
  /** At the end of the text, in place of an earlier list. */
  const insertList = () => {
    const head = `## ${S[citeLang].refs}`;
    const list = `${head}\n\n${bibliography(st.sources, st.style, citeLang).map((e) => markdownOf(e.pieces)).join("\n\n")}\n`;
    const at = st.text.lastIndexOf(`${head}\n`);
    const rest = at < 0 ? "" : /\n#{1,6} [\s\S]*$/.exec(st.text.slice(at + head.length))?.[0] ?? "";
    const before = (at < 0 ? st.text : st.text.slice(0, at)).trimEnd();
    patch({ mode: "count", view: "write", text: `${before ? `${before}\n\n` : ""}${list}${rest}` });
  };
  /** At the end of the text, on a line of its own. */
  const insertFormula = () => patch({ mode: "count", view: "write", text: `${st.text.trimEnd() ? `${st.text.trimEnd()}\n\n` : ""}$$${st.tex.trim()}$$\n` });
  /** A new paper usually has the same rules as the last one. */
  const setRules = (rules: Rules, origin?: Origin, key?: string) => {
    patch({ rules, origin }, key);
    setLast(rules);
  };
  const setOwn = (rules: OwnRule[]) => {
    patch({ own: rules });
    setLastOwn(rules);
  };
  const onOpen = (file: FileIn) => {
    if (file.blob && (isDocx(file.name, file.mime) || isPdf(file.name, file.mime) || /\.doc$/i.test(file.name))) {
      const own = { name: file.name, blob: file.blob };
      // A file put on an open check is the one to be checked.
      if (formatting) return patch({ file: own });
      return docs.store.newDoc({ ...initial(), ...WAY.format, file: own }, file.name.replace(/\.[^.]+$/, ""));
    }
    if (looksLikeTex(file.text.trim())) {
      const empty = st.mode === "formula" && !st.tex.trim();
      return empty ? patch({ tex: file.text.trim() }) : docs.store.newDoc({ ...initial(), ...WAY.formula, tex: file.text.trim() }, file.name.replace(/\.[^.]+$/, ""));
    }
    if (looksLikeSources(file.text) || /\.(bib|ris)$/i.test(file.name)) {
      const got = readSources(file.text);
      // More sources belong to the paper that is open, unless it has nothing to do with sources yet.
      if (got.length && (st.mode === "cite" || st.sources.length)) return docs.store.set((o) => ({ ...o, ...WAY.cite, sources: [...o.sources, ...got] }));
      if (got.length) return docs.store.newDoc({ ...initial(), ...WAY.cite, sources: got }, file.name.replace(/\.[^.]+$/, ""));
    }
    docs.store.newDoc({ ...initial(), text: file.text }, file.name.replace(/\.[^.]+$/, ""));
  };
  const refs = () => bibliography(st.sources, st.style, citeLang);
  // What leaves the app is what you see: the list of references or the text.
  const cite = st.mode === "cite";
  const md = () => (cite ? `${refs().map((e) => markdownOf(e.pieces)).join("\n\n")}\n` : st.text);
  const txt = () => (cite ? `${refs().map((e) => plain(e.pieces)).join("\n")}\n` : st.text);
  const name = cite ? (citeLang === "de" ? "literaturverzeichnis" : "references") : "text";
  const htmlDoc = (set?: Map<string, Shown>) => cite ? `<!DOCTYPE html>\n<html lang="${citeLang}"><meta charset="utf-8"><title>${S[citeLang].refs}</title>\n<body>\n${htmlOf(refs())}\n</body></html>\n` : `<!DOCTYPE html>\n<html lang="${a.lang}"><meta charset="utf-8"><title>${(text.split("\n")[0] || "plumari").replace(/[#<>&*_`]/g, "").trim()}</title>\n<body>\n${markdown(st.text, (t, d) => set?.get(mathKey(t, d))?.mathml)}\n</body></html>\n`;

  const formula = st.mode === "formula";
  const typeset = async () => (await import("./tex")).typeset(st.tex);
  // An unfinished formula has nothing to save; the panel says what is wrong with it.
  const save = (make: (t: Awaited<ReturnType<typeof typeset>>) => Blob | Promise<Blob>, ext: string) => async () => {
    if (!st.tex.trim()) return;
    try { downloadBlob(await make(await typeset()), `${lang === "de" ? "formel" : "formula"}.${ext}`); } catch {}
  };
  const formulaExports = [
    { id: "png", label: "PNG (.png)", run: save((t) => png(t.svg), "png") },
    { id: "svg", label: "SVG (.svg)", run: save((t) => new Blob([pictureSvg(t.svg)], { type: "image/svg+xml" }), "svg") },
    { id: "docx", label: s.wordFile, run: save(async (t) => (await import("./omml")).formulaDocx(t.tree, lang), "docx") },
    { id: "mml", label: "MathML (.mml)", run: save((t) => new Blob([t.mathml], { type: "application/mathml+xml" }), "mml") },
    { id: "tex", label: "LaTeX (.tex)", run: save(() => new Blob([`${st.tex.trim()}\n`], { type: "text/x-tex" }), "tex") },
  ];

  const editor = (
    <Panel title={s.text} titleFor="w-in" meta={<span role="status">{f.format(a.words)} {s.words}</span>}>
      <textarea
        id="w-in"
        value={st.text}
        onChange={(e) => patch({ text: e.target.value }, "text")}
        placeholder={s.placeholder}
        className="block h-[420px] w-full resize-y bg-surface p-5 text-[17px] leading-[1.7] outline-none placeholder:text-subtle lg:h-[560px]"
      />
    </Panel>
  );

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", "text/markdown", "text/x-tex", ".tex", ".txt", ".md", ".bib", ".ris", ".docx", ".docm", ".dotx", ".doc", ".pdf"]}
      onOpen={onOpen}
      share={() => ({ ...kept, file: undefined })}
      shareSettings={() => ({ mode: kept.mode, view: st.view, check: st.check, goal: st.goal, rules: st.rules, own: st.own })}
      next={!cite && !formula && !formatting && st.text.trim() ? "text" : null}
      toTray={() => (formula ? (st.tex.trim() ? { name: `${lang === "de" ? "formel" : "formula"}.tex`, mime: "text/x-tex", text: st.tex } : null) : (cite ? st.sources.length : st.text) ? { name: `${name}.md`, mime: "text/markdown", text: md() } : null)}
      exports={formula ? formulaExports : formatting && !st.text.trim() ? [] : [
        { id: "md", label: "Markdown (.md)", run: () => downloadText(md(), `${name}.md`, "text/markdown") },
        { id: "txt", label: "Text (.txt)", run: () => downloadText(txt(), `${name}.txt`) },
        { id: "html", label: "HTML (.html)", run: async () => downloadText(htmlDoc(cite ? undefined : await setMath(st.text).catch(() => undefined)), `${name}.html`, "text/html") },
      ]}
      autoTitle={(x) => x.text.split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "").slice(0, 28) || (shownMode(x) === "format" ? x.file?.name.replace(/\.[^.]+$/, "") ?? s.focuses.format : shownMode(x) === "cite" ? s.views.cite : shownMode(x) === "formula" ? s.views.formula : null)}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label={s.view} value={st.view} onChange={(v) => patch({ view: v as View })} options={Object.entries(s.views).map(([value, label]) => ({ value, label }))} />
          {st.view === "analyse" && <Segmented size="sm" label={s.focus} value={st.check ?? "general"} onChange={(v) => patch({ check: v as Check })} options={CHECKS.map((value) => ({ value, label: s.focuses[value] }))} />}
        </div>
        {(academic || shortening) && <div className="lg:max-w-[340px] empty:hidden"><FixAll key={docs.active.id} value={st.text} text={text} lang={lang} own={own} rules={st.rules ?? NO_RULES} done={done} onDone={setDone} onPaper={(p) => setText(p.text)} /></div>}
        {st.mode === "cite" ? <CitePanel sources={st.sources} style={st.style} citeLang={citeLang} lang={lang} onChange={patch} onInsert={insertList} /> : formula ? <FormulaPanel tex={st.tex} lang={lang} onChange={(tex, key) => patch({ tex }, key)} onInsert={insertFormula} /> : formatting ? <FormatView file={st.file} text={st.text} rules={st.rules ?? last} origin={st.origin} lang={lang} onFile={(file) => patch({ file })} onText={(v) => patch({ text: v })} onRules={setRules} /> : academic ? <AcademicView only={st.check === "rules" ? "rules" : "style"} value={st.text} text={text} lang={lang} rules={own} onText={setText} onRules={setOwn} /> : shortening ? <ShortenView text={st.text} lang={lang} rules={own} onText={setText} /> : <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          {st.view === "write" && editor}
          {st.view === "preview" && (
            <Panel kind="output" title={s.views.preview}>
              {st.text.trim() ? (
                <article tabIndex={0} aria-label={s.views.preview} className="md-preview h-[420px] overflow-auto p-6 lg:h-[560px]" dangerouslySetInnerHTML={{ __html: html }} />
              ) : (
                <p className="p-6 text-muted">{s.empty}</p>
              )}
            </Panel>
          )}
          {st.view === "analyse" && (
            <MarkedText id="w-check" title={s.views.analyse} meta={a.longSentences.length ? <span>{a.longSentences.length} × &gt; 25</span> : null} lang={a.lang} value={st.text} text={text} marks={long} placeholder={s.placeholder} onText={setText} />
          )}

          <div className="flex min-w-0 flex-col gap-3" aria-live="polite" aria-atomic="false">
            <div className="grid grid-cols-2 gap-3">
              <Stat big label={s.words} value={f.format(a.words)} />
              <Stat big label={s.chars} value={f.format(a.chars)} sub={`${f.format(a.noSpace)} ${s.noSpace}`} />
              <Stat label={s.sentences} value={f.format(a.sentences)} />
              <Stat label={s.paras} value={f.format(a.paras)} />
              <Stat label={s.read} value={time(230)} />
              <Stat label={s.speak} value={time(140)} />
            </div>
            <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
              <label htmlFor="w-goal" className="text-[13px] font-semibold text-muted">{s.goal}</label>
              <Input id="w-goal" inputMode="numeric" value={st.goal} onChange={(e) => patch({ goal: e.target.value.replace(/\D/g, "") }, "goal")} placeholder="1000" className="h-10 w-32 font-mono" />
              {goal > 0 && (
                <>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={a.words} aria-label={s.goal}>
                    <div className="h-full rounded-full bg-cat-solid transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
                  </div>
                  <span className="text-[13px] text-muted">{s.goalOf(f.format(a.words), f.format(goal))}</span>
                </>
              )}
            </div>
            {st.view === "analyse" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Stat label={s.score} value={Number.isFinite(a.score) ? f1.format(a.score) : "–"} sub={Number.isFinite(a.score) ? scoreLabel(a.score, lang) : s.scoreHint} />
                  <Stat label={s.avg} value={a.sentences ? f1.format(a.avgSentence) : "–"} />
                </div>
                <div className="rounded-md border border-line bg-surface p-4">
                  <h2 className="mb-2 text-[13px] font-semibold text-muted">{s.filler}</h2>
                  {a.filler.length ? (
                    <ul className="flex flex-wrap gap-1.5">{a.filler.map(([w, n]) => <li key={w} className="rounded-[6px] bg-warn-soft px-2 py-1 text-sm"><span className="font-semibold">{w}</span> <span className="text-muted">{n}</span></li>)}</ul>
                  ) : (
                    <p className="text-sm text-muted">{s.noFiller}</p>
                  )}
                </div>
              </>
            )}
            {a.top.length > 0 && (
              <div className="rounded-md border border-line bg-surface p-4">
                <h2 className="mb-2 text-[13px] font-semibold text-muted">{s.top}</h2>
                <ul className="flex flex-wrap gap-1.5">
                  {a.top.slice(0, st.view === "analyse" ? 10 : 6).map(([w, n]) => (
                    <li key={w} className="rounded-[6px] bg-cat-tint px-2 py-1 text-sm"><span className="font-semibold">{w}</span> <span className="text-muted">{n}</span></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>}
      </div>
    </AppFrame>
  );
}
