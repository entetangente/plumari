"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { appById, toolHref } from "@/lib/catalog";
import { startFlow } from "./flows";
import { asFlow, FLOW_TEMPLATES, type FlowTemplate } from "./flow-templates";
import { useStartFlow } from "./flows-section";

/** Start page: jobs that run through several apps. Choosing files starts the flow right away. Also in ⌘K. */
const T = {
  en: { title: "From start to finish", lead: "Jobs that need several apps. plumari passes everything on and only stops where you decide something.", empty: "Start without a file", more: (n: number) => `Show all ${n}`, less: "Show fewer" },
  de: { title: "Von Anfang bis Ende", lead: "Aufgaben, für die man mehrere Apps braucht. plumari reicht alles weiter und hält nur an, wo du etwas entscheidest.", empty: "Ohne Datei starten", more: (n: number) => `Alle ${n} zeigen`, less: "Weniger zeigen" },
};

export function FlowGallery() {
  const { lang } = useLang();
  const s = T[lang];
  const router = useRouter();
  const startEmpty = useStartFlow();
  const [all, setAll] = useState(false);
  const choose = (t: FlowTemplate) => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.accept = t.accept ?? "";
    i.onchange = () => {
      const files = Array.from(i.files ?? []);
      if (!files.length) return;
      const tool = startFlow(asFlow(t, lang), files.map((f) => ({ app: "", name: f.name, mime: f.type, text: "", blob: f })));
      if (tool) router.push(toolHref(lang, tool));
    };
    i.click();
  };
  // Three at first, so the way down to the families stays short.
  const list = all ? FLOW_TEMPLATES : FLOW_TEMPLATES.slice(0, 3);
  return (
    <section aria-labelledby="flow-gallery" className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="flow-gallery" className="text-[24px] font-bold sm:text-[26px]">{s.title}</h2>
          <p className="mt-1 max-w-[68ch] text-[15px] text-muted">{s.lead}</p>
        </div>
        {FLOW_TEMPLATES.length > 3 && (
          <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="text-[15px] font-semibold text-primary underline-offset-4 hover:underline">
            {all ? s.less : s.more(FLOW_TEMPLATES.length)}
          </button>
        )}
      </div>
      <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => (
          <li key={t.id} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
            <div className="min-w-0">
              <h3 className="text-[17px] font-semibold">{t.name[lang]}</h3>
              <p className="mt-0.5 text-[14px] leading-relaxed text-muted">{t.result[lang]}</p>
            </div>
            <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">
              {t.steps.map((st, i) => {
                const a = appById(st.app);
                return (
                  <li key={i} data-cat={a?.cat} className="flex items-center gap-1.5">
                    {i > 0 && <span aria-hidden className="text-subtle">›</span>}
                    <span className="inline-flex items-center gap-1 rounded-[6px] bg-cat-tint px-1.5 py-0.5 font-medium text-cat">
                      <Emblem cat={a?.cat ?? "everyday"} size={16} />
                      {a?.name[lang] ?? st.app}
                    </span>
                  </li>
                );
              })}
            </ol>
            <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
              <button type="button" onClick={() => choose(t)} aria-label={`${t.pick[lang]}: ${t.name[lang]}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-sm border border-line-strong bg-surface px-3.5 text-[14px] font-semibold hover:bg-surface-2">
                <FolderOpen size={16} aria-hidden />
                {t.pick[lang]}
              </button>
              <button type="button" onClick={() => startEmpty(asFlow(t, lang))} aria-label={`${s.empty}: ${t.name[lang]}`} className="min-h-8 rounded-sm px-1 text-[13px] text-muted underline-offset-4 hover:text-ink hover:underline">
                {s.empty}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
