import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import { useLang } from "@/components/providers/lang";
import { windows } from "~/native";
import { S } from "~/strings";

/** The window has no frame of its own on Windows, so the app draws the usual buttons, top right. */
export const WindowButtons = () => (windows ? <Buttons /> : null);

function Buttons() {
  const s = S[useLang().lang].win;
  const [full, setFull] = useState(false);
  useEffect(() => {
    const w = getCurrentWindow();
    const look = () => void w.isMaximized().then(setFull, () => {});
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const w = getCurrentWindow();
  const all = [
    ["min", s.min, "M0 5.5H10", () => w.minimize()],
    ["max", full ? s.back : s.max, full ? "M0.5 2.5H7.5V9.5H0.5ZM2.5 2.5V0.5H9.5V7.5H7.5" : "M0.5 0.5H9.5V9.5H0.5Z", () => w.toggleMaximize()],
    ["close", s.close, "M0.5 0.5 9.5 9.5M9.5 0.5 0.5 9.5", () => w.close()],
  ] as const;
  return (
    <div className="window-buttons">
      {all.map(([id, label, d, run]) => (
        <button key={id} type="button" tabIndex={-1} aria-label={label} title={label} data-kind={id} onClick={() => void run()}>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d={d} /></svg>
        </button>
      ))}
    </div>
  );
}
