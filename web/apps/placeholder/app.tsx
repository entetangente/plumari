"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadBlob, downloadText } from "@/lib/utils";
import { AppFrame } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { FIELDS, filler, placeholderSvg, records, serialize, type DataFmt, type Field, type TextKind, type TextUnit } from "./lib";
import { S } from "./strings";

/** plumari platzhalter: filler text (also German with umlauts), realistic test records with valid IBANs, and placeholder images. */
type Mode = "text" | "data" | "image";
type St = {
  mode: Mode; seed: number;
  kind: TextKind; unit: TextUnit; n: number; start: boolean; html: boolean;
  rows: number; fields: Field[]; fmt: DataFmt; dataLang: "de" | "en";
  w: number; h: number; bg: string; fg: string; label: string;
};
const APP = "placeholder";
const MODES: Mode[] = ["text", "data", "image"];
const FMTS: DataFmt[] = ["csv", "json", "sql", "md"];
const SIZES: [number, number, string][] = [[1200, 630, "Social"], [1920, 1080, "Full HD"], [800, 600, "4:3"], [1080, 1080, "1:1"], [1080, 1920, "Story"], [300, 250, "Banner"]];
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const clamp = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fb);
const hex = (v: unknown, fb: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : fb);
const initial = (mode: Mode = "text", lang: "de" | "en" = "de"): St => ({ mode, seed: 1, kind: "lorem", unit: "p", n: 3, start: true, html: false, rows: 10, fields: ["id", "first", "last", "email", "city", "iban"], fmt: "csv", dataLang: lang, w: 1200, h: 630, bg: "#e8e6f0", fg: "#5340d6", label: "" });

