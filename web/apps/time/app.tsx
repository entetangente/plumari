"use client";

import { useEffect, useMemo, useState } from "react";
import { Home, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { city, fmtOffset, fromWall, offset, planner, readStamp, toWall, validZone } from "./lib";
import { FocusPanel } from "./focus-panel";
import { S } from "./strings";

/** plumari zeit: time zones side by side, a meeting planner that finds hours that suit everyone, Unix timestamps and a study timer. */
type Mode = "zones" | "meet" | "stamp" | "focus";
type St = { mode: Mode; zones: string[]; local: string; day: string; work: [number, number]; stamp: string };
const APP = "time";
const MODES: Mode[] = ["zones", "meet", "stamp", "focus"];
const DEFAULTS = ["Europe/Berlin", "Europe/London", "America/New_York", "America/Los_Angeles", "Asia/Tokyo"];
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const initial = (mode: Mode = "zones"): St => {
  const h = here();
  const now = toWall(new Date(), h);
  return { mode, zones: [h, ...DEFAULTS.filter((z) => z !== h)].slice(0, 4), local: `${now.slice(0, 11)}${now.slice(11, 13)}:00`, day: now.slice(0, 10), work: [9, 18], stamp: String(Math.floor(Date.now() / 1000)) };
};

export default function TimeApp({ mode = "zones" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "zones");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      const zones = Array.isArray(o.zones) ? o.zones.filter(validZone).slice(0, 12) : [];
      const w = Array.isArray(o.work) && o.work.length === 2 && o.work.every((n) => typeof n === "number" && n >= 0 && n <= 24) && o.work[0] < o.work[1] ? (o.work as [number, number]) : d.work;
      return { mode: oneOf(o.mode, MODES, d.mode), zones: zones.length ? zones : d.zones, local: typeof o.local === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(o.local) ? o.local : d.local, day: typeof o.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.day) ? o.day : d.day, work: w, stamp: typeof o.stamp === "string" ? o.stamp.slice(0, 64) : d.stamp };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>) => docs.store.set((o) => ({ ...o, ...p }));

  const all = useMemo(() => (typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : DEFAULTS), []);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const loc = lang === "de" ? "de-DE" : "en-GB";
  const time = (d: Date, tz: string, sec = false) => new Intl.DateTimeFormat(loc, { timeZone: tz, hour: "2-digit", minute: "2-digit", ...(sec ? { second: "2-digit" } : {}) }).format(d);
  const date = (d: Date, tz: string) => new Intl.DateTimeFormat(loc, { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(d);
  const home = st.zones[0];
  const instant = fromWall(st.local, home);
  const homeDay = instant ? toWall(instant, home).slice(0, 10) : "";

  const addZone = (z: string) => z && !st.zones.includes(z) && patch({ zones: [...st.zones, z].slice(0, 12) });
  const removeZone = (z: string) => st.zones.length > 1 && patch({ zones: st.zones.filter((x) => x !== z) });
  const makeHome = (z: string) => {
    if (!instant) return patch({ zones: [z, ...st.zones.filter((x) => x !== z)] });
    patch({ zones: [z, ...st.zones.filter((x) => x !== z)], local: toWall(instant, z) });
  };

  const rows = useMemo(() => (st.mode === "meet" ? planner(st.day, st.zones, st.work) : []), [st.mode, st.day, st.zones, st.work]);
  const good = rows.filter((r) => r.ok.every(Boolean));
  const stamp = useMemo(() => readStamp(st.stamp), [st.stamp]);

  const zonePicker = (
    <Select value="" aria-label={s.add} onChange={(e) => addZone(e.target.value)} className="h-9 w-auto max-w-full">
      <option value="">{s.add}</option>
      {all.filter((z) => !st.zones.includes(z)).map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}
    </Select>
  );
  const summary = instant && st.mode !== "focus" ? st.zones.map((z) => `${city(z)}: ${date(instant, z)}, ${time(instant, z)}`).join("\n") : "";

  return (
    <AppFrame
      app={APP}
      docs={docs}
      next={summary ? "text" : null}
      accept={["text/plain"]}
      onOpen={(f: FileIn) => {
        if (f.text && readStamp(f.text)) docs.store.newDoc({ ...st, mode: "stamp", stamp: f.text.trim().slice(0, 64) });
      }}
      shareSettings={() => ({ mode: st.mode, zones: st.zones, work: st.work })}
      toTray={() => (summary ? { name: "zeiten.txt", mime: "text/plain", text: summary } : null)}
      autoTitle={(x) => (x.mode === "stamp" || x.mode === "focus" ? S[lang].modes[x.mode] : x.zones.map(city).slice(0, 3).join(", "))}
      commands={MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) }))}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start max-sm:basis-full" />

        {st.mode === "zones" && (
          <>
            <Toolbar>
              <Field label={s.when(city(home))} htmlFor="t-local" className="min-w-0">
                <Input id="t-local" type="datetime-local" value={st.local} onChange={(e) => e.target.value && patch({ local: e.target.value })} className="h-10" />
              </Field>
              <Button size="sm" variant="ghost" className="self-end" onClick={() => patch({ local: toWall(new Date(), home) })}>{s.now}</Button>
              <div className="max-w-full min-w-0 self-end sm:ml-auto">{zonePicker}</div>
            </Toolbar>
            <Panel kind="output" title={s.times} actions={summary ? <CopyButton size="sm" text={summary} /> : null}>
              <ul>
                {instant && st.zones.map((z, i) => {
                  const day = toWall(instant, z).slice(0, 10), shift = day > homeDay ? s.nextDay : day < homeDay ? s.prevDay : "";
                  return (
                    <li key={z} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-4 py-3 last:border-0">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{city(z)}{i === 0 && <span className="ml-2 text-[12px] font-normal text-muted">{s.home}</span>}</p>
                        <p className="text-[13px] text-muted">{z}, {fmtOffset(offset(z, instant))}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[22px] font-bold tabular-nums">{time(instant, z)}</p>
                        <p className={cn("text-[13px]", shift ? "text-warn" : "text-muted")}>{date(instant, z)}{shift && `, ${shift}`}</p>
                      </div>
                      <div className="flex gap-1">
                        {i > 0 && <Button size="iconSm" variant="ghost" aria-label={s.makeHome(city(z))} title={s.makeHome(city(z))} onClick={() => makeHome(z)}><Home size={15} /></Button>}
                        {st.zones.length > 1 && <Button size="iconSm" variant="ghost" aria-label={s.remove(city(z))} onClick={() => removeZone(z)}><X size={15} /></Button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </>
        )}

        {st.mode === "meet" && (
          <>
            <Toolbar>
              <Field label={s.day} htmlFor="t-day"><Input id="t-day" type="date" value={st.day} onChange={(e) => e.target.value && patch({ day: e.target.value })} className="h-10" /></Field>
              <Field label={s.workHours} htmlFor="t-w0">
                <div className="flex items-center gap-1">
                  <Input id="t-w0" type="number" min={0} max={23} value={st.work[0]} onChange={(e) => { const v = Math.min(23, Math.max(0, Math.round(+e.target.value))); if (v < st.work[1]) patch({ work: [v, st.work[1]] }); }} className="h-10 w-16" />
                  <span>–</span>
                  <Input aria-label={s.workEnd} type="number" min={1} max={24} value={st.work[1]} onChange={(e) => { const v = Math.min(24, Math.max(1, Math.round(+e.target.value))); if (v > st.work[0]) patch({ work: [st.work[0], v] }); }} className="h-10 w-16" />
                </div>
              </Field>
              <div className="max-w-full min-w-0 self-end sm:ml-auto">{zonePicker}</div>
            </Toolbar>
            <p className="text-sm">{good.length ? s.goodHours(good.length, good.map((r) => time(r.at, home)).join(", "), city(home)) : s.noGood}</p>
            <Panel kind="output" title={s.modes.meet} >
              <div tabIndex={0} role="region" aria-label={s.modes.meet} className="overflow-x-auto"><table className="w-full min-w-[520px] border-collapse text-center text-[13px] tabular-nums">
                <thead>
                  <tr className="border-b border-line">
                    {st.zones.map((z, i) => <th key={z} className="px-2 py-2 font-semibold">{city(z)}{i === 0 && <span className="block text-[11px] font-normal text-muted">{s.home}</span>}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const all = r.ok.every(Boolean);
                    return (
                      <tr key={r.at.getTime()} className={cn("border-b border-line last:border-0", all && "bg-ok-soft font-semibold")}>
                        {st.zones.map((z, i) => <td key={z} className={cn("px-2 py-1", !r.ok[i] && !all && (r.hours[i] < 7 || r.hours[i] >= 22 ? "text-subtle" : "text-muted"))}>{time(r.at, z)}</td>)}
                      </tr>
                    );
                  })}
                </tbody>
              </table></div>
            </Panel>
          </>
        )}

        {st.mode === "stamp" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <Panel title={s.stampIn} titleFor="t-stamp" actions={<Button size="sm" variant="ghost" onClick={() => patch({ stamp: String(Math.floor(Date.now() / 1000)) })}>{s.now}</Button>}>
              <div className="flex flex-col gap-2 p-4">
                <Input id="t-stamp" value={st.stamp} onChange={(e) => patch({ stamp: e.target.value })} className="h-11 font-mono" spellCheck={false} />
                <p className="text-[13px] text-muted">{s.stampHint}</p>
                <p className="text-[13px]">{s.nowIs} <code className="font-mono">{Math.floor(now.getTime() / 1000)}</code></p>
              </div>
            </Panel>
            <Panel kind="output" title={s.result}>
              {stamp ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-4 text-sm">
                  {([
                    [s.readAs, s.units[stamp.unit]],
                    ["ISO 8601 (UTC)", stamp.d.toISOString()],
                    [s.local(city(home)), `${date(stamp.d, home)}, ${time(stamp.d, home, true)}`],
                    [s.seconds, String(Math.floor(stamp.d.getTime() / 1000))],
                    [s.millis, String(stamp.d.getTime())],
                    ["RFC 2822", stamp.d.toUTCString()],
                    [s.relative, rel(stamp.d.getTime() - now.getTime(), lang)],
                  ] as const).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted">{k}</dt>
                      <dd className="font-mono break-all">{v}</dd>
                      <dd><CopyButton size="sm" variant="ghost" iconOnly text={v} /></dd>
                    </div>
                  ))}
                </dl>
              ) : <p className="p-4 text-sm text-muted">{s.badStamp}</p>}
            </Panel>
          </div>
        )}
        {st.mode === "focus" ? <FocusPanel lang={lang} /> : <p className="text-[13px] text-muted">{s.dst}</p>}
      </div>
    </AppFrame>
  );
}

function rel(ms: number, lang: "de" | "en") {
  const f = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  const a = Math.abs(ms) / 1000;
  const [n, u] = a < 60 ? [ms / 1000, "second"] : a < 3600 ? [ms / 60000, "minute"] : a < 86400 ? [ms / 3600000, "hour"] : a < 86400 * 60 ? [ms / 86400000, "day"] : a < 86400 * 730 ? [ms / (86400000 * 30.44), "month"] : [ms / (86400000 * 365.25), "year"];
  return f.format(Math.round(n), u as Intl.RelativeTimeFormatUnit);
}
