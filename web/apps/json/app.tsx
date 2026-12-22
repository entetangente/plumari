"use client";

import { useDeferredValue, useMemo } from "react";
import { Braces, Eraser, FileJson, Wand2 } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar, ErrorNote } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Segmented } from "@/components/ui/segmented";
import { Checkbox, Input, Select } from "@/components/ui/field";
import { copyText, downloadText, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments } from "@/platform/documents";
import { readPref, writePref } from "@/platform/prefs";
import { PresetPicker } from "@/platform/preset-picker";
import type { Command } from "@/platform/commands";
import { formatJson, inspect, parse, sortDeep, stats, isObj } from "./core";
import { csvToJson, hasInnerNull, toCsv, toToml, toXml, toYaml } from "./convert";
import { infer, toGo, toPython, toSchema, toTypeScript, toZod } from "./shape";
import { QueryError, run, matchPath } from "./query";
import { unsupported, validate } from "./schema";
import { diff } from "./diff";
import { Code, Table, Tree } from "./views";
import { S, SAMPLE, SAMPLE_B } from "./strings";

export type Mode = "format" | "query" | "convert" | "types" | "schema" | "compare";
type Target = "yaml" | "toml" | "xml" | "csv";
type CodeLang = "ts" | "zod" | "python" | "go";
type Settings = { indent: "2" | "4" | "tab"; sort: boolean; minify: boolean; view: "code" | "tree" | "table" };
export type JsonState = Settings & { text: string; mode: Mode; query: string; target: Target; codeLang: CodeLang; schema: string; other: string };

const APP = "json";
const DEFAULT_SETTINGS: Settings = { indent: "2", sort: false, minify: false, view: "code" };
const initial = (mode: Mode = "format"): JsonState => ({
  ...DEFAULT_SETTINGS,
  ...readPref<Partial<Settings>>("json:settings", {}),
  text: SAMPLE,
  mode,
  query: "$.tools[?(@.local == true)].name",
  target: "yaml",
  codeLang: "ts",
  schema: "",
  other: SAMPLE_B,
});

const MODES = ["format", "query", "convert", "types", "schema", "compare"] as const;
/** Fixed choices are checked here, value types by the platform. */
const migrate = (x: unknown): JsonState => {
  const o = { ...initial(), ...(x as Partial<JsonState>) };
  return {
    ...o,
    mode: oneOf(o.mode, MODES, "format"),
    indent: oneOf(o.indent, ["2", "4", "tab"], "2"),
    view: oneOf(o.view, ["code", "tree", "table"], "code"),
    target: oneOf(o.target, ["yaml", "toml", "xml", "csv"], "yaml"),
    codeLang: oneOf(o.codeLang, ["ts", "zod", "python", "go"], "ts"),
  };
};

const EXT: Record<Target | CodeLang, [string, string]> = {
  yaml: ["data.yaml", "application/yaml"],
  toml: ["data.toml", "application/toml"],
  xml: ["data.xml", "application/xml"],
  csv: ["data.csv", "text/csv"],
  ts: ["types.ts", "text/typescript"],
  zod: ["schema.ts", "text/typescript"],
  python: ["types.py", "text/x-python"],
  go: ["types.go", "text/x-go"],
};

const H = "h-[320px] lg:h-[480px]";

