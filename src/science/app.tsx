import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { downloadBlob, downloadText } from "@/lib/utils";
import { bibliography, htmlOf, markdownOf, plain, readSources, type Lang } from "@/apps/write/cite";
import { CitePanel } from "@/apps/write/cite-panel";
import { FormatView, isDocx, isPdf, type Origin } from "@/apps/write/format-view";
import { sanitize, type Rules } from "@/apps/write/format/rules";
import { png, pictureSvg } from "@/apps/write/formula-files";
import { FormulaPanel } from "@/apps/write/formula-panel";
import { looksLikeSources } from "@/apps/write/looks-like-sources";
import { looksLikeTex } from "@/apps/write/looks-like-tex";
import { sanitizeOwn, type OwnRule } from "@/apps/write/own-rules";
import { markdown, textLanguage } from "@/apps/write/text";
import { mathKey, setMath, useMath, type Shown } from "@/apps/write/use-tex";
import { initial, migrate, type St } from "@/apps/write/app";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments } from "@/platform/documents";
import { usePref } from "@/platform/prefs";
import { Desk } from "~/science/desk";
import { proseOf, useFileModel } from "~/science/file";
import { useKind } from "~/science/papers";
import { S } from "~/science/strings";

const NO_RULES: Rules = {};
const NO_OWN: OwnRule[] = [];
const REFS = { de: "Literaturverzeichnis", en: "References" };
const bare = (name: string) => name.replace(/\.[^.]+$/, "");

