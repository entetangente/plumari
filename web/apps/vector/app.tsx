"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { code, colors, optimize, recolor, type CodeKind, type Opts } from "./lib";
import { S } from "./strings";

/** plumari vektor: clean SVGs, swap their colours (also to currentColor), and copy them as data URI, CSS or a React component. */
type Mode = "optimize" | "colors" | "code";
type Bg = "light" | "dark" | "checker";
type St = { mode: Mode; svg: string; name: string; opts: Opts; map: Record<string, string>; kind: CodeKind; bg: Bg };
const APP = "vector";
const MODES: Mode[] = ["optimize", "colors", "code"];
const KINDS: CodeKind[] = ["jsx", "datauri", "css", "base64", "html"];
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: Some Editor 1.0 -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="64.000000" height="64.000000" viewBox="0 0 64 64" inkscape:version="1.3">
  <metadata><rdf>created with care</rdf></metadata>
  <g id="layer1">
    <path d="M22.000000 42.000000 C22.000000 25.000000 34.000000 9.000000 56.000000 6.000000 C56.000000 26.000000 44.000000 43.000000 22.000000 42.000000 Z" fill="#5340D6"/>
    <path d="M24.000 40.000 C30.000 30.000 40.000 17.000 53.000 9.000" stroke="#17142B" stroke-width="1.900" fill="none" stroke-linecap="round"/>
  </g>
  <g></g>
