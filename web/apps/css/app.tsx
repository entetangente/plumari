"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, Eraser, Play, Plus, TriangleAlert, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Field, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { conform, oneOf, tuple } from "@/platform/conform";
import { cn, downloadText, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { PresetPicker } from "@/platform/preset-picker";
import { EASES, easeCss, formatCss, gradientCss, radiusCss, recognise, shadowCss, sizeAt, softShadow, spring, toHex, tw, typeSteps, withAlpha, type Ease, type Gradient, type Layer, type Radius, type TypeScale } from "./lib";
import { S, type Strings } from "./strings";

/** plumari css: visual editors for the CSS nobody writes by heart. Existing CSS can be pasted and edited on. */
type Mode = "gradient" | "shadow" | "motion" | "type" | "radius" | "format";
const MODES: Mode[] = ["gradient", "shadow", "motion", "type", "radius", "format"];
type St = {
  mode: string; gradient: Gradient; shadow: { layers: Layer[]; height: number; strength: number; tone: string; bg: string; box: string };
  ease: Ease; move: "slide" | "grow" | "fade"; type: TypeScale; vw: number; radius: Radius; css: string; min: boolean;
};
const APP = "css";
const initial = (mode: string = "gradient"): St => ({
  mode,
  gradient: { kind: "linear", angle: 135, space: "oklab", stops: [{ color: "#5340d6", at: 0 }, { color: "#c0267a", at: 55 }, { color: "#f59e0b", at: 100 }] },
  shadow: { layers: softShadow(24, 40, "#17142b"), height: 24, strength: 40, tone: "#17142b", bg: "#f3f1fb", box: "#ffffff" },
  ease: { kind: "bezier", p: [0.2, 0.8, 0.2, 1], ms: 600, bounce: 0.45 }, move: "slide",
  type: { vw: [360, 1280], base: [16, 18], ratio: [1.2, 1.3], up: 5, down: 2, unit: "rem" }, vw: 390,
  radius: { h: [28, 0, 28, 28], v: [28, 0, 28, 28], unit: "px", split: false }, css: "", min: false,
});
const list = <T,>(x: unknown, item: T, or: T[], max = 40) => (Array.isArray(x) && x.length ? x.slice(0, max).map((v) => conform(item, v)) : or);
function clean(x: unknown, d: St): St {
  const o = (x ?? {}) as Partial<St>, v = conform(d, x);
  const steps = (n: number, or: number) => (Number.isInteger(n) && n >= 0 && n <= 12 ? n : or);
  const stops = list(o.gradient?.stops, { color: "#000000", at: 0 }, d.gradient.stops);
  return {
    ...v,
    gradient: { ...v.gradient, kind: oneOf(v.gradient.kind, ["linear", "radial", "conic"], "linear"), space: oneOf(v.gradient.space, ["srgb", "oklch", "oklab"], "srgb"), stops: stops.length > 1 ? stops : d.gradient.stops },
    shadow: { ...v.shadow, layers: list(o.shadow?.layers, { x: 0, y: 0, blur: 0, spread: 0, color: "#000000", alpha: 1, inset: false }, Array.isArray(o.shadow?.layers) ? [] : d.shadow.layers) },
    ease: { ...v.ease, p: tuple(v.ease.p, d.ease.p), kind: oneOf(v.ease.kind, ["bezier", "spring"], "bezier") }, move: oneOf(v.move, ["slide", "grow", "fade"], "slide"),
    type: { ...v.type, vw: tuple(v.type.vw, d.type.vw), base: tuple(v.type.base, d.type.base), ratio: tuple(v.type.ratio, d.type.ratio), up: steps(v.type.up, d.type.up), down: steps(v.type.down, d.type.down), unit: oneOf(v.type.unit, ["rem", "px"], "rem") },
    radius: { ...v.radius, h: tuple(v.radius.h, d.radius.h), v: tuple(v.radius.v, d.radius.v), unit: oneOf(v.radius.unit, ["px", "%"], "px") },
  };
}
const SAMPLE = `.card{display:grid;gap:1rem;padding:1.5rem;border-radius:12px;background:linear-gradient(135deg,#5340d6,#c0267a)}
.card:hover,.card:focus-within{box-shadow:0 8px 24px rgba(23,20,43,.18);transform:translateY(-2px)}
/* Phones */
@media (max-width:600px){.card{padding:1rem}.card h2{font-size:1.25rem;margin:0}}`;

function Range({ id, label, value, min, max, step = 1, unit = "", onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (n: number) => void }) {
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)_84px] items-center gap-3">
      <label htmlFor={id} className="truncate text-sm font-medium">{label}</label>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="h-9 w-full accent-[var(--cat-solid)]" />
      <span className="relative"><Input id={id} type="number" step={step} value={+value.toFixed(3)} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && onChange(e.target.valueAsNumber)} className="h-9 px-2 text-sm tabular-nums" /><span aria-hidden className="pointer-events-none absolute inset-y-0 right-6 flex items-center text-xs text-subtle">{unit}</span></span>
    </div>
  );
}
/** Text field for any CSS colour with a picker beside it. */
function Color({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  const hex = toHex(value);
  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <input type="color" aria-label={label} value={hex?.hex ?? "#000000"} onChange={(e) => onChange(hex && hex.alpha < 1 ? withAlpha(e.target.value, hex.alpha) : e.target.value)} className="h-9 w-10 shrink-0 cursor-pointer rounded-sm border border-line bg-surface p-0.5" />
      <Input aria-label={`${label}, CSS`} value={value} aria-invalid={!hex} onChange={(e) => onChange(e.target.value)} className="h-9 px-2 font-mono text-[13px]" spellCheck={false} />
    </span>
  );
}
function Num({ id, label, value, min, max, step = 1, onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void }) {
  return <Field label={label} htmlFor={id} className="w-[120px]"><Input id={id} type="number" min={min} max={max} step={step} value={value} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && onChange(Math.max(min, Math.min(max, e.target.valueAsNumber)))} className="tabular-nums" /></Field>;
}
function Code({ title, code }: { title: string; code: string }) {
  return (
    <Panel title={title} actions={<CopyButton size="sm" variant="secondary" text={code} />}>
      <pre tabIndex={0} role="region" aria-label={title} className="max-h-[340px] overflow-auto p-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">{code}</pre>
    </Panel>
  );
}
const card = "flex min-w-0 flex-col gap-3 rounded-md border border-line bg-surface p-4";

