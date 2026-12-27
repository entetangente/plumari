"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Undo2, WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn, downloadBlob } from "@/lib/utils";
import { allRules, findFixes, fixAll, type Change } from "./fix-all";
import { correctAll, isDocx } from "./format";
import { check } from "./format/check";
import type { Model } from "./format/model";
import type { Rules } from "./format/rules";
import type { Mark } from "./marked";
import type { OwnRule } from "./own-rules";

const S = {
  en: {
    go: "Correct everything", hint: "Puts right in one go whatever is clear. The rest stays open.",
    done: (n: number) => (n === 1 ? "1 place corrected" : `${n} places corrected`), nothing: "Nothing to change in the text",
    undo: "Undo", show: "See the changes", hide: "Hide the changes", left: "What needs your decision is still open.", more: (n: number) => `Show ${n} more`,
    word: "Save corrected Word file", wordHint: "What you type here yourself is not in it. Your original is unchanged.", busy: "Correcting …", bad: "The Word file could not be corrected.",
    layout: (n: number) => (n === 1 ? "1 requirement of the formatting put right" : `${n} requirements of the formatting put right`),
    gone: "removed", space: "space", jump: "go to the place in the text", as: "corrected",
  },
  de: {
    go: "Alles korrigieren", hint: "Behebt auf einmal, was eindeutig ist. Alles andere bleibt offen.",
    done: (n: number) => (n === 1 ? "1 Stelle korrigiert" : `${n} Stellen korrigiert`), nothing: "Im Text war nichts zu ändern",
    undo: "Rückgängig", show: "Änderungen ansehen", hide: "Änderungen ausblenden", left: "Was du selbst entscheiden musst, ist weiter offen.", more: (n: number) => `${n} weitere zeigen`,
    word: "Korrigierte Word-Datei speichern", wordHint: "Was du hier selbst tippst, ist darin nicht enthalten. Dein Original bleibt, wie es ist.", busy: "Wird korrigiert …", bad: "Die Word-Datei ließ sich nicht korrigieren.",
    layout: (n: number) => (n === 1 ? "1 Vorgabe zur Formatierung umgesetzt" : `${n} Vorgaben zur Formatierung umgesetzt`),
    gone: "entfernt", space: "Leerzeichen", jump: "zur Stelle im Text", as: "korrigiert",
  },
};

/** What the last click did. It counts as long as the text is still the one it left behind. */
export type Paper = { text: string; file?: { name: string; blob: Blob } };
export type Done = { before: Paper; after: string; changes: Change[]; /** rules about the look that the Word file meets now */ layout: number };
export const doneMarks = (d: Done): Mark[] => {
  let end = 0;
  return d.changes.flatMap((c) => {
    // Where something went away, the next letter shows the place.
    const from = Math.max(c.from, end), to = Math.max(c.to, c.from + 1);
    if (to <= from) return [];
    end = to;
    return [{ from, to, look: "bg-ok-soft decoration-ok decoration-2" }];
  });
};

const FIRST = 8;
type Props = {
  /** what is in the field, and the same a moment later while typing */
  value: string; text: string; lang: Locale; own: OwnRule[]; rules: Rules; file?: { name: string; blob: Blob }; model?: Model;
  done: Done | null; onDone: (d: Done | null) => void; /** text and file together, so that one step back undoes both */ onPaper: (p: Paper) => void; onJump?: (key: string, at: number[]) => void;
};

