import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { LangProvider } from "@/components/providers/lang";
import { HeroState } from "@/components/hero/hero-state";
import type { Locale } from "@/lib/i18n";
import { localizePath } from "@/lib/slugs";
import { readPref, usePref } from "@/platform/prefs";
import { startAi } from "~/ai";
import { DEFAULT_SHORTCUT, LANG, SHORTCUT, startLook, systemLang } from "~/look";
import { installBridge, ready as showWindow, setShortcut, setTrayLabels } from "~/native";
import { clearParcels } from "~/parcel";
import { replace, usePlace } from "~/router";
import { Shell } from "~/shell";
import { S } from "~/strings";
import { startUpdates } from "~/updates";
import { welcomeNewcomers } from "~/welcome";
import "~/app.css";

installBridge();
startAi();
startLook();
setShortcut(readPref(SHORTCUT, DEFAULT_SHORTCUT));

startUpdates();

function Root() {
  const [lang] = usePref<Locale>(LANG, systemLang());
  const { path } = usePlace();
  const ready = path.split("/")[1] === lang;
  useEffect(() => {
    document.documentElement.lang = lang;
    setTrayLabels(S[lang].tray.quick, S[lang].tray.open, S[lang].tray.quit);
    if (!ready) replace(/^\/(de|en)(\/|$)/.test(location.pathname) ? localizePath(location.pathname, lang) : `/${lang}`);
  }, [lang, ready]);
  useEffect(() => {
    if (ready) showWindow();
  }, [ready]);
  return ready ? <LangProvider lang={lang}><HeroState><Shell /></HeroState></LangProvider> : null;
}
void welcomeNewcomers().catch(() => {}).then(() => {
  void clearParcels();
  createRoot(document.getElementById("root")!).render(<Root />);
});
if (import.meta.env.VITE_SELFTEST) void import("~/selftest").then((m) => m.selftest());
