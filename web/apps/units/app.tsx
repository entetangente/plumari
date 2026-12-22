"use client";

import { useDeferredValue, useMemo } from "react";
import { ArrowLeftRight } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { parseNum } from "@/lib/number";
import { AppFrame, isText, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { QS, convert, scaleRecipe } from "./lib";
import { parseQuantity } from "./parse";
import { S } from "./strings";

/** plumari einheiten: every unit of a quantity at once, fuel use and screen units included, and a recipe scaler that turns cups into grams. */
type Mode = "convert" | "recipe";
type St = { mode: Mode; q: string; from: string; to: string; value: string; recipe: string; servFrom: number; servTo: number; metric: boolean };
const APP = "units";
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const SAMPLE = { de: "2 cups flour\n1 cup sugar\n½ cup butter, weich\n2 Eier\n1 TL Backpulver\n1 Prise Salz\n200 ml Milch", en: "2 cups flour\n1 cup sugar\n½ cup butter, softened\n2 eggs\n1 tsp baking powder\n1 pinch salt\n200 ml milk" };
const initial = (mode: Mode = "convert", lang: "de" | "en" = "de"): St => ({ mode, q: "length", from: "m", to: "ft", value: "1", recipe: SAMPLE[lang], servFrom: 4, servTo: 6, metric: true });

export default function UnitsApp({ mode = "convert" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, ["convert", "recipe"] as const, "convert");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry, lang),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry, lang);
      const q = QS.find((k) => k.id === o.q) ?? QS[0];
      const ids = q.units.map((k) => k.id);
      const serv = (v: unknown, fb: number) => (typeof v === "number" && v > 0 && v <= 1000 ? v : fb);
      return { mode: oneOf(o.mode, ["convert", "recipe"] as const, d.mode), q: q.id, from: oneOf(o.from, ids, ids[2] ?? ids[0]), to: oneOf(o.to, ids, ids[0]), value: typeof o.value === "string" ? o.value.slice(0, 40) : "1", recipe: typeof o.recipe === "string" ? o.recipe : d.recipe, servFrom: serv(o.servFrom, 4), servTo: serv(o.servTo, 6), metric: o.metric !== false };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);

  const q = QS.find((k) => k.id === st.q) ?? QS[0];
  const v = parseNum(st.value, lang);
  const nf = (n: number) => (Number.isFinite(n) ? n.toLocaleString(lang === "de" ? "de-DE" : "en-GB", { maximumSignificantDigits: 8 }) : "–");
  const res = Number.isFinite(v) ? convert(q, v, st.from, st.to) : NaN;
  const pickQ = (id: string) => {
    const nq = QS.find((k) => k.id === id)!;
    patch({ q: id, from: nq.units[Math.min(2, nq.units.length - 1)].id, to: nq.units[0].id });
  };
  const name = (id: string) => q.units.find((k) => k.id === id)?.name[lang] ?? id;

  const recipe = useDeferredValue(st.recipe);
  const scaled = useMemo(() => (st.mode === "recipe" ? scaleRecipe(recipe, { from: st.servFrom, to: st.servTo, metric: st.metric, lang }) : []), [st.mode, recipe, st.servFrom, st.servTo, st.metric, lang]);
  const scaledText = scaled.map((l) => l.text).join("\n");
  const resultText = `${st.value} ${name(st.from)} = ${nf(res)} ${name(st.to)}`;

  const onOpen = (f: FileIn) => {
    if (!isText(f.mime, f.name)) return;
    // "5 km" opens the converter with that value, anything longer is read as a recipe.
    const q = parseQuantity(f.text);
    if (q) docs.store.newDoc({ ...st, mode: "convert", ...q });
    else docs.store.newDoc({ ...st, mode: "recipe", recipe: f.text }, f.name);
  };

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", ".md"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, q: st.q, from: st.from, to: st.to, servFrom: st.servFrom, servTo: st.servTo, metric: st.metric })}
      toTray={() => (st.mode === "recipe" ? { name: "rezept.txt", mime: "text/plain", text: scaledText } : Number.isFinite(res) ? { name: "umrechnung.txt", mime: "text/plain", text: resultText } : null)}
      next={st.mode === "recipe" ? "text" : null}
      autoTitle={(x) => (x.mode === "recipe" ? `${S[lang].modes.recipe} ${x.servFrom} → ${x.servTo}` : (QS.find((k) => k.id === x.q)?.name[lang] ?? ""))}
      exports={st.mode === "recipe" ? [{ id: "txt", label: s.exportRecipe, run: () => downloadText(scaledText, "rezept.txt") }] : []}
      commands={[
        { id: "mode-convert", label: `${s.mode}: ${s.modes.convert}`, run: () => patch({ mode: "convert" }) },
        { id: "mode-recipe", label: `${s.mode}: ${s.modes.recipe}`, run: () => patch({ mode: "recipe" }) },
        ...QS.map((k) => ({ id: `q-${k.id}`, label: `${s.qty}: ${k.name[lang]}`, run: () => (patch({ mode: "convert" }), pickQ(k.id)) })),
        { id: "swap", label: s.swap, keys: "mod+shift+x", run: () => patch({ from: st.to, to: st.from }) },
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={[{ value: "convert", label: s.modes.convert }, { value: "recipe", label: s.modes.recipe }]} className="self-start" />

        {st.mode === "convert" ? (
          <>
            <div role="group" aria-label={s.qty} className="flex flex-wrap gap-1.5">
              {QS.map((k) => (
                <button key={k.id} type="button" aria-pressed={k.id === st.q} onClick={() => pickQ(k.id)}
                  className={cn("h-9 rounded-md border px-3 text-sm", k.id === st.q ? "border-2 border-cat bg-cat-tint font-semibold" : "border-line bg-surface hover:border-control")}>{k.name[lang]}</button>
              ))}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto_minmax(0,1.3fr)]">
              <Field label={s.value} htmlFor="u-v"><Input id="u-v" inputMode="decimal" value={st.value} onChange={(e) => patch({ value: e.target.value }, "value")} className="h-11 text-lg" /></Field>
              <Field label={s.from} htmlFor="u-f"><Select id="u-f" value={st.from} onChange={(e) => patch({ from: e.target.value })} className="h-11">{q.units.map((k) => <option key={k.id} value={k.id}>{k.name[lang]}</option>)}</Select></Field>
              <Button variant="ghost" size="icon" aria-label={s.swap} onClick={() => patch({ from: st.to, to: st.from })}><ArrowLeftRight size={18} /></Button>
              <Field label={s.to} htmlFor="u-t"><Select id="u-t" value={st.to} onChange={(e) => patch({ to: e.target.value })} className="h-11">{q.units.map((k) => <option key={k.id} value={k.id}>{k.name[lang]}</option>)}</Select></Field>
            </div>
            <Panel kind="output" title={s.result} actions={Number.isFinite(res) ? <CopyButton size="sm" text={nf(res)} /> : null}>
              <p className="px-5 pt-4 pb-1 text-[28px] leading-tight font-bold tabular-nums">{nf(res)} <span className="text-lg font-semibold text-muted">{name(st.to)}</span></p>
              <p className="px-5 pb-4 text-sm text-muted">{Number.isFinite(v) ? s.equals(st.value, name(st.from)) : s.badNumber}</p>
              <table className="w-full border-t border-line text-sm">
                <caption className="sr-only">{s.all}</caption>
                <tbody>
                  {q.units.filter((k) => k.id !== st.from).map((k) => {
                    const x = Number.isFinite(v) ? convert(q, v, st.from, k.id) : NaN;
                    return (
                      <tr key={k.id} className={cn("border-b border-line last:border-0", k.id === st.to && "bg-cat-tint")}>
                        <td className="px-5 py-1.5 text-right font-mono tabular-nums">{nf(x)}</td>
                        <td className="w-1/2 px-2 py-1.5"><button type="button" className="text-left hover:underline" onClick={() => patch({ to: k.id })}>{k.name[lang]}</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Panel>
            {q.id === "fuel" && <p className="text-[13px] text-muted">{s.fuelNote}</p>}
            {q.id === "type" && <p className="text-[13px] text-muted">{s.typeNote}</p>}
          </>
        ) : (
          <>
            <Toolbar>
              <label className="flex items-center gap-2 text-sm">{s.servings}
                <Input type="number" min={1} value={st.servFrom} onChange={(e) => +e.target.value > 0 && patch({ servFrom: +e.target.value })} className="h-9 w-20" aria-label={s.servFrom} />
                <span aria-hidden>→</span>
                <Input type="number" min={1} value={st.servTo} onChange={(e) => +e.target.value > 0 && patch({ servTo: +e.target.value })} className="h-9 w-20" aria-label={s.servTo} />
              </label>
              {[0.5, 2, 3].map((k) => <Button key={k} size="sm" variant="ghost" onClick={() => patch({ servTo: Math.max(1, Math.round(st.servFrom * k * 100) / 100) })}>{k === 0.5 ? s.half : `${k}×`}</Button>)}
              <Checkbox label={s.metric} checked={st.metric} onChange={(e) => patch({ metric: e.target.checked })} />
            </Toolbar>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <Panel title={s.ingredients} titleFor="u-r">
                <textarea id="u-r" value={st.recipe} onChange={(e) => patch({ recipe: e.target.value }, "recipe")} spellCheck={false}
                  className="block h-[300px] w-full resize-y bg-surface p-4 leading-relaxed outline-none" />
              </Panel>
              <Panel kind="output" title={s.forServings(st.servTo)} actions={<CopyButton size="sm" text={scaledText} />}>
                <ul className="flex flex-col p-4 leading-relaxed">
                  {scaled.map((l, i) => (
                    <li key={i} className={cn("min-h-[1.6em] whitespace-pre-wrap", l.changed ? "font-semibold" : "text-muted")}>
                      {l.text}{l.note && <span className="ml-2 text-[12px] font-normal text-muted">{s.as(l.note)}</span>}
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
            <p className="text-[13px] text-muted">{s.recipeNote}</p>
          </>
        )}
      </div>
    </AppFrame>
  );
}
