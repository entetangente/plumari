"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { AppFrame } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { charBits, check, crackSeconds, password, passphrase, phraseBits, pin, type CharOpts, type PhraseOpts } from "./lib";
import { S } from "./strings";

/**
 * plumari passwort: passwords, passphrases and PINs, several at once, and a strength check.
 * Nothing that is generated or checked is saved in the document: only the settings are.
 */
type Mode = "chars" | "phrase" | "pin" | "check";
type St = { mode: Mode; chars: CharOpts; phrase: PhraseOpts; pinLen: number; count: number };
const APP = "password";
const MODES: Mode[] = ["chars", "phrase", "pin", "check"];
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const clamp = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fb);
const initial = (mode: Mode = "chars", lang: "de" | "en" = "de"): St => ({
  mode,
  chars: { length: 20, upper: true, lower: true, digits: true, symbols: true, ambig: false, exclude: "" },
  phrase: { words: 5, sep: "-", caps: true, number: true, lang },
  pinLen: 6,
  count: 1,
});
const COLORS = ["bg-err", "bg-err", "bg-warn", "bg-ok", "bg-ok"];

function duration(sec: number, lang: "de" | "en") {
  const s = S[lang];
  if (sec < 1) return s.instantly;
  if (sec > 31557600 * 1e12) return s.forever;
  const units: [number, (n: number) => string][] = [[31557600 * 1e9, s.u.billion], [31557600 * 1e6, s.u.million], [31557600 * 1000, s.u.millennia], [31557600, s.u.years], [86400, s.u.days], [3600, s.u.hours], [60, s.u.minutes], [1, s.u.seconds]];
  for (const [n, f] of units) if (sec >= n) return f(Math.min(Math.floor(sec / n), 999));
  return s.instantly;
}

