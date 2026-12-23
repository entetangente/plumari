"use client";

import { useDeferredValue, useMemo } from "react";
import { useLang } from "@/components/providers/lang";
import { Panel, Stat } from "@/components/tool/panel";
import { Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadBlob, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { bibliography, htmlOf, markdownOf, plain, readSources, source, STYLES, type Lang, type Source, type Style } from "./cite";
import { looksLikeSources } from "./looks-like-sources";
import { AcademicView } from "./academic-view";
import { CitePanel } from "./cite-panel";
import { png, pictureSvg } from "./formula-files";
import { FormulaPanel } from "./formula-panel";
import { looksLikeTex } from "./looks-like-tex";
import { mathKey, setMath, useMath, type Shown } from "./use-tex";
import { analyse, markdown, scoreLabel, WORD } from "./text";

/** plumari schreiben: a writing desk with live counts, goals, readability, Markdown preview and the sources of a paper. */
type View = "write" | "analyse" | "preview";
type Focus = "general" | "academic";
type St = { mode: "count" | "cite" | "formula"; tex: string; view: View; text: string; goal: string; focus: Focus; sources: Source[]; style: Style; citeLang: Lang | "" };
const APP = "write";
const initial = (mode: St["mode"] = "count"): St => ({ mode, tex: "", view: "write", text: "", goal: "", focus: "general", sources: [], style: "apa", citeLang: "" });

const migrate = (x: unknown): St => {
  const o = { ...initial(), ...(x as Partial<St>) };
  return { ...o, mode: oneOf(o.mode, ["count", "cite", "formula"], "count"), sources: (Array.isArray(o.sources) ? o.sources : []).filter((q) => q && typeof q === "object").slice(0, 2000).map(source), style: oneOf(o.style, STYLES, "apa"), citeLang: oneOf(o.citeLang, ["", "de", "en"], ""), view: oneOf(o.view, ["write", "analyse", "preview"], "write"), focus: oneOf(o.focus, ["general", "academic"], "general") };
};

const S = {
  en: {
    focus: "Check for", focuses: { general: "Readability", academic: "Academic style" },
    view: "View", views: { write: "Write", analyse: "Analyse", preview: "Preview", cite: "Sources", formula: "Formulas" }, wordFile: "Word equation (.docx)", refs: "References",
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
    empty: "Write something to see the analysis.",
  },
  de: {
    focus: "Prüfen auf", focuses: { general: "Lesbarkeit", academic: "Wissenschaftlicher Stil" },
    view: "Ansicht", views: { write: "Schreiben", analyse: "Analyse", preview: "Vorschau", cite: "Quellen", formula: "Formeln" }, wordFile: "Word-Formel (.docx)", refs: "Literaturverzeichnis",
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
    empty: "Schreib etwas, dann erscheint hier die Analyse.",
  },
};

export default function WriteApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry === "cite" || entry === "formula" ? entry : "count"), migrate });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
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
  const goal = parseInt(st.goal, 10);
  const progress = goal > 0 ? Math.min(1, a.words / goal) : 0;

  const analysing = st.mode === "count" && st.view === "analyse";
  // Text with long sentences marked, keeping the original line breaks.
  const marked: { t: string; long: boolean }[] = [];
  if (st.view === "analyse") {
    let at = 0;
    for (const ls of a.longSentences) {
      const i = text.indexOf(ls, at);
      if (i < 0) continue;
      if (i > at) marked.push({ t: text.slice(at, i), long: false });
      marked.push({ t: ls, long: true });
      at = i + ls.length;
    }
    if (at < text.length) marked.push({ t: text.slice(at), long: false });
  }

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
  const onOpen = (file: FileIn) => {
    if (looksLikeTex(file.text.trim())) {
      const empty = st.mode === "formula" && !st.tex.trim();
      return empty ? patch({ tex: file.text.trim() }) : docs.store.newDoc({ ...initial("formula"), tex: file.text.trim() }, file.name.replace(/\.[^.]+$/, ""));
    }
    if (looksLikeSources(file.text) || /\.(bib|ris)$/i.test(file.name)) {
      const got = readSources(file.text);
      // More sources belong to the paper that is open, unless it has nothing to do with sources yet.
      if (got.length && (st.mode === "cite" || st.sources.length)) return docs.store.set((o) => ({ ...o, mode: "cite", sources: [...o.sources, ...got] }));
      if (got.length) return docs.store.newDoc({ ...initial("cite"), sources: got }, file.name.replace(/\.[^.]+$/, ""));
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
      accept={["text/plain", "text/markdown", "text/x-tex", ".tex", ".txt", ".md", ".bib", ".ris"]}
      onOpen={onOpen}
      share={() => st}
      shareSettings={() => ({ mode: st.mode, view: st.view, goal: st.goal, focus: st.focus })}
      next={!cite && !formula && st.text.trim() ? "text" : null}
      toTray={() => (formula ? (st.tex.trim() ? { name: `${lang === "de" ? "formel" : "formula"}.tex`, mime: "text/x-tex", text: st.tex } : null) : (cite ? st.sources.length : st.text) ? { name: `${name}.md`, mime: "text/markdown", text: md() } : null)}
      exports={formula ? formulaExports : [
        { id: "md", label: "Markdown (.md)", run: () => downloadText(md(), `${name}.md`, "text/markdown") },
        { id: "txt", label: "Text (.txt)", run: () => downloadText(txt(), `${name}.txt`) },
        { id: "html", label: "HTML (.html)", run: async () => downloadText(htmlDoc(cite ? undefined : await setMath(st.text).catch(() => undefined)), `${name}.html`, "text/html") },
      ]}
      autoTitle={(x) => x.text.split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "").slice(0, 28) || (x.mode === "cite" ? s.views.cite : x.mode === "formula" ? s.views.formula : null)}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label={s.view} value={st.mode === "count" ? st.view : st.mode} onChange={(v) => patch(v === "cite" || v === "formula" ? { mode: v } : { mode: "count", view: v })} options={(Object.keys(s.views) as (View | "cite" | "formula")[]).map((v) => ({ value: v, label: s.views[v] }))} />
          {analysing && <Segmented size="sm" label={s.focus} value={st.focus} onChange={(focus) => patch({ focus })} options={(Object.keys(s.focuses) as Focus[]).map((v) => ({ value: v, label: s.focuses[v] }))} />}
        </div>
        {st.mode === "cite" ? <CitePanel sources={st.sources} style={st.style} citeLang={citeLang} lang={lang} onChange={patch} onInsert={insertList} /> : formula ? <FormulaPanel tex={st.tex} lang={lang} onChange={(tex, key) => patch({ tex }, key)} onInsert={insertFormula} /> : analysing && st.focus === "academic" ? <AcademicView text={text} lang={lang} onText={(v) => patch({ text: v })} /> : <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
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
            <Panel kind="output" title={s.views.analyse} meta={a.longSentences.length ? <span>{a.longSentences.length} × &gt; 25</span> : null}>
              {marked.length ? (
                <div tabIndex={0} role="region" aria-label={s.views.analyse} lang={a.lang} className="h-[420px] overflow-auto p-5 text-[17px] leading-[1.8] whitespace-pre-wrap lg:h-[560px]">
                  {marked.map((x, i) =>
                    x.long ? (
                      <mark key={i} className="rounded-[3px] bg-warn-soft text-ink underline decoration-warn decoration-2 underline-offset-4" title={`${(x.t.match(WORD) || []).length} ${s.words}`}>{x.t}</mark>
                    ) : (
                      <span key={i}>{x.t}</span>
                    ),
                  )}
                </div>
              ) : (
                <p className="p-6 text-muted">{s.empty}</p>
              )}
            </Panel>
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
