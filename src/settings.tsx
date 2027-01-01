import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useLang } from "@/components/providers/lang";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { LocalAi } from "@/components/tool/local-ai";
import { ai, useAi } from "@/platform/ai";
import { DataManager } from "@/platform/data-manager";
import { usePref } from "@/platform/prefs";
import { patchLook, useLook } from "@/platform/profile/model";
import type { Locale } from "@/lib/i18n";
import { DEFAULT_SHORTCUT, LANG, SHORTCUT, STORE, systemLang, TEST } from "~/look";
import { native, setShortcut } from "~/native";
import { REPLAY } from "~/intro";
import { push } from "~/router";
import { S } from "~/strings";
import { askKeys, setMenu, useSystem } from "~/system";
import { find, installNow, setAuto, UPDATES, useUpdate } from "~/updates";
import pkg from "../package.json";
import privacyText from "../DATENSCHUTZ.md?raw";

const SIGNS: Record<string, string> = { Alt: "⌥", Shift: "⇧", Control: "⌃", Super: "⌘", CmdOrCtrl: "⌘" };
/** The keys as they are right now. Some Linux systems keep them themselves and name them in their own words. */
export function useKeys(space: string): string[] {
  const [keys] = usePref(SHORTCUT, DEFAULT_SHORTCUT);
  const own = useSystem().keys;
  return own ? own.split(/\s*\+\s*/).map((k) => (k === "Space" ? space : k)) : keyNames(keys, space);
}
export const joinKeys = (keys: string[]) => keys.join(mac ? " " : " + ");
const mac = /Mac/.test(navigator.platform);
export const keyNames = (k: string, space: string) => k.split("+").map((x) => (x === "Space" ? space : mac ? (SIGNS[x] ?? x.replace(/^(Key|Digit)/, "")) : x.replace(/^(Key|Digit)/, "")));

function fromEvent(e: KeyboardEvent) {
  if (/^(Alt|Shift|Control|Meta|OS)/.test(e.code)) return null;
  const mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean);
  // One modifier plus Shift at least, or everyday typing would open plumari.
  return e.ctrlKey || e.altKey || e.metaKey ? [...mods, e.code].join("+") : null;
}

const KEY = "tile-shape inline-flex h-10 min-w-24 items-center justify-center bg-primary-soft px-4 font-mono text-[15px] font-semibold text-primary";

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line py-5">
      <div className="min-w-[240px] flex-1">
        <h2 className="text-[15px] font-semibold tracking-normal">{title}</h2>
        {hint && <p className="mt-1 max-w-[58ch] text-[13px] leading-relaxed text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function Updates() {
  const { lang } = useLang();
  const s = S[lang];
  const [auto] = usePref(UPDATES, true);
  const u = useUpdate();
  const say = u.state === "ready" ? s.updateReady(u.version) : u.state === "stuck" ? s.updateStuck(u.version) : { idle: "", busy: s.updateBusy, none: s.updateNone, failed: s.updateFail, broken: s.updateBroken }[u.state];
  return (
    <Row title={s.update} hint={useSystem().package ? s.updateHintPackage : s.updateHint}>
      <div className="flex items-center gap-2">
        <Segmented size="sm" label={s.update} value={auto ? "on" : "off"} onChange={(v) => setAuto(v === "on")} options={[{ value: "on", label: s.updateAuto }, { value: "off", label: s.updateOff }]} />
        {u.state === "ready" ? <Button size="sm" onClick={installNow}>{s.updateNow}</Button> : <Button size="sm" disabled={u.state === "busy"} onClick={() => find(true)}>{s.updateFind}</Button>}
      </div>
      <p role="status" className="w-full text-[13px] font-medium text-muted empty:hidden">{say}</p>
    </Row>
  );
}

/** Only there once a language model is on the disk, so that its space can be freed again. */
function LanguageModel() {
  const { lang } = useLang();
  const s = S[lang];
  const state = useAi();
  if (state.is !== "ready") return null;
  return (
    <Row title={s.model} hint={s.modelHint(new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(state.bytes / 1e9)) + ("shared" in state && state.shared ? ` ${s.modelShared}` : "")}>
      {!("lent" in state && state.lent) && <Button size="sm" onClick={() => ai()?.remove()}>{s.modelRemove}</Button>}
      <LocalAi lang={lang} bytes={state.bytes} className="w-full" />
    </Row>
  );
}

