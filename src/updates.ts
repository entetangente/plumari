import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { readPref, writePref } from "@/platform/prefs";
import { STORE, TEST } from "~/look";
import { native } from "~/native";

/** When to look for a new version. Fetching, checking and installing happens in src-tauri/src/update.rs. */
export const UPDATES = "app-updates";
const EVERY = 60 * 60 * 1000;
/** Coming back to plumari looks sooner, but not at every glance. */
const BACK = 15 * 60 * 1000;

type Update = { state: "idle" | "busy" | "none" | "failed" | "broken"; version?: undefined; quiet?: undefined } | { state: "ready" | "stuck"; version: string; quiet?: boolean };
let now: Update = { state: "idle" };
const listeners = new Set<() => void>();
const set = (u: Update) => {
  now = u;
  listeners.forEach((l) => l());
};
export const useUpdate = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => now);

let last = 0;
/** Looks and fetches. In the background nothing is said unless there is something new. */
export async function find(asked: boolean) {
  if (!native || TEST || STORE || now.state === "busy") return;
  const before = now;
  last = Date.now();
  if (asked) set({ state: "busy" });
  try {
    const f = await invoke<{ ready: string | null; stuck: string | null }>("update_find");
    // Switched off while the search was running.
    if (!asked && !readPref(UPDATES, true)) return void invoke("update_forget");
    if (f.ready) set({ state: "ready", version: f.ready, quiet: before.state === "ready" && before.version === f.ready && before.quiet });
    else if (f.stuck) set({ state: "stuck", version: f.stuck });
    else if (asked) set({ state: "none" });
  } catch {
    if (asked) set({ state: "failed" });
  }
}
export const later = () => now.state === "ready" && set({ ...now, quiet: true });
export async function installNow() {
  try {
    await invoke("update_install");
  } catch {
    set({ state: "broken" });
  }
}
export function setAuto(on: boolean) {
  writePref(UPDATES, on);
  if (on) return void find(true);
  set({ state: "idle" });
  void invoke("update_forget").catch(() => {});
}
export function startUpdates() {
  if (!native || TEST || STORE) return;
  const look = (gap: number) => void (readPref(UPDATES, true) && Date.now() - last > gap && find(false));
  setTimeout(() => {
    look(0); // the start belongs to the bird
    window.addEventListener("focus", () => look(BACK));
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && look(BACK));
  }, 8000);
  setInterval(() => look(EVERY), 5 * 60 * 1000);
}