</svg>`;
const OPTS: Opts = { comments: true, meta: true, prec: 2, ws: true, dims: false, ids: true };
const initial = (mode: Mode = "optimize"): St => ({ mode, svg: SAMPLE, name: "feder", opts: OPTS, map: {}, kind: "jsx", bg: "checker" });
const bytes = (s: string) => new TextEncoder().encode(s).length;

export default function VectorApp({ mode = "optimize" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "optimize");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      const op = (o.opts ?? {}) as Partial<Opts>;
      const b = (v: unknown, fb: boolean) => (typeof v === "boolean" ? v : fb);
      const map = o.map && typeof o.map === "object" ? Object.fromEntries(Object.entries(o.map).filter(([k, v]) => /^#[0-9a-f]{6}$/i.test(k) && (v === "currentColor" || /^#[0-9a-f]{6}$/i.test(String(v))))) : {};
      return { mode: oneOf(o.mode, MODES, d.mode), svg: typeof o.svg === "string" ? o.svg : d.svg, name: typeof o.name === "string" ? o.name.slice(0, 80) : d.name, opts: { comments: b(op.comments, true), meta: b(op.meta, true), prec: typeof op.prec === "number" && op.prec >= 0 && op.prec <= 5 ? Math.round(op.prec) : 2, ws: b(op.ws, true), dims: b(op.dims, false), ids: b(op.ids, true) }, map: map as Record<string, string>, kind: oneOf(o.kind, KINDS, "jsx"), bg: oneOf(o.bg, ["light", "dark", "checker"] as const, "checker") };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const src = useDeferredValue(st.svg);

  const opt = useMemo(() => optimize(src, st.opts), [src, st.opts]);
  const found = useMemo(() => colors(opt.svg || src), [opt.svg, src]);
  const final = useMemo(() => (opt.svg ? recolor(opt.svg, st.map) : ""), [opt.svg, st.map]);
  const before = bytes(src), after = bytes(final);
  const snippet = useMemo(() => (final ? code(final, st.kind, st.name) : ""), [final, st.kind, st.name]);

  // Preview as an image: scripts inside an SVG never run there.
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!final) return;
    const u = URL.createObjectURL(new Blob([final.replace(/currentColor/g, st.bg === "dark" ? "#f4f2ff" : "#17142b")], { type: "image/svg+xml" }));
    const t = setTimeout(() => setUrl(u), 0);
    return () => {
      clearTimeout(t);
      // The image may still be loading this URL, so free it a little later.
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    };
  }, [final, st.bg]);

  const onOpen = (f: FileIn) => {
    if (/svg/.test(f.mime) || f.name.toLowerCase().endsWith(".svg")) docs.store.newDoc({ ...st, svg: f.text, name: f.name.replace(/\.svg$/i, ""), map: {} }, f.name);
  };
  const setOpt = (p: Partial<Opts>) => patch({ opts: { ...st.opts, ...p } });
  const setColor = (from: string, to: string) => patch({ map: { ...st.map, [from]: to } });
  const allCurrent = () => patch({ map: Object.fromEntries(found.map((c) => [c.c, "currentColor"])) });
  const fileName = `${st.name || "bild"}.svg`;

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["image/svg+xml", ".svg"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, opts: st.opts, kind: st.kind, bg: st.bg })}
      toTray={() => (final ? { name: fileName, mime: "image/svg+xml", text: final } : null)}
      next={final ? "svg" : null}
      autoTitle={(x) => x.name || "SVG"}
      exports={final ? [{ id: "svg", label: s.exportSvg, run: () => downloadText(final, fileName, "image/svg+xml") }, ...(st.mode === "code" ? [{ id: "code", label: s.exportCode, run: () => downloadText(snippet, st.kind === "jsx" ? `${st.name || "Icon"}.tsx` : `${st.name || "icon"}.txt`) }] : [])] : []}
      commands={MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) }))}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start" />

        {st.mode === "optimize" && (
          <Toolbar>
            <Checkbox label={s.comments} checked={st.opts.comments} onChange={(e) => setOpt({ comments: e.target.checked })} />
            <Checkbox label={s.meta} checked={st.opts.meta} onChange={(e) => setOpt({ meta: e.target.checked })} />
            <Checkbox label={s.ws} checked={st.opts.ws} onChange={(e) => setOpt({ ws: e.target.checked })} />
            <Checkbox label={s.ids} checked={st.opts.ids} onChange={(e) => setOpt({ ids: e.target.checked })} />
            <Checkbox label={s.dims} checked={st.opts.dims} onChange={(e) => setOpt({ dims: e.target.checked })} />
            <label className="flex items-center gap-2 text-sm">{s.prec}<Input type="number" min={0} max={5} value={st.opts.prec} onChange={(e) => setOpt({ prec: Math.min(5, Math.max(0, Math.round(+e.target.value))) })} className="h-9 w-16" /></label>
          </Toolbar>
        )}
        {st.mode === "code" && (
          <Toolbar>
            <Segmented size="sm" label={s.format} value={st.kind} onChange={(k) => patch({ kind: k })} options={KINDS.map((k) => ({ value: k, label: s.kinds[k] }))} />
            {st.kind === "jsx" && <label className="flex items-center gap-2 text-sm">{s.compName}<Input value={st.name} onChange={(e) => patch({ name: e.target.value })} className="h-9 w-40" /></label>}
          </Toolbar>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <Panel title={s.source} titleFor="v-src" meta={<span>{formatBytes(before, lang)}</span>}>
            <textarea id="v-src" value={st.svg} onChange={(e) => patch({ svg: e.target.value, map: {} }, "svg")} spellCheck={false}
              className="code-area block h-[220px] w-full resize-y bg-surface p-4 outline-none lg:h-[300px]" />
          </Panel>
          <Panel kind="output" title={s.preview} meta={opt.svg ? <Badge tone={after < before ? "ok" : "neutral"}>{formatBytes(after, lang)}{after < before ? `, ${s.smaller(Math.round((1 - after / before) * 100))}` : ""}</Badge> : null}
            actions={<Segmented size="sm" label={s.bg} value={st.bg} onChange={(b) => patch({ bg: b })} options={[{ value: "checker", label: s.bgs.checker }, { value: "light", label: s.bgs.light }, { value: "dark", label: s.bgs.dark }]} />}>
            {opt.error ? <div className="p-4"><ErrorNote>{s.parseError}</ErrorNote></div> : (
              <div className={cn("flex h-[220px] items-center justify-center p-6 lg:h-[300px]", st.bg === "dark" ? "bg-[#17142b]" : st.bg === "light" ? "bg-white" : "bg-[conic-gradient(#e8e6f0_25%,#fff_0_50%,#e8e6f0_0_75%,#fff_0)] bg-[length:16px_16px]")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {url && <img src={url} alt={s.preview} className="max-h-full max-w-full object-contain" style={{ minWidth: 48, minHeight: 48 }} />}
              </div>
            )}
          </Panel>
        </div>

        {st.mode === "optimize" && final && (
          <Panel kind="output" title={s.result} actions={<CopyButton size="sm" text={final} />}>
            <pre tabIndex={0} className="code-area max-h-[260px] overflow-auto p-4 break-all whitespace-pre-wrap">{final}</pre>
          </Panel>
        )}
        {st.mode === "colors" && (
          <Panel kind="output" title={s.colors} meta={<span>{found.length}</span>} actions={found.length ? <><Button size="sm" variant="ghost" onClick={allCurrent}>{s.allCurrent}</Button><Button size="sm" variant="ghost" onClick={() => patch({ map: {} })}>{s.reset}</Button></> : null}>
            {found.length ? (
              <ul>
                {found.map(({ c, n }) => {
                  const to = st.map[c] ?? "";
                  return (
                    <li key={c} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                      <span className="size-7 shrink-0 rounded-md border border-line" style={{ background: c }} aria-hidden />
                      <code className="w-24 font-mono text-[13px]">{c}</code>
                      <span className="text-[13px] text-muted">{s.uses(n)}</span>
                      <span aria-hidden className="text-muted">→</span>
                      {/^#[0-9a-f]{6}$/.test(c) ? (
                        <input type="color" aria-label={s.newColor(c)} value={to && to !== "currentColor" ? to : c} onChange={(e) => setColor(c, e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-control bg-surface" />
                      ) : null}
                      <Select aria-label={s.keepOrCurrent(c)} value={to === "currentColor" ? "current" : to ? "custom" : "keep"} onChange={(e) => (e.target.value === "current" ? setColor(c, "currentColor") : e.target.value === "keep" ? patch({ map: Object.fromEntries(Object.entries(st.map).filter(([k]) => k !== c)) }) : null)} className="h-8 w-auto text-[13px]">
                        <option value="keep">{s.keep}</option>
                        <option value="current">currentColor</option>
                        {to && to !== "currentColor" && <option value="custom">{to}</option>}
                      </Select>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="p-4 text-sm text-muted">{s.noColors}</p>}
            <p className="border-t border-line px-4 py-3 text-[13px] text-muted">{s.currentNote}</p>
          </Panel>
        )}
        {st.mode === "code" && snippet && (
          <Panel kind="output" title={s.kinds[st.kind]} meta={<span>{formatBytes(bytes(snippet), lang)}</span>} actions={<CopyButton size="sm" text={snippet} />}>
            <pre tabIndex={0} className="code-area max-h-[320px] overflow-auto p-4 break-all whitespace-pre-wrap">{snippet}</pre>
          </Panel>
        )}
        <p className="text-[13px] text-muted">{s.safety}</p>
      </div>
    </AppFrame>
  );
}
