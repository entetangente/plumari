"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { readPref } from "./prefs";
import { readKeys } from "./profile/model";

/**
 * App commands: one list feeds the keyboard shortcuts, the ⌘K palette and the "?" overlay.
 * keys use "mod" for ⌘ on Mac and Ctrl elsewhere, e.g. "mod+shift+c".
 */
export type Command = { id: string; label: string; keys?: string; group?: string; run: () => void; disabled?: boolean; inInputs?: boolean };

let sources: (() => Command[])[] = [];
const subs = new Set<() => void>();
let version = 0;
const bump = () => {
  version++;
  subs.forEach((f) => f());
};
export const getCommands = () => sources.flatMap((s) => s()).filter((c) => !c.disabled);
export function useCommandsVersion() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => version,
    () => 0,
  );
}

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function formatKeys(keys: string, mac: boolean) {
  return keys
    .split("+")
    .map((k) => {
      const m: Record<string, [string, string]> = { mod: ["⌘", "Ctrl"], shift: ["⇧", "Shift"], alt: ["⌥", "Alt"], enter: ["↩", "Enter"], escape: ["esc", "Esc"], plus: ["+", "+"], space: ["␣", "Space"], arrowup: ["↑", "↑"], arrowdown: ["↓", "↓"], arrowleft: ["←", "←"], arrowright: ["→", "→"] };
      if (m[k]) return mac ? m[k][0] : m[k][1];
      return k.length === 1 ? k.toUpperCase() : k;
    })
    .join(mac ? "" : "+");
}

/** Order the parts, so "alt+mod+s" and "mod+alt+s" are the same shortcut. */
export function canonical(keys: string) {
  const parts = keys.split("+");
  const key = parts.pop() ?? "";
  return [...["mod", "shift", "alt"].filter((m) => parts.includes(m)), key].join("+");
}

/** The shortcut a key press stands for, null while only modifiers are held. */
export function keysFromEvent(e: KeyboardEvent): string | null {
  if (["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock"].includes(e.key)) return null;
  // AltGr counts as Ctrl+Alt on Windows but is only there to write characters such as @ or €.
  if (e.getModifierState?.("AltGraph")) return null;
  let key = e.key.toLowerCase();
  let shift = e.shiftKey;
  if (/^Digit\d$/.test(e.code) && (e.altKey || e.metaKey || e.ctrlKey)) key = e.code.slice(5);
  // Letters go by what is printed on the key (Z and Y swap places on a German keyboard).
  // Only when Alt turns the letter into a special character, the position decides.
  else if (!/^[a-z]$/.test(key) && /^Key[A-Z]$/.test(e.code) && (e.altKey || key === "dead")) key = e.code.slice(3).toLowerCase();
  else if (key.length === 1 && !/[a-z0-9]/.test(key)) shift = false; // "?" already contains the shift
  if (key === "+") key = "plus";
  if (key === " ") key = "space";
  return canonical([e.metaKey || e.ctrlKey ? "mod" : "", shift ? "shift" : "", e.altKey ? "alt" : "", key].filter(Boolean).join("+"));
}

/** Shortcuts every app shares. The frame, the overlay and the profile page read them from here. */
export const PLATFORM_KEYS = {
  undo: "mod+z",
  redo: "mod+shift+z",
  new: "alt+n",
  open: "mod+o",
  export: "mod+s",
  version: "mod+alt+s",
  share: "mod+shift+l",
  tray: "alt+t",
  focus: "mod+shift+f",
  keys: "?",
} as const;
export type PlatformCommand = keyof typeof PLATFORM_KEYS;
export const isPlatformCommand = (id: string): id is PlatformCommand => id in PLATFORM_KEYS;

/** Browsers keep these for themselves or the site needs them for search. */
const RESERVED = ["mod+t", "mod+w", "mod+n", "mod+q", "mod+r", "mod+l", "mod+shift+n", "mod+shift+t", "mod+shift+w", "mod+k", "/", "escape", "tab", "enter", "space", "shift+tab"];
export const isReserved = (keys: string) => RESERVED.includes(keys);

/** Where a person's own shortcut for this command is stored: shared ones once, others per app. */
export const keyId = (id: string, scope?: string) => (scope && !isPlatformCommand(id) ? `${scope}:${id}` : id);

/** The person's own shortcut if there is one, else the default. "" means switched off. */
export function ownKeys(id: string, fallback: string | undefined, scope?: string) {
  const own = readKeys().cmd?.[keyId(id, scope)];
  return own === undefined ? fallback : own || undefined;
}

const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t as HTMLElement)?.isContentEditable;

/** Dialogs, menus and popovers keep their own keyboard handling. */
const inOverlay = (t: EventTarget | null) => !!(t as HTMLElement)?.closest?.("[role=dialog],[role=menu]");

/** Single-key shortcuts ("?" and "/") can be switched off, as WCAG 2.1.4 asks. */
export const SINGLE_KEYS = "single-keys";

/**
 * Register commands while the component is mounted. The latest list is always used.
 * scope is the app id; it keeps a person's own shortcuts of two apps apart.
 */
export function useCommands(cmds: Command[], scope?: string) {
  const ref = useRef(cmds);
  useEffect(() => {
    ref.current = cmds;
  });
  useEffect(() => {
    const src = () => ref.current.map((c) => ({ ...c, keys: ownKeys(c.id, c.keys, scope) }));
    sources = [...sources, src];
    bump();
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || inOverlay(e.target)) return;
      const pressed = keysFromEvent(e);
      if (!pressed || (pressed.length === 1 && !readPref(SINGLE_KEYS, true))) return;
      // While typing only shortcuts that cannot type anything count. On a Mac ⌥ writes characters (⌥N is ~).
      const safe = pressed.includes("mod") || (pressed.includes("alt") && !isMac());
      const own = readKeys().cmd ?? {};
      // A shortcut someone set themselves beats a default on the same keys.
      const hits = src().filter((c) => c.keys && !c.disabled && canonical(c.keys) === pressed);
      for (const c of hits.sort((a, b) => Number(keyId(b.id, scope) in own) - Number(keyId(a.id, scope) in own))) {
        if (typing(e.target) && !safe && !c.inInputs) continue;
        // Native undo inside a field would fight our history; we own ⌘Z everywhere in an app.
        e.preventDefault();
        c.run();
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      sources = sources.filter((s) => s !== src);
      bump();
      window.removeEventListener("keydown", onKey);
    };
  }, [scope]);
}
