"use client";

import { pageHref } from "@/lib/slugs";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { useFavorites } from "@/components/providers/favorites";
import { Emblem } from "@/components/brand/emblem";
import { catById, toolById, toolHref, type Tool } from "@/lib/catalog";
import { usePrefGroup } from "../prefs";
import { sectionOrder, useHome, type Collection, type SectionId } from "./model";

const T = {
  en: { pinned: "Pinned", customize: "Customise this page", edit: "Edit" },
  de: { pinned: "Angeheftet", customize: "Startseite anpassen", edit: "Bearbeiten" },
};
const W = "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-10";

/** Puts the sections of the start page into a person's own order. The boot script does the same before the first paint. */
export function HomeSections({ sections }: { sections: Record<SectionId, React.ReactNode> }) {
  const { lang } = useLang();
  const [home] = useHome();
  return (
    <div className="flex flex-col gap-14 lg:gap-16">
      {sectionOrder(home).map((id, i) =>
        home.hidden?.includes(id) ? null : (
          <div key={id} data-home={id} className="empty:hidden" style={{ order: `var(--home-${id}, ${i})` }}>
            {sections[id]}
          </div>
        ),
      )}
      <div className={`${W} order-last -mt-4 flex justify-center`}>
        <Link href={`${pageHref(lang, "profile")}#home`} className="inline-flex h-11 items-center gap-2 rounded-sm px-4 text-[15px] font-medium text-muted hover:bg-surface-2 hover:text-ink">
          <SlidersHorizontal size={17} aria-hidden />
          {T[lang].customize}
        </Link>
      </div>
    </div>
  );
}

/** Small tile: only emblem and name, because people know the tools they pinned. */
function Tile({ tool }: { tool: Tool }) {
  const { lang } = useLang();
  return (
    <Link href={toolHref(lang, tool)} data-cat={tool.cat} className="tool-card sheen-hover flex min-h-14 items-center gap-3 rounded-md border border-line bg-surface px-3.5 py-2.5 hover:border-cat">
      <Emblem cat={tool.cat} size={30} className="emblem" />
      <span className="min-w-0 leading-snug font-semibold">{tool.name[lang]}</span>
    </Link>
  );
}
const GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-4";
const known = (ids: string[]) => ids.map(toolById).filter((t): t is Tool => !!t);

export function PinnedSection() {
  const { lang } = useLang();
  const { favs } = useFavorites();
  const tools = known(favs);
  if (!tools.length) return null;
  return (
    <section aria-labelledby="pinned" className={W}>
      <h2 id="pinned" className="mb-5 text-[24px] font-bold sm:text-[26px]">{T[lang].pinned}</h2>
      <div className={GRID}>{tools.map((t) => <Tile key={t.id} tool={t} />)}</div>
    </section>
  );
}

export function useCollections() {
  return [...usePrefGroup<Collection>("collection:")].sort((a, b) => a.value.pos - b.value.pos || (a.id < b.id ? -1 : 1));
}

export function CollectionsSection() {
  const { lang } = useLang();
  const list = useCollections().filter((c) => known(c.value.tools).length);
  if (!list.length) return null;
  return (
    <div className={`${W} flex flex-col gap-10`}>
      {list.map(({ id, value: c }) => (
        <section key={id} aria-labelledby={`col-${id}`} data-cat={catById(c.cat)?.id}>
          <div className="mb-4 flex items-center gap-3">
            <span aria-hidden className="h-6 w-1 rounded-full bg-cat-solid" />
            <h2 id={`col-${id}`} className="text-[22px] font-bold">{c.name}</h2>
            <Link href={`${pageHref(lang, "profile")}#collections`} className="ml-auto text-sm font-medium text-muted hover:text-ink">{T[lang].edit}<span className="sr-only">: {c.name}</span></Link>
          </div>
          <div className={GRID}>{known(c.tools).map((t) => <Tile key={t.id} tool={t} />)}</div>
        </section>
      ))}
    </div>
  );
}