/* ---------- gradient ---------- */
function StopBar({ s, g, sel, setSel, set }: { s: Strings; g: Gradient; sel: number; setSel: (i: number) => void; set: (g: Gradient, key?: string) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const at = (x: number) => { const r = bar.current!.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100))); };
  const move = (i: number, v: number) => set({ ...g, stops: g.stops.map((q, k) => (k === i ? { ...q, at: Math.max(0, Math.min(100, v)) } : q)) }, `stop${i}`);
  const addAt = (v: number) => {
    const near = [...g.stops].sort((a, b) => Math.abs(a.at - v) - Math.abs(b.at - v))[0];
    set({ ...g, stops: [...g.stops, { color: near.color, at: v }] });
    setSel(g.stops.length);
  };
  return (
    <div className="px-2.5 pt-1 pb-3">
      <div ref={bar} className="relative h-10 cursor-copy rounded-sm border border-line" style={{ background: gradientCss({ ...g, kind: "linear", angle: 90 }) }} onClick={(e) => e.target === e.currentTarget && addAt(at(e.clientX))}>
        {g.stops.map((q, i) => (
          <button key={i} type="button" role="slider" aria-label={s.stop(i + 1)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(q.at)}
            style={{ left: `${q.at}%`, background: q.color }}
            className={cn("absolute top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-[3px] border-white shadow-[0_0_0_1.5px_#17142b]", i === sel && "z-10 shadow-[0_0_0_3px_var(--primary)]")}
            onFocus={() => setSel(i)}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setSel(i); }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(i, at(e.clientX))}
            onKeyDown={(e) => {
              const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
              if (d) { e.preventDefault(); move(i, q.at + d * (e.shiftKey ? 10 : 1)); }
              if ((e.key === "Delete" || e.key === "Backspace") && g.stops.length > 2) { set({ ...g, stops: g.stops.filter((_, k) => k !== i) }); setSel(0); }
            }} />
        ))}
      </div>
    </div>
  );
}
function GradientEditor({ s, g, set }: { s: Strings; g: Gradient; set: (g: Gradient, key?: string) => void }) {
  const [sel, setSel] = useState(0);
  return (
    <section className={card}>
      <Segmented label={s.modes.gradient} value={g.kind} onChange={(kind) => set({ ...g, kind })} options={(["linear", "radial", "conic"] as const).map((v) => ({ value: v, label: s.kinds[v] }))} className="self-start" />
      <StopBar s={s} g={g} sel={sel} setSel={setSel} set={set} />
      <p className="text-[13px] text-muted">{s.barHint}</p>
      <ul className="flex flex-col gap-1.5">
        {g.stops.map((q, i) => (
          <li key={i} className={cn("grid grid-cols-[minmax(0,1fr)_84px_36px] items-center gap-2 rounded-sm p-1", i === sel && "bg-cat-tint")} onFocus={() => setSel(i)}>
            <Color label={s.stop(i + 1)} value={q.color} onChange={(color) => set({ ...g, stops: g.stops.map((x, k) => (k === i ? { ...x, color } : x)) }, `color${i}`)} />
            <span className="relative"><Input type="number" min={0} max={100} aria-label={`${s.stop(i + 1)}, ${s.pos}`} value={Math.round(q.at)} onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set({ ...g, stops: g.stops.map((x, k) => (k === i ? { ...x, at: Math.max(0, Math.min(100, e.target.valueAsNumber)) } : x)) }, `stop${i}`)} className="h-9 px-2 text-sm tabular-nums" /><span aria-hidden className="pointer-events-none absolute inset-y-0 right-6 flex items-center text-xs text-subtle">%</span></span>
            <Button size="iconSm" variant="ghost" disabled={g.stops.length <= 2} aria-label={`${s.remove}: ${s.stop(i + 1)}`} onClick={() => { set({ ...g, stops: g.stops.filter((_, k) => k !== i) }); setSel(0); }}><X size={16} /></Button>
          </li>
        ))}
      </ul>
      <Button size="sm" className="self-start" onClick={() => set({ ...g, stops: g.stops.map((x) => ({ ...x, at: 100 - x.at })).reverse() })}><ArrowLeftRight size={16} aria-hidden />{s.flip}</Button>
      {g.kind !== "radial" && <Range id="cs-a" label={s.angle} min={0} max={360} unit="°" value={g.angle} onChange={(angle) => set({ ...g, angle }, "angle")} />}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">{s.space}</span>
        <Segmented size="sm" label={s.space} value={g.space} onChange={(space) => set({ ...g, space })} options={(["srgb", "oklab", "oklch"] as const).map((v) => ({ value: v, label: s.spaces[v] }))} />
      </div>
      <p className="text-[13px] text-muted">{s.spaceHint}</p>
    </section>
  );
}

