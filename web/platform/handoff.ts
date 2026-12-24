"use client";
/**
 * Hand content to an app across a page change: written to sessionStorage (text) or kept in memory
 * (blobs, same tab), then picked up once by the target app's AppFrame on mount.
 * Classic tools are addressed as "tool:<id>" and get the text put into their first input.
 */
export type Handoff = { app: string; name: string; mime: string; text: string; blob?: Blob; mode?: string; fresh?: boolean };
let memo: Handoff[] | null = null;
const KEY = "plumari:handoff";

export function handOff(h: Handoff | Handoff[]) {
  const list = Array.isArray(h) ? h : [h];
  memo = list;
  try {
    if (list.every((x) => !x.blob)) sessionStorage.setItem(KEY, JSON.stringify(list));
    else sessionStorage.removeItem(KEY);
  } catch {}
}

export function takeHandoff(app: string): Handoff[] {
  let list = memo;
  if (!list) {
    try {
      const raw = sessionStorage.getItem(KEY);
      const v = raw ? JSON.parse(raw) : null;
      list = v ? (Array.isArray(v) ? v : [v]) : null;
    } catch {}
  }
  if (!list?.length || list[0].app !== app) return [];
  memo = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
  return list;
}

/** Settings without content: a task from an area opens its tool ready to use, for example the Wi-Fi code. */
let setup: { app: string; set: Record<string, unknown> } | null = null;
export const openWith = (app: string, set: Record<string, unknown>) => void (setup = { app, set });
export function takeSetup(app: string) {
  const s = setup?.app === app ? setup.set : null;
  setup = null;
  return s;
}
