"use client";
import { useEffect, useState } from "react";
import { idb, idbAvailable, notify, onChange } from "./idb";

/**
 * The tray (Ablage) passes results between apps: JSON from the API app into the table app,
 * a compressed image into the PDF app. It lives in IndexedDB on this device.
 */
export type TrayItem = { id: string; name: string; mime: string; text?: string; blob?: Blob; from: string; at: number };

export async function addToTray(item: Omit<TrayItem, "id" | "at">) {
  const full: TrayItem = { ...item, id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now() };
  await idb.put("tray", full);
  notify({ store: "tray" });
  return full;
}
export async function removeFromTray(id: string) {
  await idb.del("tray", id);
  notify({ store: "tray" });
}
export async function clearTray() {
  await idb.clear("tray");
  notify({ store: "tray" });
}

export function useTray() {
  const [items, setItems] = useState<TrayItem[]>([]);
  useEffect(() => {
    if (!idbAvailable()) return;
    let live = true;
    const load = () => idb.all<TrayItem>("tray").then((all) => live && setItems(all.sort((a, b) => b.at - a.at))).catch(() => {});
    load();
    const off = onChange((m) => m.store === "tray" && load());
    return () => {
      live = false;
      off();
    };
  }, []);
  return items;
}

export async function trayItemText(it: TrayItem) {
  return it.text ?? (it.blob ? await it.blob.text() : "");
}

/** Does an app that accepts these mime patterns take this item? Patterns like "application/json", "text/*". */
export function accepts(patterns: string[], mime: string) {
  return patterns.some((p) => p === mime || (p.endsWith("/*") && mime.startsWith(p.slice(0, -1))));
}
