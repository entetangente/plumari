"use client";

import { useEffect, useRef, useState } from "react";
import { ai, useAi } from "@/platform/ai";
import { GRAMMAR, PROMPT, readAnswer } from "./plan";
import { plainPlan } from "./plain";
import type { Free } from "./rules";
import { bare, whyNot } from "./why";

/** A sentence as a rule, already with its plan, or the reason for having none, when fixed patterns can tell. */
export const asFree = (text: string, guide = false): Free => {
  const plan = plainPlan(text) ?? whyNot(text);
  return { text: text.trim().slice(0, 300), ...(plan && { plan }), ...(guide && { guide: true }) };
};
/* ---- What the model said is kept on this computer, so no rule is read twice. ---- */
const KEEP = "plumari:ai-read", MOST = 300;
/** Another prompt is another reader. The answers stay raw: the guards that judge them may get better. */
const READER = String([...(PROMPT + GRAMMAR)].reduce((h, x) => (Math.imul(h, 31) + x.charCodeAt(0)) | 0, 7));
let said: Map<string, string> | null = null;
const memory = () => {
  if (said) return said;
  said = new Map();
  try {
    const x = JSON.parse(localStorage.getItem(KEEP) ?? "{}");
    if (x.by === READER && Array.isArray(x.said)) for (const p of x.said) if (Array.isArray(p) && p.length === 2 && p.every((s: unknown) => typeof s === "string")) said.set(p[0], p[1]);
  } catch {}
  return said;
};
const remember = (rule: string, raw: string) => {
  const all = memory();
  all.delete(rule);
  all.set(rule, raw);
  try {
    localStorage.setItem(KEEP, JSON.stringify({ by: READER, said: [...all].slice(-MOST) }));
  } catch {}
};
/**
 * Starting the model and letting it read the instructions takes most of the time of the first rule. So
 * that happens when somebody goes to the field, not when they are done. Nothing starts without a reason:
 * the model takes several gigabytes of memory.
 */
let warm = 0;
export function warmUp() {
  const host = ai();
  if (host?.state().is !== "ready" || Date.now() - warm < 4 * 60_000) return;
  warm = Date.now();
  host.ask({ system: PROMPT, user: "Regel:", grammar: 'root ::= "{}"' }).catch(() => { warm = 0; });
}

/**
 * Lets the model read the rules that fixed patterns could not, one after the other. Nobody has to wait:
 * the rest of the check is there at once, and each rule joins it when it is read.
 */
export function useReading(free: Free[], onRead: (text: string, r: Pick<Free, "plan" | "ai">) => void) {
  const state = useAi();
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const tell = useRef(onRead);
  useEffect(() => { tell.current = onRead; });
  const next = state.is === "ready" ? free.find((f) => !f.plan && !broken.has(f.text))?.text : undefined;
  useEffect(() => {
    if (!next) return;
    let live = true;
    const old = memory().get(next);
    const done = (raw: string) => {
      remember(next, raw);
      warm = Date.now();
      if (live) tell.current(next, { plan: readAnswer(raw, next) ?? "other", ai: true });
    };
    if (old !== undefined) done(old);
    else ai()!.ask({ system: PROMPT, user: `Regel: ${bare(next)}`, grammar: GRAMMAR }).then(done).catch(() => live && setBroken((b) => new Set(b).add(next)));
    return () => { live = false; };
  }, [next]);
  return { state, now: next, broken, again: () => setBroken(new Set()) };
}
