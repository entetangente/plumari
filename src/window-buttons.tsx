import { getCurrentWindow } from "@tauri-apps/api/window";
import { useLang } from "@/components/providers/lang";
import { native } from "~/native";
import { S } from "~/strings";

/** Windows has no buttons like the Mac's, so the app draws the same three in the same place. */
const own = native && !/Mac/.test(navigator.platform);

export function WindowButtons() {
  const s = S[useLang().lang].win;
  if (!own) return null;
  const w = getCurrentWindow();
  const all = [
    ["close", s.close, "M3.5 3.5 8.5 8.5M8.5 3.5 3.5 8.5", () => w.close()],
    ["min", s.min, "M2.8 6H9.2", () => w.minimize()],
    ["max", s.max, "M6 2.8V9.2M2.8 6H9.2", () => w.toggleMaximize()],
  ] as const;
  return (
    <div className="window-buttons">
      {all.map(([id, label, d, run]) => (
        <button key={id} type="button" tabIndex={-1} aria-label={label} title={label} data-kind={id} onClick={() => void run()}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d={d} /></svg>
        </button>
      ))}
    </div>
  );
}
