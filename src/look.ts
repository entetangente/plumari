import { onPrefChange, readPref } from "@/platform/prefs";
import type { Look } from "@/platform/profile/model";
import { windows } from "~/native";
import type { Locale } from "@/lib/i18n";

/** Applies theme, accent, contrast and motion to the page, now and whenever they change. */
function apply() {
  const l = readPref<Look>("look", {});
  const e = document.documentElement;
  const dark = l.theme === "dark" || (l.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  const set = (k: string, v?: string) => (v ? e.setAttribute(k, v) : e.removeAttribute(k));
  set("data-theme", dark ? "dark" : "light");
  set("data-accent", l.accent && l.accent !== "plumari" ? l.accent : undefined);
  set("data-contrast", l.contrast === "more" ? "more" : undefined);
  set("data-motion", l.motion === "less" ? "less" : undefined);
}
export function startLook() {
  if (windows) document.documentElement.dataset.os = "windows";
  apply();
  onPrefChange((k) => (k === null || k === "look") && apply());
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", apply);
  const away = () => document.documentElement.toggleAttribute("data-away", !document.hasFocus());
  window.addEventListener("focus", away);
  window.addEventListener("blur", away);
}

export const LANG = "app-lang";
export const SHORTCUT = "app-shortcut";
/** Set for the test app, which lives beside the real one with its own data. */
export const TEST = !!import.meta.env.VITE_TEST;
/** Set for the version in the Microsoft Store, which gets its updates from there. */
export const STORE = !!import.meta.env.VITE_STORE;
export const DEFAULT_SHORTCUT = TEST ? "Alt+Shift+KeyP" : "Alt+Shift+Space";
export const systemLang = (): Locale => (navigator.language.toLowerCase().startsWith("de") ? "de" : "en");
