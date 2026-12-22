"use client";
import { usePref } from "./prefs";

/** Named settings per app ("Web export 1600px", "Strict JSON"). Settings only, never inputs. */
export type Preset<T> = { name: string; value: T };
export function usePresets<T>(app: string) {
  const [list, setList] = usePref<Preset<T>[]>(`presets:${app}`, []);
  return {
    list,
    save: (name: string, value: T) => setList((l) => [...l.filter((p) => p.name !== name), { name, value }]),
    remove: (name: string) => setList((l) => l.filter((p) => p.name !== name)),
  };
}
