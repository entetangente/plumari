"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Plus, Sigma, TriangleAlert } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Select } from "@/components/ui/field";
import { cn, copyText, downloadBlob, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments } from "@/platform/documents";
import type { Command } from "@/platform/commands";
import { evaluate, formatValue, rawValue, type Line, type NumFmt, type Sheet } from "./engine";
import { S } from "./strings";

/**
 * plumari notizrechner: write a note, get a result next to every line. Names, units, percentages,
 * dates and exchange rates written in the note itself. Nothing is looked up online.
 */
type St = { text: string; fmt: NumFmt; dec: number };
const APP = "notes-calc";
const LH = 30;

const ROLE: Record<string, string> = { num: "text-ink", unit: "text-cat", op: "text-cat font-semibold", var: "text-[var(--c-dev)]", fn: "text-[var(--c-text)]", name: "text-[var(--c-dev)] font-semibold" };

function Coloured({ src, line }: { src: string; line: Line }) {
  if (line.kind === "heading") return <span className="font-bold text-ink">{src}</span>;
  if (!line.tokens.length) return <span className="text-muted">{src}</span>;
  const out: React.ReactNode[] = [];
  let at = 0;
  for (const t of [...line.tokens].sort((a, b) => a.from - b.from)) {
    if (t.from < at) continue;
    if (t.from > at) out.push(<span key={`g${at}`} className="text-muted">{src.slice(at, t.from)}</span>);
    out.push(<span key={t.from} className={ROLE[t.role]}>{src.slice(t.from, t.to)}</span>);
    at = t.to;
  }
  if (at < src.length) out.push(<span key={`g${at}`} className="text-muted">{src.slice(at)}</span>);
  return <>{out}</>;
}

/** A CSV with labels and amounts reads as a note: "label: amount". */
function noteFrom(f: FileIn) {
  if (!/csv|tab-separated/.test(f.mime)) return f.text;
  const rows = f.text.trim().split(/\r?\n/).map((l) => l.split(l.includes("\t") ? "\t" : l.includes(";") ? ";" : ",").map((c) => c.replace(/^"|"$/g, "").trim()));
  const isNum = (c: string) => /^-?[\d.,\s]+\s?(€|\$|£|CHF|EUR|USD)?$/.test(c) && /\d/.test(c);
  return rows
    .map((r, i) => {
      const amount = r.findLast(isNum);
      const label = r.find((c) => c && !isNum(c)) ?? "";
      if (amount == null) return i === 0 ? null : `// ${r.join(" ")}`;
      return label ? `${label.replace(/[:=]/g, " ")}: ${amount}` : amount;
    })
    .filter((x): x is string => x != null)
    .join("\n");
}