export default function PasswordApp({ mode = "chars" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "chars");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry, lang),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry, lang);
      const c = (o.chars ?? {}) as Partial<CharOpts>, p = (o.phrase ?? {}) as Partial<PhraseOpts>;
      const b = (v: unknown, fb: boolean) => (typeof v === "boolean" ? v : fb);
      return {
        mode: oneOf(o.mode, MODES, d.mode),
        chars: { length: clamp(c.length, 4, 256, 20), upper: b(c.upper, true), lower: b(c.lower, true), digits: b(c.digits, true), symbols: b(c.symbols, true), ambig: b(c.ambig, false), exclude: typeof c.exclude === "string" ? c.exclude.slice(0, 60) : "" },
        phrase: { words: clamp(p.words, 3, 12, 5), sep: typeof p.sep === "string" ? p.sep.slice(0, 3) : "-", caps: b(p.caps, true), number: b(p.number, true), lang: oneOf(p.lang, ["de", "en"] as const, d.phrase.lang) },
        pinLen: clamp(o.pinLen, 4, 12, 6),
        count: clamp(o.count, 1, 100, 1),
      };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>) => docs.store.set((o) => ({ ...o, ...p }));
  const setChars = (p: Partial<CharOpts>) => patch({ chars: { ...st.chars, ...p } });
  const setPhrase = (p: Partial<PhraseOpts>) => patch({ phrase: { ...st.phrase, ...p } });

  // Generated values live only in memory, never in the document, its versions or share links.
  const [seed, setSeed] = useState(0);
  const list = useMemo(() => {
    void seed;
    const one = () => (st.mode === "phrase" ? passphrase(st.phrase) : st.mode === "pin" ? pin(st.pinLen) : password(st.chars));
    return st.mode === "check" ? [] : Array.from({ length: st.count }, one);
  }, [st.mode, st.chars, st.phrase, st.pinLen, st.count, seed]);
  const bits = st.mode === "phrase" ? phraseBits(st.phrase) : st.mode === "pin" ? st.pinLen * Math.log2(10) : charBits(st.chars);

  const [probe, setProbe] = useState("");
  const [show, setShow] = useState(false);
  const verdict = useMemo(() => (probe ? check(probe) : null), [probe]);
  const shown = st.mode === "check" ? verdict : { bits: Math.round(bits), score: bits < 28 ? 0 : bits < 45 ? 1 : bits < 65 ? 2 : bits < 90 ? 3 : 4, findings: [] };

  const meter = shown && (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className={cn("h-2 flex-1 rounded-full", i <= shown.score ? COLORS[shown.score] : "bg-surface-2")} />)}
      </div>
      <p className="text-sm"><strong>{s.scores[shown.score]}</strong>, {s.bits(shown.bits)}. {s.crack(duration(crackSeconds(shown.bits), lang))}</p>
    </div>
  );

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={[]}
      onOpen={() => {}}
      shareSettings={() => ({ mode: st.mode, chars: st.chars, phrase: st.phrase, pinLen: st.pinLen, count: st.count })}
      share={() => ({ ...st })}
      autoTitle={(x) => S[lang].modes[x.mode]}
      exports={list.length > 1 ? [{ id: "txt", label: s.exportTxt, run: () => downloadText(list.join("\n"), "passwoerter.txt") }] : []}
      commands={[
        ...MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) })),
        { id: "again", label: s.again, keys: "mod+enter", run: () => setSeed((n) => n + 1), inInputs: true },
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start max-sm:basis-full" />

        {st.mode === "check" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
            <Panel title={s.probe} titleFor="pw-probe">
              <div className="flex flex-col gap-3 p-4">
                <div className="flex gap-2">
                  <Input id="pw-probe" type={show ? "text" : "password"} value={probe} onChange={(e) => setProbe(e.target.value)} autoComplete="off" spellCheck={false} className="h-11 flex-1 font-mono" />
                  <Button variant="ghost" size="icon" aria-label={show ? s.hide : s.show} onClick={() => setShow((v) => !v)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</Button>
                </div>
                <p className="text-[13px] text-muted">{s.probeNote}</p>
              </div>
            </Panel>
            <Panel kind="output" title={s.verdict}>
              <div className="flex flex-col gap-3 p-4">
                {verdict ? (
                  <>
                    {meter}
                    {verdict.findings.length > 0 && (
                      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                        {verdict.findings.map((f) => <li key={f}>{s.findings[f]}</li>)}
                      </ul>
                    )}
                    {verdict.score < 3 && <p className="text-sm text-muted">{s.tip}</p>}
                  </>
                ) : <p className="text-sm text-muted">{s.probeEmpty}</p>}
              </div>
            </Panel>
          </div>
        ) : (
          <>
            <Toolbar>
              {st.mode === "chars" && (
                <>
                  <label className="flex items-center gap-2 text-sm">{s.length}
                    <input type="range" min={6} max={64} value={Math.min(64, st.chars.length)} onChange={(e) => setChars({ length: +e.target.value })} className="w-32 accent-[var(--primary)]" aria-label={s.length} />
                    <Input type="number" min={4} max={256} value={st.chars.length} onChange={(e) => setChars({ length: clamp(+e.target.value, 4, 256, 20) })} className="h-9 w-20" aria-label={s.length} />
                  </label>
                  {(["upper", "lower", "digits", "symbols", "ambig"] as const).map((k) => <Checkbox key={k} label={s[k]} checked={st.chars[k]} onChange={(e) => setChars({ [k]: e.target.checked })} />)}
                  <label className="flex items-center gap-2 text-sm">{s.exclude}<Input value={st.chars.exclude} onChange={(e) => setChars({ exclude: e.target.value })} className="h-9 w-28 font-mono" aria-label={s.exclude} /></label>
                </>
              )}
              {st.mode === "phrase" && (
                <>
                  <label className="flex items-center gap-2 text-sm">{s.words}<Input type="number" min={3} max={12} value={st.phrase.words} onChange={(e) => setPhrase({ words: clamp(+e.target.value, 3, 12, 5) })} className="h-9 w-20" /></label>
                  <label className="flex items-center gap-2 text-sm">{s.sep}
                    <Select value={st.phrase.sep} onChange={(e) => setPhrase({ sep: e.target.value })} className="h-9 w-auto">
                      {["-", " ", ".", "_", ""].map((x) => <option key={x} value={x}>{s.seps[x as keyof typeof s.seps]}</option>)}
                    </Select>
                  </label>
                  <Segmented size="sm" label={s.wordLang} value={st.phrase.lang} onChange={(v) => setPhrase({ lang: v })} options={[{ value: "de", label: "Deutsch" }, { value: "en", label: "English" }]} />
                  <Checkbox label={s.caps} checked={st.phrase.caps} onChange={(e) => setPhrase({ caps: e.target.checked })} />
                  <Checkbox label={s.number} checked={st.phrase.number} onChange={(e) => setPhrase({ number: e.target.checked })} />
                </>
              )}
              {st.mode === "pin" && <label className="flex items-center gap-2 text-sm">{s.digitsN}<Input type="number" min={4} max={12} value={st.pinLen} onChange={(e) => patch({ pinLen: clamp(+e.target.value, 4, 12, 6) })} className="h-9 w-20" /></label>}
              <label className="flex items-center gap-2 text-sm sm:ml-auto">{s.count}<Input type="number" min={1} max={100} value={st.count} onChange={(e) => patch({ count: clamp(+e.target.value, 1, 100, 1) })} className="h-9 w-20" /></label>
            </Toolbar>

            <Panel kind="output" title={st.count > 1 ? s.results(st.count) : s.result}
              actions={<><Button size="sm" variant="ghost" onClick={() => setSeed((n) => n + 1)}><RefreshCw size={16} aria-hidden />{s.again}</Button><CopyButton size="sm" text={() => list.join("\n")} /></>}>
              <div className="flex flex-col gap-4 p-4">
                <ul className="flex flex-col gap-1">
                  {list.map((x, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <code className={cn("min-w-0 flex-1 font-mono break-all", st.count === 1 ? "text-[22px] leading-snug" : "text-[15px]")}>{x}</code>
                      {st.count > 1 && <CopyButton size="sm" variant="ghost" iconOnly text={x} />}
                    </li>
                  ))}
                </ul>
                {meter}
                {st.mode === "pin" && <p className="text-[13px] text-muted">{s.pinNote}</p>}
              </div>
            </Panel>
          </>
        )}
        <p className="text-[13px] text-muted">{s.privacy}</p>
      </div>
    </AppFrame>
  );
}
