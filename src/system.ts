import { useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { linux, native } from "~/native";

/** What only Linux has to tell, see src-tauri/src/system.rs. */
type System = { /** Kept by the system, in its own words. */ keys: string | null; menu: boolean | null; package: boolean };
let now: System = { keys: null, menu: null, package: false };
const subs = new Set<() => void>();
const look = async () => {
  now = await invoke<System>("system_state");
  subs.forEach((f) => f());
};
export function startSystem() {
  if (!native || !linux) return;
  void listen("system", look).then(look).catch(() => {});
}
export const useSystem = () => useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => now);
export const askKeys = (keys: string) => void invoke("system_keys", { keys }).catch(() => {});
export const setMenu = (on: boolean) => invoke("system_menu", { on }).then(look);
