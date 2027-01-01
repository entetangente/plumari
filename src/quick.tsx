import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { listen } from "@tauri-apps/api/event";
import { LangProvider, useLang } from "@/components/providers/lang";
import type { Locale } from "@/lib/i18n";
import { usePref } from "@/platform/prefs";
import { Catcher, type Target } from "~/catcher";
import { startHand } from "~/hand";
import { LANG, startLook, systemLang } from "~/look";
import { clipboardText, hideQuick, installBridge, native, openInMain } from "~/native";
import { sendFiles } from "~/parcel";
import { S } from "~/strings";
import { QUICK } from "~/welcome";
import "~/app.css";

installBridge();
startHand();
startLook();

function Quick() {
  const { lang } = useLang();
  const s = S[lang];
  const [seed, setSeed] = useState({ text: "", n: 0 });
  useEffect(() => {
    // The clipboard is read only now, when the person has asked for plumari.
    const bc = new BroadcastChannel(QUICK);
    const show = async () => {
      bc.postMessage("shown");
      const text = await clipboardText();
      setSeed((x) => ({ text, n: x.n + 1 }));
    };
    if (!native) return void show();
    const off = listen<boolean>("quick-shown", ({ payload: opaque }) => {
      document.documentElement.toggleAttribute("data-opaque", opaque);
      void show();
    });
    return () => void off.then((f) => f());
  }, []);
  const done = useCallback(() => void hideQuick(), []);
  const open = useCallback(async (t: Target) => {
    const parcel = t.files.length ? await sendFiles(t.files) : null;
    await openInMain({ tool: t.tool, mode: t.mode, text: t.text, mime: t.mime, parcel });
  }, []);
  return (
    <div className="h-dvh p-6" onMouseDown={(e) => e.target === e.currentTarget && hideQuick()}>
      <div key={seed.n} className="quick-in">
        <Catcher quick seed={seed} onOpen={open} onDone={done} />
        <p className="quick-keys mt-2 flex justify-center gap-4 text-[12px] font-medium text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.75)]"><span>↑↓ {s.move}</span><span>↩ {s.run}</span><span>esc {s.close}</span></p>
      </div>
    </div>
  );
}
function Root() {
  const [lang] = usePref<Locale>(LANG, systemLang());
  return <LangProvider lang={lang}><Quick /></LangProvider>;
}
createRoot(document.getElementById("root")!).render(<Root />);
