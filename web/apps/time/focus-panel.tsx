"use client";

import { useEffect, useState } from "react";
import { Bell, Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { Stat } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { clock, focus, leftOf, useFocus, type Lengths, type Phase } from "./focus";

const T = {
  en: {
    phase: { work: "Study", short: "Short break", long: "Long break" }, start: "Start", go: "Continue", pause: "Pause", skip: "Skip", reset: "Start over",
    round: (a: number, b: number) => `Round ${a} of ${b}`, today: "Today", rounds: (n: number) => (n === 1 ? "1 round" : `${n} rounds`), time: (h: number, m: number) => (h ? `${h} h ${m} min` : `${m} min`),
    lengths: { work: "Study (min)", short: "Break (min)", long: "Long break (min)", rounds: "Rounds until then" }, settings: "Lengths",
    sound: "Play a sound", notify: "Also notify me when plumari is in the background", hint: "The break starts by itself. The next round waits until you are back.", keep: "plumari rings even when you close the window. Just do not quit it.",
    ended: { work: "Round done. Time for a break.", short: "The break is over. Ready for the next round?", long: "The long break is over. Ready for the next round?" },
  },
  de: {
    phase: { work: "Lernen", short: "Kurze Pause", long: "Lange Pause" }, start: "Starten", go: "Weiter", pause: "Anhalten", skip: "Überspringen", reset: "Von vorn",
    round: (a: number, b: number) => `Runde ${a} von ${b}`, today: "Heute", rounds: (n: number) => (n === 1 ? "1 Runde" : `${n} Runden`), time: (h: number, m: number) => (h ? `${h} Std. ${m} Min.` : `${m} Min.`),
    lengths: { work: "Lernen (Min.)", short: "Pause (Min.)", long: "Lange Pause (Min.)", rounds: "Runden bis dahin" }, settings: "Dauer",
    sound: "Ton abspielen", notify: "Auch benachrichtigen, wenn plumari im Hintergrund ist", hint: "Die Pause beginnt von selbst. Die nächste Runde wartet, bis du wieder da bist.", keep: "plumari klingelt auch, wenn du das Fenster schließt. Nur beenden darfst du es nicht.",
    ended: { work: "Runde geschafft. Zeit für eine Pause.", short: "Die Pause ist vorbei. Bereit für die nächste Runde?", long: "Die lange Pause ist vorbei. Bereit für die nächste Runde?" },
  },
} as const;

export function FocusPanel({ lang }: { lang: Locale }) {
  const s = T[lang];
  const f = useFocus();
  const [now, setNow] = useState(() => Date.now());
  const running = f.end !== null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);
  // A click between two ticks must not show a second too many.
  const full = f.lengths[f.phase] * 60_000;
  const left = Math.min(full, leftOf(f, now));
  const time = clock(left);
  const label = s.phase[f.phase];

  // The time in the tab's title, so a glance is enough while reading elsewhere.
  useEffect(() => {
    if (!running) return;
    const before = document.title;
    return () => void (document.title = before);
  }, [running]);
  useEffect(() => {
    if (running) document.title = `${time} ${label}`;
  }, [running, time, label]);

  const [ask, setAsk] = useState(() => typeof Notification !== "undefined" && Notification.permission === "default");
  const R = 132, C = 2 * Math.PI * R;
  const round = Math.min(f.lengths.rounds, f.phase === "work" ? f.round + 1 : f.phase === "long" ? f.lengths.rounds : f.round);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-label={label} className="flex flex-col items-center gap-6 rounded-md border border-line bg-surface p-6 sm:p-8">
        <div className="relative w-full max-w-[300px]">
          <svg viewBox="0 0 300 300" aria-hidden className="block w-full -rotate-90">
            <circle cx="150" cy="150" r={R} fill="none" strokeWidth="12" className="stroke-surface-2" />
            <circle cx="150" cy="150" r={R} fill="none" strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left / full)} className={f.phase === "work" ? "stroke-cat" : "stroke-ok"} />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
            <p className="text-[15px] font-semibold" role="status">{label}</p>
            <p role="timer" className="font-mono text-[clamp(44px,14vw,60px)] leading-none font-semibold tracking-tight tabular-nums">{time}</p>
            <p className="text-[13px] text-muted">{s.round(round, f.lengths.rounds)}</p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {running ? (
            <Button onClick={focus.pause}><Pause size={17} aria-hidden />{s.pause}</Button>
          ) : (
            <Button variant="primary" onClick={() => { setNow(Date.now()); focus.start((p: Phase) => s.ended[p]); }}><Play size={17} aria-hidden />{left < full ? s.go : s.start}</Button>
          )}
          <Button variant="ghost" onClick={focus.skip}><SkipForward size={17} aria-hidden />{s.skip}</Button>
          <Button variant="ghost" onClick={focus.reset}><RotateCcw size={17} aria-hidden />{s.reset}</Button>
        </div>
        <p className="max-w-[46ch] text-center text-[13px] text-muted">{running ? s.keep : s.hint}</p>
      </section>
      <div className="flex min-w-0 flex-col gap-3">
        <Stat label={s.today} value={s.time(Math.floor(f.minutes / 60), f.minutes % 60)} sub={s.rounds(f.rounds)} />
        <fieldset className="grid grid-cols-2 items-end gap-3 rounded-md border border-line bg-surface p-4">
          <legend className="sr-only">{s.settings}</legend>
          {(Object.keys(s.lengths) as (keyof Lengths)[]).map((k) => <Minutes key={`${k}${f.lengths[k]}`} id={`f-${k}`} label={s.lengths[k]} value={f.lengths[k]} onDone={(v) => focus.lengths({ [k]: v })} />)}
        </fieldset>
        <div className="rounded-md border border-line bg-surface px-4 py-2">
          <Checkbox label={s.sound} checked={f.sound} onChange={(e) => focus.sound(e.target.checked)} />
          {ask && <Button size="sm" variant="ghost" className="mb-1 h-auto min-h-9 py-1.5 text-left whitespace-normal" onClick={() => void Notification.requestPermission().then(() => setAsk(false))}><Bell size={16} aria-hidden className="shrink-0" />{s.notify}</Button>}
        </div>
      </div>
    </div>
  );
}

/** Takes the number over when the field is left, so typing "45" does not pass through "4". */
function Minutes({ id, label, value, onDone }: { id: string; label: string; value: number; onDone: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const done = () => {
    const v = Number(draft);
    if (draft.trim() && Number.isFinite(v) && v >= 1) onDone(v);
    else setDraft(String(value));
  };
  return <Field label={label} htmlFor={id}><Input id={id} type="number" min={1} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} className="h-10 font-mono" /></Field>;
}
