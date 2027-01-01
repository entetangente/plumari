import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { LangProvider } from "@/components/providers/lang";
import { HeroState } from "@/components/hero/hero-state";
import type { Locale } from "@/lib/i18n";
import { localizePath } from "@/lib/slugs";
import { usePref } from "@/platform/prefs";
import { startAi } from "~/ai";
import { startHand } from "~/hand";
import { LANG, startLook, systemLang } from "~/look";
import { installBridge, ready as showWindow, setTrayLabels } from "~/native";
import { clearParcels } from "~/parcel";
import { replace, usePlace } from "~/router";
import { Shell } from "~/shell";
import { S } from "~/strings";
import { startSystem } from "~/system";
import { startUpdates } from "~/updates";
import { startKeys, welcomeNewcomers } from "~/welcome";
import "~/app.css";

installBridge();
startHand();
startAi();
startLook();
startSystem();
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
  startKeys();
  void clearParcels();
  createRoot(document.getElementById("root")!).render(<Root />);
});
if (import.meta.env.VITE_SELFTEST) void import("~/selftest").then((m) => m.selftest());
