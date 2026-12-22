"use client";

import { useDeferredValue, useMemo } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input, Select } from "@/components/ui/field";
import { cn, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments } from "@/platform/documents";
import { CASES, DEFAULTS, cleanSteps, run, type OpId, type Step } from "./ops";
import { S } from "./strings";

/** plumari textwerkstatt: a chain of text steps (case, clean up, sort, replace, extract …) applied in order. */
type St = { mode: string; text: string; steps: Step[] };
const APP = "textshop";
let seq = 0;
const sid = () => `s${Date.now().toString(36)}${seq++}`;
const step = (op: OpId, p: Step["p"] = {}): Step => ({ id: sid(), op, on: true, p: { ...DEFAULTS[op], ...p } });
const SAMPLE = "  anna.schmidt@example.com  \nBen Müller   <ben@example.org>\nanna.schmidt@example.com\n\ncarla@example.net";
/** Entry pages start with a fitting first step. */
const START: Record<string, () => Step[]> = {
  case: () => [step("case", { to: "title", lines: true })],
  clean: () => [step("trim"), step("spaces"), step("emptyLines"), step("dedupe")],
};
const initial = (mode = "case"): St => ({ mode, text: mode === "case" ? "small tools, big possibilities\nKLEINE TOOLS, GROSSE MÖGLICHKEITEN" : SAMPLE, steps: (START[mode] ?? START.case)() });
const GROUPS: { id: string; ops: OpId[] }[] = [
  { id: "shape", ops: ["case", "slug", "accents", "quotes"] },
  { id: "clean", ops: ["trim", "spaces", "emptyLines", "dedupe", "html"] },
  { id: "lines", ops: ["sort", "reverse", "shuffle", "number", "wrapEach", "join", "split", "wrap"] },
  { id: "find", ops: ["replace", "extract"] },
];

export default function TextshopApp({ mode = "case" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, {
    initial: () => initial(mode),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(mode);
      return { mode: typeof o.mode === "string" ? o.mode.slice(0, 20) : d.mode, text: typeof o.text === "string" ? o.text : d.text, steps: o.steps ? cleanSteps(o.steps) : d.steps };
    },
  });
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const setStep = (id: string, upd: Partial<Step> | ((x: Step) => Step), key?: string) =>
    patch({ steps: st.steps.map((x) => (x.id === id ? (typeof upd === "function" ? upd(x) : { ...x, ...upd }) : x)) }, key);
  const move = (i: number, d: -1 | 1) => {
    const a = st.steps.slice();
    [a[i], a[i + d]] = [a[i + d], a[i]];
    patch({ steps: a });
  };
  const text = useDeferredValue(st.text);
  const steps = useDeferredValue(st.steps);
  const out = useMemo(() => run(text, steps, lang), [text, steps, lang]);
  const lines = (t: string) => (t ? t.split("\n").length : 0);

  const onOpen = (f: FileIn) => docs.store.newDoc({ ...st, text: f.text }, f.name.replace(/\.[^.]+$/, "") || undefined);

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", "text/markdown", "text/csv", "text/html", ".txt", ".md", ".csv", ".html"]}
      onOpen={onOpen}
      share={() => st}
      shareSettings={() => ({ steps: st.steps })}
      toTray={() => (out ? { name: "text.txt", mime: "text/plain", text: out } : null)}
      next={out.trim() ? "text" : null}
      autoTitle={(x) => x.steps.filter((y) => y.on).map((y) => S[lang].ops[y.op]).slice(0, 2).join(", ") || null}
      exports={[{ id: "txt", label: "Text (.txt)", run: () => downloadText(out, "text.txt") }]}
      commands={[{ id: "use-out", label: s.useResult, run: () => patch({ text: out }) }]}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_360px_minmax(0,1fr)]">
        <Panel title={s.input} titleFor="ts-in" meta={<span>{s.lines(lines(st.text))}</span>}>
          <textarea id="ts-in" value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} spellCheck={false}
            className="block h-[300px] w-full resize-y bg-surface p-4 font-mono text-[14px] leading-relaxed outline-none xl:h-[520px]" />
        </Panel>

        <Panel title={s.steps} meta={<span>{s.stepsHint}</span>} bodyClassName="flex flex-col">
          <ol className="flex flex-col">
            {st.steps.map((x, i) => (
              <li key={x.id} className={cn("flex flex-col gap-2 border-b border-line px-3 py-2.5", !x.on && "opacity-55")}>
                <div className="flex items-center gap-1">
                  <span className="w-5 text-right font-mono text-[12px] text-subtle tabular-nums">{i + 1}</span>
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 pl-1 text-[15px] font-semibold">
                    <input type="checkbox" checked={x.on} onChange={(e) => setStep(x.id, { on: e.target.checked })} className="size-4 accent-[var(--cat)]" />
                    <span className="truncate">{s.ops[x.op]}</span>
                  </label>
                  <Button size="iconSm" variant="ghost" aria-label={s.up} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={15} /></Button>
                  <Button size="iconSm" variant="ghost" aria-label={s.down} disabled={i === st.steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></Button>
                  <Button size="iconSm" variant="ghost" aria-label={s.remove(s.ops[x.op])} onClick={() => patch({ steps: st.steps.filter((y) => y.id !== x.id) })}><Trash2 size={15} /></Button>
                </div>
                <StepParams x={x} s={s} set={(p, key) => setStep(x.id, (y) => ({ ...y, p: { ...y.p, ...p } }), key)} />
              </li>
            ))}
          </ol>
          {!st.steps.length && <p className="p-4 text-sm text-muted">{s.noSteps}</p>}
          <div className="mt-auto flex items-center gap-2 p-3">
            <Plus size={16} aria-hidden className="text-cat" />
            <Select value="" aria-label={s.add} onChange={(e) => e.target.value && patch({ steps: [...st.steps, step(e.target.value as OpId)] })} className="h-9 flex-1">
              <option value="">{s.add}</option>
              {GROUPS.map((g) => (
                <optgroup key={g.id} label={s.groups[g.id as keyof typeof s.groups]}>
                  {g.ops.map((o) => <option key={o} value={o}>{s.ops[o]}</option>)}
                </optgroup>
              ))}
            </Select>
          </div>
        </Panel>

        <Panel kind="output" title={s.output} meta={<span>{s.lines(lines(out))}</span>} actions={<><Button size="sm" variant="ghost" onClick={() => patch({ text: out })} title={s.useResultHint}>{s.useResult}</Button><CopyButton size="sm" text={out} /></>}>
          <pre tabIndex={0} className="h-[300px] overflow-auto p-4 font-mono text-[14px] leading-relaxed whitespace-pre-wrap xl:h-[520px]">{out}</pre>
        </Panel>
      </div>
    </AppFrame>
  );
}

