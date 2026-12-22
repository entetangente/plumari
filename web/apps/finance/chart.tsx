"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type Series = { name: string; color: string; /** null where the line has ended */ values: (number | null)[]; dashed?: boolean; area?: boolean };

/** Round steps for the value axis: 1, 2, 2.5 or 5 times a power of ten. */
function ticks(max: number) {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw)!;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}

/** Lines over years with one shared readout. x values are positions on a year axis. */
export function LineChart({ x, series, label, xLabel, money, lang, mark }: { x: number[]; series: Series[]; label: string; xLabel: (x: number) => string; money: (n: number) => string; lang: string; mark?: { x: number; label: string } }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 260, L = 52, R = 14, T = 12, B = 30;
  const max = Math.max(...series.flatMap((s) => s.values.map((v) => v ?? 0)), 0);
  const ys = ticks(max);
  const top = ys.at(-1)!;
  const xMax = Math.max(x.at(-1) ?? 1, 1e-6);
  const px = (v: number) => L + (v / xMax) * (w - L - R);
  const py = (v: number) => T + (1 - v / top) * (H - T - B);
  const compact = new Intl.NumberFormat(lang, { notation: top >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 });
  const path = (s: Series) => s.values.map((v, i) => (v == null ? "" : `${i ? "L" : "M"}${px(x[i]).toFixed(1)} ${py(v).toFixed(1)}`)).join("");
  const end = (s: Series) => px(x[s.values.findLastIndex((v) => v != null)] ?? 0);
  const xStep = [1, 2, 5, 10, 20, 50].find((s) => xMax / s <= Math.max(3, (w - L - R) / 64)) ?? 100;
  const xs = Array.from({ length: Math.floor(xMax / xStep) + 1 }, (_, i) => i * xStep);
  const nearest = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const v = ((clientX - r.left - L) / (w - L - R)) * xMax;
    return x.reduce((b, q, i) => (Math.abs(q - v) < Math.abs(x[b] - v) ? i : b), 0);
  };
  const i = at == null ? null : Math.min(at, x.length - 1);

  return (
    <figure className="min-w-0">
      {series.length > 1 && (
        <figcaption className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {series.map((s) => <span key={s.name} className="flex items-center gap-2"><svg width="18" height="4" aria-hidden><path d="M1 2H17" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "5 3" : undefined} /></svg>{s.name}</span>)}
        </figcaption>
      )}
      <div ref={box} className="relative" onPointerLeave={() => setAt(null)}>
        <svg width={w} height={H} role="img" aria-label={label} tabIndex={0} className="block touch-pan-y rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          onPointerMove={(e) => setAt(nearest(e.clientX))} onPointerDown={(e) => setAt(nearest(e.clientX))} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setAt((v) => Math.max(0, Math.min(x.length - 1, (v ?? (d > 0 ? -1 : x.length)) + d))); } if (e.key === "Escape") setAt(null); }}>
          {ys.map((v) => <g key={v}><path d={`M${L} ${py(v)}H${w - R}`} stroke="var(--line)" /><text x={L - 8} y={py(v)} textAnchor="end" dominantBaseline="central" fontSize="12" fill="var(--muted)" className="tabular-nums">{compact.format(v)}</text></g>)}
          {xs.map((v) => <text key={v} x={px(v)} y={H - 9} textAnchor={v === 0 ? "start" : px(v) > w - 24 ? "end" : "middle"} fontSize="12" fill="var(--muted)" className="tabular-nums">{xLabel(v)}</text>)}
          {mark && mark.x < xMax && <g><path d={`M${px(mark.x)} ${T}V${H - B}`} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="6 4" /><text x={px(mark.x) + (px(mark.x) > w * 0.6 ? -6 : 6)} y={T + 8} textAnchor={px(mark.x) > w * 0.6 ? "end" : "start"} fontSize="12" fill="var(--muted)">{mark.label}</text></g>}
          {series.map((s) => <g key={s.name}>{s.area && <path d={`${path(s)}L${end(s)} ${py(0)}L${px(x[0])} ${py(0)}Z`} fill={s.color} opacity=".1" />}<path d={path(s)} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? "6 4" : undefined} /></g>)}
          {i != null && <g><path d={`M${px(x[i])} ${T}V${H - B}`} stroke="var(--line-strong)" />{series.map((s) => s.values[i] != null && <circle key={s.name} cx={px(x[i])} cy={py(s.values[i]!)} r="4.5" fill={s.color} stroke="var(--surface)" strokeWidth="2" />)}</g>}
        </svg>
        {i != null && (
          <div role="status" className={cn("pointer-events-none absolute top-2 z-10 rounded-sm border border-line bg-surface px-3 py-2 text-[13px] shadow-md")} style={px(x[i]) > w / 2 ? { right: w - px(x[i]) + 12 } : { left: px(x[i]) + 12 }}>
            <p className="mb-1 text-muted">{xLabel(x[i])}</p>
            {series.map((s) => s.values[i] != null && <p key={s.name} className="flex items-center gap-2 whitespace-nowrap"><svg width="12" height="3" aria-hidden><path d="M0 1.5H12" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "4 2" : undefined} /></svg><strong className="tabular-nums">{money(s.values[i]!)}</strong><span className="text-muted">{s.name}</span></p>)}
          </div>
        )}
      </div>
    </figure>
  );
}
