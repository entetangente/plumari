import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronRight, Eye, Minus, Sigma } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { check as checkStyle, group, type Kind } from "@/apps/write/academic";
import { Group, LOOK as STYLE_LOOK, S as STYLE } from "@/apps/write/academic-view";
import { gaps } from "@/apps/write/cite";
import { check as checkFormat } from "@/apps/write/format/check";
import { judge } from "@/apps/write/format-view";
import type { Rules } from "@/apps/write/format/rules";
import { doneMarks, FixAll, type Done, type Paper } from "@/apps/write/fix-all-view";
import { MarkedText, useJump, type Mark } from "@/apps/write/marked";
import { runOwn, type OwnRule } from "@/apps/write/own-rules";
import { OwnRules } from "@/apps/write/own-rules-view";
import { apply, shorten, type Idea } from "@/apps/write/shorten";
import { linesOf, LOOK as SHORT_LOOK, PARTS, S as SHORT, Section } from "@/apps/write/shorten-view";
import type { St } from "@/apps/write/app";
import { S } from "~/science/strings";
import type { FileModel } from "~/science/file";

type Id = "own" | "style" | "shorten" | "format" | "sources";
/**
 * One line under "Vor der Abgabe". Every check hands in the same thing, so a new one is one more entry
 * in the list. `body` unfolds in place, `go` opens a page of its own.
 */
type Point = { id: Id; state: "ok" | "bad" | "idle"; n?: number; text: string; marks?: Mark[]; body?: React.ReactNode; go?: () => void };

const TO_FIX: Kind[] = ["casual", "vague", "claim", "short"];
const STYLE_GROUPS: Kind[] = [...TO_FIX, "person", "term"];

/** Marks that come first win; the field can only draw marks that do not overlap. */
function layer(sets: Mark[][]): Mark[] {
  let out: Mark[] = [];
  for (const set of sets) {
    const sorted = [...set].sort((a, b) => a.from - b.from || b.to - a.to);
    const next: Mark[] = [];
    let i = 0, end = 0;
    for (const m of sorted) {
      while (i < out.length && out[i].to <= m.from) i++;
      if (m.from < end || (i < out.length && out[i].from < m.to)) continue;
      next.push(m);
      end = m.to;
    }
    out = [...out, ...next].sort((a, b) => a.from - b.from);
  }
  return out;
}

