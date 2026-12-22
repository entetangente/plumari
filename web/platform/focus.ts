"use client";
import { useEffect } from "react";
import { usePref } from "./prefs";

/** Focus mode hides site chrome around an app. Stored per device, Esc leaves it. */
export function useFocusMode() {
  const [on, set] = usePref("focus", false);
  useEffect(() => {
    const el = document.documentElement;
    if (on) el.dataset.focus = "on";
    else delete el.dataset.focus;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog],[role=menu]") && set(false);
    if (on) window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      delete el.dataset.focus;
    };
  }, [on, set]);
  return [on, set] as const;
}