/** DATENSCHUTZ.md holds German and English one after the other, divided by a line. Shown as plain text, also offline. */
const privacy = (lang: Locale) =>
  (privacyText.split(/\r?\n---\r?\n/)[lang === "de" ? 0 : 1] ?? privacyText)
    .replace(/^\[English version below\].*$/m, "")
    .replace(/\[([^\]]+)\]\((https:[^)]+)\)/g, "$1 ($2)")
    .replace(/^\|[-| ]+\|\r?\n/gm, "")
    .replace(/^\| (.*) \|$/gm, (_, row: string) => `- ${row.split(" | ").join(" · ")}`)
    .replace(/^#+ |\*\*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

export function Settings() {
  const { lang } = useLang();
  const s = S[lang];
  const [look] = useLook();
  const [, setLang] = usePref<Locale>(LANG, systemLang());
  const [keys, setKeys] = usePref(SHORTCUT, DEFAULT_SHORTCUT);
  const names = useKeys(s.space);
  const system = useSystem();
  const [recording, setRecording] = useState(false);
  const [bad, setBad] = useState(false);
  const [menuBad, setMenuBad] = useState(false);
  const [licenses, setLicenses] = useState("");
  const [legal, setLegal] = useState(false);

  const change = async (next: string) => {
    setRecording(false);
    const wrong = await setShortcut(next);
    setBad(!!wrong);
    if (wrong) await setShortcut(keys);
    else setKeys(next);
  };
  useEffect(() => {
    if (!recording) return;
    const on = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") return setRecording(false);
      const k = fromEvent(e);
      if (k) change(k);
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

  return (
    <div className="mx-auto w-full max-w-[860px] px-8 pt-14 pb-16">
      <h1 className="text-[30px] font-bold">{s.settings}</h1>
      <div className="mt-4 border-t border-line">
        {system.keys !== null ? (
          <Row title={s.shortcut} hint={`${s.shortcutHint} ${s.shortcutSystem}`}>
            <div className="flex items-center gap-2">
              {system.keys && <kbd className={KEY}>{joinKeys(names)}</kbd>}
              <Button size="sm" onClick={() => askKeys(keys)}>{system.keys ? s.record : s.shortcutSet}</Button>
            </div>
          </Row>
        ) : (
        <Row title={s.shortcut} hint={s.shortcutHint + s.shortcutManual}>
          <div className="flex items-center gap-2">
            <kbd className={KEY}>{recording ? s.recording : joinKeys(names)}</kbd>
            <Button size="sm" onClick={() => setRecording(true)}>{s.record}</Button>
            {keys !== DEFAULT_SHORTCUT && <Button size="sm" variant="ghost" onClick={() => change(DEFAULT_SHORTCUT)}>{s.reset}</Button>}
          </div>
          {bad && <p role="alert" className="w-full text-[13px] font-medium text-err">{s.shortcutFail}</p>}
        </Row>
        )}
        {system.menu !== null && (
          <Row title={s.menu} hint={s.menuHint}>
            <Segmented size="sm" label={s.menu} value={system.menu ? "on" : "off"} onChange={(v) => void setMenu(v === "on").then(() => setMenuBad(false), () => setMenuBad(true))} options={[{ value: "on", label: s.menuOn }, { value: "off", label: s.menuOff }]} />
            {menuBad && <p role="alert" className="w-full text-[13px] font-medium text-err">{s.menuFail}</p>}
          </Row>
        )}
        <Row title={s.lang}>
          <Segmented size="sm" label={s.lang} value={lang} onChange={(l) => setLang(l)} options={[{ value: "de", label: "Deutsch" }, { value: "en", label: "English" }]} />
        </Row>
        <Row title={s.theme}>
          <Segmented size="sm" label={s.theme} value={look.theme ?? "system"} onChange={(theme) => patchLook({ theme })} options={(["system", "light", "dark"] as const).map((v) => ({ value: v, label: s.themes[v] }))} />
        </Row>
        <Row title={s.motion}>
          <Segmented size="sm" label={s.motion} value={look.motion ?? "system"} onChange={(motion) => patchLook({ motion })} options={(["system", "less"] as const).map((v) => ({ value: v, label: s.motions[v] }))} />
        </Row>
        {!TEST && !STORE && <Updates />}
        <LanguageModel />
      </div>
      <h2 className="mt-12 text-[22px] font-bold">{s.data}</h2>
      <p className="mt-1 text-[15px] text-muted">{s.dataSub}</p>
      <div className="app-data"><DataManager /></div>
      <div className="mt-12 flex flex-wrap items-center gap-4 text-[13px] text-muted">
        <span>{s.version(pkg.version)}{TEST && `, ${s.test}, ${import.meta.env.VITE_TEST}`}</span>
        <button type="button" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => { push(`/${lang}`); requestAnimationFrame(() => window.dispatchEvent(new Event(REPLAY))); }}>{s.replay}</button>
        <button type="button" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => (native ? void invoke("open_imprint").catch(() => {}) : window.open("https://impressum.plumari.app", "_blank", "noopener"))}>{s.imprint}</button>
        <button type="button" aria-expanded={legal} className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => setLegal(!legal)}>{s.privacy}</button>
        <button type="button" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => (native ? void invoke("open_source").catch(() => {}) : window.open("https://github.com/entetangente/plumari", "_blank", "noopener"))}>{s.source}</button>
        <button type="button" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={async () => setLicenses(licenses ? "" : await (await fetch("/licenses.txt")).text())}>{s.licenses}</button>
      </div>
      {legal && <div tabIndex={0} className="mt-4 max-h-[420px] overflow-auto rounded-md border border-line bg-surface p-4 text-[13px] leading-relaxed whitespace-pre-wrap">{privacy(lang)}</div>}
      {licenses && <pre tabIndex={0} className="mt-4 max-h-[420px] overflow-auto rounded-md border border-line bg-surface p-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">{licenses}</pre>}
    </div>
  );
}