export function Desk({ st, text, lang, own, rules, file, start, onText, onPaper, onOwn, onPage }: { st: St; /** a moment behind st.text while typing */ text: string; lang: Locale; own: OwnRule[]; rules: Rules; file: FileModel; start: Id | null; onText: (t: string, key?: string) => void; onPaper: (p: Paper) => void; onOwn: (r: OwnRule[]) => void; onPage: (p: "format" | "cite" | "formula" | "preview") => void }) {
  const s = S[lang];
  const [open, setOpen] = useState<Id | null>(start);
  const [done, setDone] = useState<Done | null>(null);
  const { box, jump } = useJump();
  const empty = !text.trim();
  const style = useMemo(() => checkStyle(text, lang), [text, lang]);
  const mine = useMemo(() => runOwn(style.text, own, lang, st.file ? file.model : undefined), [style, own, lang, st.file, file.model]);
  const short = useMemo(() => shorten(text, lang, own), [text, lang, own]);
  const layout = useMemo(() => (file.model ? checkFormat(file.model, rules, lang) : []), [file.model, rules, lang]);
  // Rules in people's own words count like the others. One that nobody could read yet stays open.
  const free = useMemo(() => judge(rules.free ?? [], file.model, lang).map((x) => x ?? { state: "open" as const }), [rules, file.model, lang]);
  const f = new Intl.NumberFormat(lang);

  const points: Point[] = [];

  const unmet = mine.filter((r) => r.state === "bad").length;
  points.push({
    id: "own",
    state: !own.length || empty ? "idle" : unmet ? "bad" : "ok",
    n: unmet,
    text: !own.length ? s.noRules : empty ? s.wait : unmet ? s.rulesBad(unmet, own.length) : s.rulesOk,
    marks: mine.flatMap((r) => r.at).map((a) => ({ ...a, look: "bg-err-soft decoration-err decoration-2" })),
    body: <div className="desk-own"><OwnRules rules={own} results={empty ? undefined : mine} lang={lang} onRules={onOwn} onJump={jump} /></div>,
  });

  const groups = STYLE_GROUPS.map((kind) => ({ kind, items: group(style.text, style.marks, kind) })).filter((g) => g.items.length);
  const odd = style.marks.filter((m) => TO_FIX.includes(m.kind)).length;
  const [head, sub] = STYLE[lang].verdict[style.verdict];
  points.push({
    id: "style",
    state: empty ? "idle" : odd ? "bad" : style.verdict === "short" ? "idle" : "ok",
    n: odd,
    text: empty ? s.wait : odd ? s.places(odd) : style.verdict === "short" ? head : s.styleOk,
    marks: style.marks.map((m) => ({ from: m.from, to: m.to, look: STYLE_LOOK[m.kind] })),
    body: !empty && (
      <>
        <p className="px-1 text-sm"><span className="font-semibold">{head}.</span> <span className="text-muted">{sub}</span></p>
        {groups.map((g) => <Group key={g.kind} {...g} s={STYLE[lang]} lang={style.lang} onJump={jump} />)}
        <p className="px-1 text-[13px] text-muted">{STYLE[lang].note}</p>
      </>
    ),
  });

  const wordy = short.ideas.filter((h) => h.part === "short").length;
  // The places belong to the text they were found in, not to one that is being typed.
  const take = (ideas: Idea[]) => { if (text === st.text) onText(apply(short.text, ideas)); };
  points.push({
    id: "shorten",
    state: empty ? "idle" : wordy ? "bad" : "ok",
    n: wordy,
    text: empty ? s.wait : short.saves > 0 ? s.less(short.saves) : wordy ? s.places(wordy) : s.shortOk,
    marks: short.ideas.map((h) => ({ from: h.from, to: h.to, look: h.part === "split" && !h.cut ? "bg-transparent no-underline" : SHORT_LOOK[h.part] })),
    body: !empty && (
      <>
        {PARTS.map((part) => <Section key={part} part={part} lines={linesOf(short, part)} s={SHORT[lang]} lang={short.lang} onJump={jump} onTake={take} />)}
        <p className="px-1 text-[13px] text-muted">{SHORT[lang].note}</p>
      </>
    ),
  });

  const all = [...layout, ...free];
  const judged = all.filter((r) => r.state !== "open");
  const met = judged.filter((r) => r.state === "ok").length;
  const asked = Object.keys(rules).length > 0;
  points.push({
    id: "format",
    state: asked && file.model && judged.length ? (met < judged.length ? "bad" : "ok") : "idle",
    n: judged.length - met,
    text: file.bad ? s.formatBad : !asked ? s.noFormat : file.busy ? s.formatReading : !file.model ? s.wait : judged.length ? s.formatSum(met, judged.length) + (all.length > judged.length ? (st.file ? s.formatLeft : s.formatRest)(all.length - judged.length) : "") : st.file ? s.formatOpen : s.needsFile,
    go: () => onPage("format"),
  });

  const holes = st.sources.filter((x) => gaps(x).length).length;
  points.push({
    id: "sources",
    state: !st.sources.length ? "idle" : holes ? "bad" : "ok",
    n: holes,
    text: !st.sources.length ? s.noSources : holes ? s.gaps(holes) : s.sources(st.sources.length),
    go: () => onPage("cite"),
  });

  const now = points.find((p) => p.id === open);
  // Without a check in front, only what is worth a look is marked.
  const calm = [points[0].marks!, style.marks.filter((m) => TO_FIX.includes(m.kind)).map((m) => ({ from: m.from, to: m.to, look: STYLE_LOOK[m.kind] })), short.ideas.filter((h) => h.part === "short").map((h) => ({ from: h.from, to: h.to, look: SHORT_LOOK.short }))];
  const marks = layer(now?.marks ? [now.marks] : done?.after === text ? [doneMarks(done), ...calm] : calm);
  const left = points.filter((p) => p.state === "bad").length;
  const words = text.match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

  return (
    <div className="desk grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="desk-text flex min-w-0 flex-col gap-2">
        <MarkedText id="w-paper" box={box} title={s.text} meta={<span>{f.format(words)} {s.words}</span>} lang={style.lang} value={st.text} text={text} marks={marks} placeholder={file.busy && !st.text ? s.reading(st.file!.name) : s.placeholder} onText={onText} />
        {st.file && !empty && <p className="px-1 text-[13px] text-muted [overflow-wrap:anywhere]">{s.fromFile(st.file.name)}</p>}
      </div>
      <section aria-labelledby="desk-list" className="desk-list flex min-w-0 flex-col gap-2">
        <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 px-1">
          <h2 id="desk-list" className="text-[17px] font-bold">{s.before}</h2>
          <p role="status" className="text-sm text-muted">{left ? s.open(left) : points.some((p) => p.state === "ok") ? s.none : ""}</p>
        </div>
        <FixAll value={st.text} text={text} lang={lang} own={own} rules={rules} file={st.file} model={file.model} done={done} onDone={(d) => { setDone(d); if (d) setOpen(null); }} onPaper={onPaper} onJump={(key, at) => { setOpen(null); requestAnimationFrame(() => jump(key, at)); }} />
        <ul className="flex flex-col gap-2">
          {points.map((p) => {
            const on = open === p.id;
            const More = p.go ? ChevronRight : ChevronDown;
            return (
              <li key={p.id} className="flex flex-col gap-2">
                <button type="button" aria-expanded={p.go ? undefined : on} onClick={p.go ?? (() => setOpen(on ? null : p.id))} className={cn("desk-point flex w-full cursor-pointer items-center gap-3 border px-3.5 py-3 text-left transition-colors", on ? "border-cat bg-cat-tint" : "border-line bg-surface hover:border-cat")}>
                  <span className={cn("inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 text-[13px] font-bold tabular-nums", p.state === "ok" ? "bg-ok-soft text-ok" : p.state === "bad" ? "bg-warn-soft text-warn" : "bg-surface-2 text-muted")}>
                    {p.state === "ok" ? <Check size={15} strokeWidth={2.6} aria-hidden /> : p.state === "bad" ? <span aria-hidden>{p.n}</span> : <Minus size={14} aria-hidden />}
                    <span className="sr-only">{s.state[p.state]}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-tight font-semibold">{s.names[p.id]}</span>
                    <span className="block text-[13px] text-muted">{p.text}</span>
                  </span>
                  <More size={16} aria-hidden className={cn("shrink-0 text-subtle transition-transform duration-200", on && "rotate-180")} />
                </button>
                {on && p.body && <div className="desk-body flex flex-col gap-2">{p.body}</div>}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" onClick={() => onPage("formula")}><Sigma size={16} aria-hidden />{s.formula}</Button>
          <Button size="sm" onClick={() => onPage("preview")}><Eye size={16} aria-hidden />{s.preview}</Button>
        </div>
      </section>
    </div>
  );
}
