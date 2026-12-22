"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ArrowUpDown, Check, ImagePlus, Pipette, Plus, Wand2, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Stat } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { contrast, parseColor, toHex, type RGB, readable } from "@/lib/color";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { apca, colorsIn, exportList, exportScale, extractPalette, fixContrast, formats, harmony, scale, swatchSvg, type ExportFmt, type Harmony } from "./lib";
import { S } from "./strings";

/** plumari farbe: convert colours, build scales and harmonies, check contrast, take colours from images. */
export type Mode = "convert" | "palette" | "contrast" | "image";
type St = { mode: Mode; color: string; fg: string; bg: string; harmony: Harmony; saved: string[]; fmt: ExportFmt; name: string; image?: Blob; picked: string[] };
const APP = "color";
const MODES: Mode[] = ["convert", "palette", "contrast", "image"];
const HARMONIES: Harmony[] = ["complement", "analogous", "triad", "split", "tetrad", "mono"];
const FMTS: ExportFmt[] = ["css", "tailwind", "scss", "json"];
const hex = (v: unknown, fb: string) => {
  const c = typeof v === "string" ? parseColor(v) : null;
  return c ? toHex(c) : fb;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const initial = (mode: Mode = "convert"): St => ({ mode, color: "#5340D6", fg: "#625E78", bg: "#FAF9FE", harmony: "analogous", saved: [], fmt: "css", name: "brand", picked: [] });
/** State from links and storage is checked: modes from the list, colours as HEX only. */
const migrate = (x: unknown, mode: Mode): St => {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const d = initial(mode);
  return {
    ...d,
    mode: oneOf(o.mode, MODES, d.mode),
    color: typeof o.color === "string" ? o.color.slice(0, 80) : d.color,
    fg: hex(o.fg, d.fg),
    bg: hex(o.bg, d.bg),
    harmony: oneOf(o.harmony, HARMONIES, d.harmony),
    saved: Array.isArray(o.saved) ? o.saved.map((c) => hex(c, "")).filter(Boolean).slice(0, 48) : [],
    fmt: oneOf(o.fmt, FMTS, d.fmt),
    name: typeof o.name === "string" ? o.name.slice(0, 40) : d.name,
    image: o.image instanceof Blob ? o.image : undefined,
    picked: Array.isArray(o.picked) ? o.picked.map((c) => hex(c, "")).filter(Boolean).slice(0, 12) : [],
  };
};

export default function ColorApp({ mode = "convert" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "convert");
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate: (x) => migrate(x, entry) });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const c = parseColor(st.color);
  const base: RGB = c ?? { r: 83, g: 64, b: 214 };
  const steps = useMemo(() => scale(base), [base.r, base.g, base.b]); // eslint-disable-line react-hooks/exhaustive-deps
  const harm = useMemo(() => harmony(base, st.harmony), [base.r, base.g, base.b, st.harmony]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (h: string) => !st.saved.includes(h) && patch({ saved: [...st.saved, h] });

  const exportText = st.mode === "image" ? exportList(st.name, st.picked, st.fmt) : st.mode === "palette" && st.saved.length ? exportList(st.name, st.saved, st.fmt) : exportScale(st.name, steps, st.fmt);

  const onOpen = (f: FileIn) => {
    if (f.blob?.type.startsWith("image/") && !f.blob.type.includes("svg")) return docs.store.newDoc({ ...initial("image"), image: f.blob }, f.name.replace(/\.[^.]+$/, ""));
    const list = colorsIn(f.text);
    if (list.length === 1) return docs.store.newDoc({ ...initial(st.mode === "image" ? "convert" : st.mode), color: list[0] });
    if (list.length) docs.store.newDoc({ ...initial("palette"), color: list[0], saved: list.slice(0, 48) }, f.name.replace(/\.[^.]+$/, "") || undefined);
  };

  return (
    <AppFrame
      app={APP}
      docs={docs}
      next={exportText.trim() ? (st.fmt === "json" ? "json" : "css") : null}
      accept={["image/png", "image/jpeg", "image/webp", "image/avif", "text/css", "text/plain", "application/json", "image/svg+xml", ".css", ".scss", ".txt", ".json", ".svg"]}
      onOpen={onOpen}
      share={() => ({ ...st, image: undefined })}
      shareSettings={() => ({ mode: st.mode, harmony: st.harmony, fmt: st.fmt, name: st.name })}
      toTray={() => (st.fmt === "json" ? { name: `${st.name || "farben"}.json`, mime: "application/json", text: exportText } : { name: `${st.name || "farben"}.css`, mime: "text/css", text: exportText })}
      autoTitle={(x) => (x.mode === "contrast" ? `${x.fg} / ${x.bg}` : x.mode === "image" ? null : x.color)}
      exports={[
        { id: "css", label: s.exportAs(st.fmt.toUpperCase()), run: () => downloadText(exportText, `${st.name || "farben"}.${st.fmt === "json" ? "json" : st.fmt === "scss" ? "scss" : "css"}`, st.fmt === "json" ? "application/json" : "text/css") },
        { id: "svg", label: s.swatches, run: () => downloadText(swatchSvg(st.mode === "image" ? st.picked : st.mode === "palette" && st.saved.length ? st.saved : steps.map((x) => x.hex)), `${st.name || "farben"}.svg`, "image/svg+xml") },
      ]}
      commands={MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) }))}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start" />

        {st.mode !== "contrast" && st.mode !== "image" && (
          <ColorInput label={s.color} value={st.color} onChange={(v) => patch({ color: v }, "color")} bad={!c ? s.bad : undefined} hint={s.any} />
        )}

        {st.mode === "convert" && c && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <Panel kind="output" title={s.formats}>
              <ul className="divide-y divide-line">
                {formats(c).map(([k, v]) => (
                  <li key={k} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-16 text-sm font-semibold text-muted">{k}</span>
                    <code className="min-w-0 flex-1 truncate font-mono text-[15px]">{v}</code>
                    <CopyButton size="sm" variant="ghost" iconOnly text={v} />
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title={s.onBackgrounds}>
              <div className="grid grid-cols-2">
                {["#FFFFFF", "#17142B"].map((b) => {
                  const bg = parseColor(b)!;
                  const ratio = contrast(c, bg);
                  return (
                    <div key={b} className="flex flex-col gap-1 p-5" style={{ background: b, color: toHex(c) }}>
                      <span data-sample className="text-xl font-bold">Aa</span>
                      <span className="text-sm" style={{ color: b === "#FFFFFF" ? "#17142B" : "#FFFFFF" }}>{ratio.toFixed(2)} : 1</span>
                    </div>
                  );
                })}
              </div>
            </Panel>
            <ScaleStrip steps={steps} onPick={(h) => patch({ color: h })} s={s} className="lg:col-span-2" />
          </div>
        )}

        {st.mode === "palette" && (
          <div className="flex flex-col gap-4">
            <ScaleStrip steps={steps} onPick={save} s={s} pickLabel={s.addToPalette} />
            <Panel title={s.harmonies} actions={<Select value={st.harmony} onChange={(e) => patch({ harmony: e.target.value as Harmony })} className="h-9 w-48" aria-label={s.harmonies}>{HARMONIES.map((h) => <option key={h} value={h}>{s.harm[h]}</option>)}</Select>}>
              <div className="flex">
                {harm.map((h, i) => (
                  <button key={i} type="button" onClick={() => save(h)} title={s.addToPalette} className="group flex h-28 flex-1 items-end p-2 text-left" style={{ background: h }}>
                    <span className="rounded-[5px] bg-white/85 px-1.5 py-0.5 font-mono text-[12px] text-[#17142B] group-hover:bg-white">{h}</span>
                  </button>
                ))}
              </div>
            </Panel>
            <Panel title={s.yourPalette} meta={<span>{st.saved.length}</span>}>
              {st.saved.length ? (
                <ul className="flex flex-wrap gap-2 p-4">
                  {st.saved.map((h) => (
                    <li key={h} className="flex items-center gap-2 rounded-sm border border-line py-1 pr-1 pl-1">
                      <button type="button" onClick={() => patch({ color: h })} className="size-7 rounded-[6px_0_6px_6px] border border-line" style={{ background: h }} aria-label={h} />
                      <code className="font-mono text-[13px]">{h}</code>
                      <Button size="iconSm" variant="ghost" aria-label={s.remove(h)} onClick={() => patch({ saved: st.saved.filter((x) => x !== h) })}><X size={14} /></Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-sm text-muted">{s.paletteEmpty}</p>
              )}
            </Panel>
          </div>
        )}

        {st.mode === "contrast" && <Contrast st={st} patch={patch} s={s} />}
        {st.mode === "image" && <ImageColors st={st} patch={patch} s={s} />}

        {st.mode !== "contrast" && (
          <Panel
            kind="output"
            title={s.export}
            actions={
              <>
                <Input value={st.name} onChange={(e) => patch({ name: e.target.value }, "name")} aria-label={s.name} className="h-9 w-32 font-mono" />
                <Segmented size="sm" label={s.export} value={st.fmt} onChange={(v) => patch({ fmt: v })} options={FMTS.map((f) => ({ value: f, label: f === "tailwind" ? "Tailwind" : f.toUpperCase() }))} />
                <CopyButton size="sm" text={exportText} />
              </>
            }
          >
            <pre tabIndex={0} className="code-area max-h-[320px] overflow-auto p-4">{exportText}</pre>
          </Panel>
        )}
      </div>
    </AppFrame>
  );
}

type Strings = (typeof S)["en"];

function ColorInput({ label, value, onChange, bad, hint }: { label: string; value: string; onChange: (v: string) => void; bad?: string; hint?: string }) {
  const id = useId();
  const picker = S[useLang().lang].picker;
  const c = parseColor(value);
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-md border border-line bg-surface p-4">
      <label className="relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-[14px_0_14px_14px] border border-line" style={{ background: c ? toHex(c) : "transparent" }}>
        <input type="color" aria-label={`${label}: ${picker}`} value={c ? toHex(c).toLowerCase() : "#000000"} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <div className="flex min-w-[200px] flex-1 flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} className="font-mono" aria-invalid={!!bad} />
      </div>
      {"EyeDropper" in globalThis && (
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              const r = await new (globalThis as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper().open();
              onChange(r.sRGBHex.toUpperCase());
            } catch {}
          }}
        >
          <Pipette size={16} aria-hidden />
          <span className="max-sm:sr-only">Pipette</span>
        </Button>
      )}
      <p className={cn("w-full text-[13px]", bad ? "text-err" : "text-muted")}>{bad ?? hint}</p>
    </div>
  );
}

