"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Check, Dices, Eraser, Link2, ListX, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, copyText, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import type { Command } from "@/platform/commands";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { shareUrl } from "@/platform/share";
import { cleanWord, diceRange, diceSum, duplicates, fingerprint, isDraw, namesFromTable, newSecret, parseDice, parseList, problem, run, sameCode, verify, type Draw, type DrawInput, type Kind } from "./engine";
import { S, type Strings } from "./strings";
import { Wheel } from "./wheel";

/**
 * plumari zufall: draw names, build teams, draw numbers, roll dice.
 * Every draw can be passed on with a proof, and announced beforehand so that nobody has to trust the organiser.
 */
const APP = "random";
const KINDS: Kind[] = ["draw", "teams", "numbers", "dice"];
type Pending = { input: DrawInput; secret: string; fp: string };
type St = {
  mode: string;
  list: string;
  n: Record<Kind, number>;
  backups: number;
  whole: boolean;
  bySize: boolean;
  min: string;
  max: string;
  unique: boolean;
  sorted: boolean;
  dice: string;
  view: "list" | "wheel";
  removeWinner: boolean;
  pending: Pending | null;
  word: string;
  history: Draw[];
  proof: Draw | null;
};
const initial = (mode: string = "draw"): St => ({
  mode: mode === "wheel" ? "draw" : mode, list: "", n: { draw: 1, teams: 2, numbers: 6, dice: 1 }, backups: 0, whole: false, bySize: false, min: "1", max: "49", unique: true, sorted: true,
  dice: "2d6", view: mode === "wheel" ? "wheel" : "list", removeWinner: false, pending: null, word: "", history: [], proof: null,
});
function migrate(x: unknown): St {
  const s = { ...initial(), ...(x as Partial<St>) };
  s.n = { ...initial().n, ...s.n };
  s.history = Array.isArray(s.history) ? s.history.filter(isDraw) : [];
  s.proof = isDraw(s.proof) ? s.proof : null;
  if (s.mode === "proof" && !s.proof) s.mode = "draw";
  return s;
}
const WHEEL_MAX = 60;

const describe = (s: Strings, i: DrawInput) => (i.kind === "draw" ? s.what.draw(i.n, i.backups, i.items.length) : i.kind === "teams" ? s.what.teams(i.n, i.items.length, i.bySize) : i.kind === "numbers" ? s.what.numbers(i.n, i.min, i.max) : s.what.dice(i.dice));
const show = (r: string[][], sorted: boolean) => (sorted ? r.map((x) => [...x].sort((a, b) => +a - +b)) : r);
const isCoin = (i: DrawInput) => i.kind === "dice" && !!parseDice(i.dice)?.parts.every((p) => p.sides === 2);

function plain(s: Strings, d: Draw, sorted: boolean) {
  const r = show(d.result, sorted && d.input.kind === "numbers");
  if (d.input.kind === "teams") return r.map((t, i) => `${s.team} ${i + 1}: ${t.join(", ")}`).join("\n");
  if (d.input.kind === "numbers") return r[0].join(", ");
  if (isCoin(d.input)) return r.flat().map((x) => s.coins[+x - 1]).join(", ");
  if (d.input.kind === "dice") return `${d.input.dice}: ${diceSum(d.input, r)} (${r.map((x) => x.join(", ")).join(" | ")})`;
  return r[0].map((x, i) => (d.input.n > 1 ? `${i + 1}. ${x}` : x)).join("\n") + (r[1]?.length ? `\n${s.reserve}: ${r[1].join(", ")}` : "");
}

