"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { clock, filmstrip, waveform, type Info } from "./lib";

/** Pictures or loudness of the whole file, with two handles for the part to keep. */
export function Timeline({ blob, info, start, end, now, label, names, onChange, onSeek }: { blob: Blob; info: Info; start: number; end: number; now: number; label: string; names: [string, string]; onChange: (start: number, end: number, key: string) => void; onSeek: (t: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!;
    let live = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(c.clientWidth * dpr);
    c.height = Math.round(c.clientHeight * dpr);
    const g = c.getContext("2d")!;
    const { width: w, height: h } = c;
    if (info.video) {
      const n = Math.max(4, Math.min(24, Math.round(w / ((h * info.video.w) / info.video.h))));
      filmstrip(blob, info, n, h, (i, img) => {
        const cell = w / n, iw = (h * info.video!.w) / info.video!.h, k = Math.max(1, cell / iw);
        g.save();
        g.beginPath();
        g.rect(i * cell, 0, cell, h);
        g.clip();
        g.drawImage(img, i * cell + (cell - iw * k) / 2, (h - h * k) / 2, iw * k, h * k);
        g.restore();
      }, () => live).catch(() => {});
    } else {
      const n = Math.floor(w / (3 * dpr));
      waveform(blob, info, n, () => live).then((p) => {
        if (!p || !live) return;
        g.fillStyle = getComputedStyle(c).color;
        p.forEach((v, i) => g.fillRect(i * 3 * dpr, (h - Math.max(2 * dpr, v * h * 0.86)) / 2, 2 * dpr, Math.max(2 * dpr, v * h * 0.86)));
      }, () => {});
    }
    return () => {
      live = false;
    };
  }, [blob, info]);

  const T = info.seconds;
  const time = (x: number) => { const r = box.current!.getBoundingClientRect(); return Math.max(0, Math.min(T, ((x - r.left) / r.width) * T)); };
  const move = (i: 0 | 1, t: number) => {
    const gap = Math.min(0.1, T / 10);
    const v = i ? Math.max(start + gap, Math.min(T, t)) : Math.min(end - gap, Math.max(0, t));
    onChange(i ? start : v, i ? v : end, `trim${i}`);
    onSeek(v);
  };
  const pc = (t: number) => `${(t / T) * 100}%`;
  return (
    <div className="px-3">
      <div ref={box} role="group" aria-label={label} className="relative h-16 touch-none select-none" onPointerDown={(e) => { if (e.target === e.currentTarget || e.target === cv.current) onSeek(time(e.clientX)); }}>
        <canvas ref={cv} aria-hidden className="absolute inset-0 size-full rounded-[4px] bg-surface-2 text-cat" />
        <div className="pointer-events-none absolute inset-y-0 left-0 bg-surface/75" style={{ width: pc(start) }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 bg-surface/75" style={{ width: pc(T - end) }} />
        <div className="pointer-events-none absolute -inset-y-0.5 border-y-[3px] border-cat-solid" style={{ left: pc(start), right: pc(T - end) }} />
        <div className="pointer-events-none absolute -inset-y-1.5 w-0.5 -translate-x-1/2 bg-ink" style={{ left: pc(Math.min(now, T)) }} />
        {([0, 1] as const).map((i) => (
          <button key={i} type="button" role="slider" aria-label={names[i]} aria-valuemin={0} aria-valuemax={Math.round(T)} aria-valuenow={Math.round(i ? end : start)} aria-valuetext={clock(i ? end : start)}
            style={{ left: pc(i ? end : start) }}
            className={cn("absolute -inset-y-0.5 flex w-7 cursor-ew-resize items-stretch outline-none", i ? "" : "-translate-x-full justify-end", "group")}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(i, time(e.clientX))}
            onKeyDown={(e) => { const d = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1, PageDown: -5, PageUp: 5 }[e.key]; if (d) { e.preventDefault(); move(i, (i ? end : start) + d * (e.shiftKey ? 10 : 1)); } }}>
            <span className={cn("flex w-3 items-center justify-center bg-cat-solid group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-2", i ? "rounded-r-[5px]" : "rounded-l-[5px]")}><span className="h-5 w-0.5 rounded-full bg-white" /></span>
          </button>
        ))}
      </div>
    </div>
  );
}
