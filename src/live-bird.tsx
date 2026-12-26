import { useEffect, useId, useRef, useState } from "react";
import type { CatId } from "@/lib/catalog";
import { EYE, TILE, WING, WING_SCALE, featherTransform } from "@/components/brand/bird-shape";
import { BIRD } from "~/native";

/**
 * The bird as a companion: its eye follows the pointer, it blinks, lights the feather of whatever
 * was recognised, opens its beak side for a dragged file and flutters when something worked.
 */
export function LiveBird({ size, lit: seen, eager = false, className }: { size: number; lit?: CatId | null; eager?: boolean; className?: string }) {
  // The wing has six feathers; papers belong to the one for text.
  const lit = seen === "science" ? "text" : seen;
  const id = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const eye = useRef<SVGGElement>(null);
  const [flutter, setFlutter] = useState(0);
  const [hop, setHop] = useState(0);
  const last = useRef<CatId | null>(null);

  useEffect(() => {
    if (lit && lit !== last.current) setHop((n) => n + 1);
    last.current = lit ?? null;
  }, [lit]);

  useEffect(() => {
    const on = () => setFlutter((n) => n + 1);
    window.addEventListener(BIRD, on);
    return () => window.removeEventListener(BIRD, on);
  }, []);

  useEffect(() => {
    const calm = () => document.documentElement.dataset.motion === "less" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    const look = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box || !eye.current || calm()) return;
        const dx = e.clientX - (box.left + box.width * 0.727);
        const dy = e.clientY - (box.top + box.height * 0.16);
        const far = Math.hypot(dx, dy) || 1;
        const reach = Math.min(3.6, far / 40);
        eye.current.style.transform = `translate(${(dx / far) * reach}px, ${(dy / far) * reach}px)`;
      });
    };
    window.addEventListener("mousemove", look);
    window.addEventListener("dragover", look);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("mousemove", look);
      window.removeEventListener("dragover", look);
    };
  }, []);

  const wing = size >= 40 ? WING.map((c, i) => [c, WING_SCALE[i]] as const) : ([["design", 0.71], ["calc", 0.53], ["files", 0.35]] as const);
  return (
    <span key={`hop${hop}`} className={`live-bird inline-block ${hop ? "is-hop" : ""} ${eager ? "is-eager" : ""} ${className ?? ""}`} aria-hidden>
      <svg ref={ref} key={`fl${flutter}`} width={size} height={size} viewBox="0 0 100 100" className={`block overflow-visible ${flutter ? "is-flutter" : ""}`}>
        <clipPath id={`lb${id}`}><path d={TILE} /></clipPath>
        <path d={TILE} fill="var(--bird)" />
        <g clipPath={`url(#lb${id})`}>
          {wing.map(([c, s], i) => (
            <g key={c} className="live-feather" style={{ ["--i" as string]: i }}>
              <path d={TILE} transform={featherTransform(lit === c ? s + 0.05 : s)} fill={lit && lit !== c ? "color-mix(in oklab, var(--bird) 86%, black)" : `var(--s-${c})`} className="transition-[fill] duration-300" />
            </g>
          ))}
        </g>
        <g ref={eye} className="live-eye"><circle {...EYE} r={eager ? 7.4 : EYE.r} fill="#fff" className="live-blink" /></g>
      </svg>
    </span>
  );
}
