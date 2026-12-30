import { useDeferredValue, useState } from "react";
import { ChevronRight, FileInput, FolderDown, Keyboard, Lightbulb, Power, Search } from "lucide-react";
import Link from "next/link";
import { useLang } from "@/components/providers/lang";
import { Emblem } from "@/components/brand/emblem";
import { LocalAi } from "@/components/tool/local-ai";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { TOOL_HOW } from "@/content/how";
import { toolHref } from "@/lib/catalog";
import { searchTools } from "@/platform/search";
import { useAi } from "@/platform/ai";
import { usePref } from "@/platform/prefs";
import { LiveBird } from "~/live-bird";
import { DEFAULT_SHORTCUT, SHORTCUT } from "~/look";
import { showKeys } from "~/settings";
import { S } from "~/strings";
import { startWelcome } from "~/welcome";

/** "Hilfe pdf", "wie geht zip?", "how to resize": returns what the person asks about, null for anything else. */
export const helpAsked = (q: string) => /^(?:hilfe|help|wie (?:geht|kann|mache?)|how (?:do|to|can))(?:\s+(?:das|ich|man|es|i|you|mit|zu|with|for))*(?:$|\s+(.*?))\s*\??$/i.exec(q.trim().replace(/\s*\?$/, ""));

let asked = "";
export const askHelp = (q: string) => void (asked = q);

/** Appears only when called. The basics at a glance, then the steps for any tool. */
export function Help() {
  const { lang } = useLang();
  const s = S[lang];
  const [q, setQ] = useState(() => {
    const first = asked;
    asked = "";
    return first;
  });
  const [open, setOpen] = useState<string | null>(null);
  const [keys] = usePref(SHORTCUT, DEFAULT_SHORTCUT);
  const state = useAi();
  const find = useDeferredValue(q.trim());
  const tools = find ? searchTools(find, lang).slice(0, 6) : [];
  const shown = open ?? (tools.length === 1 ? tools[0].id : null);
  const basics = [
    { icon: FileInput, ...s.help.drop },
    { icon: Keyboard, title: s.help.quick.title, text: s.help.quick.text(showKeys(keys, s.space)) },
    { icon: FolderDown, ...s.help.saved },
    { icon: Power, ...s.help.away },
  ];
  return (
    <div className="mx-auto w-full max-w-[720px] px-8 pt-14 pb-16">
      <div className="flex items-center gap-4">
        <LiveBird size={52} />
        <div className="flex-1">
          <h1 className="text-[30px] leading-tight font-bold">{s.help.title}</h1>
          <p className="mt-1 text-[15px] text-muted">{s.help.sub}</p>
        </div>
        <Button size="sm" onClick={startWelcome}>{s.tour}</Button>
      </div>
      <ul className="mt-8 grid grid-cols-2 gap-x-8 gap-y-6">
        {basics.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <Icon size={20} aria-hidden className="mt-0.5 shrink-0 text-primary" />
            <div>
              <h2 className="text-[15px] font-semibold tracking-normal">{title}</h2>
              <p className="mt-1 text-[14px] leading-relaxed text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ul>
      {state.is !== "none" && (
        <section className="mt-8 border-t border-line pt-5">
          <h2 className="text-[15px] font-semibold tracking-normal">{s.help.ai}</h2>
          <LocalAi lang={lang} bytes={state.bytes} className="mt-1" />
        </section>
      )}
      <label htmlFor="help-find" className="mt-10 block text-[17px] font-bold">{s.help.find}</label>
      <div className="relative mt-3">
        <Search size={17} aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
        <Input id="help-find" className="pl-10" value={q} placeholder={s.help.findEg} onChange={(e) => { setQ(e.target.value); setOpen(null); }} />
      </div>
      {find && !tools.length && <p role="status" className="mt-3 text-[14px] text-muted">{s.nothing}</p>}
      <ul className="mt-2">
        {tools.map((t) => (
          <li key={t.id} data-cat={t.cat} className="border-b border-line">
            <button type="button" aria-expanded={shown === t.id} onClick={() => setOpen(shown === t.id ? "" : t.id)} className="flex w-full items-center gap-3 py-3 text-left text-[15px] font-semibold">
              <Emblem cat={t.cat} size={26} />
              <span className="flex-1">{t.name[lang]}</span>
              <ChevronRight size={16} aria-hidden className={`text-subtle transition-transform duration-200 ${shown === t.id ? "rotate-90" : ""}`} />
            </button>
            {shown === t.id && (
              <div className="pb-4 pl-[38px]">
                <ol className="flex list-decimal flex-col gap-1.5 pl-4 text-[14px] leading-relaxed marker:font-semibold marker:text-cat">{(TOOL_HOW[t.id]?.[lang] ?? []).map((x) => <li key={x}>{x}</li>)}</ol>
                <Link href={toolHref(lang, t)} className="mt-3 inline-block text-[14px] font-semibold text-primary underline-offset-4 hover:underline">{s.help.open}</Link>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Link href={`/${lang}/idea`} className="tile-shape mt-10 flex items-center gap-3 border border-line bg-surface p-4 hover:border-line-strong">
        <Lightbulb size={20} aria-hidden className="shrink-0 text-primary" />
        <span className="flex-1 text-[15px]"><b className="font-semibold">{s.help.missing}</b> <span className="text-muted">{s.help.tell}</span></span>
        <ChevronRight size={16} aria-hidden className="text-subtle" />
      </Link>
    </div>
  );
}