/** One quiet offer: it only shows up when there is something to put right, and nothing happens without a click. */
export function FixAll({ value, text, lang, own, rules, file, model, done, onDone, onPaper, onJump }: Props) {
  const s = S[lang];
  const [any, setAny] = useState(false);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const word = file && isDocx(file.name, file.blob.type) && model?.from === "docx" ? file : undefined;
  const now = done && done.after === value ? done : null;
  // Looking for it takes a moment with a long thesis, so it waits until nobody is typing.
  useEffect(() => {
    const t = setTimeout(() => {
      const r = allRules(own, rules, lang);
      setAny(!!text.trim() && (findFixes(text.normalize("NFC"), lang, r.own, r.layout).length > 0 || (!!word && !!model && check(model, r.layout, lang).some((x) => x.fix))));
    }, 400);
    return () => clearTimeout(t);
  }, [text, lang, own, rules, word, model]);

  const run = async () => {
    setOpen(false);
    setAll(false);
    setBad(false);
    const before: Paper = { text: value, file };
    let next = file, layout = 0;
    // The file is corrected along with the text, otherwise its rules would go on complaining about the old one.
    if (word) {
      setBusy(true);
      try {
        const r = await correctAll(word.blob, own, rules, lang);
        layout = r.fixed.length;
        const name = word.name.replace(/\.[^.]+$/, "");
        if (r.changes.length || layout) next = { name: `${name.endsWith(`-${s.as}`) ? name : `${name}-${s.as}`}.docx`, blob: r.blob };
      } catch {
        setBad(true);
      } finally {
        setBusy(false);
      }
    }
    const r = fixAll(value, lang, own, rules), text = r.changes.length ? r.text : value;
    onDone({ before, after: text, changes: r.changes, layout });
    if (text !== value || next !== file) onPaper({ text, file: next });
  };

  if (!now) {
    // After a correction the Word copy stays within reach, also when somebody types on.
    if (!any && !(done?.changes.length && word)) return null;
    return (
      <div className="flex flex-col gap-1.5">
        <Button className="w-full" disabled={busy} onClick={run}><WandSparkles size={16} aria-hidden />{busy ? s.busy : s.go}</Button>
        <p className="px-1 text-[13px] text-muted">{s.hint}</p>
      </div>
    );
  }
  const visible = (x: string) => (x.trim() ? x.replace(/\s+/g, " ") : x ? s.space : "");
  // A lone comma or space says nothing without the word before it.
  const shown = (c: Change) => {
    const bare = !/[\p{L}\p{N}]/u.test(c.old + c.now);
    const left = bare ? /\S{0,14}$/u.exec(now.after.slice(0, c.from))![0] : "", right = bare ? /^\S{0,14}/u.exec(now.after.slice(c.to))![0] : "";
    return { old: bare ? `${left}${c.old}${right}` : visible(c.old), now: bare ? `${left}${c.now}${right}` : visible(c.now) || s.gone };
  };
  return (
    <div role="status" className="flex flex-col gap-2 rounded-md border border-ok/40 bg-surface p-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[15px] font-semibold">{now.changes.length ? s.done(now.changes.length) : s.nothing}</p>
        {(now.changes.length > 0 || now.layout > 0) && <Button size="sm" variant="ghost" onClick={() => { onPaper(now.before); onDone(null); }}><Undo2 size={15} aria-hidden />{s.undo}</Button>}
      </div>
      {now.layout > 0 && <p>{s.layout(now.layout)}</p>}
      {bad && <p className="text-err">{s.bad}</p>}
      <p className="text-muted">{s.left}</p>
      {now.changes.length > 0 && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex min-h-7 cursor-pointer items-center gap-1 self-start font-semibold text-cat hover:underline">
          {open ? s.hide : s.show}<ChevronDown size={14} aria-hidden className={cn("transition-transform", open && "rotate-180")} />
        </button>
      )}
      {open && (
        <ul className="flex flex-col divide-y divide-line">
          {now.changes.slice(0, all ? undefined : FIRST).map((c, i) => {
            const x = shown(c);
            const line = <><del className="text-muted">{x.old}</del> <span aria-hidden>→</span> <ins className="font-semibold no-underline">{x.now}</ins></>;
            return <li key={i} className="[overflow-wrap:anywhere]">{onJump ? <button type="button" className="w-full cursor-pointer py-1.5 text-left hover:text-cat" onClick={() => onJump(`fix-${c.from}`, [c.from])}>{line}<span className="sr-only">, {s.jump}</span></button> : <span className="block py-1.5">{line}</span>}</li>;
          })}
          {!all && now.changes.length > FIRST && <li><button type="button" className="min-h-8 cursor-pointer font-semibold text-cat hover:underline" onClick={() => setAll(true)}>{s.more(now.changes.length - FIRST)}</button></li>}
        </ul>
      )}
      {word && word !== now.before.file && !bad && (
        <div className="flex flex-col gap-1.5 border-t border-line pt-2.5">
          <Button size="sm" onClick={() => downloadBlob(word.blob, word.name)}>{s.word}</Button>
          <p className="text-[13px] text-muted">{s.wordHint}</p>
        </div>
      )}
    </div>
  );
}
