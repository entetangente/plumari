"use client";

import Link from "next/link";
import { ViewTransition } from "react";
import { Star } from "lucide-react";
import { catById, toolHref, type Tool } from "@/lib/catalog";
import { useLang } from "@/components/providers/lang";
import { useFavorites } from "@/components/providers/favorites";
import { Emblem } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";

/** Tool card: white, bordered, 3 px category band on top. Whole card is the link; the star is a separate button. */
export function ToolCard({ tool, star = true, showCat = true }: { tool: Tool; star?: boolean; showCat?: boolean }) {
  const { lang, t } = useLang();
  const { isFav, toggle } = useFavorites();
  const fav = isFav(tool.id);
  return (
    <div data-cat={tool.cat} className="tool-card sheen-hover group relative flex h-full flex-col gap-2.5 rounded-md border border-line bg-surface p-[18px] pt-5 hover:border-line-strong hover:shadow-md">
      <div className="flex items-center gap-2.5">
        <ViewTransition name={`emblem-${tool.id}`}>
          <Emblem cat={tool.cat} size={32} className="emblem" />
        </ViewTransition>
        {showCat && <span className="text-[13px] font-semibold text-cat">{catById(tool.cat).name}</span>}
      </div>
      <h3 className="text-base font-semibold leading-snug tracking-[-0.01em]">
        <Link href={toolHref(lang, tool)} className="outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:outline-2 focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-[var(--focus)]">
          <ViewTransition name={`title-${tool.id}`}>
            <span className="inline-block">{tool.name[lang]}</span>
          </ViewTransition>
        </Link>
      </h3>
      <p className="text-sm leading-normal text-muted">{tool.desc[lang]}</p>
      {star && (
        <button
          type="button"
          onClick={() => toggle(tool.id)}
          aria-pressed={fav}
          aria-label={`${fav ? t.tool.unfav : t.tool.fav}: ${tool.name[lang]}`}
          className={cn("absolute right-2.5 top-2.5 z-10 inline-flex size-10 items-center justify-center rounded-sm transition-colors hover:bg-cat-tint", fav ? "text-cat" : "text-subtle hover:text-cat")}
        >
          <Star size={18} fill={fav ? "currentColor" : "none"} aria-hidden />
        </button>
      )}
    </div>
  );
}
