"use client";

import { useEffect, useRef, useState } from "react";
import { ai, useAi } from "@/platform/ai";
import { plainPlan, GRAMMAR, PROMPT, readAnswer } from "./plan";
import type { Free } from "./rules";

/** A sentence as a rule, already with its plan when fixed patterns can read it. */
export const asFree = (text: string, guide = false): Free => {
  const plan = plainPlan(text);
  return { text: text.trim().slice(0, 300), ...(plan && { plan }), ...(guide && { guide: true }) };
};
const known = new Map<string, Pick<Free, "plan" | "ai">>();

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
    const old = known.get(next);
    const done = (r: Pick<Free, "plan" | "ai">) => {
      known.set(next, r);
      if (live) tell.current(next, r);
    };
    if (old) done(old);
    else ai()!.ask({ system: PROMPT, user: `Regel: ${next}`, grammar: GRAMMAR }).then((raw) => done({ plan: readAnswer(raw, next) ?? "other", ai: true })).catch(() => live && setBroken((b) => new Set(b).add(next)));
    return () => { live = false; };
  }, [next]);
  return { state, now: next, broken, again: () => setBroken(new Set()) };
}