function Result({ s, draw, sorted }: { s: Strings; draw: Draw; sorted: boolean }) {
  const { input } = draw;
  const r = show(draw.result, sorted && input.kind === "numbers");
  if (input.kind === "teams")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {r.map((t, i) => (
          <section key={i} className="tile-shape bg-cat-tint p-4">
            <h3 className="mb-1.5 flex items-baseline justify-between font-bold">{s.team} {i + 1}<span className="text-[13px] font-medium text-muted">{t.length}</span></h3>
            <ul className="space-y-0.5 text-[15px]">{t.map((x, k) => <li key={k} className="break-words">{x}</li>)}</ul>
          </section>
        ))}
      </div>
    );
  if (input.kind === "numbers" || input.kind === "dice") {
    const coin = isCoin(input);
    return (
      <div className="flex flex-col gap-5">
        {input.kind === "dice" && !coin && <p className="text-[56px] leading-none font-extrabold tabular-nums tracking-tight">{diceSum(input, r)}</p>}
        <ul className="flex flex-wrap gap-2.5">
          {r.flat().map((x, i) => (
            <li key={i} className={cn("tile-shape inline-flex min-w-14 items-center justify-center bg-cat-tint px-3.5 font-bold tabular-nums", input.kind === "dice" && !coin ? "h-12 text-lg" : "h-14 text-2xl")}>{coin ? s.coins[+x - 1] : x}</li>
          ))}
        </ul>
      </div>
    );
  }
  const [won, reserve = []] = r;
  return (
    <div className="flex flex-col gap-5">
      {won.length === 1 ? (
        <p className="text-[clamp(32px,5vw,52px)] leading-[1.1] font-extrabold tracking-tight break-words">{won[0]}</p>
      ) : (
        <ol className="space-y-2">{won.map((x, i) => <li key={i} className="flex items-center gap-3 text-lg font-semibold"><span className="tile-shape inline-flex h-8 min-w-8 shrink-0 items-center justify-center bg-cat-tint px-1.5 text-sm tabular-nums">{i + 1}</span><span className="min-w-0 break-words">{x}</span></li>)}</ol>
      )}
      {reserve.length > 0 && <p className="border-t border-line pt-3 text-[15px]"><span className="font-semibold text-muted">{s.reserve}: </span>{reserve.join(", ")}</p>}
    </div>
  );
}

function Num({ id, label, value, min = 1, max, onChange, disabled }: { id: string; label: string; value: number; min?: number; max: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <Field label={label} htmlFor={id} className="w-[132px]">
      <Input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} disabled={disabled} onChange={(e) => onChange(Math.max(min, Math.min(max, Math.floor(+e.target.value) || min)))} className="tabular-nums" />
    </Field>
  );
}

function Proof({ s, d, onOwn }: { s: Strings; d: Draw; onOwn: () => void }) {
  const v = useMemo(() => verify(d), [d]);
  const [code, setCode] = useState("");
  const ok = v.fp && v.result;
  const facts = [[s.code, d.fp], [s.word, cleanWord(d.word) || s.noWord], [s.secret, d.secret]];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <Panel kind="output" title={describe(s, d.input)}><div className="p-5"><Result s={s} draw={d} sorted={d.input.kind === "numbers"} /></div></Panel>
      <div className="flex flex-col gap-4">
        <div role="status" className={cn("flex gap-3 rounded-md border p-4", ok ? "border-ok/30 bg-ok-soft" : "border-err/30 bg-err-soft")}>
          {ok ? <ShieldCheck size={22} aria-hidden className="mt-0.5 shrink-0 text-ok" /> : <TriangleAlert size={22} aria-hidden className="mt-0.5 shrink-0 text-err" />}
          <div><h2 className="font-bold">{ok ? s.proofOk : s.proofBad}</h2><p className="text-[15px]">{ok ? s.proofOkText : s.proofBadText}</p></div>
        </div>
        {!d.announced ? <p className="text-[15px] text-muted">{s.proofQuick}</p> : (
          <Field label={s.compare} htmlFor="rd-code" hint={code.trim() ? undefined : s.compareHint}>
            <Input id="rd-code" value={code} onChange={(e) => setCode(e.target.value)} className="font-mono" spellCheck={false} />
            {code.trim() && <p role="status" className={cn("text-sm font-semibold", sameCode(code, d.fp) ? "text-ok" : "text-err")}>{sameCode(code, d.fp) ? s.match : s.noMatch}</p>}
          </Field>
        )}
        <dl className="divide-y divide-line rounded-md border border-line bg-surface px-4">
          {facts.map(([k, x]) => <div key={k} className="flex flex-wrap gap-x-4 py-2.5 text-sm"><dt className="w-24 font-semibold text-muted">{k}</dt><dd className="min-w-0 flex-1 font-mono text-[13px] break-all">{x}</dd></div>)}
        </dl>
        {d.input.items.length > 0 && (
          <details className="rounded-md border border-line bg-surface px-4 py-3">
            <summary className="cursor-pointer text-[15px] font-semibold">{s.list2} ({s.people(d.input.items.length, d.input.items.reduce((a, x) => a + x[1], 0))})</summary>
            <ol tabIndex={0} className="mt-2 max-h-64 list-decimal overflow-auto pl-8 text-sm leading-7">{d.input.items.map(([n, l], i) => <li key={i}>{n}{l > 1 && ` × ${l}`}</li>)}</ol>
          </details>
        )}
        <Button className="self-start" onClick={onOwn}>{s.own}</Button>
      </div>
    </div>
  );
}

