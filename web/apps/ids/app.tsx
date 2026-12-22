"use client";

import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { AppFrame, isText, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { ALPHABETS, format, inspect, nano, safeCount, ulid, uuid7, type Fmt, type Kind } from "./lib";
import { S } from "./strings";

/** plumari ids: UUID v4/v7, ULID and Nano ID in bulk, and an inspector that reads version and time out of any ID. */
type Mode = "make" | "inspect";
type Alpha = keyof typeof ALPHABETS;
type St = { mode: Mode; kind: Kind; count: number; fmt: Fmt; size: number; alpha: Alpha; text: string };
const APP = "ids";
const KINDS: Kind[] = ["v4", "v7", "ulid", "nano"];
const ALPHAS = Object.keys(ALPHABETS) as Alpha[];
const WRAPS = ["none", "braces", "quotes", "urn"] as const;
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const clamp = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fb);
const initial = (mode: Mode = "make"): St => ({ mode, kind: "v4", count: 5, fmt: { upper: false, hyphens: true, wrap: "none" }, size: 21, alpha: "url", text: "" });

export default function IdsApp({ mode = "make" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, ["make", "inspect"] as const, "make");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      const f = (o.fmt ?? {}) as Partial<Fmt>;
      return { mode: oneOf(o.mode, ["make", "inspect"] as const, d.mode), kind: oneOf(o.kind, KINDS, d.kind), count: clamp(o.count, 1, 1000, 5), fmt: { upper: f.upper === true, hyphens: f.hyphens !== false, wrap: oneOf(f.wrap, WRAPS, "none") }, size: clamp(o.size, 4, 64, 21), alpha: oneOf(o.alpha, ALPHAS, "url"), text: typeof o.text === "string" ? o.text : "" };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);

  const [seed, setSeed] = useState(0);
  const list = useMemo(() => {
    void seed;
    if (st.mode !== "make") return [];
    const one = st.kind === "v4" ? () => crypto.randomUUID() : st.kind === "v7" ? () => uuid7() : st.kind === "ulid" ? () => ulid() : () => nano(st.size, ALPHABETS[st.alpha]);
    return Array.from({ length: st.count }, () => format(one(), st.kind, st.fmt));
  }, [st.mode, st.kind, st.count, st.fmt, st.size, st.alpha, seed]);
  const bits = st.kind === "v4" ? 122 : st.kind === "v7" ? 74 : st.kind === "ulid" ? 80 : st.size * Math.log2(ALPHABETS[st.alpha].length);
  const infos = useMemo(() => (st.mode === "inspect" ? st.text.split(/[\s,;]+/).filter(Boolean).slice(0, 500).map(inspect) : []), [st.mode, st.text]);
  const dt = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { dateStyle: "medium", timeStyle: "medium" });

  const onOpen = (f: FileIn) => {
    if (isText(f.mime, f.name)) docs.store.newDoc({ ...st, mode: "inspect", text: f.text }, f.name);
  };
  const output = list.join("\n");

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/*", "application/json"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, kind: st.kind, count: st.count, fmt: st.fmt, size: st.size, alpha: st.alpha })}
      toTray={() => (output ? { name: "ids.txt", mime: "text/plain", text: output } : null)}
      next={st.mode === "make" && list.length > 1 ? "text" : null}
      autoTitle={(x) => (x.mode === "inspect" ? S[lang].modes.inspect : S[lang].kinds[x.kind])}
      exports={output ? [{ id: "txt", label: "Text (.txt)", run: () => downloadText(output, "ids.txt") }, { id: "csv", label: "CSV (.csv)", run: () => downloadText("id\n" + output, "ids.csv", "text/csv") }, { id: "json", label: "JSON (.json)", run: () => downloadText(JSON.stringify(list, null, 2), "ids.json", "application/json") }] : []}
      commands={[
        { id: "mode-make", label: `${s.mode}: ${s.modes.make}`, run: () => patch({ mode: "make" }) },
        { id: "mode-inspect", label: `${s.mode}: ${s.modes.inspect}`, run: () => patch({ mode: "inspect" }) },
        ...KINDS.map((k) => ({ id: `kind-${k}`, label: `${s.kind}: ${s.kinds[k]}`, run: () => patch({ mode: "make", kind: k }) })),
        { id: "again", label: s.again, keys: "mod+enter", run: () => setSeed((n) => n + 1), inInputs: true },
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={[{ value: "make", label: s.modes.make }, { value: "inspect", label: s.modes.inspect }]} className="self-start" />

        {st.mode === "make" ? (
          <>
            <Toolbar>
              <Segmented size="sm" label={s.kind} value={st.kind} onChange={(k) => patch({ kind: k })} options={KINDS.map((k) => ({ value: k, label: s.kinds[k] }))} />
              <label className="flex items-center gap-2 text-sm">{s.count}<Input type="number" min={1} max={1000} value={st.count} onChange={(e) => patch({ count: clamp(+e.target.value, 1, 1000, 5) })} className="h-9 w-24" /></label>
            </Toolbar>
            <Toolbar>
              {(st.kind === "v4" || st.kind === "v7") && (
                <>
                  <Checkbox label={s.upper} checked={st.fmt.upper} onChange={(e) => patch({ fmt: { ...st.fmt, upper: e.target.checked } })} />
                  <Checkbox label={s.hyphens} checked={st.fmt.hyphens} onChange={(e) => patch({ fmt: { ...st.fmt, hyphens: e.target.checked } })} />
                </>
              )}
              {st.kind === "nano" && (
                <>
                  <label className="flex items-center gap-2 text-sm">{s.size}<Input type="number" min={4} max={64} value={st.size} onChange={(e) => patch({ size: clamp(+e.target.value, 4, 64, 21) })} className="h-9 w-20" /></label>
                  <label className="flex items-center gap-2 text-sm">{s.alphabet}
                    <Select value={st.alpha} onChange={(e) => patch({ alpha: e.target.value as Alpha })} className="h-9 w-auto">{ALPHAS.map((a) => <option key={a} value={a}>{s.alphas[a]}</option>)}</Select>
                  </label>
                </>
              )}
              <label className="flex items-center gap-2 text-sm">{s.wrap}
                <Select value={st.fmt.wrap} onChange={(e) => patch({ fmt: { ...st.fmt, wrap: e.target.value as Fmt["wrap"] } })} className="h-9 w-auto">
                  {WRAPS.filter((w) => w !== "braces" && w !== "urn" ? true : st.kind === "v4" || st.kind === "v7").map((w) => <option key={w} value={w}>{s.wraps[w]}</option>)}
                </Select>
              </label>
            </Toolbar>
            <Panel kind="output" title={s.kinds[st.kind]} meta={<span>{list.length}</span>}
              actions={<><Button size="sm" variant="ghost" onClick={() => setSeed((n) => n + 1)}><RefreshCw size={16} aria-hidden />{s.again}</Button><CopyButton size="sm" text={output} /></>}>
              <ol tabIndex={0} className="max-h-[420px] overflow-auto py-1 font-mono text-[14px]">
                {list.map((x, i) => (
                  <li key={i} className="group flex items-center gap-2 border-b border-line px-4 py-1 last:border-0">
                    <span className="min-w-0 flex-1 break-all">{x}</span>
                    <CopyButton size="sm" variant="ghost" iconOnly text={x} className="opacity-60 group-hover:opacity-100" />
                  </li>
                ))}
              </ol>
            </Panel>
            <p className="text-[13px] text-muted">{s.about[st.kind]} {s.safe(Math.round(bits), safeCount(bits), lang)}</p>
          </>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Panel title={s.paste} titleFor="ids-in">
              <textarea id="ids-in" value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} spellCheck={false} placeholder={s.pasteHint}
                className="code-area block h-[260px] w-full resize-y bg-surface p-4 outline-none lg:h-[380px]" />
            </Panel>
            <Panel kind="output" title={s.found} meta={<span>{infos.length}</span>}>
              {infos.length ? (
                <ul className="max-h-[420px] overflow-auto">
                  {infos.map((x, i) => (
                    <li key={i} className="flex flex-col gap-1 border-b border-line px-4 py-2.5 last:border-0">
                      <code className="font-mono text-[13px] break-all">{x.input}</code>
                      <div className="flex flex-wrap items-center gap-2 text-[13px]">
                        <Badge tone={x.valid ? "ok" : "err"}>{x.valid ? x.kind : s.unknown}</Badge>
                        {x.note && <span>{s.notes[x.note]}</span>}
                        {x.variant && x.variant !== "RFC 9562" && <span className="text-warn">{s.variant(x.variant)}</span>}
                        {x.time && <span className={cn(x.future && "text-warn")}>{s.made(dt.format(x.time))}</span>}
                        {x.version === 4 && <span className="text-muted">{s.random}</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="p-4 text-sm text-muted">{s.pasteEmpty}</p>}
            </Panel>
          </div>
        )}
      </div>
    </AppFrame>
  );
}