export default function PlaceholderApp({ mode = "text" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "text");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry, lang),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry, lang);
      const fields = Array.isArray(o.fields) ? o.fields.filter((f): f is Field => (FIELDS as readonly string[]).includes(f as string)) : d.fields;
      return {
        mode: oneOf(o.mode, MODES, d.mode), seed: clamp(o.seed, 1, 2 ** 31, 1),
        kind: oneOf(o.kind, ["lorem", "blind"] as const, "lorem"), unit: oneOf(o.unit, ["p", "s", "w"] as const, "p"), n: clamp(o.n, 1, 500, 3), start: o.start !== false, html: o.html === true,
        rows: clamp(o.rows, 1, 5000, 10), fields: fields.length ? fields : d.fields, fmt: oneOf(o.fmt, FMTS, "csv"), dataLang: oneOf(o.dataLang, ["de", "en"] as const, d.dataLang),
        w: clamp(o.w, 1, 8000, 1200), h: clamp(o.h, 1, 8000, 630), bg: hex(o.bg, d.bg), fg: hex(o.fg, d.fg), label: typeof o.label === "string" ? o.label.slice(0, 80) : "",
      };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>) => docs.store.set((o) => ({ ...o, ...p }));
  const again = () => patch({ seed: (st.seed * 48271 + 1) % 2147483647 });

  const text = useMemo(() => (st.mode === "text" ? filler(st.seed, st.kind, st.unit, st.n, st.start, st.html) : ""), [st.mode, st.seed, st.kind, st.unit, st.n, st.start, st.html]);
  const rows = useMemo(() => (st.mode === "data" ? records(st.seed, st.rows, FIELDS.filter((f) => st.fields.includes(f)), st.dataLang) : []), [st.mode, st.seed, st.rows, st.fields, st.dataLang]);
  const data = useMemo(() => serialize(rows, st.fmt, st.dataLang), [rows, st.fmt, st.dataLang]);
  const svg = st.mode === "image" ? placeholderSvg(st.w, st.h, st.bg, st.fg, st.label || `${st.w} × ${st.h}`) : "";
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!svg) return;
    const u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const t = setTimeout(() => setUrl(u), 0);
    return () => {
      clearTimeout(t);
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    };
  }, [svg]);
  const png = async () => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = st.w;
    c.height = st.h;
    c.getContext("2d")!.drawImage(img, 0, 0);
    c.toBlob((b) => b && downloadBlob(b, `platzhalter-${st.w}x${st.h}.png`), "image/png");
  };
  const words = text.split(/\s+/).filter(Boolean).length;
  const ext = { csv: "csv", json: "json", sql: "sql", md: "md" }[st.fmt];

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={[]}
      onOpen={() => {}}
      shareSettings={() => ({ ...st })}
      share={() => ({ ...st })}
      toTray={() => (st.mode === "text" ? { name: "blindtext.txt", mime: "text/plain", text } : st.mode === "data" ? { name: `testdaten.${ext}`, mime: st.fmt === "json" ? "application/json" : st.fmt === "csv" ? "text/csv" : "text/plain", text: data } : { name: `platzhalter-${st.w}x${st.h}.svg`, mime: "image/svg+xml", text: svg })}
      next={st.mode === "data" ? (st.fmt === "json" ? "json" : st.fmt === "csv" ? "table" : null) : st.mode === "text" ? "text" : "svg"}
      autoTitle={(x) => S[lang].modes[x.mode]}
      exports={st.mode === "data" ? [{ id: "data", label: `${st.fmt.toUpperCase()} (.${ext})`, run: () => downloadText(data, `testdaten.${ext}`, st.fmt === "csv" ? "text/csv" : "text/plain") }] : st.mode === "image" ? [{ id: "svg", label: "SVG (.svg)", run: () => downloadText(svg, `platzhalter-${st.w}x${st.h}.svg`, "image/svg+xml") }, { id: "png", label: "PNG (.png)", run: png }] : [{ id: "txt", label: "Text (.txt)", run: () => downloadText(text, "blindtext.txt") }]}
      commands={[...MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) })), { id: "again", label: s.again, keys: "mod+enter", run: again, inInputs: true }]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start" />

        {st.mode === "text" && (
          <>
            <Toolbar>
              <Segmented size="sm" label={s.kind} value={st.kind} onChange={(k) => patch({ kind: k })} options={[{ value: "lorem", label: "Lorem ipsum" }, { value: "blind", label: s.blind }]} />
              <Segmented size="sm" label={s.unit} value={st.unit} onChange={(u) => patch({ unit: u })} options={[{ value: "p", label: s.units.p }, { value: "s", label: s.units.s }, { value: "w", label: s.units.w }]} />
              <label className="flex items-center gap-2 text-sm">{s.amount}<Input type="number" min={1} max={500} value={st.n} onChange={(e) => patch({ n: clamp(+e.target.value, 1, 500, 3) })} className="h-9 w-20" /></label>
              {st.kind === "lorem" && <Checkbox label={s.start} checked={st.start} onChange={(e) => patch({ start: e.target.checked })} />}
              <Checkbox label={s.html} checked={st.html} onChange={(e) => patch({ html: e.target.checked })} />
            </Toolbar>
            <Panel kind="output" title={s.modes.text} meta={<span>{s.words(words)}</span>} actions={<><Button size="sm" variant="ghost" onClick={again}><RefreshCw size={16} aria-hidden />{s.again}</Button><CopyButton size="sm" text={text} /></>}>
              <div tabIndex={0} role="region" aria-label={s.modes.text} className="max-h-[440px] overflow-auto p-5 leading-relaxed whitespace-pre-wrap">{text}</div>
            </Panel>
          </>
        )}

        {st.mode === "data" && (
          <>
            <Toolbar>
              <label className="flex items-center gap-2 text-sm">{s.rows}<Input type="number" min={1} max={5000} value={st.rows} onChange={(e) => patch({ rows: clamp(+e.target.value, 1, 5000, 10) })} className="h-9 w-24" /></label>
              <Segmented size="sm" label={s.format} value={st.fmt} onChange={(f) => patch({ fmt: f })} options={FMTS.map((f) => ({ value: f, label: s.fmts[f] }))} />
              <Segmented size="sm" label={s.dataLang} value={st.dataLang} onChange={(l) => patch({ dataLang: l })} options={[{ value: "de", label: s.german }, { value: "en", label: s.english }]} />
            </Toolbar>
            <div role="group" aria-label={s.fields} className="flex flex-wrap gap-1.5">
              {FIELDS.map((f) => {
                const on = st.fields.includes(f);
                return <button key={f} type="button" aria-pressed={on} onClick={() => patch({ fields: on ? st.fields.filter((x) => x !== f) : [...st.fields, f] })} className={cn("rounded-full border px-3 py-1 text-[13px]", on ? "border-primary bg-primary text-on-primary" : "border-control text-muted hover:text-ink")}>{s.f[f]}</button>;
              })}
            </div>
            <Panel kind="output" title={s.records(rows.length)} actions={<><Button size="sm" variant="ghost" onClick={again}><RefreshCw size={16} aria-hidden />{s.again}</Button><CopyButton size="sm" text={data} /></>}>
              <div tabIndex={0} role="region" aria-label={s.records(rows.length)} className="overflow-auto max-h-[440px]">{st.fmt === "csv" || st.fmt === "md" ? (
                <table className="w-full text-left text-[13px]">
                  <thead className="sticky top-0 bg-surface-2"><tr>{rows[0] && Object.keys(rows[0]).map((k) => <th key={k} className="px-3 py-1.5 font-semibold whitespace-nowrap">{s.f[k as Field]}</th>)}</tr></thead>
                  <tbody>{rows.slice(0, 200).map((r, i) => <tr key={i} className="border-t border-line">{Object.values(r).map((v, k) => <td key={k} className="px-3 py-1 whitespace-nowrap">{String(v)}</td>)}</tr>)}</tbody>
                </table>
              ) : <pre className="code-area p-4">{data.length > 60000 ? data.slice(0, 60000) + "\n…" : data}</pre>}</div>
            </Panel>
            <p className="text-[13px] text-muted">{s.dataNote}</p>
          </>
        )}

        {st.mode === "image" && (
          <>
            <Toolbar>
              <label className="flex items-center gap-2 text-sm">{s.size}
                <Input type="number" aria-label={s.width} min={1} max={8000} value={st.w} onChange={(e) => patch({ w: clamp(+e.target.value, 1, 8000, 1200) })} className="h-9 w-24" />×
                <Input type="number" aria-label={s.height} min={1} max={8000} value={st.h} onChange={(e) => patch({ h: clamp(+e.target.value, 1, 8000, 630) })} className="h-9 w-24" />
              </label>
              {SIZES.map(([w, h, n]) => <Button key={n} size="sm" variant="ghost" onClick={() => patch({ w, h })}>{n}</Button>)}
            </Toolbar>
            <Toolbar>
              <label className="flex items-center gap-2 text-sm">{s.bg}<input type="color" value={st.bg} onChange={(e) => patch({ bg: e.target.value })} className="h-8 w-10 rounded border border-control" /></label>
              <label className="flex items-center gap-2 text-sm">{s.fg}<input type="color" value={st.fg} onChange={(e) => patch({ fg: e.target.value })} className="h-8 w-10 rounded border border-control" /></label>
              <label className="flex min-w-0 flex-1 basis-[220px] items-center gap-2 text-sm">{s.label}<Input value={st.label} placeholder={`${st.w} × ${st.h}`} onChange={(e) => patch({ label: e.target.value })} className="h-9 min-w-0 flex-1" /></label>
            </Toolbar>
            <Panel kind="output" title={`${st.w} × ${st.h}`} actions={<><Button size="sm" variant="ghost" onClick={png}>PNG</Button><CopyButton size="sm" text={svg} label="SVG" /></>}>
              <div className="flex items-center justify-center bg-surface-2 p-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {url && <img src={url} alt={s.preview(st.w, st.h)} className="max-h-[420px] max-w-full shadow-sm" />}
              </div>
            </Panel>
          </>
        )}
      </div>
    </AppFrame>
  );
}
