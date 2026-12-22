"use client";

import { useEffect, useRef } from "react";
import type { Entry } from "./engine";

const HUES = ["everyday", "files", "dev", "text", "design", "calc"];

/** Wheel of fortune. The winner is already decided by the draw, the wheel only turns to it. */
export function Wheel({ items, winner, spin, onDone, label }: { items: Entry[]; winner: string | null; spin: string | null; onDone: () => void; label: string }) {
  const g = useRef<SVGGElement>(null);
  const turned = useRef(0);
  const total = items.reduce((a, x) => a + x[1], 0);
  const segs = items.reduce<{ name: string; from: number; to: number }[]>((all, [name, lots]) => {
    const from = all.at(-1)?.to ?? 0;
    return [...all, { name, from, to: from + (lots / total) * 360 }];
  }, []);
  const at = (deg: number, r: number) => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r].map((x) => x.toFixed(2)).join(" ");

  useEffect(() => {
    const el = g.current, s = segs.find((x) => x.name === winner);
    if (!spin || !el || !s) return;
    // Stop somewhere inside the segment, not always in its middle.
    const inside = s.from + (s.to - s.from) * (0.2 + 0.6 * (parseInt(spin.slice(0, 4), 16) / 65535));
    const from = turned.current % 360;
    const to = 360 * 6 - inside;
    turned.current = to;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const a = el.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], { duration: still ? 1 : 4200, easing: "cubic-bezier(.12,.72,.1,1)" });
    // Keep the wheel where it stopped, also after the animation is gone.
    el.style.transform = `rotate(${to}deg)`;
    a.onfinish = onDone;
    return () => a.cancel();
    // Only a new draw turns the wheel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spin]);

  const size = items.length > 36 ? 5 : items.length > 20 ? 6.5 : 8.5;
  return (
    <svg viewBox="-108 -114 216 222" role="img" aria-label={label} className="mx-auto block w-full max-w-[460px]">
      <g ref={g}>
        {segs.map((s, i) => {
          const c = HUES[(i === segs.length - 1 && i % 6 === 0 && i > 0 ? i + 3 : i) % 6];
          const mid = (s.from + s.to) / 2;
          return (
            <g key={i}>
              {segs.length === 1 ? <circle r={100} fill={`var(--s-${c})`} /> : <path d={`M0 0L${at(s.from, 100)}A100 100 0 ${s.to - s.from > 180 ? 1 : 0} 1 ${at(s.to, 100)}Z`} fill={`var(--s-${c})`} stroke="var(--surface)" strokeWidth={0.8} />}
              <text transform={`rotate(${mid - 90}) translate(86 0)`} textAnchor="end" dominantBaseline="central" fontSize={size} fontWeight={650} fill="#fff">
                {s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name}
              </text>
            </g>
          );
        })}
        <circle r={13} fill="var(--surface)" />
      </g>
      <path d="M0 -92L-6 -110Q0 -114 6 -110Z" fill="var(--ink)" stroke="var(--surface)" strokeWidth={1.4} />
    </svg>
  );
}