/* ---------- easing ---------- */
function Curve({ s, p, set }: { s: Strings; p: Ease["p"]; set: (p: Ease["p"], key?: string) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const y = (v: number) => 100 - v * 100;
  const drag = (i: 0 | 1) => (e: React.PointerEvent<SVGCircleElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const m = svg.current!.getScreenCTM()!.inverse();
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    put(i, q.x / 100, (100 - q.y) / 100);
  };
  const put = (i: 0 | 1, x: number, v: number) => {
    const n = [...p] as Ease["p"];
    n[i * 2] = +Math.max(0, Math.min(1, x)).toFixed(2);
    n[i * 2 + 1] = +Math.max(-0.6, Math.min(1.6, v)).toFixed(2);
    set(n, `curve${i}`);
  };
  return (
    <svg ref={svg} viewBox="-12 -66 124 232" className="mx-auto block h-[300px] w-full max-w-[320px] touch-none">
      <rect x="0" y="0" width="100" height="100" fill="var(--cat-tint)" />
      <path d="M0 100H100M0 0H100" stroke="var(--line-strong)" strokeWidth=".6" />
      <path d={`M0 100C${p[0] * 100} ${y(p[1])} ${p[2] * 100} ${y(p[3])} 100 0`} fill="none" stroke="var(--cat)" strokeWidth="2.6" strokeLinecap="round" />
      {([0, 1] as const).map((i) => {
        const hx = p[i * 2] * 100, hy = y(p[i * 2 + 1]);
        return (
          <g key={i}>
            <line x1={i * 100} y1={100 - i * 100} x2={hx} y2={hy} stroke="var(--ink)" strokeWidth="1" />
            <circle cx={hx} cy={hy} r="5" tabIndex={0} role="slider" aria-label={s.handle(i + 1)} aria-valuenow={p[i * 2 + 1]} aria-valuetext={`${p[i * 2]}, ${p[i * 2 + 1]}`} fill="var(--ink)" stroke="var(--surface)" strokeWidth="1.5" className="cursor-grab outline-none focus-visible:stroke-[var(--primary)] focus-visible:[stroke-width:3]"
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag(i)}
              onKeyDown={(e) => { const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key]; if (d) { e.preventDefault(); put(i, p[i * 2] + d[0], p[i * 2 + 1] + d[1]); } }} />
          </g>
        );
      })}
    </svg>
  );
}
function Moving({ css, ms, move, n }: { css: string; ms: number; move: St["move"]; n: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches && n === 0) return;
    const frames = { slide: [{ left: "0%", transform: "translateX(0)" }, { left: "100%", transform: "translateX(-100%)" }], grow: [{ left: "50%", transform: "translateX(-50%) scale(.3)" }, { left: "50%", transform: "translateX(-50%) scale(1)" }], fade: [{ left: "50%", transform: "translateX(-50%) translateY(24px)", opacity: 0 }, { left: "50%", transform: "translateX(-50%)", opacity: 1 }] }[move];
    let a: Animation;
    try {
      a = el.animate(frames, { duration: ms, easing: css, fill: "both" });
    } catch {
      return;
    }
    return () => a.cancel();
  }, [css, ms, move, n]);
  return <div className="flex h-40 items-center px-6"><div className="relative h-16 w-full"><div ref={ref} className="tile-shape absolute top-0 size-16 bg-cat-solid" /></div></div>;
}

