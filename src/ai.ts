import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { provideAi, type AiState } from "@/platform/ai";
import { native } from "~/native";

/** Hands the language model of src-tauri/src/model.rs to the tools. Nothing is loaded before a click. */
export function startAi() {
  if (!native) return;
  let now: AiState = { is: "none" };
  const listeners = new Set<() => void>();
  let tries = 0;
  const look = async () => {
    const next = await invoke<AiState>("ai_state").catch(() => null);
    if (!next) {
      // Too early: on Windows the page can be there before the other half of the app is.
      if (tries++ < 20) setTimeout(look, Math.min(250 * tries, 2000));
      return;
    }
    tries = 0;
    if (JSON.stringify(next) === JSON.stringify(now)) return;
    now = next;
    listeners.forEach((l) => l());
  };
  provideAi({
    state: () => now,
    onChange: (l) => (listeners.add(l), () => void listeners.delete(l)),
    load: () => void invoke("ai_load").catch(() => {}),
    stop: () => void invoke("ai_stop").catch(() => {}),
    remove: () => void invoke("ai_remove").catch(() => {}).then(look),
    ask: (q) => invoke<string>("ai_ask", { ...q }),
  });
  void listen("ai", look);
  void look();
}
