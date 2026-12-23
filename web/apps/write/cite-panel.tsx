"use client";

import { useState } from "react";
import { Check, Copy, FileUp, Pencil, Plus, X } from "lucide-react";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import type { Locale } from "@/lib/i18n";
import { copyText, fileText } from "@/lib/utils";
import { bibliography, gaps, htmlOf, KINDS, plain, readSources, source, STYLES, type Kind, type Lang, type Source, type Style } from "./cite";

const T = {
  en: {
    style: "Citation style", styles: { apa: "APA 7", harvard: "Harvard", din: "DIN ISO 690" }, langs: { de: "German", en: "English" }, lang: "Language of your paper",
    list: "References", count: (n: number) => (n === 1 ? "1 source" : `${n} sources`), add: "Add source", file: "BibTeX or RIS file", copyAll: "Copy list", insert: "Put into the text", copied: "Copied", inText: (t: string) => `Copy reference for the text: ${t}`, edit: "Edit", remove: "Remove", done: "Done",
    empty: "Your list of references grows here. Add a source by hand, or paste BibTeX or RIS. Library catalogues, Google Scholar, Zotero and Citavi can export both.",
    missing: (l: string) => `Still missing: ${l}`, hint: "Harvard has no single official version, and many departments have their own rules. Compare the result with the guide of your university.", none: "No sources found in this file.",
    kind: "Kind of source", kinds: { book: "Book", chapter: "Chapter", article: "Article", web: "Website", thesis: "Thesis" }, people: "Last name, First name. Separate several people with a semicolon. A name without a comma is an organisation.",
    f: { authors: "Authors", year: "Year", title: "Title", container: { chapter: "Title of the book", article: "Journal", web: "Name of the website" } as Partial<Record<Kind, string>>, editors: "Editors", publisher: "Publisher", university: "University", place: "Place", edition: "Edition", volume: "Volume", issue: "Issue", pages: "Pages", date: "Date of the page", url: "Web address", doi: "DOI", accessed: "Viewed on", degree: "Kind of thesis" },
  },
  de: {
    style: "Zitierstil", styles: { apa: "APA 7", harvard: "Harvard", din: "DIN ISO 690" }, langs: { de: "Deutsch", en: "Englisch" }, lang: "Sprache deiner Arbeit",
    list: "Literaturverzeichnis", count: (n: number) => (n === 1 ? "1 Quelle" : `${n} Quellen`), add: "Quelle hinzufügen", file: "BibTeX- oder RIS-Datei", copyAll: "Verzeichnis kopieren", insert: "In den Text übernehmen", copied: "Kopiert", inText: (t: string) => `Kurzbeleg für den Text kopieren: ${t}`, edit: "Bearbeiten", remove: "Entfernen", done: "Fertig",
    empty: "Hier wächst dein Literaturverzeichnis. Trag eine Quelle von Hand ein oder füge BibTeX oder RIS ein. Bibliothekskataloge, Google Scholar, Zotero und Citavi können beides exportieren.",
    missing: (l: string) => `Es fehlt noch: ${l}`, hint: "Für Harvard gibt es keine einheitliche Fassung, und viele Fachbereiche haben eigene Regeln. Vergleiche das Ergebnis mit dem Leitfaden deiner Hochschule.", none: "In dieser Datei wurden keine Quellen gefunden.",
    kind: "Art der Quelle", kinds: { book: "Buch", chapter: "Kapitel", article: "Aufsatz", web: "Webseite", thesis: "Abschlussarbeit" }, people: "Nachname, Vorname. Mehrere Personen mit Semikolon trennen. Ein Name ohne Komma gilt als Organisation.",
    f: { authors: "Autorinnen und Autoren", year: "Jahr", title: "Titel", container: { chapter: "Titel des Buchs", article: "Zeitschrift", web: "Name der Website" } as Partial<Record<Kind, string>>, editors: "Herausgeber", publisher: "Verlag", university: "Hochschule", place: "Ort", edition: "Auflage", volume: "Jahrgang", issue: "Heft", pages: "Seiten", date: "Datum der Seite", url: "Internetadresse", doi: "DOI", accessed: "Aufgerufen am", degree: "Art der Arbeit" },
  },
};
type Strings = (typeof T)["de"];

/** Only what the chosen kind and style need, in the order people read it off the source. */
const FIELDS: Record<Kind, (keyof Source)[]> = {
  book: ["authors", "title", "year", "edition", "place", "publisher", "doi"],
  chapter: ["authors", "title", "year", "pages", "editors", "container", "edition", "place", "publisher", "doi"],
  article: ["authors", "title", "container", "year", "volume", "issue", "pages", "doi"],
  web: ["authors", "title", "container", "date", "accessed", "url"],
  thesis: ["authors", "title", "year", "degree", "publisher", "place", "url"],
};
const WIDE = ["authors", "title", "editors", "container", "url"];

type Props = { sources: Source[]; style: Style; citeLang: Lang; lang: Locale; onChange: (p: { sources?: Source[]; style?: Style; citeLang?: Lang }, key?: string) => void; onInsert: () => void };

