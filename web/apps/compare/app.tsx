"use client";

import { useDeferredValue, useMemo, useRef } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { AppFrame, isText, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { compareLists, diffLines, sideBySide, unified, type Part, type Row } from "./lib";
import { S } from "./strings";

/** plumari vergleichen: two texts line by line with the changed words marked, or two lists as sets. */
type Mode = "diff" | "lists";
type St = { mode: Mode; a: string; b: string; nameA: string; nameB: string; view: "unified" | "split"; ws: boolean; caseless: boolean; empty: boolean; commas: boolean };
const APP = "compare";
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const str = (v: unknown, fb: string) => (typeof v === "string" ? v : fb);
const initial = (mode: Mode = "diff"): St =>
  mode === "lists"
    ? { mode, a: "anna@example.de\nben@example.de\ncarla@example.de\nanna@example.de", b: "ben@example.de\ndavid@example.de\nCarla@example.de", nameA: "", nameB: "", view: "split", ws: false, caseless: true, empty: true, commas: true }
    : { mode, a: "plumari\nKleine Tools.\nGroße Möglichkeiten.\nGemacht auf dem Gerät.", b: "plumari\nKleine Tools.\nGroße Möglichkeiten!\nGemacht auf deinem Gerät.\nKostenlos.", nameA: "", nameB: "", view: "split", ws: false, caseless: false, empty: false, commas: true };

function Words({ parts, kind }: { parts: Part[]; kind: "+" | "-" }) {
  return (
    <>
      {parts.map((p, i) => (p.t === "=" ? <span key={i}>{p.s}</span> : <mark key={i} className={cn("rounded-[3px] px-px text-inherit", kind === "+" ? "bg-ok/25" : "bg-err/25")}>{p.s}</mark>))}
    </>
  );
}
const tone = (t: Row["t"] | undefined) => (t === "+" ? "bg-ok-soft" : t === "-" ? "bg-err-soft" : "");
const sign = (t: Row["t"]) => (t === "+" ? "+" : t === "-" ? "−" : " ");
function Text({ r, side }: { r: Row; side: "a" | "b" }) {
  if (r.t === "-") return r.words ? <Words parts={r.words} kind="-" /> : <>{r.a}</>;
  if (r.t === "+") return r.words ? <Words parts={r.words} kind="+" /> : <>{r.b}</>;
  return <>{side === "a" ? r.a : r.b}</>;
}
const num = (r: Row | undefined, side: "a" | "b") => (!r ? "" : side === "a" ? (r.t !== "+" ? r.ai + 1 : "") : r.t !== "-" ? r.bi + 1 : "");

export default function CompareApp({ mode = "diff" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, ["diff", "lists"] as const, "diff");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(oneOf(o.mode, ["diff", "lists"] as const, entry));
      return { ...d, a: str(o.a, d.a), b: str(o.b, d.b), nameA: str(o.nameA, "").slice(0, 200), nameB: str(o.nameB, "").slice(0, 200), view: oneOf(o.view, ["unified", "split"] as const, d.view), ws: o.ws === true, caseless: typeof o.caseless === "boolean" ? o.caseless : d.caseless, empty: typeof o.empty === "boolean" ? o.empty : d.empty, commas: o.commas !== false };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const a = useDeferredValue(st.a), b = useDeferredValue(st.b);

  const rows = useMemo(() => (st.mode === "diff" ? diffLines(a, b, { ws: st.ws, caseless: st.caseless, empty: st.empty }) : []), [st.mode, a, b, st.ws, st.caseless, st.empty]);
  const sides = useMemo(() => sideBySide(rows), [rows]);
  const lists = useMemo(() => (st.mode === "lists" ? compareLists(a, b, { caseless: st.caseless, commas: st.commas }) : null), [st.mode, a, b, st.caseless, st.commas]);
  const added = rows.filter((r) => r.t === "+").length, removed = rows.filter((r) => r.t === "-").length;
  const patchText = () => unified(st.a, st.b, st.nameA || "a", st.nameB || "b");

  // Jump between change blocks.
  const outRef = useRef<HTMLDivElement>(null);
  const jump = (dir: 1 | -1) => {
    const box = outRef.current;
    if (!box) return;
    const marks = [...box.querySelectorAll<HTMLElement>("[data-start]")];
    const top = box.scrollTop + 8;
    const target = dir > 0 ? marks.find((m) => m.offsetTop > top) : [...marks].reverse().find((m) => m.offsetTop < top - 16);
    if (target) box.scrollTo({ top: target.offsetTop - 8, behavior: "smooth" });
  };

  // Two files dropped together become A and B of one comparison.
  const lastOpen = useRef(0);
  const onOpen = (f: FileIn) => {
    if (!isText(f.mime, f.name)) return;
    const now = Date.now();
    if (now - lastOpen.current < 1500) patch({ b: f.text, nameB: f.name });
    else docs.store.newDoc({ ...st, a: f.text, nameA: f.name, b: "", nameB: "" }, f.name);
    lastOpen.current = now;
  };
  const swap = () => patch({ a: st.b, b: st.a, nameA: st.nameB, nameB: st.nameA });

  const changeStarts = new Set<number>();
  const isEq = (x: (typeof sides)[number]) => x.left?.t === "=" && x.right?.t === "=";
  sides.forEach((x, i) => {
    if (!isEq(x) && (i === 0 || isEq(sides[i - 1]))) changeStarts.add(i);
  });
  const rowStarts = new Set<number>();
  rows.forEach((r, i) => r.t !== "=" && (i === 0 || rows[i - 1].t === "=") && rowStarts.add(i));

  const editor = (side: "a" | "b") => (
    <Panel title={side === "a" ? s.a : s.b} titleFor={`cmp-${side}`} meta={st[side === "a" ? "nameA" : "nameB"] ? <span className="truncate">{st[side === "a" ? "nameA" : "nameB"]}</span> : null}>
      <textarea id={`cmp-${side}`} value={st[side]} onChange={(e) => patch({ [side]: e.target.value }, side)} spellCheck={false}
        className="code-area block h-[200px] w-full resize-y bg-surface p-4 outline-none lg:h-[240px]" />
    </Panel>
  );

  const listCol = (title: string, items: string[], t: "+" | "-" | "=") => (
    <Panel kind={t === "=" ? "input" : "output"} title={title} meta={<span>{items.length}</span>} actions={items.length ? <CopyButton size="sm" variant="ghost" text={items.join("\n")} /> : null}>
      <ul tabIndex={0} aria-label={title} className="max-h-[360px] overflow-auto py-1 font-mono text-[13px]">
        {items.map((x, i) => <li key={i} className={cn("px-4 py-0.5 break-all", tone(t === "=" ? undefined : t))}>{x}</li>)}
        {!items.length && <li className="px-4 py-2 font-sans text-sm text-muted">{s.none}</li>}
      </ul>
    </Panel>
  );

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/*", "application/json", "application/xml", ".md", ".csv", ".ts", ".tsx", ".js", ".py", ".yml", ".yaml", ".toml", ".ini", ".env", ".sql"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, view: st.view, ws: st.ws, caseless: st.caseless, empty: st.empty, commas: st.commas })}
      toTray={() => (st.mode === "diff" ? (added + removed ? { name: "aenderungen.diff", mime: "text/x-diff", text: patchText() } : null) : lists ? { name: "nur-in-b.txt", mime: "text/plain", text: lists.onlyB.join("\n") } : null)}
      next={st.mode === "lists" && lists?.onlyB.length ? "names" : added + removed ? "text" : null}
      autoTitle={(x) => (x.nameA && x.nameB ? `${x.nameA} ↔ ${x.nameB}` : `${S[lang].modes[x.mode]}: ${x.a.split("\n")[0].slice(0, 20)}`)}
      exports={st.mode === "diff" && added + removed ? [{ id: "diff", label: s.exportDiff, run: () => downloadText(patchText(), "aenderungen.diff", "text/x-diff") }] : lists ? [{ id: "csv", label: s.exportCsv, run: () => downloadText([`${s.onlyA};${s.onlyB};${s.both}`, ...Array.from({ length: Math.max(lists.onlyA.length, lists.onlyB.length, lists.both.length) }, (_, i) => [lists.onlyA[i] ?? "", lists.onlyB[i] ?? "", lists.both[i] ?? ""].join(";"))].join("\n"), "vergleich.csv", "text/csv") }] : []}
      commands={[
        { id: "mode-diff", label: `${s.mode}: ${s.modes.diff}`, run: () => patch({ mode: "diff" }) },
        { id: "mode-lists", label: `${s.mode}: ${s.modes.lists}`, run: () => patch({ mode: "lists" }) },
        { id: "swap", label: s.swap, keys: "mod+shift+x", run: swap },
        { id: "next-change", label: s.nextChange, keys: "alt+arrowdown", run: () => jump(1) },
        { id: "prev-change", label: s.prevChange, keys: "alt+arrowup", run: () => jump(-1) },
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={[{ value: "diff", label: s.modes.diff }, { value: "lists", label: s.modes.lists }]} className="self-start" />
        <Toolbar>
          {st.mode === "diff" && <Segmented size="sm" label={s.view} value={st.view} onChange={(v) => patch({ view: v })} options={[{ value: "split", label: s.split }, { value: "unified", label: s.unified }]} />}
          {st.mode === "diff" && <Checkbox label={s.ws} checked={st.ws} onChange={(e) => patch({ ws: e.target.checked })} />}
          <Checkbox label={s.caseless} checked={st.caseless} onChange={(e) => patch({ caseless: e.target.checked })} />
          {st.mode === "diff" ? <Checkbox label={s.empty} checked={st.empty} onChange={(e) => patch({ empty: e.target.checked })} /> : <Checkbox label={s.commas} checked={st.commas} onChange={(e) => patch({ commas: e.target.checked })} />}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={swap}><ArrowLeftRight size={16} aria-hidden />{s.swap}</Button>
        </Toolbar>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {editor("a")}
          {editor("b")}
        </div>

        {st.mode === "lists" && lists ? (
          <>
            <p className="text-sm text-muted">{s.listSummary(lists)}</p>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
              {listCol(s.onlyA, lists.onlyA, "-")}
              {listCol(s.onlyB, lists.onlyB, "+")}
              {listCol(s.both, lists.both, "=")}
            </div>
          </>
        ) : (
          <Panel
            kind="output"
            title={s.diff}
            meta={<><Badge tone="ok">+{added}</Badge><Badge tone="err">−{removed}</Badge><span>{s.blocks(rowStarts.size)}</span></>}
            actions={added + removed ? (
              <>
                <Button size="iconSm" variant="ghost" aria-label={s.prevChange} title={s.prevChange} onClick={() => jump(-1)}><ChevronUp size={16} /></Button>
                <Button size="iconSm" variant="ghost" aria-label={s.nextChange} title={s.nextChange} onClick={() => jump(1)}><ChevronDown size={16} /></Button>
                <CopyButton size="sm" text={patchText} label={s.copyDiff} />
              </>
            ) : null}
          >
            {added + removed === 0 ? (
              <p className="p-4 text-muted">{st.ws || st.caseless || st.empty ? s.sameIgnoring : s.same}</p>
            ) : (
              <div ref={outRef} tabIndex={0} role="region" aria-label={s.modes.diff} className="relative max-h-[520px] overflow-auto font-mono text-[13px] leading-[1.6]">
                {st.view === "split" ? (
                  <table className="w-full table-fixed border-collapse">
                    <colgroup><col className="w-10" /><col /><col className="w-10" /><col /></colgroup>
                    <tbody>
                      {sides.map((x, i) => (
                        <tr key={i} data-start={changeStarts.has(i) ? "" : undefined} className="align-top">
                          <td className={cn("px-2 text-right text-muted select-none", tone(x.left?.t === "=" ? undefined : x.left?.t))}>{num(x.left, "a")}</td>
                          <td className={cn("border-r border-line px-2 whitespace-pre-wrap break-all", tone(x.left?.t === "=" ? undefined : x.left?.t), !x.left && "bg-surface-2")}>{x.left ? <Text r={x.left} side="a" /> : null}</td>
                          <td className={cn("px-2 text-right text-muted select-none", tone(x.right?.t === "=" ? undefined : x.right?.t))}>{num(x.right, "b")}</td>
                          <td className={cn("px-2 whitespace-pre-wrap break-all", tone(x.right?.t === "=" ? undefined : x.right?.t), !x.right && "bg-surface-2")}>{x.right ? <Text r={x.right} side="b" /> : null}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <ol className="py-1">
                    {rows.map((r, i) => (
                      <li key={i} data-start={rowStarts.has(i) ? "" : undefined} className={cn("flex gap-2 px-2", tone(r.t))}>
                        <span className="w-8 shrink-0 text-right text-muted select-none">{num(r, "a")}</span>
                        <span className="w-8 shrink-0 text-right text-muted select-none">{num(r, "b")}</span>
                        <span aria-hidden className="w-3 shrink-0 select-none">{sign(r.t)}</span>
                        <span className="sr-only">{r.t === "+" ? s.added : r.t === "-" ? s.removed : ""}</span>
                        <span className="min-w-0 whitespace-pre-wrap break-all"><Text r={r} side="b" /></span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </Panel>
        )}
      </div>
    </AppFrame>
  );
}