type Strings = (typeof S)["en"];
function StepParams({ x, s, set }: { x: Step; s: Strings; set: (p: Step["p"], key?: string) => void }) {
  const txt = (k: string, label: string, w = "w-full") => (
    <label className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-muted">
      <span className="shrink-0">{label}</span>
      <Input value={String(x.p[k] ?? "")} onChange={(e) => set({ [k]: e.target.value }, `${x.id}:${k}`)} className={cn("h-8 font-mono text-[13px]", w)} />
    </label>
  );
  const chk = (k: string, label: string) => <Checkbox label={label} checked={x.p[k] === true} onChange={(e) => set({ [k]: e.target.checked })} className="text-[13px]" />;
  const sel = (k: string, opts: [string, string][]) => (
    <Select value={String(x.p[k])} onChange={(e) => set({ [k]: e.target.value })} className="h-8 text-[13px]" aria-label={s.ops[x.op]}>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </Select>
  );
  const row = (...c: React.ReactNode[]) => <div className="flex flex-wrap items-center gap-2 pl-7">{c}</div>;
  switch (x.op) {
    case "case": return row(<span key="s">{sel("to", CASES.map((c) => [c, s.cases[c]]))}</span>, <span key="c">{chk("lines", s.perLine)}</span>);
    case "dedupe": return row(<span key="c">{chk("ignoreCase", s.ignoreCase)}</span>);
    case "sort": return row(<span key="s">{sel("dir", [["asc", s.asc], ["desc", s.desc]])}</span>, <span key="c">{chk("numeric", s.numeric)}</span>);
    case "shuffle": return row(<span key="t" className="flex flex-1">{txt("seed", s.seed)}</span>);
    case "number": return row(<span key="a" className="flex">{txt("start", s.start, "w-14")}</span>, <span key="b" className="flex">{txt("sep", s.sep, "w-16")}</span>);
    case "wrapEach": return row(<span key="a" className="flex flex-1">{txt("before", s.before)}</span>, <span key="b" className="flex flex-1">{txt("after", s.after)}</span>);
    case "replace": return (
      <div className="flex flex-col gap-1.5 pl-7">
        {txt("find", s.find)}
        {txt("with", s.with)}
        <div className="flex flex-wrap gap-3">{chk("regex", s.regex)}{chk("ignoreCase", s.ignoreCase)}</div>
      </div>
    );
    case "join": return row(<span key="a" className="flex flex-1">{txt("sep", s.joinWith)}</span>);
    case "split": return row(<span key="a" className="flex flex-1">{txt("sep", s.splitAt)}</span>);
    case "quotes": return row(<span key="s">{sel("to", [["straight", s.qStraight], ["german", s.qGerman], ["english", s.qEnglish]])}</span>);
    case "extract": return row(<span key="s">{sel("what", [["emails", s.emails], ["urls", s.urls], ["numbers", s.numbers], ["hashtags", s.hashtags]])}</span>);
    case "wrap": return row(<span key="a" className="flex">{txt("width", s.width, "w-16")}</span>);
    default: return null;
  }
}
