import type { CatId } from "@/lib/catalog";

/** Tile with pointed top-right corner, echoing the vane of the feather. */
const TILE = "M2 17 C2 8.7 8.7 2 17 2 H46 V31 C46 39.3 39.3 46 31 46 H17 C8.7 46 2 39.3 2 31 Z";

const GLYPHS: Record<CatId, React.ReactNode> = {
  dev: (
    <>
      <path d="M20 12.5 C16 12.5 15.5 14.5 15.5 18.5 V20.5 C15.5 22.6 14 24 11.5 24 C14 24 15.5 25.4 15.5 27.5 V29.5 C15.5 33.5 16 35.5 20 35.5" />
      <path d="M29 17 V31" />
    </>
  ),
  calc: (
    <>
      <circle cx="16.5" cy="17" r="4" />
      <circle cx="31.5" cy="31" r="4" />
      <path d="M34.5 12.5 L13.5 35.5" />
      <path d="M30.5 17 L35.5 17.5 M27.5 20.5 L32 21.5" opacity=".75" />
    </>
  ),
  files: (
    <>
      <path d="M15 11.5 H27 L34 18.5 V36.5 H15 Z" />
      <path d="M27 11.5 V18.5 H34" />
      <path d="M20 25.5 H29 M20 30.5 H26" />
    </>
  ),
  text: (
    <>
      <path d="M14 36 V12" />
      <path d="M14 17 L34 12.5" />
      <path d="M14 25 L30 21.5" />
      <path d="M14 33 L25 30.5" />
    </>
  ),
  science: (
    <>
      <path d="M20 11.5 H28" />
      <path d="M21.5 11.5 V20 L13.5 33.5 C12.6 35.1 13.6 36.5 15.2 36.5 H32.8 C34.4 36.5 35.4 35.1 34.5 33.5 L26.5 20 V11.5" />
      <path d="M18 28.5 H30" />
    </>
  ),
  design: (
    <>
      <path d="M24 10 L34 24 L28.5 37 H19.5 L14 24 Z" />
      <path d="M24 24 V33" />
      <circle cx="24" cy="22" r="2.2" />
    </>
  ),
  everyday: (
    <>
      <circle cx="24" cy="24" r="12" />
      <path d="M24 24 V15.5" />
      <path d="M24 24 L30.5 28" />
    </>
  ),
};

type Style = "solid" | "soft" | "line";

/** Category emblem. Colours come from the category scope, so wrap it in data-cat or pass cat. */
export function Emblem({ cat, size = 40, variant = "solid", className }: { cat: CatId; size?: number; variant?: Style; className?: string }) {
  const fill = variant === "solid" ? "var(--cat-solid)" : variant === "soft" ? "var(--cat-tint)" : "none";
  const stroke = variant === "solid" ? "#fff" : "var(--cat)";
  const sw = size >= 28 ? 3.2 : 3.8;
  return (
    <svg data-cat={cat} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className} style={{ flexShrink: 0 }}>
      {variant !== "line" && <path d={TILE} fill={fill} />}
      <g fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
        {GLYPHS[cat]}
      </g>
    </svg>
  );
}
