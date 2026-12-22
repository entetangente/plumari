"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel, Toolbar } from "@/components/tool/panel";
import { CopyButton } from "@/components/ui/copy-button";
import { Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadText } from "@/lib/utils";
import { AppFrame, isText, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { LIBRARY, code, explain, type CodeLang, type RunIn, type RunOut, type Token } from "./lib";
import { S } from "./strings";

/** plumari regex: test, replace and split with a pattern that cannot freeze the page, explained in words, with code to copy. */
type Mode = "test" | "replace" | "split" | "explain" | "code";
type St = { mode: Mode; pattern: string; flags: string; text: string; replace: string; lang: CodeLang };
const APP = "regex";
const MODES: Mode[] = ["test", "replace", "split", "explain", "code"];
const LANGS: CodeLang[] = ["js", "py", "php", "java", "cs"];
const FLAGS = ["g", "i", "m", "s", "u"] as const;
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const initial = (mode: Mode = "test"): St => ({ mode, pattern: LIBRARY[0].pattern, flags: "gi", text: "Schreib an hallo@plumari.io oder an team@beispiel.de.\nKeine Adresse in dieser Zeile.", replace: "<$&>", lang: "js" });
const TIMEOUT = 1500;

/** Run in a worker. A pattern that takes too long (catastrophic backtracking) is stopped instead of freezing the tab. */
function useRun(input: RunIn) {
  const [out, setOut] = useState<(RunOut & { slow?: boolean }) | null>(null);
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const key = JSON.stringify(input);
  useEffect(() => {
    const id = ++seq.current;
    if (!worker.current) worker.current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const w = worker.current;
    // The clock starts when the worker begins, so loading it on a slow connection does not count.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      w.terminate();
      worker.current = null;
      if (seq.current === id) setOut({ hits: [], total: 0, names: [], slow: true });
    };
    w.onmessage = (e: MessageEvent<(RunOut & { id: number }) | { id: number; started: true }>) => {
      if ("started" in e.data) {
        clearTimeout(timer);
        timer = setTimeout(stop, TIMEOUT);
        return;
      }
      if (e.data.id !== seq.current) return;
      clearTimeout(timer);
      timer = undefined;
      setOut(e.data);
    };
    w.postMessage({ id, ...(JSON.parse(key) as RunIn) });
    return () => {
      if (timer === undefined) return;
      // Still busy with the previous pattern: the next one gets a fresh worker instead of waiting behind it.
      clearTimeout(timer);
      w.terminate();
      worker.current = null;
    };
  }, [key]);
  useEffect(() => () => worker.current?.terminate(), []);
  return out;
}

const KIND: Record<Token["kind"], string> = {
  group: "text-primary", end: "text-primary", class: "text-ok", quant: "text-warn", anchor: "text-err", esc: "text-cat", alt: "text-err", lit: "text-ink",
};