function ScaleStrip({ steps, onPick, s, pickLabel, className }: { steps: { step: number; hex: string }[]; onPick: (h: string) => void; s: Strings; pickLabel?: string; className?: string }) {
  return (
    <Panel title={s.scale} meta={<span className="max-sm:hidden">{s.scaleHint}</span>} className={className}>
      <div className="grid grid-cols-11 max-md:grid-cols-6">
        {steps.map(({ step, hex: h }) => (
          <button key={step} type="button" onClick={() => onPick(h)} title={pickLabel ?? h} className="group flex h-24 flex-col justify-end gap-0.5 p-1.5 text-left" style={{ background: h, color: readable(h) }}>
            <span className="text-[12px] font-semibold">{step}</span>
            <span className="font-mono text-[10.5px]">{h}</span>
          </button>
        ))}
      </div>
    </Panel>
  );
}

function Contrast({ st, patch, s }: { st: St; patch: (p: Partial<St>, key?: string) => void; s: Strings }) {
  const a = parseColor(st.fg), b = parseColor(st.bg);
  const ratio = a && b ? contrast(a, b) : NaN;
  const lc = a && b ? apca(a, b) : NaN;
  const checks: [string, string, number][] = [[s.normal, "AA", 4.5], [s.normal, "AAA", 7], [s.large, "AA", 3], [s.large, "AAA", 4.5], [s.ui, "AA", 3]];
  const fixAA = a && b && ratio < 4.5 ? fixContrast(a, b, 4.5) : null;
  const fixAAA = a && b && ratio < 7 ? fixContrast(a, b, 7) : null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <ColorInput label={s.fg} value={st.fg} onChange={(v) => patch({ fg: v }, "fg")} bad={!a ? s.bad : undefined} />
        <Button variant="ghost" size="sm" className="self-start" onClick={() => patch({ fg: st.bg, bg: st.fg })}><ArrowUpDown size={16} aria-hidden />{s.swap}</Button>
        <ColorInput label={s.bg} value={st.bg} onChange={(v) => patch({ bg: v }, "bg")} bad={!b ? s.bad : undefined} />
        <div className="grid grid-cols-2 gap-3" aria-live="polite">
          <Stat big label={s.ratio} value={Number.isFinite(ratio) ? `${ratio.toFixed(2)} : 1` : "–"} />
          <Stat label={s.apca} value={Number.isFinite(lc) ? `Lc ${Math.round(Math.abs(lc))}` : "–"} sub={s.apcaHint} />
        </div>
        <ul className="divide-y divide-line rounded-md border border-line bg-surface">
          {checks.map(([l, lvl, min]) => {
            const ok = ratio >= min;
            return (
              <li key={l + lvl} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex-1 text-[15px]">{l} <span className="text-muted">(WCAG {lvl}, {min} : 1)</span></span>
                <span className={cn("inline-flex items-center gap-1 text-sm font-semibold", ok ? "text-ok" : "text-err")}>
                  {ok ? <Check size={16} aria-hidden /> : <X size={16} aria-hidden />}
                  {ok ? s.pass : s.fail}
                </span>
              </li>
            );
          })}
        </ul>
        {(fixAA || fixAAA) && (
          <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><Wand2 size={16} aria-hidden className="text-cat" />{s.fixTitle}</p>
            <p className="text-[13px] text-muted">{s.fixHint}</p>
            <div className="flex flex-wrap gap-2">
              {[["AA", fixAA], ["AAA", fixAAA]].map(([lvl, f]) => f && (
                <Button key={lvl as string} size="sm" onClick={() => patch({ fg: toHex(f as RGB) })} className="gap-2">
                  <span className="size-4 rounded-[4px] border border-line" style={{ background: toHex(f as RGB) }} aria-hidden />
                  {s.useFix(lvl as string, toHex(f as RGB))}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
      <section aria-label={s.preview} className="flex min-h-[320px] flex-col justify-center gap-4 rounded-md border-2 border-cat p-8" style={{ background: b ? toHex(b) : undefined, color: a ? toHex(a) : undefined }}>
        <p className="text-[28px] leading-tight font-bold tracking-tight">{s.sample}</p>
        <p className="text-base leading-relaxed">{s.body}</p>
        <p className="text-[13px]">13 px: {s.body}</p>
        <span className="inline-flex h-10 items-center self-start rounded-sm border-2 px-4 text-sm font-semibold" style={{ borderColor: a ? toHex(a) : undefined }}>Button</span>
      </section>
    </div>
  );
}

function ImageColors({ st, patch, s }: { st: St; patch: (p: Partial<St>) => void; s: Strings }) {
  const [found, setFound] = useState<{ hex: string; share: number }[]>([]);
  const id = useId();
  const url = useMemo(() => (st.image ? URL.createObjectURL(st.image) : ""), [st.image]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  useEffect(() => {
    if (!st.image) return;
    let live = true;
    extractPalette(st.image, 7).then((p) => {
      if (!live) return;
      setFound(p);
      if (!st.picked.length) patch({ picked: p.slice(0, 5).map((x) => x.hex) });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.image]);
  if (!st.image)
    return (
      <label htmlFor={id} className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed border-line bg-surface p-8 text-center hover:border-cat">
        <ImagePlus size={28} aria-hidden className="text-cat" />
        <span className="font-semibold">{s.imageDrop}</span>
        <span className="text-sm text-muted">{s.imageHint}</span>
        <input id={id} type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && patch({ image: e.target.files[0], picked: [] })} />
      </label>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel title={s.modes.image} actions={<Button size="sm" variant="ghost" onClick={() => patch({ image: undefined, picked: [] })}>{s.otherImage}</Button>}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt="" className="max-h-[360px] w-full object-contain p-3" />}
      </Panel>
      <Panel kind="output" title={s.found} meta={<span>{s.pickHint}</span>}>
        <ul className="flex flex-col">
          {found.map((f) => {
            const on = st.picked.includes(f.hex);
            return (
              <li key={f.hex}>
                <button type="button" aria-pressed={on} onClick={() => patch({ picked: on ? st.picked.filter((x) => x !== f.hex) : [...st.picked, f.hex] })} className="flex w-full items-center gap-3 border-b border-line px-4 py-2 text-left last:border-0 hover:bg-surface-2">
                  <span className="size-9 rounded-[8px_0_8px_8px] border border-line" style={{ background: f.hex }} aria-hidden />
                  <code className="flex-1 font-mono text-[15px]">{f.hex}</code>
                  <span className="text-sm text-muted tabular-nums">{Math.round(f.share * 100)} %</span>
                  {on ? <Check size={18} className="text-cat" aria-hidden /> : <Plus size={18} className="text-subtle" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
