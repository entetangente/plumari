import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { usePref } from "@/platform/prefs";
import { LiveBird } from "~/live-bird";
import { linux, native, windows } from "~/native";
import { S } from "~/strings";
import pkg from "../package.json";

type Draft = { where?: number; help: string; today: string };
const EMPTY: Draft = { help: "", today: "" };

/** Asks for the situation, not for a feature: that is what tells us which tool is missing. */
export function Idea() {
  const s = S[useLang().lang].idea;
  const [d, setD] = usePref<Draft>("app-idea", EMPTY);
  const [say, setSay] = useState("");
  const help = d.help.trim();
  const title = `${s.prefix}: ${help.split("\n")[0].slice(0, 80)}`;
  const text = [
    d.where !== undefined && `**${s.where}** ${s.places[d.where]}`,
    `**${s.help}**\n${help}`,
    d.today.trim() && `**${s.today}**\n${d.today.trim()}`,
    `plumari ${pkg.version}, ${linux ? "Linux" : windows ? "Windows" : "Mac"}`,
  ].filter(Boolean).join("\n\n");

  const copy = () => navigator.clipboard.writeText(`${title}\n\n${text}`);
  const open = async () => {
    try {
      const fits = native ? await invoke<boolean>("open_idea", { title, body: text }) : true;
      if (!fits) await navigator.clipboard.writeText(text);
      setSay(fits ? s.opened : s.paste);
    } catch {
      await copy();
      setSay(s.copied);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[720px] px-8 pt-14 pb-16">
      <div className="flex items-center gap-4">
        <LiveBird size={52} />
        <div>
          <h1 className="text-[30px] leading-tight font-bold">{s.title}</h1>
          <p className="mt-1 text-[15px] text-muted">{s.sub}</p>
        </div>
      </div>
      <div className="mt-8 flex flex-col gap-7">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{s.where}</legend>
          <div className="flex flex-wrap gap-2">
            {s.places.map((p, i) => (
              <button key={i} type="button" aria-pressed={d.where === i} onClick={() => setD({ ...d, where: d.where === i ? undefined : i })} className={cn("tile-shape h-10 border px-4 text-[14px] font-medium transition-colors", d.where === i ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface hover:border-line-strong")}>{p}</button>
            ))}
          </div>
        </fieldset>
        <Field label={s.help} htmlFor="idea-help">
          <Textarea id="idea-help" value={d.help} maxLength={3000} placeholder={s.helpEg} onChange={(e) => { setD({ ...d, help: e.target.value }); setSay(""); }} />
        </Field>
        <Field label={s.today} htmlFor="idea-today">
          <Textarea id="idea-today" className="min-h-24" value={d.today} maxLength={2000} placeholder={s.todayEg} onChange={(e) => { setD({ ...d, today: e.target.value }); setSay(""); }} />
        </Field>
        <div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!help} onClick={open}>{s.open}</Button>
            <Button disabled={!help} onClick={async () => { await copy(); setSay(s.copied); }}>{s.copy}</Button>
            {(d.help || d.today || d.where !== undefined) && <Button variant="ghost" onClick={() => { setD(EMPTY); setSay(""); }}>{s.clear}</Button>}
          </div>
          <p role="status" className="mt-3 text-[14px] font-medium text-ok empty:hidden">{say}</p>
          <p className="mt-3 max-w-[60ch] text-[13px] leading-relaxed text-muted">{s.public}</p>
        </div>
      </div>
    </div>
  );
}
