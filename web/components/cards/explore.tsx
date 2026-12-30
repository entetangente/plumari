"use client";

import { startTransition, useDeferredValue, useEffect, useMemo, useState, ViewTransition } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Search, Star, Check, X } from "lucide-react";
import { CATEGORIES, LISTED, TOOLS, type CatId } from "@/lib/catalog";
import { searchNear, searchTools } from "@/platform/search";
import { useLang } from "@/components/providers/lang";
import { useFavorites } from "@/components/providers/favorites";
import { ToolCard } from "./tool-card";
import { Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";

type Sort = "popular" | "az" | "new";

/** Directory: search + multi-select categories + favorites + sort. State is mirrored in the URL. */
export function Explore() {
  const { lang, t } = useLang();
  const pathname = usePathname();
  const sp = useSearchParams();
  const { favs } = useFavorites();

  const [q, setQ] = useState(sp.get("q") ?? "");
  const [cats, setCats] = useState<CatId[]>(((sp.get("cat") ?? "").split(",").filter(Boolean) as CatId[]).filter((c) => CATEGORIES.some((x) => x.id === c)));
  const [favOnly, setFavOnly] = useState(sp.get("fav") === "1");
  const [sort, setSort] = useState<Sort>((sp.get("sort") as Sort) || "popular");

  useEffect(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (cats.length) p.set("cat", cats.join(","));
    if (favOnly) p.set("fav", "1");
    if (sort !== "popular") p.set("sort", sort);
    const s = p.toString();
    // Only the address changes, nothing has to be loaded again: Next.js keeps useSearchParams in step.
    if (s !== window.location.search.slice(1)) window.history.replaceState(null, "", s ? `${pathname}?${s}` : pathname);
  }, [q, cats, favOnly, sort, pathname]);

  const dq = useDeferredValue(q);
  const { list, near } = useMemo(() => {
    // Searching finds everything, the plain list leaves out what is only offered when needed.
    let pool = dq.trim() ? TOOLS : LISTED;
    if (cats.length) pool = pool.filter((x) => cats.includes(x.cat));
    if (favOnly) pool = pool.filter((x) => favs.includes(x.id));
    const res = searchTools(dq, lang, pool);
    if (dq.trim()) return res.length ? { list: res, near: false } : { list: searchNear(dq, lang, pool), near: true };
    const sorted = [...res].sort((a, b) =>
      sort === "az" ? a.name[lang].localeCompare(b.name[lang], lang) : sort === "new" ? (b.updated ?? b.added).localeCompare(a.updated ?? a.added) : b.pop - a.pop,
    );
    return { list: sorted, near: false };
  }, [dq, cats, favOnly, sort, favs, lang]);

  const toggle = (c: CatId) => startTransition(() => setCats((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c])));
  const filtered = q.trim() || cats.length || favOnly;
  const catNames = cats.map((c) => CATEGORIES.find((x) => x.id === c)!.name);

  return (
    <>
      <div className="mb-5 flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
        <div className="flex flex-wrap gap-2.5">
          <div className="flex h-12 min-w-0 flex-[1_1_320px] items-center gap-2.5 rounded-md border-2 border-ink px-3.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
            <Search size={20} aria-hidden />
            <label htmlFor="ex-q" className="sr-only">{t.search.label}</label>
            <input id="ex-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search.placeholder} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:hidden" />
            {q && (
              <button onClick={() => setQ("")} aria-label={t.ui.clear} className="inline-flex size-8 items-center justify-center rounded-sm text-muted hover:bg-surface-2">
                <X size={16} />
              </button>
            )}
          </div>
          <button
            type="button"
            aria-pressed={favOnly}
            onClick={() => startTransition(() => setFavOnly((v) => !v))}
            className={cn("inline-flex h-12 items-center gap-2 rounded-md border px-3.5 text-[15px] font-medium", favOnly ? "border-2 border-primary bg-primary-soft font-semibold" : "border-line hover:border-line-strong")}
          >
            <Star size={18} fill={favOnly ? "currentColor" : "none"} className={favOnly ? "text-primary" : ""} aria-hidden />
            {t.explore.favorites}
            {favs.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary">{favs.length}</span>}
          </button>
          <label className="flex h-12 items-center gap-2 text-sm text-muted">
            <span className="sr-only sm:not-sr-only">{t.explore.sort}</span>
            <Select value={sort} onChange={(e) => { const v = e.target.value as Sort; startTransition(() => setSort(v)); }} disabled={!!q.trim()} className="h-12 w-auto font-semibold">
              <option value="popular">{t.explore.sortPopular}</option>
              <option value="az">{t.explore.sortAZ}</option>
              <option value="new">{t.explore.sortNew}</option>
            </Select>
          </label>
        </div>
        <div role="group" aria-label={t.explore.categoriesGroup} className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((c) => {
            const on = cats.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                data-cat={c.id}
                aria-pressed={on}
                onClick={() => toggle(c.id)}
                className={cn("inline-flex h-11 items-center gap-2 rounded-md px-3.5 text-[15px] transition-colors", on ? "border-2 border-cat bg-cat-tint font-semibold" : "border border-line font-medium hover:border-cat")}
              >
                <span aria-hidden className="size-2.5 rounded-full bg-cat-solid" />
                {c.name}
                {on && <Check size={16} className="text-cat" aria-hidden />}
              </button>
            );
          })}
          {filtered && (
            <button type="button" onClick={() => { setQ(""); startTransition(() => { setCats([]); setFavOnly(false); }); }} className="h-11 px-2 text-[15px] font-semibold text-primary underline-offset-4 hover:underline">
              {t.explore.clear}
            </button>
          )}
        </div>
      </div>

      <p className="mb-4 text-sm text-muted" aria-live="polite">
        {near && list.length ? t.search.near : t.explore.count(list.length)}
        {catNames.length > 0 && ` · ${catNames.join(", ")}`}
      </p>

      <h2 className="sr-only">{t.nav.explore}</h2>
      {list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((tool) => (
            <ViewTransition key={tool.id} name={`card-${tool.id}`}>
              <ToolCard tool={tool} />
            </ViewTransition>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-line-strong p-8">
          <p className="font-semibold">{favOnly && !favs.length ? t.explore.emptyFav : t.explore.empty}</p>
          {q && <p className="text-sm text-muted">{t.search.noneHint}</p>}
        </div>
      )}
    </>
  );
}