export default function RandomApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s: Strings = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate });
  useEntryMode(docs, entry === "wheel" ? "draw" : entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const [say, setSay] = useState("");
  const out = useRef<HTMLDivElement>(null);
  const [turning, setTurning] = useState<string | null>(null);

  const kind: Kind = KINDS.includes(st.mode as Kind) ? (st.mode as Kind) : "draw";
  const listText = useDeferredValue(st.list);
  const items = useMemo(() => parseList(listText), [listText]);
  const lots = items.reduce((a, x) => a + x[1], 0);
  const twice = useMemo(() => duplicates(items), [items]);
  const needsList = kind === "draw" || kind === "teams";
  // Settings that do not belong to this kind are zeroed, so they cannot change the fingerprint.
  const input: DrawInput = {
    kind,
    items: needsList ? items : [],
    n: kind === "draw" && st.whole ? Math.max(1, items.length) : kind === "dice" ? 1 : st.n[kind],
    backups: kind === "draw" && !st.whole ? st.backups : 0,
    bySize: kind === "teams" && st.bySize,
    min: kind === "numbers" ? (st.min.trim() ? +st.min : NaN) : 0,
    max: kind === "numbers" ? (st.max.trim() ? +st.max : NaN) : 0,
    unique: kind === "numbers" && st.unique,
    dice: kind === "dice" ? st.dice : "",
  };
  const pending = st.pending?.input.kind === kind ? st.pending : null;
  const bad = pending ? null : problem(input);
  const last = st.history.find((d) => d.input.kind === kind) ?? null;
  const dice = kind === "dice" ? parseDice(st.dice) : null;
  const wheelFits = kind === "draw" && !st.whole && input.n === 1 && !input.backups && items.length <= WHEEL_MAX;
  const wheel = kind === "draw" && st.view === "wheel";
  // After "take off the list" the wheel keeps showing the list it was turned with.
  const wheelItems = turning && last ? last.input.items : (pending?.input.items ?? items);

  const draw = () => {
    if (bad || turning || (wheel && !wheelFits) || (pending && !cleanWord(st.word))) return;
    const src = pending ?? { input, secret: newSecret(), fp: "" };
    const word = pending ? st.word : "";
    const d: Draw = { id: src.secret, at: Date.now(), input: src.input, secret: src.secret, word, fp: src.fp || fingerprint(src.input, src.secret), result: run(src.input, src.secret, word), announced: !!pending };
    let list = st.list;
    if (kind === "draw" && st.removeWinner && !st.whole) {
      const left = [...d.result.flat()];
      list = st.list.split(/\r?\n/).filter((l) => {
        const at = left.indexOf(parseList(l)[0]?.[0] ?? "");
        if (at >= 0) left.splice(at, 1);
        return at < 0;
      }).join("\n");
    }
    patch({ history: [d, ...st.history].slice(0, 100), pending: null, word: "", list });
    if (wheel) setTurning(d.id);
    // On a phone the result sits below the settings.
    if (window.innerWidth < 1024) requestAnimationFrame(() => out.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };
  const fix = () => {
    const secret = newSecret();
    patch({ pending: { input, secret, fp: fingerprint(input, secret) }, word: "" });
  };
  const copyProof = async (d: Draw) => {
    const url = shareUrl(APP, { mode: "proof", proof: d });
    const ok = !!url && (await copyText(url));
    if (url && !ok) return;
    setSay(url ? s.proofCopied : s.tooLong);
    setTimeout(() => setSay(""), 4000);
  };
  const onOpen = (f: FileIn) => {
    if (/json/.test(f.mime)) {
      try {
        const d = JSON.parse(f.text);
        if (isDraw(d)) return void docs.store.newDoc({ ...initial(), mode: "proof", proof: d }, s.proofTitle);
      } catch {}
    }
    const table = /csv|tab-separated/.test(f.mime) || /\.(csv|tsv)$/i.test(f.name);
    docs.store.newDoc({ ...initial(), mode: needsList ? kind : "draw", list: table ? namesFromTable(f.text) : f.text.trim() }, f.name.replace(/\.[^.]+$/, "") || undefined);
  };

  const proof = st.mode === "proof" ? st.proof : null;
  const shown = proof ?? last;
  const csv = (d: Draw) => {
    const q = (x: string | number) => (/[";\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : String(x));
    const rows = d.input.kind === "teams" ? d.result.flatMap((t, i) => t.map((x) => [`${s.team} ${i + 1}`, x])) : d.input.kind === "draw" ? [...d.result[0].map((x, i) => [i + 1, x]), ...(d.result[1] ?? []).map((x, i) => [`${s.reserve} ${i + 1}`, x])] : show(d.result, st.sorted && d.input.kind === "numbers").flat().map((x, i) => [i + 1, x]);
    return "\uFEFF" + rows.map((r) => r.map(q).join(";")).join("\r\n");
  };
  const commands: Command[] = [
    { id: "draw", label: s.go[kind], keys: "mod+enter", inInputs: true, run: draw, disabled: !!proof },
    ...KINDS.map((k) => ({ id: `mode-${k}`, label: s.modes[k], run: () => patch({ mode: k }) })),
  ];

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", "text/csv", "text/tab-separated-values", "application/json", ".txt", ".csv", ".tsv", ".json"]}
      onOpen={onOpen}
      autoTitle={(x) => (x.mode === "proof" ? s.proofTitle : null)}
      // A running announcement stays private: its secret would let others work out the result.
      share={() => ({ ...st, pending: null, word: "", history: [] })}
      next={shown && !turning && shown.input.kind !== "dice" ? "text" : null}
      toTray={() => (shown && !turning ? { name: lang === "de" ? "ergebnis.txt" : "result.txt", mime: "text/plain", text: plain(s, shown, st.sorted) } : null)}
      exports={shown && !turning ? [
        { id: "txt", label: s.txt, run: () => downloadText(plain(s, shown, st.sorted), lang === "de" ? "ergebnis.txt" : "result.txt") },
        { id: "csv", label: s.csv, run: () => downloadText(csv(shown), lang === "de" ? "ergebnis.csv" : "result.csv", "text/csv") },
        { id: "proof", label: s.proofFile, run: () => downloadText(JSON.stringify(shown, null, 2), lang === "de" ? "nachweis.json" : "proof.json", "application/json") },
      ] : []}
      commands={commands}
    >
      {proof ? <Proof key={proof.id} s={s} d={proof} onOwn={() => patch({ mode: "draw" })} /> : (
        <div className="flex flex-col gap-4">
          <Segmented label={s.mode} value={kind} onChange={(v) => patch({ mode: v })} options={KINDS.map((v) => ({ value: v, label: s.modes[v] }))} className="self-start" />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              {needsList && (
                <Panel title={s.list} titleFor="rd-list" meta={items.length ? s.people(items.length, lots) : null}
                  actions={st.list ? <Button size="iconSm" variant="ghost" disabled={!!pending} aria-label={s.clear} title={s.clear} onClick={() => patch({ list: "" })}><Eraser size={16} /></Button> : <Button size="sm" onClick={() => patch({ list: s.sampleList })}>{s.sample}</Button>}>
                  <textarea id="rd-list" value={st.list} readOnly={!!pending} onChange={(e) => patch({ list: e.target.value }, "list")} placeholder={s.listPh} spellCheck={false} className={cn("block h-[260px] w-full resize-y bg-surface p-4 text-[16px] leading-7 outline-none placeholder:text-subtle lg:h-[320px]", pending && "bg-surface-2 text-muted")} />
                  {twice > 0 && !pending && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2 text-sm">
                      <span className="flex-1">{s.dup(twice)}</span>
                      <Button size="sm" onClick={() => { const seen = new Set<string>(); patch({ list: st.list.split(/\r?\n/).filter((l) => { const n = parseList(l)[0]?.[0].toLowerCase(); return !!n && !seen.has(n) && !!seen.add(n); }).join("\n") }); }}><ListX size={16} aria-hidden />{s.dedupe}</Button>
                    </div>
                  )}
                </Panel>
              )}
              <Toolbar>
                <fieldset disabled={!!pending} className="flex w-full flex-wrap items-end gap-x-4 gap-y-3 disabled:opacity-60">
                  {kind === "draw" && (
                    <>
                      {!st.whole && <Num id="rd-n" label={s.winners} value={st.n.draw} max={1000} onChange={(v) => patch({ n: { ...st.n, draw: v } }, "n")} />}
                      {!st.whole && <Num id="rd-b" label={s.backups} value={st.backups} min={0} max={1000} onChange={(v) => patch({ backups: v }, "b")} />}
                      <Checkbox label={s.whole} checked={st.whole} onChange={(e) => patch({ whole: e.target.checked })} />
                      {!st.whole && <Checkbox label={s.removeWinner} checked={st.removeWinner} onChange={(e) => patch({ removeWinner: e.target.checked })} />}
                    </>
                  )}
                  {kind === "teams" && (
                    <>
                      <Segmented label={s.teamsBy} value={st.bySize ? "size" : "count"} onChange={(v) => patch({ bySize: v === "size" })} options={[{ value: "count", label: s.byCount }, { value: "size", label: s.bySize }]} />
                      <Num id="rd-t" label={st.bySize ? s.bySize : s.byCount} value={st.n.teams} min={st.bySize ? 1 : 2} max={500} onChange={(v) => patch({ n: { ...st.n, teams: v } }, "n")} />
                    </>
                  )}
                  {kind === "numbers" && (
                    <>
                      <Field label={s.from} htmlFor="rd-min" className="w-[132px]"><Input id="rd-min" inputMode="numeric" value={st.min} aria-invalid={bad === "range"} onChange={(e) => patch({ min: e.target.value }, "min")} /></Field>
                      <Field label={s.to} htmlFor="rd-max" className="w-[132px]"><Input id="rd-max" inputMode="numeric" value={st.max} aria-invalid={bad === "range"} onChange={(e) => patch({ max: e.target.value }, "max")} /></Field>
                      <Num id="rd-k" label={s.howMany} value={st.n.numbers} max={10000} onChange={(v) => patch({ n: { ...st.n, numbers: v } }, "n")} />
                      <Checkbox label={s.unique} checked={st.unique} onChange={(e) => patch({ unique: e.target.checked })} />
                      <Checkbox label={s.sorted} checked={st.sorted} onChange={(e) => patch({ sorted: e.target.checked })} />
                    </>
                  )}
                  {kind === "dice" && (
                    <div className="flex w-full flex-col gap-3">
                      <Field label={s.dice} htmlFor="rd-d" hint={dice ? s.range(...([diceRange(dice).lo, diceRange(dice).hi, diceRange(dice).avg].map((x) => x.toLocaleString(lang)) as [string, string, string])) : undefined}>
                        <Input id="rd-d" value={st.dice} placeholder={s.dicePh} aria-invalid={!dice} onChange={(e) => patch({ dice: e.target.value }, "dice")} className="font-mono" spellCheck={false} />
                      </Field>
                      <div className="flex flex-wrap gap-1.5">
                        {[4, 6, 8, 10, 12, 20, 100].map((n) => <Button key={n} size="sm" onClick={() => patch({ dice: `1d${n}` })}>{lang === "de" ? "W" : "d"}{n}</Button>)}
                        <Button size="sm" onClick={() => patch({ dice: "1d2" })}>{s.coin}</Button>
                      </div>
                    </div>
                  )}
                </fieldset>
                {bad && (bad !== "empty" || items.length > 0) && <p role="alert" className="w-full text-sm font-medium text-err">{s.err[bad]}</p>}
              </Toolbar>
              {!pending && <Button variant="primary" size="lg" disabled={!!bad || !!turning || (wheel && !wheelFits)} onClick={draw}><Dices size={20} aria-hidden />{s.go[kind]}</Button>}
              {kind !== "dice" && (
                <section className="rounded-md border border-line bg-surface p-4">
                  <h2 className="mb-1 flex items-center gap-2 text-[15px] font-bold"><ShieldCheck size={18} aria-hidden className="text-cat" />{s.fair}</h2>
                  {!pending ? (
                    <>
                      <p className="mb-3 text-[15px] text-muted">{s.fairIntro}</p>
                      <Button disabled={!!bad || !!turning} onClick={fix}><Lock size={16} aria-hidden />{s.fix}</Button>
                    </>
                  ) : (
                    <div className="flex flex-col gap-4">
                      <p className="text-sm text-muted">{s.locked}</p>
                      <div>
                        <h3 className="mb-1.5 text-sm font-semibold">1. {s.step1}</h3>
                        <p className="mb-2 rounded-sm bg-surface-2 p-3 text-[15px] whitespace-pre-line">{s.announcement(describe(s, pending.input), pending.fp)}</p>
                        <CopyButton size="sm" text={s.announcement(describe(s, pending.input), pending.fp)} label={s.copyAnn} />
                      </div>
                      <form onSubmit={(e) => (e.preventDefault(), draw())} className="flex flex-col gap-3">
                        <Field label={`2. ${s.step2}`} htmlFor="rd-word" hint={s.step2Hint}><Input id="rd-word" value={st.word} onChange={(e) => patch({ word: e.target.value }, "word")} placeholder={s.wordPh} autoComplete="off" /></Field>
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" variant="primary" disabled={!cleanWord(st.word) || (wheel && !wheelFits)}><Dices size={18} aria-hidden />3. {s.step3}</Button>
                          <Button variant="ghost" onClick={() => patch({ pending: null, word: "" })}>{s.cancel}</Button>
                        </div>
                      </form>
                    </div>
                  )}
                </section>
              )}
            </div>

            <div ref={out} className="flex min-w-0 scroll-mt-20 flex-col gap-4">
              <Panel kind="output" title={s.result} meta={last && !turning ? describe(s, last.input) : null} actions={last && !turning ? <CopyButton size="sm" text={plain(s, last, st.sorted)} /> : null}>
                <div className="flex min-h-[260px] flex-col gap-5 p-5">
                  {kind === "draw" && <Segmented size="sm" label={s.view} value={st.view} onChange={(v) => { setTurning(null); patch({ view: v }); }} options={[{ value: "list", label: s.views.list }, { value: "wheel", label: s.views.wheel }]} className="self-start" />}
                  {wheel && (wheelFits || turning) && wheelItems.length > 1 && <Wheel items={wheelItems} winner={turning && last ? last.result[0][0] : null} spin={turning} onDone={() => setTurning(null)} label={s.views.wheel} />}
                  {wheel && !wheelFits && !turning && <p className="text-[15px] text-muted">{s.wheelMax}</p>}
                  <div role="status" key={last?.id} className={cn(last && !turning && "animate-[rise_.35s_var(--ease-out)]", wheel && "text-center")}>
                    {last ? !turning && <Result s={s} draw={last} sorted={st.sorted} /> : <p className="text-muted">{s.waiting}</p>}
                  </div>
                  {last && !turning && kind !== "dice" && (
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line pt-4">
                      <Button size="sm" onClick={() => copyProof(last)}><Link2 size={16} aria-hidden />{s.proofLink}</Button>
                      <Button size="sm" variant="ghost" onClick={() => patch({ mode: "proof", proof: last })}>{s.check}</Button>
                      <span role="status" className="text-sm text-muted">{say}</span>
                    </div>
                  )}
                </div>
              </Panel>
              <section className="rounded-md border border-line bg-surface p-4">
                <div className="flex min-h-9 items-center justify-between gap-3">
                  <h2 className="text-[15px] font-bold">{s.history}{st.history.length > 0 && <span className="ml-2 text-[13px] font-medium text-muted">{s.times(st.history.length)}</span>}</h2>
                  {st.history.length > 0 && !turning && <Button size="sm" variant="ghost" onClick={() => patch({ history: [] })}>{s.clearHistory}</Button>}
                </div>
                {st.history.length === 0 ? <p className="text-sm text-muted">{s.historyEmpty}</p> : (
                  <ol tabIndex={0} className="max-h-[320px] divide-y divide-line overflow-auto">
                    {st.history.filter((d) => d.id !== turning).map((d) => (
                      <li key={d.id} className="flex items-center gap-3 py-2 text-sm">
                        <time className="w-[92px] shrink-0 text-[13px] text-muted tabular-nums">{new Date(d.at).toLocaleString(lang, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</time>
                        <span className="min-w-0 flex-1 truncate font-medium">{plain(s, d, st.sorted).replace(/\n/g, ", ")}</span>
                        {d.announced && <span className="inline-flex items-center gap-1 text-[13px] text-ok"><Check size={14} aria-hidden />{s.announcedTag}</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </AppFrame>
  );
}