/** A whole paper on one desk: the text in the middle, everything that is still open beside it. */
export default function ScienceApp({ mode = "academic" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const every = useDocuments<St>("write", { initial: () => initial(mode as St["mode"]), migrate });
  const docs = useKind(every, mode);
  const { store, active } = docs;
  const st = active.state;
  const patch = (p: Partial<St>, key?: string) => store.set((o) => ({ ...o, ...p }), key);
  const [savedRules, setLastRules] = usePref<Rules>("write:rules", NO_RULES);
  const lastRules = useMemo(() => sanitize(savedRules), [savedRules]);
  const [savedOwn, setLastOwn] = usePref<OwnRule[]>("write:own-rules", NO_OWN);
  const lastOwn = useMemo(() => sanitizeOwn(savedOwn), [savedOwn]);
  const own = st.own ?? lastOwn;
  const rules = st.rules ?? lastRules;
  const text = useDeferredValue(st.text);
  const [preview, setPreview] = useState<string | null>(null);
  const showing = preview === active.id;
  const page = showing ? "preview" : st.mode === "format" || st.mode === "cite" || st.mode === "formula" ? st.mode : null;
  // Looking at another page is not a change of the paper, so there is nothing to undo.
  const go = (p: "format" | "cite" | "formula" | "preview" | null) => {
    setPreview(p === "preview" ? active.id : null);
    if (p !== "preview") store.setQuiet((o) => ({ ...o, mode: p ?? "academic" }));
    document.getElementById("main")?.scrollTo(0, 0);
  };

  const file = useFileModel(st.file, text, lang);
  // A file brings its text along, as long as nothing has been written yet.
  useEffect(() => {
    if (!file.from || !file.model) return;
    const t = proseOf(file.model);
    store.setQuiet((o) => (o.file?.blob === file.from && !o.text.trim() && t ? { ...o, text: t } : o));
  }, [file.from, file.model, store]);

  const math = useMath(text, showing);
  const html = useMemo(() => (showing ? markdown(text, (t, d) => math.get(mathKey(t, d))?.svg) : ""), [text, showing, math]);

  const citeLang: Lang = st.citeLang || lang;
  const refs = () => bibliography(st.sources, st.style, citeLang);
  /** At the end of the text, in place of an earlier list. */
  const insertList = () => {
    const head = `## ${REFS[citeLang]}`;
    const list = `${head}\n\n${refs().map((e) => markdownOf(e.pieces)).join("\n\n")}\n`;
    const at = st.text.lastIndexOf(`${head}\n`);
    const rest = at < 0 ? "" : /\n#{1,6} [\s\S]*$/.exec(st.text.slice(at + head.length))?.[0] ?? "";
    const before = (at < 0 ? st.text : st.text.slice(0, at)).trimEnd();
    patch({ mode: "academic", text: `${before ? `${before}\n\n` : ""}${list}${rest}` });
  };
  const insertFormula = () => patch({ mode: "academic", text: `${st.text.trimEnd() ? `${st.text.trimEnd()}\n\n` : ""}$$${st.tex.trim()}$$\n` });
  const setRules = (r: Rules, origin?: Origin, key?: string) => {
    patch({ rules: r, origin }, key);
    setLastRules(r);
  };
  const setOwn = (r: OwnRule[]) => {
    patch({ own: r });
    setLastOwn(r);
  };

  const onOpen = (f: FileIn) => {
    const { state } = store.get().active;
    const blank = !state.text.trim() && !state.file;
    if (f.blob && (isDocx(f.name, f.mime) || isPdf(f.name, f.mime) || /\.doc$/i.test(f.name))) {
      const mine = { name: f.name, blob: f.blob };
      // On the page for formatting it is the file to check, on an empty desk it is the paper.
      if (state.mode === "format" || blank) {
        patch({ file: mine });
        if (blank) store.rename(store.get().active.id, bare(f.name));
      }
      else store.newDoc({ ...initial("academic"), file: mine }, bare(f.name));
      return;
    }
    const t = f.text.trim();
    if (looksLikeTex(t)) return patch({ mode: "formula", tex: t });
    if (looksLikeSources(f.text) || /\.(bib|ris)$/i.test(f.name)) {
      const got = readSources(f.text);
      if (got.length) return store.set((o) => ({ ...o, mode: "cite", sources: [...o.sources, ...got] }));
    }
    if (blank) patch({ text: f.text });
    else store.newDoc({ ...initial("academic"), text: f.text }, bare(f.name) || undefined);
  };

  // What leaves the app is what you see: the list of references, the formula or the text.
  const cite = page === "cite", formula = page === "formula";
  const md = () => (cite ? `${refs().map((e) => markdownOf(e.pieces)).join("\n\n")}\n` : st.text);
  const txt = () => (cite ? `${refs().map((e) => plain(e.pieces)).join("\n")}\n` : st.text);
  const name = cite ? (citeLang === "de" ? "literaturverzeichnis" : "references") : "text";
  const wrap = (l: string, title: string, body: string) => `<!DOCTYPE html>\n<html lang="${l}"><meta charset="utf-8"><title>${title}</title>\n<body>\n${body}\n</body></html>\n`;
  const htmlDoc = (set?: Map<string, Shown>) => (cite ? wrap(citeLang, REFS[citeLang], htmlOf(refs())) : wrap(textLanguage(st.text, lang), (st.text.split("\n")[0] || "plumari").replace(/[#<>&*_`]/g, "").trim(), markdown(st.text, (t, d) => set?.get(mathKey(t, d))?.mathml)));
  // An unfinished formula has nothing to save; the panel says what is wrong with it.
  const typeset = async () => (await import("@/apps/write/tex")).typeset(st.tex);
  const save = (make: (t: Awaited<ReturnType<typeof typeset>>) => Blob | Promise<Blob>, ext: string) => async () => {
    if (!st.tex.trim()) return;
    try { downloadBlob(await make(await typeset()), `${lang === "de" ? "formel" : "formula"}.${ext}`); } catch {}
  };
  const exports = formula
    ? [
        { id: "png", label: "PNG (.png)", run: save((t) => png(t.svg), "png") },
        { id: "svg", label: "SVG (.svg)", run: save((t) => new Blob([pictureSvg(t.svg)], { type: "image/svg+xml" }), "svg") },
        { id: "docx", label: lang === "de" ? "Word-Formel (.docx)" : "Word equation (.docx)", run: save(async (t) => (await import("@/apps/write/omml")).formulaDocx(t.tree, lang), "docx") },
        { id: "mml", label: "MathML (.mml)", run: save((t) => new Blob([t.mathml], { type: "application/mathml+xml" }), "mml") },
        { id: "tex", label: "LaTeX (.tex)", run: save(() => new Blob([`${st.tex.trim()}\n`], { type: "text/x-tex" }), "tex") },
      ]
    : (cite ? st.sources.length : st.text.trim())
      ? [
          { id: "md", label: "Markdown (.md)", run: () => downloadText(md(), `${name}.md`, "text/markdown") },
          { id: "txt", label: "Text (.txt)", run: () => downloadText(txt(), `${name}.txt`) },
          { id: "html", label: "HTML (.html)", run: async () => downloadText(htmlDoc(cite ? undefined : await setMath(st.text).catch(() => undefined)), `${name}.html`, "text/html") },
        ]
      : [];

  // The papers stand in the rail, which belongs to the shell.
  const [rail, setRail] = useState<HTMLElement | null>(null);
  useEffect(() => setRail(document.getElementById("papers")), []);
  const titleOf = (x: St) => x.text.split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "").slice(0, 40) || (x.file && bare(x.file.name)) || s.untitled;

  return (
    <AppFrame
      app="write"
      docs={docs}
      tabsIn={rail}
      bar={page
        ? <Button size="sm" variant="ghost" className="-ml-2" onClick={() => go(null)}><ArrowLeft size={16} aria-hidden />{s.back}</Button>
        : <h1 className="truncate text-[20px] font-bold">{active.title || titleOf(st)}</h1>}
      accept={["text/plain", "text/markdown", "text/x-tex", ".tex", ".txt", ".md", ".bib", ".ris", ".docx", ".docm", ".dotx", ".doc", ".pdf"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, rules: st.rules, own: st.own })}
      toTray={() => (formula ? (st.tex.trim() ? { name: `${lang === "de" ? "formel" : "formula"}.tex`, mime: "text/x-tex", text: st.tex } : null) : (cite ? st.sources.length : st.text) ? { name: `${name}.md`, mime: "text/markdown", text: md() } : null)}
      exports={exports}
      autoTitle={titleOf}
    >
      {page && <h1 className="mb-3 text-[20px] font-bold">{page === "format" ? s.names.format : cite ? s.names.sources : formula ? s.formulas : s.preview}</h1>}
      {page === "format" ? (
        <FormatView file={st.file} text={st.text} rules={rules} origin={st.origin} lang={lang} onFile={(f) => patch(!f && file.model && st.text === proseOf(file.model) ? { file: f, text: "" } : { file: f })} onText={(v) => patch({ text: v })} onRules={setRules} />
      ) : cite ? (
        <CitePanel sources={st.sources} style={st.style} citeLang={citeLang} lang={lang} onChange={patch} onInsert={insertList} />
      ) : formula ? (
        <FormulaPanel tex={st.tex} lang={lang} onChange={(tex, key) => patch({ tex }, key)} onInsert={insertFormula} />
      ) : page === "preview" ? (
        <Panel kind="output">
          {st.text.trim() ? <article tabIndex={0} aria-label={s.preview} className="md-preview desk-tall overflow-auto p-6" dangerouslySetInnerHTML={{ __html: html }} /> : <p className="p-6 text-muted">{s.empty}</p>}
        </Panel>
      ) : (
        <Desk key={active.id} st={st} text={text} lang={lang} own={own} rules={rules} file={file} start={st.mode === "shorten" ? "shorten" : null} onText={(v, key) => patch({ text: v }, key)} onPaper={patch} onOwn={setOwn} onPage={go} />
      )}
    </AppFrame>
  );
}
