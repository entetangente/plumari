"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { appForTool, toolHref } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { AREAS, taskTool, type Area, type Task } from "./areas";
import { startFlow } from "./flows";
import { templateFlow } from "./flow-templates";
import { openWith } from "./handoff";

const T = {
  en: { ask: "What can I help you with?", idea: "What else do you need?" },
  de: { ask: "Wobei kann ich dir helfen?", idea: "Was brauchst du noch?" },
};
export const areaHref = (lang: Locale, a: Area) => `/${lang}/${lang === "de" ? "bereich" : "area"}/${a.slug[lang]}`;

/** The task just chosen, so that the page can greet with it instead of the tool's own name. Read once. */
let chosen: Task | null = null;
export function takeTask(tool: string) {
  const x = chosen?.tool === tool ? chosen : null;
  chosen = null;
  return x;
}

/** Prepares the tool for this task and says where to go. */
export function startTask(x: Task, lang: Locale): string {
  const tool = taskTool(x);
  chosen = x;
  const flow = x.flow ? templateFlow(x.flow) : null;
  if (flow) startFlow(flow);
  else if (x.set) openWith(appForTool(tool.id)!.app.id, x.set);
  return toolHref(lang, tool);
}

/** One row for the start page. No more than this: the areas are a way in, not another block. */
export function AreaRow({ children }: { children?: React.ReactNode }) {
  const { lang } = useLang();
  return (
    <nav aria-labelledby="area-row" className="flex flex-wrap items-center gap-x-2 gap-y-2">
      <span id="area-row" className="mr-2 text-[15px] text-muted">{T[lang].ask}</span>
      {AREAS.map((a) => (
        <Link key={a.id} href={areaHref(lang, a)} className="inline-flex h-10 items-center rounded-[12px_0_12px_12px] border border-line bg-surface px-4 text-[15px] font-semibold transition-colors hover:border-primary hover:text-primary">
          {a.name[lang]}
        </Link>
      ))}
      {children}
    </nav>
  );
}

/** Everything plumari can do for one area, in the order in which it comes up there. */
export function AreaPage({ area, ideaHref }: { area: Area; ideaHref?: string }) {
  const { lang } = useLang();
  const router = useRouter();
  return (
    <div className="mx-auto w-full max-w-[940px] px-8 pt-14 pb-16">
      <h1 className="text-[34px] leading-tight font-bold">{area.title[lang]}</h1>
      <div className="mt-9 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {area.moments.map((m) => (
          <section key={m.name.en} aria-labelledby={`${area.id}-${m.tasks[0].id}`}>
            <h2 id={`${area.id}-${m.tasks[0].id}`} className="mb-2 text-[18px] font-bold">{m.name[lang]}</h2>
            <ul>
              {m.tasks.map((x) => {
                const tool = taskTool(x);
                return (
                  <li key={x.id} data-cat={tool.cat} className="border-t border-line">
                    <button type="button" onClick={() => router.push(startTask(x, lang))} className="group flex w-full items-center gap-3 py-3 text-left">
                      <Emblem cat={tool.cat} size={32} />
                      <span className="text-[15.5px] leading-snug font-medium underline-offset-4 group-hover:underline">{x.text[lang]}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-12 text-[14.5px] text-muted">
        {area.missing[lang]}
        {ideaHref && <> <Link href={ideaHref} className="font-semibold text-primary underline-offset-4 hover:underline">{T[lang].idea}</Link></>}
      </p>
    </div>
  );
}
