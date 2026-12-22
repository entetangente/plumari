"use client";

import { useId } from "react";
import type { CatId } from "@/lib/catalog";
import { EYE, SMALL, TILE, WING, WING_SCALE, featherTransform } from "./bird-shape";

/** The plumari bird, following the theme. See bird-shape.ts for how it is built. */
type Props = {
  size?: number;
  className?: string;
  /** decorative = hidden from assistive tech */
  decorative?: boolean;
  /** one colour (currentColor), feathers drawn as gaps in the page colour */
  mono?: boolean;
  /** force six or three feathers; by default six from 40 px */
  feathers?: 3 | 6;
  /** families to show in grey, for the personal bird */
  muted?: Set<CatId>;
};

export function Bird({ size = 32, className, decorative = false, mono = false, feathers, muted }: Props) {
  const id = useId().replace(/:/g, "");
  const a11y = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "plumari" };
  const wing: [CatId, number][] = (feathers ?? (size >= 40 ? 6 : 3)) === 6 ? WING.map((c, i) => [c, WING_SCALE[i]]) : SMALL;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} {...a11y}>
      <clipPath id={`b${id}`}>
        <path d={TILE} />
      </clipPath>
      <path d={TILE} fill={mono ? "currentColor" : "var(--bird)"} />
      <g clipPath={`url(#b${id})`}>
        {wing.map(([c, s]) => (
          <path
            key={c}
            d={TILE}
            transform={featherTransform(s)}
            fill={mono ? "currentColor" : muted?.has(c) ? "var(--line-strong)" : `var(--s-${c})`}
            stroke={mono ? "var(--bg)" : undefined}
            strokeWidth={mono ? 3.2 / s : undefined}
          />
        ))}
      </g>
      <circle {...EYE} fill={mono ? "var(--bg)" : "#fff"} />
    </svg>
  );
}