export default function RegexApp({ mode = "test" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "test");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      const str = (v: unknown, fb: string) => (typeof v === "string" ? v : fb);
      return { mode: oneOf(o.mode, MODES, d.mode), pattern: str(o.pattern, d.pattern), flags: str(o.flags, d.flags).replace(/[^gimsuy]/g, ""), text: str(o.text, d.text), replace: str(o.replace, d.replace), lang: oneOf(o.lang, LANGS, d.lang) };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);

  const pattern = useDeferredValue(st.pattern), text = useDeferredValue(st.text), rep = useDeferredValue(st.replace);
  const out = useRun({ pattern, flags: st.flags, text, replace: st.mode === "replace" ? rep : undefined });
  const tokens = useMemo(() => (st.mode === "explain" ? explain(st.pattern) : []), [st.mode, st.pattern]);
  const comment = st.lang === "py" ? "#" : "//";
  const snippet = `${comment} ${s.find}\n${code(st.lang, st.pattern, st.flags)}${st.replace ? `\n\n${comment} ${s.replaceWith}: ${st.replace}\n${code(st.lang, st.pattern, st.flags, st.replace)}` : ""}`;

  const marked = useMemo(() => {
    if (!out?.hits.length) return [text];
    const parts: React.ReactNode[] = [];
    let last = 0;
    out.hits.forEach((h, i) => {
      if (h.i < last) return;
      parts.push(text.slice(last, h.i));
      parts.push(h.len ? <mark key={i} title={`${i + 1}`} className="rounded-[3px] bg-cat-tint px-px text-cat outline outline-1 outline-cat/40">{h.text}</mark> : <span key={i} className="inline-block h-[1em] w-px bg-cat align-middle" />);
      last = h.i + h.len;
    });
    parts.push(text.slice(last));
    return parts;
  }, [out, text]);

  const toggleFlag = (f: string) => patch({ flags: st.flags.includes(f) ? st.flags.replace(f, "") : st.flags + f });
  const fromLib = (id: string) => {
    const it = LIBRARY.find((x) => x.id === id);
    if (it) patch({ pattern: it.pattern, flags: it.flags, text: it.sample });
  };
  const onOpen = (f: FileIn) => {
    if (!isText(f.mime, f.name)) return;
    // "/\d+/g" is a pattern to work on, anything else is text to search in.
    const lit = /^\/(.+)\/([dgimsuvy]*)$/.exec(f.text.trim());
    if (lit && !f.text.trim().includes("\n")) docs.store.newDoc({ ...st, pattern: lit[1], flags: lit[2] || "g" });
    else docs.store.newDoc({ ...st, text: f.text }, f.name);
  };
  const result = st.mode === "replace" ? (out?.replaced ?? "") : st.mode === "split" ? (out?.parts ?? []).join("\n") : st.mode === "code" ? snippet : (out?.hits ?? []).map((h) => h.text).join("\n");
  const error = out?.slow ? s.slow(TIMEOUT / 1000) : out?.error ? s.bad(out.error) : null;

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/*", "application/json", ".md", ".csv", ".log"]}
      onOpen={onOpen}
      shareSettings={() => ({ mode: st.mode, pattern: st.pattern, flags: st.flags, replace: st.replace, lang: st.lang })}
      toTray={() => (result ? { name: st.mode === "code" ? "regex.txt" : "treffer.txt", mime: "text/plain", text: result } : null)}
      next={result && st.mode !== "code" && st.mode !== "explain" ? "text" : null}
      autoTitle={(x) => `/${x.pattern.slice(0, 24)}/${x.flags}`}
      exports={result ? [{ id: "txt", label: s.exportTxt, run: () => downloadText(result, "ergebnis.txt") }] : []}
      commands={[
        ...MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) })),
        ...FLAGS.map((f) => ({ id: `flag-${f}`, label: `${s.flag}: ${f} (${s.flagNames[f]})`, run: () => toggleFlag(f) })),
        ...LIBRARY.map((it) => ({ id: `lib-${it.id}`, label: `${s.library}: ${it.name[lang]}`, run: () => fromLib(it.id) })),
      ]}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="rx-pattern" className="sr-only">{s.pattern}</label>
            <div className="flex min-w-0 flex-1 basis-[320px] items-center rounded-md border border-control bg-surface font-mono text-[15px] focus-within:ring-2 focus-within:ring-primary/40">
              <span aria-hidden className="pl-3 text-muted">/</span>
              <input id="rx-pattern" value={st.pattern} onChange={(e) => patch({ pattern: e.target.value }, "pattern")} spellCheck={false} autoComplete="off"
                className="h-11 min-w-0 flex-1 bg-transparent px-1 outline-none" />
              <span aria-hidden className="pr-3 text-muted">/{st.flags}</span>
            </div>
            <Select value="" aria-label={s.library} onChange={(e) => fromLib(e.target.value)} className="h-11 w-auto max-sm:flex-1">
              <option value="">{s.library}</option>
              {LIBRARY.map((it) => <option key={it.id} value={it.id}>{it.name[lang]}</option>)}
            </Select>
          </div>
          <div role="group" aria-label={s.flags} className="flex flex-wrap gap-1.5">
            {FLAGS.map((f) => (
              <button key={f} type="button" aria-pressed={st.flags.includes(f)} onClick={() => toggleFlag(f)}
                className={cn("rounded-full border px-3 py-1 text-[13px] transition-colors", st.flags.includes(f) ? "border-primary bg-primary text-on-primary" : "border-control text-muted hover:text-ink")}>
                <span className="font-mono font-semibold">{f}</span> {s.flagNames[f]}
              </button>
            ))}
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>

        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start max-sm:basis-full" />

        {st.mode === "replace" && (
          <Toolbar>
            <label htmlFor="rx-rep" className="text-sm font-semibold">{s.replaceWith}</label>
            <Input id="rx-rep" value={st.replace} onChange={(e) => patch({ replace: e.target.value }, "replace")} className="h-9 min-w-0 flex-1 basis-[200px] font-mono" spellCheck={false} />
            <span className="text-[13px] text-muted">{s.replaceHint}</span>
          </Toolbar>
        )}
        {st.mode === "code" && (
          <Toolbar>
            <Segmented size="sm" label={s.language} value={st.lang} onChange={(v) => patch({ lang: v })} options={LANGS.map((l) => ({ value: l, label: s.langs[l] }))} />
          </Toolbar>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {st.mode === "explain" || st.mode === "code" ? (
            <Panel title={s.modes.test} meta={out ? <span>{s.count(out.total)}</span> : null}>
              <pre tabIndex={0} role="region" aria-label={s.matches} className="code-area max-h-[420px] min-h-[200px] overflow-auto p-4 whitespace-pre-wrap break-words">{marked}</pre>
            </Panel>
          ) : (
            <Panel title={s.text} titleFor="rx-text">
              <textarea id="rx-text" value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} spellCheck={false}
                className="code-area block h-[260px] w-full resize-y bg-surface p-4 outline-none lg:h-[380px]" />
            </Panel>
          )}

          {st.mode === "test" && (
            <Panel kind="output" title={s.matches} meta={out ? <span>{s.count(out.total)}</span> : null} actions={out?.hits.length ? <CopyButton size="sm" text={result} /> : null}>
              <pre tabIndex={0} role="region" aria-label={s.text} className="code-area max-h-[200px] overflow-auto border-b border-line p-4 whitespace-pre-wrap break-words">{marked}</pre>
              {out?.hits.length ? (
                <div tabIndex={0} role="region" aria-label={s.matches} className="max-h-[260px] overflow-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="sticky top-0 bg-surface-2 text-muted">
                      <tr><th className="px-3 py-1.5 font-semibold">#</th><th className="px-3 py-1.5 font-semibold">{s.at}</th><th className="px-3 py-1.5 font-semibold">{s.match}</th>
                        {out.hits[0].groups.map((_, g) => <th key={g} className="px-3 py-1.5 font-semibold">{out.names[g] ?? `$${g + 1}`}</th>)}</tr>
                    </thead>
                    <tbody className="font-mono">
                      {out.hits.slice(0, 300).map((h, i) => (
                        <tr key={i} className="border-t border-line align-top">
                          <td className="px-3 py-1 text-muted">{i + 1}</td>
                          <td className="px-3 py-1 text-muted">{h.i}</td>
                          <td className="px-3 py-1 break-all">{h.text || <em className="text-muted">{s.empty}</em>}</td>
                          {h.groups.map((g, k) => <td key={k} className="px-3 py-1 break-all">{g ?? <span className="text-muted">–</span>}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : out ? <p className="p-4 text-sm text-muted">{s.none}</p> : null}
            </Panel>
          )}
          {st.mode === "replace" && (
            <Panel kind="output" title={s.result} actions={<CopyButton size="sm" text={result} />}>
              <pre tabIndex={0} role="region" aria-label={s.result} className="code-area h-[260px] overflow-auto p-4 whitespace-pre-wrap break-words lg:h-[380px]">{result}</pre>
            </Panel>
          )}
          {st.mode === "split" && (
            <Panel kind="output" title={s.parts} meta={<span>{out?.parts?.length ?? 0}</span>} actions={<CopyButton size="sm" text={result} />}>
              <ol tabIndex={0} aria-label={s.parts} className="max-h-[380px] overflow-auto py-1 font-mono text-[13px]">
                {(out?.parts ?? []).map((x, i) => (
                  <li key={i} className="flex gap-3 border-b border-line px-4 py-1 last:border-0"><span className="w-6 shrink-0 text-right text-muted">{i + 1}</span><span className="break-all whitespace-pre-wrap">{x || <em className="text-muted">{s.empty}</em>}</span></li>
                ))}
              </ol>
            </Panel>
          )}
          {st.mode === "explain" && (
            <Panel kind="output" title={s.modes.explain}>
              <ol tabIndex={0} aria-label={s.modes.explain} className="max-h-[420px] overflow-auto py-2">
                {tokens.map((t, i) => (
                  <li key={i} className="flex items-baseline gap-3 px-4 py-1" style={{ paddingLeft: `${16 + t.depth * 18}px` }}>
                    <code className={cn("shrink-0 rounded-[4px] bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] font-semibold", KIND[t.kind])}>{t.src}</code>
                    <span className="text-sm">{t.what[lang]}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
          {st.mode === "code" && (
            <Panel kind="output" title={s.langs[st.lang]} actions={<CopyButton size="sm" text={snippet} />}>
              <pre tabIndex={0} role="region" aria-label={s.modes.code} className="code-area overflow-auto p-4 whitespace-pre">{snippet}</pre>
            </Panel>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