async function toPdf(st: St, sheet: Sheet, title: string) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const known = new Set(font.getCharacterSet());
  const safe = (s: string) => [...s.replace(/[\u202f\u00a0]/g, " ").replace(/−/g, "-")].map((c) => (known.has(c.codePointAt(0)!) ? c : "?")).join("");
  const ink = rgb(0.09, 0.08, 0.17);
  const grey = rgb(0.38, 0.37, 0.47);
  let page = doc.addPage([595.28, 841.89]);
  let y = 780;
  st.text.split("\n").forEach((src, i) => {
    const l = sheet.lines[i];
    if (y < 60) {
      page = doc.addPage([595.28, 841.89]);
      y = 780;
    }
    const f = l.kind === "heading" ? bold : font;
    const res = l.value ? safe(formatValue(l.value, st.fmt, st.dec)) : "";
    const rw = res ? bold.widthOfTextAtSize(res, 11) : 0;
    // Wrap long notes instead of running into the result.
    const words = safe(l.kind === "heading" ? src.replace(/^\s*#+\s*/, "") : src).split(" ");
    let row = "";
    const rows: string[] = [];
    for (const w of words) {
      if (row && f.widthOfTextAtSize(`${row} ${w}`, 11) > 465 - rw) {
        rows.push(row);
        row = w;
      } else row = row ? `${row} ${w}` : w;
    }
    rows.push(row);
    rows.forEach((r, j) => {
      page.drawText(r, { x: 56, y, size: l.kind === "heading" ? 13 : 11, font: f, color: l.kind === "note" ? grey : ink });
      if (j === 0 && res) page.drawText(res, { x: 539 - rw, y, size: 11, font: bold, color: ink });
      y -= 18;
    });
  });
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}

export default function NotesCalcApp() {
  const { lang } = useLang();
  const s = S[lang];
  const initial = (): St => ({ text: "", fmt: lang, dec: -1 });
  const docs = useDocuments<St>(APP, { initial, migrate: (x) => {
    const o = { ...initial(), ...(x as Partial<St>) };
    return { ...o, fmt: oneOf(o.fmt, ["de", "en"], lang), dec: Number.isInteger(o.dec) && o.dec >= -1 && o.dec <= 10 ? o.dec : -1 };
  } });
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const area = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const [current, setCurrent] = useState(-1);

  const sheet = useMemo(() => evaluate(st.text, st.fmt), [st.text, st.fmt]);
  const rows = st.text.split("\n");
  const show = (l: Line) => (l.value ? formatValue(l.value, st.fmt, st.dec) : "");
  const count = sheet.lines.filter((l) => l.kind === "value").length;
  const longest = Math.max(20, ...rows.map((r) => r.length));

  const withResults = () => rows.map((r, i) => (sheet.lines[i].value ? `${r.replace(/[=\s]+$/, "")} = ${show(sheet.lines[i])}` : r)).join("\n");
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = () => {
    const sep = st.fmt === "de" ? ";" : ",";
    const body = sheet.lines.flatMap((l, i) => (l.value ? [[cell(l.name ?? rows[i].trim()), cell(rows[i].trim()), cell(show(l)), st.fmt === "de" ? rawValue(l.value).replace(".", ",") : rawValue(l.value)].join(sep)] : []));
    return [[s.item, s.calc, s.result, lang === "de" ? "Wert" : "Value"].join(sep), ...body].join("\n");
  };

  const insert = (t: string, ownLine = false) => {
    const el = area.current;
    const at = el?.selectionStart ?? st.text.length;
    const before = st.text.slice(0, at);
    const text = ownLine ? `${before && !before.endsWith("\n") ? "\n" : ""}${t}\n` : t;
    patch({ text: before + text + st.text.slice(el?.selectionEnd ?? at) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + text.length, at + text.length);
    });
  };
  const copy = async (i: number) => {
    if (!(await copyText(show(sheet.lines[i])))) return;
    setCopied(i);
    setTimeout(() => setCopied((c) => (c === i ? null : c)), 1400);
  };
  const track = () => {
    const el = area.current;
    if (el) setCurrent(el.value.slice(0, el.selectionStart).split("\n").length - 1);
  };

  const file = lang === "de" ? "notizrechner" : "note-calculator";
  const title = rows.find((r) => r.trim())?.replace(/^#+\s*/, "").slice(0, 28) || file;
  const sumWord = lang === "de" ? "Summe" : "sum";
  const commands: Command[] = [
    { id: "sum", label: s.insertSum, keys: "mod+enter", run: () => insert(sumWord, true), inInputs: true },
    { id: "copy-all", label: s.copyAll, run: () => copyText(withResults()) },
    ...s.samples.map((x) => ({ id: `sample-${x.name}`, label: `${s.examples}: ${x.name}`, run: () => docs.store.newDoc({ ...st, text: x.text, fmt: lang }, x.name) })),
  ];

  return (
    <AppFrame
      app={APP}
      docs={docs}
      next={count ? "table" : null}
      accept={["text/plain", "text/markdown", "text/csv", "text/tab-separated-values", ".txt", ".md", ".csv", ".tsv"]}
      onOpen={(f) => docs.store.newDoc({ ...initial(), text: noteFrom(f).replace(/\r/g, "") }, f.name.replace(/\.[^.]+$/, "") || undefined)}
      share={() => st}
      shareSettings={() => ({ fmt: st.fmt, dec: st.dec })}
      toTray={() => (count ? { name: `${title}.csv`, mime: "text/csv", text: csv() } : null)}
      exports={
        st.text.trim()
          ? [
              { id: "txt", label: s.txt, run: () => downloadText(withResults(), `${file}.txt`) },
              { id: "csv", label: s.csv, run: () => downloadText(csv(), `${file}.csv`, "text/csv") },
              { id: "pdf", label: s.pdf, run: async () => downloadBlob(await toPdf(st, sheet, title), `${file}.pdf`) },
            ]
          : []
      }
      commands={commands}
      autoTitle={(x) => x.text.split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "").slice(0, 28) || null}
      settings={
        <>
          <Field label={s.format} htmlFor="nc-fmt">
            <Select id="nc-fmt" value={st.fmt} onChange={(e) => patch({ fmt: e.target.value as NumFmt })} className="h-10">
              <option value="de">{s.formats.de}</option>
              <option value="en">{s.formats.en}</option>
            </Select>
          </Field>
          <Field label={s.decimals} htmlFor="nc-dec">
            <Select id="nc-dec" value={String(st.dec)} onChange={(e) => patch({ dec: Number(e.target.value) })} className="h-10">
              <option value="-1">{s.auto}</option>
              {[0, 1, 2, 3, 4, 6].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel
          kind="output"
          title={s.note}
          titleFor="nc-in"
          meta={<span className="max-sm:hidden">{s.lines(rows.length)}</span>}
          actions={
            <>
              <Button variant="ghost" size="sm" onClick={() => insert(sumWord, true)}><Sigma size={16} aria-hidden />{sumWord}</Button>
              <CopyButton size="sm" text={() => withResults()} label={s.copyAll} className="max-sm:hidden" disabled={!st.text} />
            </>
          }
        >
          {/* One scroll area for note and results, so both always line up. */}
          <div className="relative h-[440px] overflow-auto lg:h-[560px]" onClick={(e) => e.target === e.currentTarget && area.current?.focus()}>
            <div className="flex min-h-full w-max min-w-full">
              <div className="relative min-w-0 flex-1 font-mono text-[14px] sm:text-[15px]" style={{ minWidth: `${longest + 4}ch` }}>
                {current >= 0 && current < rows.length && <div aria-hidden className="absolute inset-x-0 bg-surface-2" style={{ top: 14 + current * LH, height: LH }} />}
                <pre aria-hidden className="pointer-events-none absolute inset-0 m-0 py-3.5 pl-3 whitespace-pre sm:pl-5" style={{ font: "inherit", lineHeight: `${LH}px` }}>
                  {rows.map((r, i) => <div key={i} style={{ height: LH }}>{sheet.lines[i] && <Coloured src={r} line={sheet.lines[i]} />}</div>)}
                </pre>
                <textarea
                  id="nc-in"
                  ref={area}
                  value={st.text}
                  onChange={(e) => patch({ text: e.target.value }, "text")}
                  onSelect={track}
                  onBlur={() => setCurrent(-1)}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  wrap="off"
                  placeholder={s.placeholder}
                  className="relative block w-full resize-none overflow-hidden bg-transparent py-3.5 pl-3 whitespace-pre text-transparent sm:pl-5 caret-[var(--ink)] outline-none placeholder:text-subtle"
                  style={{ font: "inherit", lineHeight: `${LH}px`, height: Math.max(412, rows.length * LH + 28) }}
                />
              </div>
              <ol aria-label={s.results} className="sticky right-0 m-0 w-[116px] sm:w-[260px] shrink-0 list-none border-l border-line bg-cat-tint py-3.5">
                {sheet.lines.map((l, i) => {
                  const v = show(l);
                  return (
                    <li key={i} className="flex items-center justify-end px-1 sm:px-2" style={{ height: LH }}>
                      {v ? (
                        <button type="button" onClick={() => copy(i)} title={`${v} · ${s.copyResult("").trim()}`} aria-label={s.copyResult(v)}
                          className={cn("max-w-full truncate rounded-[6px] px-1.5 text-right font-mono text-[13px] tabular-nums sm:px-2 sm:text-[15px] hover:bg-surface", l.derived ? "font-bold text-cat" : l.definition ? "text-muted" : "font-semibold text-ink")}>
                          {copied === i ? <span className="inline-flex items-center gap-1 text-ok"><Check size={14} aria-hidden />{s.copied}</span> : v}
                        </button>
                      ) : l.kind === "problem" && i !== current ? (
                        <span className="inline-flex min-w-0 items-center gap-1.5 px-2 text-[13px] text-warn" title={`${s.problems[l.problem!]}${l.detail ? ` (${l.detail})` : ""}`}>
                          <TriangleAlert size={14} aria-hidden className="shrink-0" />
                          <span className="truncate">{s.problems[l.problem!]}</span>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-3">
          <section className="rounded-md border-2 border-cat bg-cat-tint p-4" aria-live="polite">
            <h2 className="text-[13px] font-semibold text-muted">{s.total}</h2>
            {sheet.totals.length ? (
              <>
                {sheet.totals.slice(0, 4).map((t, i) => (
                  <p key={i} className={cn("truncate font-mono font-semibold tabular-nums", i === 0 ? "text-[30px] leading-tight tracking-tight" : "text-lg")}>{formatValue(t, st.fmt, st.dec)}</p>
                ))}
                <p className="mt-2 text-[13px] leading-snug text-muted">{s.totalHint}</p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">{s.noTotal}</p>
            )}
          </section>

          <section className="rounded-md border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13px] font-semibold text-muted">{s.names}</h2>
            {sheet.vars.length ? (
              <ul className="-mx-2 max-h-[190px] overflow-auto">
                {sheet.vars.map((v) => (
                  <li key={v.name}>
                    <button type="button" title={s.namesHint} onClick={() => insert(v.name)} className="flex min-h-9 w-full items-baseline justify-between gap-3 rounded-[6px] px-2 py-1 text-left hover:bg-surface-2">
                      <span className="truncate text-sm font-medium">{v.name}</span>
                      <span className="shrink-0 font-mono text-[13px] text-muted tabular-nums">{formatValue(v.value, st.fmt, st.dec)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] leading-snug text-muted">{s.noNames}</p>
            )}
          </section>

          <section className="rounded-md border border-line bg-surface p-4">
            <h2 className="mb-2 text-[13px] font-semibold text-muted">{s.examples}</h2>
            <div className="flex flex-wrap gap-1.5">
              {s.samples.map((x) => (
                <Button key={x.name} size="sm" onClick={() => (st.text.trim() ? docs.store.newDoc({ ...st, text: x.text, fmt: lang }, x.name) : patch({ text: x.text, fmt: lang }))}><Plus size={14} aria-hidden />{x.name}</Button>
              ))}
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-cat">{s.help}</summary>
              <dl className="mt-2 flex flex-col gap-2">
                {s.helpRows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[13px] font-semibold">{k}</dt>
                    <dd className="font-mono text-[12.5px] leading-relaxed text-muted">{v}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>
        </div>
      </div>
    </AppFrame>
  );
}
