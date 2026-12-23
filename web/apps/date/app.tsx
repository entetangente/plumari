"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Stat, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { DAY, MON_FRI, STATES, addMonths, addWorkdays, dayOfYear, daysIn, holidays, iso, isoWeek, parseIso, readDate, todayIso, workdays, ymd, type State, type Week } from "./lib";
import { S } from "./strings";

/** plumari datum: days and working days between dates (with public holidays per state), date arithmetic, week numbers and holiday lists. */
type Mode = "diff" | "add" | "year";
type Unit = "days" | "workdays" | "weeks" | "months" | "years";
type St = { mode: Mode; a: string; b: string; incl: boolean; region: State; week: Week; n: number; unit: Unit; year: number };
const APP = "date";
const MODES: Mode[] = ["diff", "add", "year"];
const UNITS: Unit[] = ["days", "workdays", "weeks", "months", "years"];
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const initial = (mode: Mode = "diff"): St => {
  const t = todayIso();
  return { mode, a: t, b: `${t.slice(0, 4)}-12-31`, incl: false, region: "none", week: MON_FRI, n: 30, unit: "days", year: +t.slice(0, 4) };
};

export default function DateApp({ mode = "diff" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "diff");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      const date = (v: unknown, fb: string) => (typeof v === "string" && !isNaN(parseIso(v)) ? v : fb);
      const num = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fb);
      return { mode: oneOf(o.mode, MODES, d.mode), a: date(o.a, d.a), b: date(o.b, d.b), incl: o.incl === true, region: oneOf(o.region, STATES, "none"), week: Array.isArray(o.week) && o.week.length === 7 ? o.week.map((v) => v === true) : MON_FRI, n: num(o.n, -100000, 100000, 30), unit: oneOf(o.unit, UNITS, "days"), year: num(o.year, 1583, 4000, d.year) };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>) => docs.store.set((o) => ({ ...o, ...p }));
  const [today] = useState(todayIso);

  const tab = (d: string) => (Number.isNaN(parseIso(d)) ? d : new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }).format(parseIso(d)));
  const fmt = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const short = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const nf = new Intl.NumberFormat(lang === "de" ? "de-DE" : "en-GB");
  const A = parseIso(st.a), B = parseIso(st.b);
  const valid = !isNaN(A) && !isNaN(B);

  // Difference
  const days = valid ? Math.abs(B - A) / DAY + (st.incl ? 1 : 0) : 0;
  const cal = valid ? ymd(A, B + (st.incl ? DAY : 0)) : null;
  const wd = valid ? workdays(A, B, st.region, st.week, st.incl) : null;

  // Add
  const added = isNaN(A) ? NaN : st.unit === "days" ? A + st.n * DAY : st.unit === "weeks" ? A + st.n * 7 * DAY : st.unit === "months" ? addMonths(A, st.n) : st.unit === "years" ? addMonths(A, st.n * 12) : addWorkdays(A, st.n, st.region, st.week);
  const hols = holidays(st.mode === "year" ? st.year : (isNaN(added) ? +today.slice(0, 4) : new Date(added).getUTCFullYear()), st.region);
  const holidayOn = (t: number) => hols.find((h) => h.t === t);

  const describe = (t: number) => {
    const w = isoWeek(t);
    return s.facts(w.week, dayOfYear(t), daysIn(new Date(t).getUTCFullYear()));
  };

  const regionPicker = (
    <label className="flex max-w-full min-w-0 flex-wrap items-center gap-2 text-sm">{s.region}
      <Select value={st.region} onChange={(e) => patch({ region: e.target.value as State })} className="h-9 w-auto max-w-full">
        {STATES.map((r) => <option key={r} value={r}>{s.regions[r]}</option>)}
      </Select>
    </label>
  );
  const weekPicker = (
    <div role="group" aria-label={s.workWeek} className="flex flex-wrap items-center gap-1 text-sm">
      <span className="mr-1">{s.workWeek}</span>
      {[1, 2, 3, 4, 5, 6, 0].map((i) => (
        <button key={i} type="button" aria-pressed={st.week[i]} onClick={() => patch({ week: st.week.map((v, k) => (k === i ? !v : v)) })}
          className={cn("h-8 w-9 rounded-md border text-[13px]", st.week[i] ? "border-primary bg-primary text-on-primary" : "border-control text-muted")}>{s.wd[i]}</button>
      ))}
    </div>
  );

  const yearText = hols.map((h) => `${iso(h.t)}\t${s.hol[h.key as keyof typeof s.hol] ?? h.key}`).join("\n");

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={[]}
      toTray={() => (st.mode === "year" && hols.length ? { name: `feiertage-${st.year}.csv`, mime: "text/csv", text: `${s.csvHead}\n${yearText.replace(/\t/g, ";")}` } : null)}
      next={st.mode === "year" && hols.length ? "table" : null}
      onOpen={(f: FileIn) => {
        // A pasted date: count the days from today to it, or since it when it lies in the past.
        const d = readDate(f.text ?? "");
        if (!d) return;
        const t = todayIso();
        docs.store.newDoc({ ...st, mode: "diff", a: d < t ? d : t, b: d < t ? t : d, year: +d.slice(0, 4) });
      }}
      shareSettings={() => ({ mode: st.mode, region: st.region, week: st.week, incl: st.incl, unit: st.unit })}
      autoTitle={(x) => (x.mode === "year" ? `${S[lang].modes.year} ${x.year}` : x.mode === "add" ? `${tab(x.a)} ${x.n >= 0 ? "+" : "−"} ${Math.abs(x.n)}` : `${tab(x.a)} → ${tab(x.b)}`)}
      exports={st.mode === "year" && hols.length ? [{ id: "ics", label: s.exportIcs, run: () => downloadText(ics(hols.map((h) => ({ t: h.t, name: s.hol[h.key as keyof typeof s.hol] ?? h.key }))), `feiertage-${st.year}-${st.region}.ics`, "text/calendar") }, { id: "csv", label: "CSV (.csv)", run: () => downloadText(`${s.csvHead}\n${yearText.replace(/\t/g, ";")}`, `feiertage-${st.year}.csv`, "text/csv") }] : []}
      commands={MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) }))}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start max-sm:basis-full" />
        <Toolbar>{regionPicker}{st.mode !== "year" && weekPicker}</Toolbar>

        {st.mode === "diff" && (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <Field label={s.from} htmlFor="d-a"><Input id="d-a" type="date" value={st.a} onChange={(e) => e.target.value && patch({ a: e.target.value })} className="h-11" /></Field>
              <Button variant="ghost" size="icon" aria-label={s.swap} onClick={() => patch({ a: st.b, b: st.a })}><ArrowLeftRight size={18} /></Button>
              <Field label={s.to} htmlFor="d-b"><Input id="d-b" type="date" value={st.b} onChange={(e) => e.target.value && patch({ b: e.target.value })} className="h-11" /></Field>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <Button size="sm" variant="ghost" onClick={() => patch({ a: today })}>{s.fromToday}</Button>
              <Button size="sm" variant="ghost" onClick={() => patch({ b: `${st.a.slice(0, 4)}-12-31` })}>{s.toYearEnd}</Button>
              <Checkbox label={s.incl} checked={st.incl} onChange={(e) => patch({ incl: e.target.checked })} />
            </div>
            {valid && cal && wd && (
              <Panel kind="output" title={s.result} actions={<CopyButton size="sm" text={`${days} ${s.days}`} />}>
                <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
                  <Stat big label={s.days} value={nf.format(days)} sub={B < A ? s.backwards : undefined} className="bg-surface" />
                  <Stat big label={s.workdays} value={nf.format(wd.n)} sub={st.region !== "none" ? s.minusHolidays(wd.off) : s.noRegion} className="bg-surface" />
                  <Stat label={s.weeks} value={nf.format(Math.floor(days / 7))} sub={days % 7 ? s.plusDays(days % 7) : undefined} className="bg-surface" />
                  <Stat label={s.calendar} value={s.ymd(cal.years, cal.months, cal.days)} className="bg-surface" />
                </div>
                <p className="border-t border-line px-4 py-3 text-sm text-muted">{fmt.format(A)} {s.until} {fmt.format(B)}</p>
              </Panel>
            )}
          </>
        )}

        {st.mode === "add" && (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <Field label={s.start} htmlFor="d-s"><Input id="d-s" type="date" value={st.a} onChange={(e) => e.target.value && patch({ a: e.target.value })} className="h-11" /></Field>
              <Field label={s.amount} htmlFor="d-n"><Input id="d-n" type="number" value={st.n} onChange={(e) => patch({ n: Math.round(+e.target.value || 0) })} className="h-11 w-28" /></Field>
              <Field label={s.unit} htmlFor="d-u">
                <Select id="d-u" value={st.unit} onChange={(e) => patch({ unit: e.target.value as Unit })} className="h-11 w-auto">{UNITS.map((u) => <option key={u} value={u}>{s.units[u]}</option>)}</Select>
              </Field>
              <div className="flex gap-1">
                {[-1, 1].map((sg) => <Button key={sg} variant="ghost" size="sm" onClick={() => patch({ n: Math.abs(st.n) * sg })} aria-pressed={Math.sign(st.n || 1) === sg}>{sg < 0 ? s.minus : s.plus}</Button>)}
              </div>
            </div>
            {!isNaN(added) && (
              <Panel kind="output" title={s.result} actions={<CopyButton size="sm" text={iso(added)} />}>
                <div className="flex flex-col gap-1 p-5">
                  <p className="text-[26px] leading-tight font-bold">{fmt.format(added)}</p>
                  <p className="text-sm text-muted">{iso(added)}, {describe(added)}</p>
                  {holidayOn(added) && <p className="text-sm text-warn">{s.isHoliday(s.hol[holidayOn(added)!.key as keyof typeof s.hol])}</p>}
                  {st.unit !== "workdays" && !st.week[new Date(added).getUTCDay()] && <p className="text-sm text-warn">{s.notWorkday}</p>}
                </div>
              </Panel>
            )}
          </>
        )}

        {st.mode === "year" && (
          <>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => patch({ year: st.year - 1 })}>{st.year - 1}</Button>
              <Input type="number" aria-label={s.year} value={st.year} onChange={(e) => patch({ year: Math.min(4000, Math.max(1583, Math.round(+e.target.value) || st.year)) })} className="h-10 w-28 text-center text-lg font-semibold" />
              <Button variant="ghost" size="sm" onClick={() => patch({ year: st.year + 1 })}>{st.year + 1}</Button>
            </div>
            <Panel kind="output" title={s.holidaysIn(st.year, s.regions[st.region])} meta={<span>{hols.length}</span>} actions={hols.length ? <CopyButton size="sm" text={yearText} /> : null}>
              {st.region === "none" ? <p className="p-4 text-sm text-muted">{s.pickRegion}</p> : (
                <ul>
                  {hols.map((h) => {
                    const wkd = new Date(h.t).getUTCDay(), weekend = wkd === 0 || wkd === 6;
                    return (
                      <li key={h.t} className="flex items-baseline gap-4 border-b border-line px-4 py-2 last:border-0">
                        <span className={cn("w-32 shrink-0 tabular-nums", weekend && "text-muted")}>{short.format(h.t)}</span>
                        <span className="flex-1">{s.hol[h.key as keyof typeof s.hol] ?? h.key}</span>
                        <span className="text-[13px] text-muted">{s.kw(isoWeek(h.t).week)}{weekend ? `, ${s.weekend}` : ""}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
            {st.region !== "none" && <p className="text-sm text-muted">{s.yearSummary(workdays(Date.UTC(st.year, 0, 1), Date.UTC(st.year, 11, 31), st.region, MON_FRI, true).n)}</p>}
          </>
        )}
        {st.region === "AT" || st.region === "CH" ? <p className="text-[13px] text-muted">{s.federalOnly}</p> : null}
      </div>
    </AppFrame>
  );
}

function ics(list: { t: number; name: string }[]) {
  const d = (t: number) => iso(t).replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const ev = list.map((h) => ["BEGIN:VEVENT", `UID:${d(h.t)}-${h.name.replace(/\W/g, "")}@plumari.io`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(h.t)}`, `DTEND;VALUE=DATE:${d(h.t + DAY)}`, `SUMMARY:${h.name.replace(/[,;]/g, "\\$&")}`, "TRANSP:TRANSPARENT", "END:VEVENT"].join("\r\n"));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//plumari//datum//DE", ...ev, "END:VCALENDAR"].join("\r\n") + "\r\n";
}
