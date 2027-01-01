"use client";

import { useSyncExternalStore } from "react";

/**
 * A language model that runs on this computer. Only the desktop app brings one, and only after people
 * asked for the download. Without it nothing here shows up anywhere.
 */
export type AiState =
  /** `sure`: the app has asked and this computer cannot run it; without it the answer is still out */
  | { is: "none"; sure?: boolean }
  /** can be fetched; `need` when this computer is too small for it */
  | { is: "off"; bytes: number; need?: "memory" | "disk" }
  | { is: "loading"; done: number; bytes: number }
  | { is: "ready"; bytes: number }
  | { is: "failed"; why: "network" | "disk" | "start"; bytes: number };
export type AiHost = {
  /** The program came with the app, only the model is fetched. */
  packed?: boolean;
  state(): AiState;
  onChange(f: () => void): () => void;
  load(): void;
  /** Stops a download; what is there already is kept for the next try. */
  stop(): void;
  /** Deletes the model from the disk. */
  remove(): void;
  /** One answer in the shape the grammar allows (GBNF of llama.cpp). */
  ask(q: { system: string; user: string; grammar: string }): Promise<string>;
};

let host: AiHost | null = null;
const waiting = new Set<() => void>();
const NONE: AiState = { is: "none" };
export function provideAi(h: AiHost) {
  host = h;
  h.onChange(() => waiting.forEach((f) => f()));
  waiting.forEach((f) => f());
}
export const ai = () => host;
export const useAi = () => useSyncExternalStore((f) => { waiting.add(f); return () => waiting.delete(f); }, () => host?.state() ?? NONE, () => NONE);