export default function CssApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s: Strings = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate: (x) => clean(x, initial(entry)) });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const mode = (MODES.includes(st.mode as Mode) ? st.mode : "gradient") as Mode;
  const [runs, setRuns] = useState(0);
  const { gradient: g, shadow: sh, ease, type, radius } = st;

  const src = useDeferredValue(st.css);
  const formatted = useMemo(() => formatCss(src, st.min), [src, st.min]);
  const steps = useMemo(() => typeSteps(type), [type]);
  const ec = useMemo(() => easeCss(ease), [ease]);

  const code: Record<Mode, string> = {
    gradient: g.space === "srgb" ? `background: ${gradientCss(g)};` : `background: ${gradientCss(g, true)};\nbackground: ${gradientCss(g)};`,
    shadow: `box-shadow:${sh.layers.length > 1 ? "\n  " : " "}${shadowCss(sh.layers, ",\n  ")};`,
    motion: `transition: transform ${Math.round(ease.ms)}ms ${ec};`,
    type: `:root {\n${steps.map((x) => `  --text-${x.name}: ${x.css};`).join("\n")}\n}`,
    radius: `border-radius: ${radiusCss(radius)};`,
    format: formatted.css,
  };
  const tail: Partial<Record<Mode, string>> = {
    gradient: tw("bg", gradientCss(g)), shadow: tw("shadow", shadowCss(sh.layers)), motion: `transition-transform duration-[${Math.round(ease.ms)}ms] ${tw("ease", ec)}`, radius: tw("rounded", radiusCss(radius)),
    type: `@theme {\n${steps.map((x) => `  --text-${x.name}: ${x.css};`).join("\n")}\n}`,
  };

  const onOpen = (f: FileIn) => {
    const r = recognise(f.text);
    const next = (o: St): St => {
      if (r.mode === "gradient") return { ...o, mode: r.mode, gradient: r.value };
      if (r.mode === "shadow") return { ...o, mode: r.mode, shadow: { ...o.shadow, layers: r.value } };
      if (r.mode === "motion") return { ...o, mode: r.mode, ease: { ...o.ease, ...r.value } };
      if (r.mode === "radius") return { ...o, mode: r.mode, radius: r.value };
      return { ...o, mode: "format", css: f.text };
    };
    if (docs.active.updated === 0) docs.store.set(next);
    else docs.store.newDoc(next({ ...initial(), min: st.min }));
  };
  const setShadow = (p: Partial<St["shadow"]>, key?: string) => patch({ shadow: { ...sh, ...p } }, key);
  const setSoft = (p: Partial<St["shadow"]>, key: string) => { const n = { ...sh, ...p }; setShadow({ ...p, layers: softShadow(n.height, n.strength, n.tone) }, key); };
  const setLayer = (i: number, p: Partial<Layer>, key: string) => setShadow({ layers: sh.layers.map((l, k) => (k === i ? { ...l, ...p } : l)) }, `${key}${i}`);
  const setCorner = (axis: "h" | "v", i: number, v: number) => {
    const next = [...radius[axis]] as Radius["h"];
    next[i] = Math.max(0, v);
    patch({ radius: { ...radius, [axis]: next, ...(!radius.split ? { h: next, v: next } : {}) } }, `r${axis}${i}`);
  };
  const saved = src.length ? 1 - formatted.css.length / src.length : 0;
  const risky = steps.filter((x) => x.zoomRisk);

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/css", ".css", "text/plain"]}
      onOpen={onOpen}
      share={() => st}
      toTray={() => (code[mode] ? { name: "plumari.css", mime: "text/css", text: code[mode] } : null)}
      exports={code[mode] ? [{ id: "css", label: "CSS (.css)", run: () => downloadText(code[mode], st.min && mode === "format" ? "style.min.css" : "style.css", "text/css") }] : []}
      commands={MODES.map((m) => ({ id: `mode-${m}`, label: s.modes[m], run: () => patch({ mode: m }) }))}
      settings={<PresetPicker app={APP} current={{ ...st, css: "" }} apply={(v: St) => patch({ ...v, css: st.css })} />}
    >
      <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Segmented label={s.mode} value={mode} onChange={(v) => patch({ mode: v })} options={MODES.map((v) => ({ value: v, label: s.modes[v] }))} />
        {mode !== "format" && <p className="text-sm text-muted">{s.paste}</p>}
      </div>
      {mode === "format" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <Panel title={s.input} titleFor="cs-in" meta={src ? formatBytes(new Blob([src]).size, lang) : null} actions={st.css ? <Button size="iconSm" variant="ghost" aria-label={s.remove} onClick={() => patch({ css: "" })}><Eraser size={16} /></Button> : <Button size="sm" onClick={() => patch({ css: SAMPLE })}>{s.sampleBtn}</Button>}>
            <textarea id="cs-in" value={st.css} onChange={(e) => patch({ css: e.target.value }, "css")} placeholder={s.inPh} spellCheck={false} className="block h-[360px] w-full resize-y bg-surface p-4 font-mono text-[13px] leading-6 outline-none placeholder:text-subtle lg:h-[520px]" />
          </Panel>
          <Panel kind="output" title={s.output} meta={st.min && saved > 0.005 ? s.saved(formatBytes(new Blob([src]).size, lang), formatBytes(new Blob([formatted.css]).size, lang), saved.toLocaleString(lang, { style: "percent" })) : null}
            actions={<><Segmented size="sm" label={s.output} value={st.min ? "min" : "tidy"} onChange={(v) => patch({ min: v === "min" })} options={[{ value: "tidy", label: s.tidy }, { value: "min", label: s.min }]} /><CopyButton size="sm" text={formatted.css} /></>}>
            {!formatted.ok && <p role="alert" className="flex items-center gap-2 border-b border-line bg-warn-soft px-4 py-2 text-sm"><TriangleAlert size={16} aria-hidden className="text-warn" />{s.broken}</p>}
            <pre tabIndex={0} role="region" aria-label={s.modes.format} className="h-[360px] overflow-auto p-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap lg:h-[520px]">{formatted.css}</pre>
          </Panel>
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
          {mode === "gradient" && <GradientEditor s={s} g={g} set={(v, key) => patch({ gradient: v }, key)} />}
          {mode === "shadow" && (
            <div className="flex min-w-0 flex-col gap-4">
              <section className={card}>
                <h2 className="text-[15px] font-bold">{s.soft}</h2>
                <Range id="cs-h" label={s.height} min={1} max={80} unit="px" value={sh.height} onChange={(height) => setSoft({ height }, "height")} />
                <Range id="cs-s" label={s.strength} min={5} max={100} unit="%" value={sh.strength} onChange={(strength) => setSoft({ strength }, "strength")} />
                <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-3"><span className="text-sm font-medium">{s.color}</span><Color label={s.color} value={sh.tone} onChange={(v) => { const h = toHex(v); if (h) setSoft({ tone: h.hex }, "tone"); }} className="max-w-[190px]" /></div>
              </section>
              <section className={card}>
                <div className="flex items-center justify-between"><h2 className="text-[15px] font-bold">{s.layers}</h2><Button size="sm" onClick={() => setShadow({ layers: [...sh.layers, { x: 0, y: 4, blur: 8, spread: 0, color: sh.tone, alpha: 0.2, inset: false }] })}><Plus size={16} aria-hidden />{s.add}</Button></div>
                {sh.layers.map((l, i) => (
                  <div key={i} className="relative">
                  <details open={sh.layers.length < 3} className="rounded-sm border border-line px-3 py-2">
                    <summary className="flex min-h-8 cursor-pointer items-center gap-2 pr-10 text-sm font-medium"><span className="size-4 shrink-0 rounded-full border border-line" style={{ background: withAlpha(l.color, l.alpha) }} />{s.layer(i + 1)}<span className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{shadowCss([l])}</span></summary>
                    <div className="mt-2 flex flex-col gap-1">
                      {([["x", -60, 60], ["y", -60, 100], ["blur", 0, 160], ["spread", -40, 60]] as const).map(([k, lo, hi]) => <Range key={k} id={`cs-${k}${i}`} label={s[k]} min={lo} max={hi} unit="px" value={l[k]} onChange={(v) => setLayer(i, { [k]: k === "blur" ? Math.max(0, v) : v }, k)} />)}
                      <Range id={`cs-o${i}`} label={s.alpha} min={0} max={100} unit="%" value={Math.round(l.alpha * 1000) / 10} onChange={(v) => setLayer(i, { alpha: Math.max(0, Math.min(1, v / 100)) }, "alpha")} />
                      <div className="flex flex-wrap items-center gap-4"><Color label={`${s.layer(i + 1)}, ${s.color}`} value={l.color} onChange={(v) => { const h = toHex(v); if (h) setLayer(i, { color: h.hex }, "color"); }} className="w-[170px]" /><Checkbox label={s.inset} checked={l.inset} onChange={(e) => setLayer(i, { inset: e.target.checked }, "inset")} /></div>
                    </div>
                  </details>
                  <Button size="iconSm" variant="ghost" className="absolute top-2 right-2" aria-label={`${s.remove}: ${s.layer(i + 1)}`} onClick={() => setShadow({ layers: sh.layers.filter((_, k) => k !== i) })}><X size={15} /></Button>
                  </div>
                ))}
              </section>
            </div>
          )}
          {mode === "motion" && (
            <section className={card}>
              <Segmented label={s.mode} value={ease.kind} onChange={(kind) => patch({ ease: { ...ease, kind } })} options={[{ value: "bezier", label: s.curve }, { value: "spring", label: s.spring }]} className="self-start" />
              {ease.kind === "bezier" ? (
                <>
                  <Curve s={s} p={ease.p} set={(p, key) => patch({ ease: { ...ease, p } }, key)} />
                  <div className="flex flex-wrap items-center gap-1.5"><span className="mr-1 text-sm font-medium">{s.presets}</span>{Object.entries(EASES).map(([k, p]) => <Button key={k} size="sm" onClick={() => patch({ ease: { ...ease, p } })}>{k}</Button>)}</div>
                </>
              ) : (
                <>
                  <svg viewBox="-4 -40 108 144" className="mx-auto block h-[260px] w-full max-w-[380px]" aria-hidden>
                    <path d="M0 100H100M0 0H100" stroke="var(--line-strong)" strokeWidth=".6" />
                    <polyline points={spring(ease.bounce, 80).map((v, i) => `${(i / 80) * 100},${100 - v * 100}`).join(" ")} fill="none" stroke="var(--cat)" strokeWidth="2.2" strokeLinejoin="round" />
                  </svg>
                  <Range id="cs-b" label={s.bounce} min={0} max={0.85} step={0.05} value={ease.bounce} onChange={(v) => patch({ ease: { ...ease, bounce: Math.max(0, Math.min(0.85, v)) } }, "bounce")} />
                  <p className="text-[13px] text-muted">{s.springHint}</p>
                </>
              )}
              <Range id="cs-ms" label={s.ms} min={50} max={3000} step={50} unit="ms" value={ease.ms} onChange={(ms) => patch({ ease: { ...ease, ms: Math.max(1, ms) } }, "ms")} />
            </section>
          )}
          {mode === "type" && (
            <section className={cn(card, "gap-4")}>
              {([["vw", s.vw, 200, 4000, 1], ["base", s.base, 8, 40, 0.5], ["ratio", s.ratio, 1, 2, 0.01]] as const).map(([k, label, lo, hi, step]) => (
                <fieldset key={k}>
                  <legend className="mb-1.5 text-sm font-bold">{label}</legend>
                  <div className="flex gap-3">
                    {([0, 1] as const).map((i) => <Num key={i} id={`cs-${k}${i}`} label={i ? s.to : s.from} min={lo} max={hi} step={step} value={type[k][i]} onChange={(v) => { const p = [...type[k]] as [number, number]; p[i] = v; if (k === "vw" && p[0] >= p[1]) return; patch({ type: { ...type, [k]: p } }, k + i); }} />)}
                  </div>
                </fieldset>
              ))}
              <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
                <Num id="cs-up" label={s.up} min={0} max={9} value={type.up} onChange={(up) => patch({ type: { ...type, up: Math.round(up) } })} />
                <Num id="cs-dn" label={s.down} min={0} max={4} value={type.down} onChange={(down) => patch({ type: { ...type, down: Math.round(down) } })} />
                <Segmented label={s.unit} value={type.unit} onChange={(unit) => patch({ type: { ...type, unit } })} options={[{ value: "rem", label: "rem" }, { value: "px", label: "px" }]} />
              </div>
              <p className={cn("flex items-start gap-2 text-sm", risky.length ? "text-warn" : "text-ok")}>{risky.length ? <TriangleAlert size={17} aria-hidden className="mt-0.5 shrink-0" /> : <Check size={17} aria-hidden className="mt-0.5 shrink-0" />}{risky.length ? s.zoomBad(risky.map((x) => x.name).join(", ")) : s.zoomOk}</p>
            </section>
          )}
          {mode === "radius" && (
            <section className={card}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <Segmented size="sm" label={s.unit} value={radius.unit} onChange={(unit) => patch({ radius: { ...radius, unit } })} options={[{ value: "px", label: "px" }, { value: "%", label: "%" }]} />
                <Checkbox label={s.split} checked={radius.split} onChange={(e) => patch({ radius: { ...radius, split: e.target.checked, v: e.target.checked ? radius.v : radius.h } })} />
                <Button size="sm" onClick={() => { const v = Array(4).fill(radius.h[0]) as Radius["h"]; patch({ radius: { ...radius, h: v, v } }); }}>{s.link}</Button>
              </div>
              {s.corners.map((c, i) => (
                <div key={i}>
                  <Range id={`cs-r${i}`} label={radius.split ? `${c}` : c} min={0} max={radius.unit === "%" ? 100 : 150} unit={radius.unit} value={radius.h[i]} onChange={(v) => setCorner("h", i, v)} />
                  {radius.split && <Range id={`cs-v${i}`} label={s.downw} min={0} max={radius.unit === "%" ? 100 : 150} unit={radius.unit} value={radius.v[i]} onChange={(v) => setCorner("v", i, v)} />}
                </div>
              ))}
            </section>
          )}

          <div className="flex min-w-0 flex-col gap-4">
            <Panel kind="output" title={s.preview} actions={mode === "motion" ? <><Segmented size="sm" label={s.preview} value={st.move} onChange={(move) => patch({ move })} options={(["slide", "grow", "fade"] as const).map((v) => ({ value: v, label: s.moves[v] }))} /><Button size="sm" onClick={() => setRuns((n) => n + 1)}><Play size={15} aria-hidden />{s.play}</Button></> : null}>
              {mode === "gradient" && <div className="h-[260px]" style={{ background: gradientCss(g) }} />}
              {mode === "shadow" && (
                <>
                  <div className="flex h-[260px] items-center justify-center" style={{ background: sh.bg }}><div className="h-32 w-52 rounded-md" style={{ background: sh.box, boxShadow: shadowCss(sh.layers) }} /></div>
                  <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line p-3 text-sm"><span className="flex items-center gap-2">{s.bg}<Color label={s.bg} value={sh.bg} onChange={(bg) => setShadow({ bg }, "bg")} className="w-[140px]" /></span><span className="flex items-center gap-2">{s.box}<Color label={s.box} value={sh.box} onChange={(box) => setShadow({ box }, "box")} className="w-[140px]" /></span></div>
                </>
              )}
              {mode === "motion" && <Moving css={ec} ms={ease.ms} move={st.move} n={runs} />}
              {mode === "radius" && <div className="flex h-[260px] items-center justify-center"><div className="h-44 w-64 bg-cat-solid" style={{ borderRadius: radiusCss(radius) }} /></div>}
              {mode === "type" && (
                <>
                  <div className="border-b border-line px-4 py-2"><label className="flex flex-wrap items-center gap-x-3 text-sm font-medium"><span className="w-[180px] tabular-nums">{s.at(st.vw)}</span><input type="range" min={Math.max(200, type.vw[0] - 100)} max={type.vw[1] + 200} value={st.vw} onChange={(e) => patch({ vw: +e.target.value }, "vw")} className="h-9 min-w-[140px] flex-1 accent-[var(--cat-solid)]" /></label></div>
                  <ul tabIndex={0} aria-label={s.modes.type} className="max-h-[420px] overflow-auto px-4 py-2">
                    {steps.map((x) => { const px = sizeAt(x, type, st.vw); return <li key={x.name} className="flex items-baseline gap-4 py-1"><span className="w-24 shrink-0 font-mono text-xs text-muted">{x.name} {px.toFixed(1)}</span><span className="truncate leading-tight font-semibold" style={{ fontSize: px }}>{s.sample}</span></li>; })}
                  </ul>
                </>
              )}
            </Panel>
            <Code title={s.code} code={code[mode]} />
            {tail[mode] && <Code title={s.tailwind} code={tail[mode]!} />}
          </div>
        </div>
      )}
      </div>
    </AppFrame>
  );
}