export function CitePanel({ sources, style, citeLang, lang, onChange, onInsert }: Props) {
  const s = T[lang];
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const list = bibliography(sources, style, citeLang);
  const label = (k: keyof Source, kind: Kind) => (k === "container" ? (s.f.container[kind] ?? "") : k === "publisher" && kind === "thesis" ? s.f.university : (s.f[k as "title"] ?? ""));
  const add = () => {
    const n = source({ kind: sources.at(-1)?.kind ?? "book", accessed: new Date().toLocaleDateString("sv-SE") });
    onChange({ sources: [...sources, n] });
    setOpen(n.id);
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.accept = ".bib,.ris,.txt,application/x-bibtex,application/x-research-info-systems";
    i.onchange = async () => {
      const got = (await Promise.all([...(i.files ?? [])].map(async (f) => readSources(await fileText(f))))).flat();
      setNote(got.length ? "" : s.none);
      if (got.length) onChange({ sources: [...sources, ...got] });
    };
    i.click();
  };
  const copyAll = async () => {
    const text = list.map((e) => plain(e.pieces)).join("\n");
    try {
      // Word keeps the italics and the hanging indent this way.
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([htmlOf(list)], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
    } catch {
      if (!(await copyText(text))) return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  const editing = sources.find((x) => x.id === open);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        <Segmented size="sm" label={s.style} value={style} onChange={(v) => onChange({ style: v })} options={STYLES.map((x) => ({ value: x, label: s.styles[x] }))} />
        <Segmented size="sm" label={s.lang} value={citeLang} onChange={(v) => onChange({ citeLang: v })} options={(["de", "en"] as Lang[]).map((x) => ({ value: x, label: s.langs[x] }))} />
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button size="sm" variant="ghost" onClick={pick}><FileUp size={16} aria-hidden />{s.file}</Button>
          <Button size="sm" variant={sources.length ? "secondary" : "primary"} onClick={add}><Plus size={16} aria-hidden />{s.add}</Button>
        </div>
      </div>
      {note && <p role="status" className="text-sm text-warn">{note}</p>}

      {editing && <Form key={editing.id} x={editing} s={s} label={label} onDone={() => setOpen(null)} onChange={(p, k) => onChange({ sources: sources.map((q) => (q.id === editing.id ? { ...q, ...p } : q)) }, `${k}${editing.id}`)} />}

      <Panel
        kind="output"
        title={s.list}
        meta={list.length ? <span>{s.count(list.length)}</span> : null}
        actions={list.length ? <><Button size="sm" onClick={onInsert}>{s.insert}</Button><Button size="sm" variant="primary" onClick={copyAll}>{copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied ? s.copied : s.copyAll}</Button></> : undefined}
      >
        {list.length ? (
          <ol className="divide-y divide-line">
            {list.map((e) => {
              const miss = gaps(e.source);
              const name = e.source.title || s.kinds[e.source.kind];
              return (
                <li key={e.source.id} className="flex flex-col gap-2 px-5 py-4">
                  <p lang={citeLang} className="pl-8 -indent-8 text-[15px] leading-relaxed [overflow-wrap:anywhere]">{e.pieces.map((x, i) => (x.i ? <i key={i}>{x.t}</i> : <span key={i}>{x.t}</span>))}</p>
                  {miss.length > 0 && <p className="text-[13px] text-warn">{s.missing(miss.map((k) => label(k, e.source.kind)).join(", "))}</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <CopyButton size="sm" variant="secondary" text={e.short} label={e.short} title={s.inText(e.short)} className="h-auto min-h-8 max-w-full shrink py-1 text-left whitespace-normal" />
                    <span className="flex-1" />
                    <Button size="iconSm" variant="ghost" aria-label={`${s.edit}: ${name}`} onClick={() => setOpen(e.source.id)}><Pencil size={15} /></Button>
                    <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${name}`} onClick={() => onChange({ sources: sources.filter((x) => x.id !== e.source.id) })}><X size={16} /></Button>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="max-w-[62ch] p-6 text-[15px] text-muted">{s.empty}</p>
        )}
      </Panel>
      <p className="max-w-[80ch] text-[13px] text-muted">{s.hint}</p>
    </div>
  );
}

function Form({ x, s, label, onChange, onDone }: { x: Source; s: Strings; label: (k: keyof Source, kind: Kind) => string; onChange: (p: Partial<Source>, key: string) => void; onDone: () => void }) {
  return (
    <section aria-label={s.edit} className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented size="sm" label={s.kind} value={x.kind} onChange={(kind) => onChange({ kind }, "kind")} options={KINDS.map((k) => ({ value: k, label: s.kinds[k] }))} />
        <Button size="sm" className="ml-auto" onClick={onDone}><Check size={16} aria-hidden />{s.done}</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FIELDS[x.kind].map((k, i) => (
          <Field key={k} label={label(k, x.kind)} htmlFor={`c-${k}`} className={WIDE.includes(k) ? "sm:col-span-2" : undefined} hint={k === "authors" ? s.people : undefined}>
            <Input id={`c-${k}`} autoFocus={i === 0} type={k === "date" || k === "accessed" ? "date" : "text"} value={x[k]} onChange={(e) => onChange({ [k]: e.target.value }, k)} className="h-10" />
          </Field>
        ))}
      </div>
    </section>
  );
}