export default function JsonApp({ mode = "format" }: { mode?: string }) {
  const { lang, t } = useLang();
  const s = S[lang];
  const startMode = mode as Mode;
  const docs = useDocuments<JsonState>(APP, { initial: () => initial(startMode), migrate });
  const st = docs.active.state;
  const set = docs.store.set;
  const patch = (p: Partial<JsonState>, key?: string) => set((o) => ({ ...o, ...p }), key);
  const setSetting = (p: Partial<Settings>) => {
    patch(p);
    writePref("json:settings", { ...readPref("json:settings", {}), ...p });
  };

  const text = useDeferredValue(st.text);
  const parsed = useMemo(() => (text.trim() ? parse(text) : null), [text]);
  const valid = parsed?.ok === true;
  const about = useMemo(() => (valid ? inspect(text) : null), [valid, text]);
  // The recursive views would run out of stack on absurd nesting; plain formatting does not.
  const deep = (about?.depth ?? 0) > 800;
  const ok = valid && !deep;
  const value = useMemo(() => (parsed?.ok ? (st.sort && !deep ? sortDeep(parsed.value) : parsed.value) : undefined), [parsed, st.sort, deep]);
  const ind = st.indent === "tab" ? "\t" : Number(st.indent);
  const pad = st.indent === "tab" ? "\t" : " ".repeat(Number(st.indent));

  const formatted = useMemo(() => (valid ? formatJson(text, { indent: pad, minify: st.minify, sort: st.sort && !deep }) : ""), [valid, text, pad, st.minify, st.sort, deep]);
  const info = useMemo(() => (ok ? stats(value) : null), [ok, value]);

  const query = useMemo(() => {
    if (!ok || st.mode !== "query" || !st.query.trim()) return null;
    try {
      const m = run(value, st.query);
      return { ok: true as const, matches: m, text: JSON.stringify(m.map((x) => x.value), null, ind) };
    } catch (e) {
      return { ok: false as const, msg: e instanceof QueryError ? s.queryErr(e.message) : (e as Error).message };
    }
  }, [ok, value, st.mode, st.query, ind, s]);

  const converted = useMemo(() => {
    if (!ok || st.mode !== "convert") return "";
    return { yaml: toYaml, toml: toToml, xml: toXml, csv: toCsv }[st.target](value);
  }, [ok, value, st.mode, st.target]);

  const code = useMemo(() => {
    if (!ok || st.mode !== "types") return "";
    const sh = infer(value);
    return { ts: toTypeScript, zod: toZod, python: toPython, go: toGo }[st.codeLang](sh);
  }, [ok, value, st.mode, st.codeLang]);

  const schemaRes = useMemo(() => {
    if (!ok || st.mode !== "schema" || !st.schema.trim()) return null;
    const sp = parse(st.schema);
    if (!sp.ok) return { ok: false as const, msg: s.schemaInvalid(sp.line, sp.col) };
    return { ok: true as const, issues: validate(value, sp.value, lang), skipped: unsupported(sp.value) };
  }, [ok, value, st.mode, st.schema, lang, s]);

  const cmp = useMemo(() => {
    if (!ok || st.mode !== "compare") return null;
    const b = st.other.trim() ? parse(st.other) : null;
    if (!b) return null;
    if (!b.ok) return { ok: false as const, msg: `${s.invalidB} · ${s.errAt(b.line, b.col)}` };
    return { ok: true as const, changes: diff(value, b.value) };
  }, [ok, value, st.mode, st.other, s]);

  /** What the current mode produces: copied, exported and sent to the tray. */
  const output: { text: string; name: string; mime: string } | null = (() => {
    if (valid && st.mode === "format") return { text: formatted, name: st.minify ? "data.min.json" : "data.json", mime: "application/json" };
    if (!ok) return null;
    switch (st.mode) {
      case "query": return query?.ok ? { text: query.text, name: "query.json", mime: "application/json" } : null;
      case "convert": return { text: converted, name: EXT[st.target][0], mime: EXT[st.target][1] };
      case "types": return { text: code, name: EXT[st.codeLang][0], mime: EXT[st.codeLang][1] };
      case "schema": return st.schema.trim() ? { text: st.schema, name: "schema.json", mime: "application/schema+json" } : null;
      case "compare": return cmp?.ok ? { text: JSON.stringify(cmp.changes, null, 2), name: "diff.json", mime: "application/json" } : null;
      default: return null;
    }
  })();

  const onOpen = (f: FileIn) => {
    let txt = f.text;
    if (/csv|tab-separated/.test(f.mime) || /\.(csv|tsv)$/i.test(f.name)) txt = JSON.stringify(csvToJson(f.text), null, 2);
    docs.store.newDoc({ ...initial(st.mode), text: txt }, f.name.replace(/\.[^.]+$/, "") || undefined);
  };

  const genSchema = () => ok && patch({ schema: JSON.stringify(toSchema(infer(value)), null, 2) });
  const prettify = () => {
    // Check the text as it is right now, not the slightly older one the views work with.
    if (parse(st.text).ok) patch({ text: formatJson(st.text, { indent: pad, sort: st.sort && !deep }), minify: false });
  };

  const commands: Command[] = [
    { id: "pretty", label: s.prettify, keys: "mod+enter", run: prettify, disabled: !valid, inInputs: true },
    { id: "copy-out", label: s.copyOut, keys: "mod+shift+c", run: () => output && copyText(output.text), disabled: !output },
    ...(["format", "query", "convert", "types", "schema", "compare"] as Mode[]).map((m) => ({ id: `mode-${m}`, label: `${s.modeLabel}: ${s.modes[m]}`, group: "plumari json", run: () => patch({ mode: m }) })),
  ];

  const exports = [
    ...(output ? [{ id: "out", label: output.name, run: () => downloadText(output.text, output.name, output.mime) }] : []),
    ...(valid && st.mode !== "format" ? [{ id: "json", label: "data.json", run: () => downloadText(formatted, "data.json", "application/json") }] : []),
  ];

  const invalid = parsed && !parsed.ok ? parsed : null;
  const errBox = invalid && (
    <div className={`flex flex-col gap-3 p-4 ${H}`} id="json-err">
      <ErrorNote>
        <strong className="font-semibold">{invalid.ch === undefined ? s.eof : s.unexpected(invalid.ch)}</strong>
        <span> · {s.errAt(invalid.line, invalid.col)}</span>
      </ErrorNote>
      <pre tabIndex={0} className="code-area overflow-auto rounded-sm bg-surface-2 p-3 text-[13px]">
        {st.text.split("\n")[invalid.line - 1]}
        {"\n"}
        <span className="text-err">{" ".repeat(Math.max(0, invalid.col - 1))}^</span>
      </pre>
    </div>
  );
  const emptyBox = <p className={`flex items-center justify-center p-6 text-muted ${H}`}>{t.ui.empty}</p>;

  const notes = [
    ...(about?.lossy.length ? [s.lossy(about.lossy.slice(0, 2).join(", "), Math.max(0, about.lossy.length - 2))] : []),
    ...(about?.dup.length ? [s.dup(about.dup.slice(0, 5).join(", "))] : []),
    ...(ok && st.mode === "convert" && st.target === "toml" && hasInnerNull(value) ? [s.tomlNull] : []),
  ];

  let right: React.ReactNode;
  let rightMeta: React.ReactNode = null;
  if (!parsed) right = emptyBox;
  else if (invalid) right = errBox;
  else if (deep && (st.mode !== "format" || st.view !== "code")) right = <div className={`p-4 ${H}`}><ErrorNote>{s.tooDeep}</ErrorNote></div>;
  else if (st.mode === "format") {
    rightMeta = <Segmented size="sm" label={s.view} value={st.view} onChange={(v) => setSetting({ view: v })} options={[{ value: "code", label: s.views.code }, { value: "tree", label: s.views.tree }, { value: "table", label: s.views.table }]} />;
    right =
      st.view === "tree" ? (
        <Tree value={value} className={H} pickLabel={s.pick} onPick={(p) => patch({ mode: "query", query: p })} />
      ) : st.view === "table" ? (
        <Table value={value} empty={s.noTable} className={H} />
      ) : (
        <Code text={formatted} json wrap={st.minify} label={t.ui.output} className={H} />
      );
  } else if (st.mode === "query") {
    right = (
      <div className={`flex flex-col ${H}`}>
        <div className="flex flex-col gap-2 border-b border-line p-3">
          <label htmlFor="jq" className="sr-only">{s.queryLabel}</label>
          <Input id="jq" value={st.query} onChange={(e) => patch({ query: e.target.value }, "query")} spellCheck={false} className="h-10 font-mono text-[14px]" aria-invalid={query?.ok === false} />
          <div className="flex flex-wrap gap-1.5">
            {s.examples.map(([q, l]) => (
              <button key={q} type="button" onClick={() => patch({ query: q })} className="rounded-[6px] border border-line px-2 py-0.5 font-mono text-[12px] text-muted hover:border-cat hover:text-ink" title={l}>{q}</button>
            ))}
          </div>
        </div>
        {query?.ok === false ? (
          <div className="p-4"><ErrorNote>{query.msg}</ErrorNote></div>
        ) : query ? (
          <Code text={query.text} json label={t.ui.output} className="min-h-0 flex-1" />
        ) : null}
      </div>
    );
    if (query?.ok) rightMeta = <span role="status">{s.matches(query.matches.length)}</span>;
  } else if (st.mode === "convert") {
    rightMeta = <Segmented size="sm" label={s.target} value={st.target} onChange={(v) => patch({ target: v })} options={(["yaml", "toml", "xml", "csv"] as Target[]).map((v) => ({ value: v, label: v.toUpperCase() }))} />;
    right = <Code text={converted} label={t.ui.output} className={H} />;
  } else if (st.mode === "types") {
    rightMeta = <Segmented size="sm" label={s.codeLang} value={st.codeLang} onChange={(v) => patch({ codeLang: v })} options={[{ value: "ts", label: "TypeScript" }, { value: "zod", label: "Zod" }, { value: "python", label: "Python" }, { value: "go", label: "Go" }]} />;
    right = <Code text={code} label={t.ui.output} className={H} />;
  } else if (st.mode === "schema") {
    right = (
      <div className={`grid grid-rows-[minmax(0,1fr)_auto] ${H}`}>
        <textarea value={st.schema} onChange={(e) => patch({ schema: e.target.value }, "schema")} spellCheck={false} aria-label={s.schema} placeholder={s.schemaPh} className="code-area block min-h-0 w-full resize-none bg-surface p-4 text-ink outline-none placeholder:text-subtle" />
        <div className="max-h-[45%] overflow-auto border-t border-line p-3" role="status">
          {!schemaRes ? (
            <Button size="sm" onClick={genSchema}><Wand2 size={16} aria-hidden />{s.genSchema}</Button>
          ) : !schemaRes.ok ? (
            <ErrorNote>{schemaRes.msg}</ErrorNote>
          ) : schemaRes.issues.length === 0 ? (
            <p className="font-semibold text-ok">{s.schemaOk}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              <li className="font-semibold text-err">{s.issues(schemaRes.issues.length)}</li>
              {schemaRes.issues.slice(0, 200).map((x, i) => (
                <li key={i} className="flex gap-2"><code className="shrink-0 font-mono text-[12px] text-muted">{x.path}</code><span>{x.msg}</span></li>
              ))}
            </ul>
          )}
          {schemaRes?.ok && schemaRes.skipped.length > 0 && <p className="mt-2 text-[13px] text-warn">{s.unsupported(schemaRes.skipped.join(", "))}</p>}
        </div>
      </div>
    );
    rightMeta = schemaRes && <Button size="sm" variant="ghost" onClick={genSchema}><Wand2 size={15} aria-hidden /><span className="max-sm:sr-only">{s.genSchema}</span></Button>;
  } else {
    right = <textarea value={st.other} onChange={(e) => patch({ other: e.target.value }, "other")} spellCheck={false} aria-label={s.b} className={`code-area block w-full resize-y bg-surface p-4 text-ink outline-none ${H}`} />;
  }

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["application/json", "text/csv", "text/tab-separated-values", "text/plain", ".json", ".csv", ".tsv"]}
      onOpen={onOpen}
      exports={exports}
      share={() => st}
      shareSettings={() => ({ mode: st.mode, indent: st.indent, sort: st.sort, minify: st.minify, view: st.view, query: st.query, target: st.target, codeLang: st.codeLang })}
      toTray={() => output}
      next={output ? (/csv/.test(output.mime) ? "table" : /json/.test(output.mime) ? "json" : null) : null}
      commands={commands}
      autoTitle={(x) => {
        const p = x.text.length < 50_000 ? parse(x.text) : null;
        return p?.ok && isObj(p.value) && typeof p.value.name === "string" ? p.value.name.slice(0, 24) : null;
      }}
      settings={
        <PresetPicker<Settings>
          app={APP}
          current={{ indent: st.indent, sort: st.sort, minify: st.minify, view: st.view }}
          apply={(v) => setSetting(v)}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <Segmented label={s.modeLabel} value={st.mode} onChange={(m) => patch({ mode: m })} options={(Object.keys(s.modes) as Mode[]).map((m) => ({ value: m, label: s.modes[m] }))} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <Panel
            title={st.mode === "compare" ? s.a : t.ui.input}
            titleFor="json-in"
            meta={<span className="hidden xl:inline">{s.hint}</span>}
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={() => patch({ text: SAMPLE })}><FileJson size={16} aria-hidden /><span className="max-sm:sr-only">{t.ui.sample}</span></Button>
                <Button variant="ghost" size="sm" onClick={() => patch({ text: "" })} disabled={!st.text}><Eraser size={16} aria-hidden />{t.ui.clear}</Button>
              </>
            }
          >
            <textarea
              id="json-in"
              value={st.text}
              onChange={(e) => patch({ text: e.target.value }, "text")}
              spellCheck={false}
              aria-invalid={!!invalid}
              aria-describedby={invalid ? "json-err" : undefined}
              placeholder={s.placeholder}
              className={`code-area block w-full resize-y bg-surface p-4 text-ink outline-none placeholder:text-subtle ${H}`}
            />
          </Panel>
          <Panel
            kind={st.mode === "compare" ? "input" : "output"}
            title={st.mode === "compare" ? s.b : st.mode === "schema" ? s.schema : t.ui.output}
            meta={rightMeta}
            actions={st.mode !== "compare" && st.mode !== "schema" ? <CopyButton size="sm" text={output?.text ?? ""} /> : undefined}
          >
            {right}
          </Panel>
        </div>

        {notes.length > 0 && (
          <ul role="status" className="flex flex-col gap-1.5 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}

        {st.mode === "compare" && ok && (
          <Panel kind="output" title={s.diff} meta={cmp?.ok ? <span role="status">{s.changes(cmp.changes.length)}</span> : null}>
            {!cmp ? emptyBox : !cmp.ok ? <div className="p-4"><ErrorNote>{cmp.msg}</ErrorNote></div> : cmp.changes.length === 0 ? (
              <p className="p-6 font-semibold text-ok">{s.same}</p>
            ) : (
              <ul className="code-area max-h-[420px] overflow-auto p-2">
                {cmp.changes.slice(0, 500).map((c, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-x-3 rounded-sm px-2 py-1 hover:bg-surface-2">
                    <span className={`w-5 shrink-0 font-bold ${c.t === "add" ? "text-ok" : c.t === "del" ? "text-err" : "text-warn"}`} aria-label={s.kinds[c.t]}>{c.t === "add" ? "+" : c.t === "del" ? "−" : "~"}</span>
                    <span className="font-semibold">{c.path}</span>
                    <span className="min-w-0 break-all text-muted">
                      {c.t === "mod" ? `${short(c.a)}  ⟶  ${short(c.b)}` : short(c.t === "add" ? c.b : c.a)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {st.mode === "format" && (
          <Toolbar>
            <Segmented label={s.layout} value={st.minify ? "min" : "pretty"} onChange={(v) => setSetting({ minify: v === "min" })} options={[{ value: "pretty", label: s.format }, { value: "min", label: s.minify }]} />
            <label className="flex items-center gap-2 text-sm text-muted">
              {s.indent}
              <Select value={st.indent} onChange={(e) => setSetting({ indent: e.target.value as Settings["indent"] })} disabled={st.minify} className="h-10 w-auto">
                <option value="2">{s.sp2}</option>
                <option value="4">{s.sp4}</option>
                <option value="tab">{s.tab}</option>
              </Select>
            </label>
            <Checkbox label={s.sort} checked={st.sort} onChange={(e) => setSetting({ sort: e.target.checked })} />
            <Button size="sm" variant="ghost" onClick={prettify} disabled={!valid} title={s.prettifyHint}><Braces size={16} aria-hidden />{s.prettify}</Button>
            <span className="ml-auto font-mono text-[13px] text-muted">
              {ok && info ? s.stat(info.nodes, info.depth, formatBytes(new Blob([formatted]).size, lang)) : ""}
            </span>
          </Toolbar>
        )}
      </div>
    </AppFrame>
  );
}

function short(v: unknown) {
  const s = JSON.stringify(v);
  return s === undefined ? "undefined" : s.length > 80 ? s.slice(0, 80) + "…" : s;
}

export { matchPath };
