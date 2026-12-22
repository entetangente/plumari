"use client";

import { useRouter } from "next/navigation";
import { Play, Trash2, Workflow } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Emblem } from "@/components/brand/emblem";
import { appById, toolById, toolHref } from "@/lib/catalog";
import { useCommands } from "./commands";
import { asFlow, FLOW_TEMPLATES } from "./flow-templates";
import { deleteFlow, startFlow, useFlows, type Flow } from "./flows";

/** Start page: your saved flows, ready to run on new content. Also offered in ⌘K. Hidden until you save one. */
const T = {
  en: { title: "Your flows", lead: "Ways through several apps that you saved. Settings are applied at each step.", start: "Start", del: (n: string) => `Delete flow ${n}`, cmd: (n: string) => `Start flow: ${n}`, group: "Flows" },
  de: { title: "Deine Abläufe", lead: "Wege durch mehrere Apps, die du gespeichert hast. Die Einstellungen werden bei jedem Schritt übernommen.", start: "Starten", del: (n: string) => `Ablauf ${n} löschen`, cmd: (n: string) => `Ablauf starten: ${n}`, group: "Abläufe" },
};

export function useStartFlow() {
  const { lang } = useLang();
  const router = useRouter();
  return (f: Flow) => {
    const tool = startFlow(f);
    if (tool) router.push(toolHref(lang, tool));
  };
}

/** Registers "Start flow: …" in the command palette on every page. */
export function FlowCommands() {
  const { lang } = useLang();
  const flows = useFlows();
  const start = useStartFlow();
  useCommands([...flows, ...FLOW_TEMPLATES.map((t) => asFlow(t, lang))].map((f) => ({ id: `flow-${f.id}`, label: T[lang].cmd(f.name), group: T[lang].group, run: () => start(f) })));
  return null;
}

export function FlowsSection() {
  const { lang } = useLang();
  const s = T[lang];
  const flows = useFlows();
  const start = useStartFlow();
  if (!flows.length) return null;
  return (
    <section aria-labelledby="flows" className="mx-auto mb-14 w-full max-w-[1200px] px-4 sm:px-6 lg:px-10">
      <h2 id="flows" className="text-[24px] font-bold sm:text-[26px]">{s.title}</h2>
      <p className="mt-1 mb-5 text-[15px] text-muted">{s.lead}</p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {flows.map((f) => (
          <li key={f.id} className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
            <div className="flex items-start gap-2">
              <Workflow size={18} aria-hidden className="mt-0.5 shrink-0 text-primary" />
              <p className="min-w-0 flex-1 font-semibold">{f.name}</p>
              <Button size="iconSm" variant="ghost" aria-label={s.del(f.name)} title={s.del(f.name)} onClick={() => deleteFlow(f.id)}><Trash2 size={16} /></Button>
            </div>
            <ol className="flex flex-wrap items-center gap-1.5 text-[13px]">
              {f.steps.map((st, i) => {
                const a = appById(st.app);
                return (
                  <li key={i} data-cat={a?.cat ?? toolById(st.tool)?.cat} className="flex items-center gap-1.5">
                    {i > 0 && <span aria-hidden className="text-subtle">›</span>}
                    <span className="inline-flex items-center gap-1 rounded-[6px] bg-cat-tint px-1.5 py-0.5 font-medium text-cat">
                      <Emblem cat={(a?.cat ?? toolById(st.tool)?.cat ?? "everyday")} size={16} />
                      {a?.name[lang] ?? toolById(st.tool)?.name[lang] ?? st.tool}
                    </span>
                  </li>
                );
              })}
            </ol>
            <Button size="sm" variant="ink" className="mt-auto self-start" onClick={() => start(f)}><Play size={15} aria-hidden />{s.start}</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
