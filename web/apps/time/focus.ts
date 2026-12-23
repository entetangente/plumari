import { useSyncExternalStore } from "react";
import { readPref, writePref } from "@/platform/prefs";

/**
 * Study timer: learn, take a break, repeat, with a longer break after a few rounds. The state lives
 * outside React and holds the time it ends, not the seconds left. So it stays right when the tab
 * sleeps, the page is reloaded or another plumari app is open, and it can still ring.
 */
export type Phase = "work" | "short" | "long";
export type Lengths = { work: number; short: number; long: number; rounds: number };
export type Focus = {
  lengths: Lengths;
  phase: Phase;
  /** when the phase ends, while it runs */
  end: number | null;
  /** what is left while it does not run, in ms */
  left: number;
  /** finished rounds since the last long break */
  round: number;
  /** what was learned today */
  day: string;
  rounds: number;
  minutes: number;
  sound: boolean;
};
export const LENGTHS: Lengths = { work: 25, short: 5, long: 15, rounds: 4 };
const KEY = "time:focus";
const MIN = 60_000;
const today = (now: number) => new Date(now).toLocaleDateString("sv-SE");
const between = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);

export function sane(x: unknown, now: number): Focus {
  const o = (x && typeof x === "object" ? x : {}) as Partial<Focus>;
  const l = (o.lengths ?? {}) as Partial<Lengths>;
  const lengths = { work: between(l.work, 1, 180, 25), short: between(l.short, 1, 60, 5), long: between(l.long, 1, 120, 15), rounds: between(l.rounds, 1, 12, 4) };
  const phase: Phase = o.phase === "short" || o.phase === "long" ? o.phase : "work";
  const full = lengths[phase] * MIN;
  const same = o.day === today(now);
  // An end far in the future comes from a clock that was changed.
  const end = typeof o.end === "number" && Number.isFinite(o.end) && o.end - now <= full ? o.end : null;
  return { lengths, phase, end, left: between(o.left, 0, full, full), round: between(o.round, 0, 12, 0), day: today(now), rounds: same ? between(o.rounds, 0, 999, 0) : 0, minutes: same ? between(o.minutes, 0, 1440, 0) : 0, sound: o.sound !== false };
}

/**
 * What comes after a phase. A break starts by itself, because nobody wants to press a button to be
 * allowed to rest. Learning waits for a click, so the timer does not count while the chair is empty.
 */
export function advance(f: Focus, at: number, counted = true): Focus {
  if (f.phase !== "work") return { ...f, phase: "work", end: null, left: f.lengths.work * MIN };
  const round = f.round + 1;
  const phase: Phase = round >= f.lengths.rounds ? "long" : "short";
  const day = today(at);
  const base = day === f.day ? f : { ...f, day, rounds: 0, minutes: 0 };
  return { ...base, phase, round: phase === "long" ? 0 : round, end: at + f.lengths[phase] * MIN, left: f.lengths[phase] * MIN, rounds: base.rounds + (counted ? 1 : 0), minutes: base.minutes + (counted ? f.lengths.work : 0) };
}

/** Bring a stored state up to now: phases that ended while the page was closed are closed off. */
export function catchUp(f: Focus, now: number): Focus {
  let x = f;
  while (x.end !== null && x.end <= now) x = advance(x, x.end);
  return x.day === today(now) ? x : { ...x, day: today(now), rounds: 0, minutes: 0 };
}

export const leftOf = (f: Focus, now: number) => Math.max(0, f.end === null ? f.left : f.end - now);
export const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/* ---------- the running timer ---------- */
let state: Focus | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let audio: AudioContext | null = null;
let say: ((ended: Phase) => string) | null = null;
const listeners = new Set<() => void>();

const get = () => (state ??= catchUp(sane(readPref(KEY, null), Date.now()), Date.now()));
function put(f: Focus) {
  state = f;
  writePref(KEY, f);
  clearTimeout(timer);
  if (f.end !== null) timer = setTimeout(ring, f.end - Date.now());
  listeners.forEach((l) => l());
}

function ring() {
  const f = get();
  if (f.end === null) return;
  // Some browsers wake a little early.
  if (f.end - Date.now() > 50) return put(f);
  const ended = f.phase;
  put(catchUp(f, Date.now()));
  if (f.sound) chime(ended === "work");
  const text = say?.(ended);
  if (text && document.hidden && "Notification" in window && Notification.permission === "granted") {
    try {
      new Notification("plumari", { body: text, icon: "/icon.svg", tag: "plumari-focus" });
    } catch {
      // Android only allows notifications from a service worker; the sound has to do there.
    }
  }
}

/** Three soft notes, up after learning and down after a break. */
function chime(up: boolean) {
  if (!audio) return;
  const notes = up ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25];
  notes.forEach((hz, i) => {
    const o = audio!.createOscillator();
    const g = audio!.createGain();
    const t = audio!.currentTime + i * 0.22;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(g).connect(audio!.destination);
    o.start(t);
    o.stop(t + 1);
  });
}

export const focus = {
  /** Sound needs a click first, so the audio is opened here. */
  start(text: (ended: Phase) => string) {
    say = text;
    try {
      audio ??= new AudioContext();
      void audio.resume();
    } catch {
      audio = null;
    }
    const f = get();
    if (f.end === null) put({ ...f, end: Date.now() + f.left });
  },
  pause() {
    const f = get();
    if (f.end !== null) put({ ...f, left: leftOf(f, Date.now()), end: null });
  },
  /** On to the next phase. A round that was cut short is not counted. */
  skip: () => put(advance(get(), Date.now(), false)),
  reset() {
    const f = get();
    put({ ...f, phase: "work", end: null, left: f.lengths.work * MIN, round: 0 });
  },
  lengths(p: Partial<Lengths>) {
    const f = get();
    const next = sane({ ...f, lengths: { ...f.lengths, ...p }, end: null }, Date.now());
    // The running phase keeps its end, a phase that has not started takes the new length.
    const fresh = f.end === null && f.left === f.lengths[f.phase] * MIN;
    put({ ...f, lengths: next.lengths, left: fresh ? next.lengths[f.phase] * MIN : Math.min(f.left, next.lengths[f.phase] * MIN) });
  },
  sound: (on: boolean) => put({ ...get(), sound: on }),
};

export function useFocus() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const f = get();
      // After a reload the timer goes on, but has no sound until the next click.
      if (f.end !== null) put(catchUp(f, Date.now()));
      return () => void listeners.delete(l);
    },
    get,
    get,
  );
}
