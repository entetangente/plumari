"use client";

import { Star } from "lucide-react";
import { useFavorites } from "@/components/providers/favorites";
import { useLang } from "@/components/providers/lang";
import { cn } from "@/lib/utils";

export function FavButton({ id }: { id: string }) {
  const { isFav, toggle } = useFavorites();
  const { t } = useLang();
  const on = isFav(id);
  return (
    <button
      type="button"
      onClick={() => toggle(id)}
      aria-pressed={on}
      aria-label={on ? t.tool.unfav : t.tool.fav}
      title={on ? t.tool.unfav : t.tool.fav}
      className={cn("inline-flex size-10 items-center justify-center rounded-[10px] border border-cat/25 bg-surface text-cat transition-colors hover:border-cat")}
    >
      <Star size={18} fill={on ? "currentColor" : "none"} aria-hidden />
    </button>
  );
}
