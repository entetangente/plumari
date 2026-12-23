"use client";

import { useSyncExternalStore } from "react";
import { appForTool, toolById } from "@/lib/catalog";
import { listPrefs, readPref, removePrefs, writePref } from "./prefs";
import { handOff, type Handoff } from "./handoff";
import { TYPES } from "./content";
import { templateFlow, templatesFor } from "./flow-templates";

/**
 * Flows ("Abläufe"): a remembered way through several apps, with the settings used at each step.
 * plumari records the way while you pass results on with "Next step"; you can save it under a name
 * and run it again on new content. A flow holds steps and settings only, never content.
 * Each flow is its own pref entry (flow:<id>), so profiles can sync them one by one.
 */
export type Step = { tool: string; app: string; mode?: string; settings?: Record<string, unknown>;
  /** built-in flows only: pass the result on without asking, and what there is to do at this step */
  auto?: boolean;
  task?: { en: string; de: string };
};
export type Flow = { v: 1; id: string; name: string; steps: Step[]; created: number };
/** `fresh`: this step was just entered, so its settings still have to be applied. `got`: it has received content. */
export type Run = { flow: string; i: number; fresh?: boolean; got?: boolean };

const TRAIL = "plumari:trail";
const RUN = "plumari:run";
const subs = new Set<() => void>();
const ping = () => {
  version++;
  subs.forEach((f) => f());
};
let version = 0;

/* ---------- saved flows ---------- */

export function listFlows(): Flow[] {
  if (typeof window === "undefined") return [];
  return listPrefs()
    .filter((p) => p.key.startsWith("flow:"))
    .map((p) => readPref<Flow | null>(p.key, null))
    .filter((f): f is Flow => !!f && f.v === 1 && Array.isArray(f.steps))
    .sort((a, b) => b.created - a.created);
}
export const getFlow = (id: string) => templateFlow(id) ?? readPref<Flow | null>(`flow:${id}`, null);

/** The name offered for a new flow, in the language of the page. */
export const flowTitle = (steps: Step[]) => {
  const lang = typeof location !== "undefined" && location.pathname.split("/")[1] === "de" ? "de" : "en";
  return steps.map((s) => toolById(s.tool)?.name[lang] ?? s.app).join(" → ");
};

export function saveFlow(name: string, steps: Step[]) {
  const f: Flow = { v: 1, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.trim() || flowTitle(steps), steps, created: Date.now() };
  writePref(`flow:${f.id}`, f);
  ping();
  return f;
}
export function renameFlow(id: string, name: string) {
  const f = getFlow(id);
  if (f) writePref(`flow:${id}`, { ...f, name: name.trim() || f.name });
  ping();
}
export function deleteFlow(id: string) {
  removePrefs((k) => k === `flow:${id}`);
  ping();
}

let cached: { v: number; list: Flow[] } = { v: -1, list: [] };
const EMPTY: Flow[] = [];
export function useFlows() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      const onStorage = (e: StorageEvent) => e.key?.startsWith("plumari:flow:") && ping();
      window.addEventListener("storage", onStorage);
      return () => {
        subs.delete(f);
        window.removeEventListener("storage", onStorage);
      };
    },
    () => {
      if (cached.v !== version) cached = { v: version, list: listFlows() };
      return cached.list;
    },
    () => EMPTY,
  );
}

/* ---------- the way taken in this tab ---------- */

const ss = {
  get<T>(k: string, fb: T): T {
    try {
      const raw = sessionStorage.getItem(k);
      return raw ? (JSON.parse(raw) as T) : fb;
    } catch {
      return fb;
    }
  },
  set(k: string, v: unknown) {
    try {
      if (v == null) sessionStorage.removeItem(k);
      else sessionStorage.setItem(k, JSON.stringify(v));
    } catch {}
    ping();
  },
};

export const getTrail = () => ss.get<Step[]>(TRAIL, []);
export const clearTrail = () => ss.set(TRAIL, null);
/** Called when a result moves on: keep the settings of the step just done, add the next one. */
export function extendTrail(from: Step, to: Step) {
  const t = getTrail();
  const last = t[t.length - 1];
  const base = last && last.tool === from.tool ? [...t.slice(0, -1), { ...last, ...from }] : [from];
  ss.set(TRAIL, [...base, to].slice(-8));
}
/** Settings changed on the current (last) step before saving. */
export function updateLastStep(settings: Record<string, unknown> | undefined, mode?: string) {
  const t = getTrail();
  if (!t.length) return t;
  const next = [...t.slice(0, -1), { ...t[t.length - 1], settings, ...(mode ? { mode } : {}) }];
  ss.set(TRAIL, next);
  return next;
}

/* ---------- running a saved flow ---------- */

export const getRun = () => ss.get<Run | null>(RUN, null);
export const setRun = (r: Run | null) => ss.set(RUN, r);

let snap: { v: number; trail: Step[]; run: Run | null } = { v: -1, trail: [], run: null };
const NONE = { v: 0, trail: [] as Step[], run: null as Run | null };
/** Trail and run state of this tab, for the app frame. */
export function useFlowState() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => {
      if (snap.v !== version) snap = { v: version, trail: getTrail(), run: getRun() };
      return snap;
    },
    () => NONE,
  );
}

/** Start a saved flow: optionally with content for its first step. Returns where to go. */
export function startFlow(flow: Flow, content?: Handoff[]) {
  const first = flow.steps[0];
  const tool = first && toolById(first.tool);
  if (!tool) return null;
  clearTrail();
  setRun({ flow: flow.id, i: 0, fresh: true });
  if (content?.length) handOff(content.map((c) => ({ ...c, app: appForTool(first.tool)?.app.status === "platform" ? first.app : `tool:${first.tool}`, mode: first.mode })));
  return tool;
}

/** Flows whose first step takes this kind of content: your own first, then the built-in ones. */
export function flowsFor(typeId: string, flows: Flow[]) {
  const t = TYPES[typeId];
  if (!t) return [];
  const apps = new Set(t.actions.map((a) => appForTool(a.tool)?.app.id ?? a.tool));
  const own = flows.filter((f) => f.steps[0] && (apps.has(f.steps[0].app) || t.actions.some((a) => a.tool === f.steps[0].tool)));
  return [...own, ...templatesFor(typeId)];
}
