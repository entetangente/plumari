"use client";

import { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { Dropzone } from "@/components/tool/dropzone";
import { ErrorNote, Panel, Stat, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { cn, downloadBlob, downloadText } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { oneOf } from "@/platform/conform";
import { useDocuments, useEntryMode } from "@/platform/documents";
import {
  cleanCounts,
  cleaners,
  colName,
  fromXlsx,
  kindOf,
  parseAny,
  parseCsv,
  sortBy,
  square,
  stats,
  toCsv,
  toHtml,
  toLatex,
  toJson,
  toMarkdown,
  toSql,
  toXlsx,
  type Grid,
} from "./lib";
import { imageToPdf, openWithFonts } from "@/apps/pdf/lib";
import { toDocx } from "./docx";
import { best, holds, MAX_PAGES, PdfProblem, readPdf, tablesIn, type Found } from "./pdf";
import { Original, SourceBar, type Source } from "./pdf-panel";
import { S } from "./strings";
import { MAX_TEXT, splitText, WAYS } from "./text";
import { TextBar, TextField, type FromText } from "./text-panel";

/** plumari tabellen: open, edit, clean, analyse and convert tables (CSV, TSV, Excel, JSON, Markdown, SQL). */
export type Mode = "edit" | "convert" | "clean" | "stats";
type Target = "json" | "csv" | "markdown" | "html" | "latex" | "sql";
type St = {
  mode: Mode;
  grid: Grid;
  header: boolean;
  delim: string;
  view: "grid" | "text";
  raw?: string;
  target: Target;
  types: boolean;
  shape: "objects" | "arrays";
  nest: boolean;
  table: string;
  sort?: { col: number; dir: 1 | -1 };
  /** the PDF this table was taken from */
  pdf?: Source;
  /** the pasted text this table was made from */
  text?: FromText;
};
const APP = "table";
const SAMPLE: Grid = [
  ["App", "Kategorie", "Modi", "Offline"],
  ["json", "dev", "6", "true"],
  ["tabellen", "files", "4", "true"],
  ["prozente & preise", "calc", "4", "true"],
  ["qr", "everyday", "2", "true"],
];
const initial = (mode: Mode = "edit"): St => ({
  mode,
  grid: SAMPLE,
  header: true,
  delim: ",",
  view: "grid",
  target: "json",
  types: true,
  shape: "objects",
  nest: false,
  table: "data",
});
const DELIMS: [string, string][] = [
  [",", ","],
  [";", ";"],
  ["\t", "Tab"],
  ["|", "|"],
];
const PAGE = 200;
const PICTURES = ["image/png", "image/jpeg", "image/webp", "image/avif"];
const isImage = (f: { blob: Blob }) => f.blob.type.startsWith("image/") && f.blob.type !== "image/svg+xml";

const strings = (g: unknown): Grid => square((Array.isArray(g) ? g : []).filter(Array.isArray).map((r) => r.map((c) => (typeof c === "string" ? c : String(c ?? "")))));
/** A PDF from storage: only with its file and at least one part that is a real table. */
function source(x: unknown): Source | undefined {
  const o = x as Partial<Source> | undefined;
  if (!(o?.blob instanceof Blob) || !Array.isArray(o.list)) return undefined;
  const list = o.list.filter((f) => f && typeof f === "object").map((f): Found => ({ kind: oneOf(f.kind, ["table", "text", "all"], "table"), page: Math.max(0, Math.trunc(Number(f.page)) || 0), pages: Math.max(1, Math.trunc(Number(f.pages)) || 1), title: String(f.title ?? ""), header: f.header !== false, grid: strings(f.grid), ...(Array.isArray(f.low) ? { low: f.low.map(String) } : {}) })).filter((f) => f.grid.length);
  if (!list.length) return undefined;
  return { blob: o.blob, name: String(o.name ?? "PDF"), pages: Math.max(1, Math.trunc(Number(o.pages)) || 1), list, pick: Number.isInteger(o.pick) && list[o.pick!] ? o.pick! : 0, show: o.show !== false };
}
/** "21,3" means a decimal comma; then cells are separated by semicolons and numbers read the German way. */
const commas = (g: Grid) => {
  const all = g.flat();
  return all.some((c) => /\d,\d{1,2}(?!\d)/.test(c)) && !all.some((c) => /(?<![\d.])\d+\.\d{1,2}(?![\d.])/.test(c));
};

export default function TableApp({ mode = "edit" }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const entry = (
    ["edit", "convert", "clean", "stats"].includes(mode) ? mode : "edit"
  ) as Mode;
  const docs = useDocuments<St>(APP, {
    // On "Text to table" every new document starts empty, which shows the field for the text.
    initial: () => (mode === "text" ? { ...initial("edit"), grid: [[""]] } : initial(entry)),
    migrate: (x) => {
      const o = { ...initial(entry), ...(x as Partial<St>) };
      return {
        ...o,
        mode: oneOf(o.mode, ["edit", "convert", "clean", "stats"], entry),
        target: oneOf(o.target, ["json", "csv", "markdown", "html", "latex", "sql"], "json"),
        view: oneOf(o.view, ["grid", "text"], "grid"),
        shape: oneOf(o.shape, ["objects", "arrays"], "objects"),
        delim: oneOf(o.delim, DELIMS.map((d) => d[0]), ","),
        raw: typeof o.raw === "string" ? o.raw : undefined,
        sort: undefined,
        grid: strings(Array.isArray(o.grid) ? o.grid : SAMPLE),
        pdf: source(o.pdf),
        text: typeof o.text?.raw === "string" ? { raw: o.text.raw.slice(0, MAX_TEXT), way: WAYS.find((w) => w === o.text!.way) } : undefined,
      };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) =>
    docs.store.set((o) => ({ ...o, ...p }), key);
  const setGrid = (g: Grid, key?: string) =>
    docs.store.set(
      (o) => ({ ...o, grid: g, raw: undefined, sort: undefined }),
      key,
    );

  // Semicolons separate cells where the comma is the decimal sign, whatever language the page is in.
  const nl = st.delim === ";" ? "de" : lang;
  const grid = useDeferredValue(st.grid);
  const kinds = useMemo(
    () =>
      (grid[0] ?? []).map((_, i) =>
        kindOf((st.header ? grid.slice(1) : grid).map((r) => r[i] ?? ""), nl),
      ),
    [grid, st.header, nl],
  );
  const rows = Math.max(0, st.grid.length - (st.header ? 1 : 0));
  const cols = st.grid[0]?.length ?? 0;

  const output = useMemo(() => {
    if (st.mode !== "convert") return "";
    if (st.target === "json")
      return toJson(grid, st.header, {
        types: st.types,
        shape: st.shape,
        nest: st.nest,
        lang: nl,
      });
    if (st.target === "csv") return toCsv(grid, st.delim);
    if (st.target === "markdown")
      return toMarkdown(
        grid,
        st.header,
        kinds.map((k) => (k === "integer" || k === "number" ? "r" : "l")),
      );
    if (st.target === "html") return toHtml(grid, st.header);
    if (st.target === "latex")
      return toLatex(
        grid,
        st.header,
        kinds.map((k) => (k === "integer" || k === "number" ? "r" : "l")),
      );
    return toSql(grid, st.header, st.table, nl);
  }, [
    grid,
    st.mode,
    st.target,
    st.header,
    st.types,
    st.shape,
    st.nest,
    st.delim,
    st.table,
    kinds,
    nl,
  ]);

  const [reading, setReading] = useState<{ i: number; of: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  const openPdfFile = async (f: { name: string; blob: Blob }) => {
    // A file dropped on the drop area reaches the frame around it as well.
    if (busy.current) return;
    busy.current = true;
    const before = docs.active;
    setProblem(null);
    setReading({ i: 1, of: 1 });
    let doc: Awaited<ReturnType<typeof openWithFonts>> | undefined;
    try {
      let pages = 1;
      let blob = f.blob;
      // A picture is read as it is; a PDF first shows whether it holds text at all.
      const fromPicture = async (px?: number) => {
        const { readPicture } = await import("@/apps/scan/read");
        const r = await readPicture(blob, px ? { px } : undefined, (i, of) => setReading({ i, of }));
        blob = r.blob;
        return tablesIn(r.pages, s.names);
      };
      let px = 0;
      if (isImage(f)) ({ blob, px } = await imageToPdf(f.blob));
      const list = px ? await fromPicture(px) : await readPdf(
        async () => {
          doc = await openWithFonts(f.blob);
          pages = doc.numPages;
          return doc;
        },
        s.names,
        (i, of) => setReading({ i, of }),
      ).catch((e) => {
        if (e instanceof PdfProblem && e.why === "scan") return fromPicture();
        throw e;
      });
      const pick = best(list);
      docs.store.newDoc(
        {
          ...initial("edit"),
          grid: list[pick].grid,
          header: list[pick].header,
          delim: commas(list[pick].grid) ? ";" : ",",
          pdf: { blob, name: f.name, pages: Math.min(pages, MAX_PAGES), list, pick, show: matchMedia("(min-width: 1024px)").matches },
        },
        f.name.replace(/\.[a-z0-9]{2,5}$/i, ""),
      );
      if (before.updated === 0) docs.store.dropDraft(before.id);
      if (pages > MAX_PAGES) setProblem(s.pdf.cut(MAX_PAGES));
    } catch (e) {
      setProblem(s.pdf.problem[e instanceof PdfProblem ? e.why : "broken"](f.name));
    } finally {
      void doc?.loadingTask.destroy();
      busy.current = false;
      setReading(null);
    }
  };
  /** Another part of the PDF. Corrections made to the current one stay with it. */
  const pickPart = (i: number) =>
    docs.store.set((o) => {
      if (!o.pdf?.list[i]) return o;
      const list = o.pdf.list.with(o.pdf.pick, { ...o.pdf.list[o.pdf.pick], grid: o.grid, header: o.header });
      return { ...o, pdf: { ...o.pdf, list, pick: i }, grid: list[i].grid, header: list[i].header, delim: commas(list[i].grid) ? ";" : ",", raw: undefined, sort: undefined };
    });

  /** The table for a text, divided the given way or the most likely one. */
  const fromText = (raw: string, way?: FromText["way"]): Partial<St> => {
    const list = splitText(raw, { ...s.names, kinds: s.fromText.kinds, column: s.newCol });
    const hit = list.find((x) => x.way === way) ?? list[0];
    const g = hit?.grid ?? [[""]];
    return { text: { raw, way: hit?.way === way ? way : undefined }, grid: g, header: hit?.header ?? true, delim: commas(g) ? ";" : ",", raw: undefined, sort: undefined };
  };
  // The page "Text to table" starts with an empty field instead of the example table.
  const wantsText = mode === "text" && !st.text && !st.grid.flat().join("");
  const text = st.text ?? (wantsText ? { raw: "" } : undefined);
  const splits = useMemo(() => (text?.raw.trim() ? splitText(text.raw, { ...s.names, kinds: s.fromText.kinds, column: s.newCol }) : []), [text?.raw, s]);
  const split = splits.find((x) => x.way === text?.way) ?? splits[0];
  const blank = !!text && !split;

  const onOpen = async (f: FileIn) => {
    const name = f.name.replace(/\.[^.]+$/, "");
    if (f.blob && (f.mime === "application/pdf" || /\.pdf$/i.test(f.name) || isImage({ blob: f.blob }))) return openPdfFile({ name: f.name, blob: f.blob });
    if (f.blob && /sheet|excel|\.xlsx$/i.test(f.mime + f.name)) {
      const g = await fromXlsx(f.blob); // throws for damaged files, AppFrame says so
      docs.store.newDoc(
        { ...initial(st.mode), grid: g.length ? g : [[""]] },
        name,
      );
      return;
    }
    if (mode === "text" && !/\.(csv|tsv|json)$/i.test(f.name)) return void docs.store.newDoc({ ...initial("edit"), ...fromText(f.text) }, name);
    const { grid: g, delim } = parseAny(f.text);
    docs.store.newDoc(
      { ...initial(st.mode), grid: g.length ? g : [[""]], delim },
      name,
    );
  };

  const fileBase = (docs.active.title || "tabelle").replace(/[^\p{L}\p{N}_.-]+/gu, "-");
  const saveWord = () => downloadBlob(toDocx([{ grid: st.grid, header: st.header }], nl), `${fileBase}.docx`);
  // A report often holds many tables; what was changed in one of them is kept in the list when another is picked.
  const allTables = (st.pdf?.list ?? []).map((f, i) => (i === st.pdf!.pick ? { ...f, grid: st.grid, header: st.header } : f)).filter((f) => f.kind === "table");
  const saveAllWord = () => downloadBlob(toDocx(allTables, nl), `${fileBase}.docx`);
  const saveExcel = () => downloadBlob(toXlsx(st.grid, st.header, nl), `${fileBase}.xlsx`);
  // The page "PDF to table" asks for a PDF first; the example table would only be in the way.
  const wantsPdf = mode === "pdf" && !st.pdf;
  const EXT: Record<Target, [string, string]> = {
    json: ["json", "application/json"],
    csv: ["csv", "text/csv"],
    markdown: ["md", "text/markdown"],
    html: ["html", "text/html"],
    latex: ["tex", "text/x-tex"],
    sql: ["sql", "application/sql"],
  };

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={[
        "text/csv",
        "text/tab-separated-values",
        "application/json",
        "text/markdown",
        "text/plain",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".csv",
        ".tsv",
        ".json",
        ".md",
        ".txt",
        ".xlsx",
        "application/pdf",
        ".pdf",
        ...PICTURES,
      ]}
      onOpen={onOpen}
      share={() => ({ ...st, pdf: undefined })}
      shareSettings={() => ({
        mode: st.mode,
        header: st.header,
        delim: st.delim,
        target: st.target,
        types: st.types,
        shape: st.shape,
        nest: st.nest,
        table: st.table,
      })}
      next={rows && !blank && !(wantsPdf && !docs.active.updated) ? "table" : null}
      toTray={() =>
        !blank && (rows || cols)
          ? {
              name: `${fileBase}.csv`,
              mime: "text/csv",
              text: toCsv(st.grid, st.delim),
            }
          : null
      }
      autoTitle={(x) =>
        x.grid[0] && !(blank && x === st)
          ? x.grid[0].filter(Boolean).slice(0, 3).join(", ").slice(0, 28)
          : null
      }
      exports={blank ? [] : [
        {
          id: "csv",
          label: "CSV (.csv)",
          run: () =>
            downloadText(
              toCsv(st.grid, st.delim === "\t" ? "," : st.delim),
              `${fileBase}.csv`,
              "text/csv",
            ),
        },
        {
          id: "xlsx",
          label: "Excel (.xlsx)",
          run: saveExcel,
        },
        { id: "docx", label: "Word (.docx)", run: saveWord },
        ...(allTables.length > 1 ? [{ id: "docx-all", label: s.pdf.wordAll(allTables.length), run: saveAllWord }] : []),
        {
          id: "tsv",
          label: "TSV (.tsv)",
          run: () =>
            downloadText(
              toCsv(st.grid, "\t"),
              `${fileBase}.tsv`,
              "text/tab-separated-values",
            ),
        },
        {
          id: "json",
          label: "JSON (.json)",
          run: () =>
            downloadText(
              toJson(st.grid, st.header, {
                types: st.types,
                shape: st.shape,
                nest: st.nest,
                lang: nl,
              }),
              `${fileBase}.json`,
              "application/json",
            ),
        },
        {
          id: "md",
          label: "Markdown (.md)",
          run: () =>
            downloadText(
              toMarkdown(
                st.grid,
                st.header,
                kinds.map((k) =>
                  k === "integer" || k === "number" ? "r" : "l",
                ),
              ),
              `${fileBase}.md`,
              "text/markdown",
            ),
        },
        {
          id: "sql",
          label: "SQL (.sql)",
          run: () =>
            downloadText(
              toSql(st.grid, st.header, st.table, nl),
              `${fileBase}.sql`,
              "application/sql",
            ),
        },
      ]}
      commands={[
        ...(Object.keys(s.modes) as Mode[]).map((m) => ({
          id: `mode-${m}`,
          label: `${s.mode}: ${s.modes[m]}`,
          run: () => patch({ mode: m }),
        })),
        {
          id: "add-row",
          label: s.addRow,
          run: () => setGrid([...st.grid, Array(Math.max(1, cols)).fill("")]),
        },
        {
          id: "add-col",
          label: s.addCol,
          run: () =>
            setGrid(
              st.grid.map((r, y) => [
                ...r,
                y === 0 && st.header ? s.newCol(cols + 1) : "",
              ]),
            ),
        },
      ]}
      settings={
        <>
          <Checkbox
            label={s.header}
            checked={st.header}
            onChange={(e) => patch({ header: e.target.checked })}
          />
          <label className="flex items-center justify-between gap-3 text-sm">
            {s.delim}
            <Select
              value={st.delim}
              onChange={(e) => patch({ delim: e.target.value, raw: undefined })}
              className="h-9 w-28"
            >
              {DELIMS.map(([v, l]) => (
                <option key={l} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </label>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p role="status" className={reading ? "flex items-center gap-2 text-sm font-medium" : "sr-only"}>
          {reading && (
            <>
              <Loader2 size={16} className="animate-spin text-cat" aria-hidden />
              {s.pdf.reading(reading.i, reading.of)}
            </>
          )}
        </p>
        {problem && <ErrorNote>{problem}</ErrorNote>}
        {wantsPdf && (
          <Dropzone accept={["application/pdf", ".pdf", ...PICTURES].join()} multiple={false} compact={docs.active.updated > 0} hint={s.pdf.drop} onFiles={([f]) => f && openPdfFile({ name: f.name, blob: f })} />
        )}
        {wantsPdf && !docs.active.updated ? null : (
          <>
        {mode === "text" && !text && (
          <Button className="self-start" onClick={() => docs.store.newDoc()}>
            <Plus size={16} aria-hidden />
            {s.fromText.another}
          </Button>
        )}
        {!blank && <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label={s.mode}
            value={st.mode}
            onChange={(m) => patch({ mode: m })}
            options={(Object.keys(s.modes) as Mode[]).map((m) => ({
              value: m,
              label: s.modes[m],
            }))}
          />
          <span className="text-sm text-muted" role="status">
            {s.size(rows, cols)}
          </span>
        </div>}

        {st.pdf && (
          <SourceBar
            src={st.pdf}
            s={s}
            onPick={pickPart}
            onShow={() => docs.store.setQuiet((o) => (o.pdf ? { ...o, pdf: { ...o.pdf, show: !o.pdf.show } } : o))}
            onWord={saveWord}
            onExcel={saveExcel}
          />
        )}
        {split && (
          <TextBar list={splits} way={split.way} s={s} onWay={(w) => docs.store.set((o) => ({ ...o, ...fromText(o.text?.raw ?? "", w) }))} onWord={saveWord} onExcel={saveExcel} />
        )}
        {(st.mode === "edit" || blank) && (
          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-4", (st.pdf?.show || split) && "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}>
            {st.pdf?.show && <Original key={`${docs.active.id}:${st.pdf.pick}`} src={st.pdf} s={s} />}
            {text && <TextField raw={text.raw} left={split?.left ?? 0} small={!blank} s={s} onChange={(raw) => docs.store.set((o) => ({ ...o, ...fromText(raw, o.text?.way) }), "text")} />}
            {!blank && <Editor
              st={st}
              s={s}
              lang={nl}
              kinds={kinds}
              patch={patch}
              setGrid={setGrid}
            />}
          </div>
        )}

        {st.mode === "convert" && (
          <>
            <Toolbar>
              <Segmented
                size="sm"
                label={s.target}
                value={st.target}
                onChange={(v) => patch({ target: v })}
                options={(
                  ["json", "csv", "markdown", "html", "latex", "sql"] as Target[]
                ).map((v) => ({ value: v, label: s.targets[v] }))}
              />
              {st.target === "json" && (
                <>
                  <Segmented
                    size="sm"
                    label={s.shape}
                    value={st.shape}
                    onChange={(v) => patch({ shape: v })}
                    options={[
                      { value: "objects", label: s.objects },
                      { value: "arrays", label: s.arrays },
                    ]}
                  />
                  <Checkbox
                    label={s.types}
                    checked={st.types}
                    onChange={(e) => patch({ types: e.target.checked })}
                  />
                  <Checkbox
                    label={s.nest}
                    checked={st.nest}
                    onChange={(e) => patch({ nest: e.target.checked })}
                  />
                </>
              )}
              {st.target === "csv" && (
                <label className="flex items-center gap-2 text-sm text-muted">
                  {s.delim}
                  <Select
                    value={st.delim}
                    onChange={(e) => patch({ delim: e.target.value })}
                    className="h-9 w-24"
                  >
                    {DELIMS.map(([v, l]) => (
                      <option key={l} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              {st.target === "sql" && (
                <label className="flex items-center gap-2 text-sm text-muted">
                  {s.tableName}
                  <Input
                    value={st.table}
                    onChange={(e) => patch({ table: e.target.value }, "table")}
                    className="h-9 w-40 font-mono"
                  />
                </label>
              )}
            </Toolbar>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <Panel
                title={s.input}
                titleFor="tbl-in"
                meta={<span className="hidden sm:inline">{s.textHint}</span>}
              >
                <textarea
                  id="tbl-in"
                  spellCheck={false}
                  value={st.raw ?? toCsv(st.grid, st.delim)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const { grid: g2, delim } = parseAny(raw);
                    patch({ raw, grid: g2, delim, sort: undefined }, "raw");
                  }}
                  className="code-area block h-[420px] w-full resize-y bg-surface p-4 outline-none lg:h-[520px]"
                />
              </Panel>
              <Panel
                kind="output"
                title={s.targets[st.target]}
                meta={<span>{s.size(rows, cols)}</span>}
                actions={
                  <>
                    <Button
                      size="sm"
                      onClick={() =>
                        downloadText(
                          output,
                          `${fileBase}.${EXT[st.target][0]}`,
                          EXT[st.target][1],
                        )
                      }
                    >
                      {s.download}
                    </Button>
                    <CopyButton size="sm" text={output} />
                  </>
                }
              >
                <pre tabIndex={0} aria-label={s.targets[st.target]} role="region" className="code-area h-[420px] overflow-auto p-4 lg:h-[520px]">
                  {output}
                </pre>
              </Panel>
            </div>
          </>
        )}

        {st.mode === "clean" && <Clean st={st} s={s} setGrid={setGrid} />}
        {st.mode === "stats" && (
          <Stats grid={grid} header={st.header} s={s} lang={lang} nl={nl} />
        )}
          </>
        )}
      </div>
    </AppFrame>
  );
}

type Strings = (typeof S)["en"];

function Editor({
  st,
  s,
  lang,
  kinds,
  patch,
  setGrid,
}: {
  st: St;
  s: Strings;
  lang: string;
  kinds: string[];
  patch: (p: Partial<St>, key?: string) => void;
  setGrid: (g: Grid, key?: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const g = st.grid;
  const cols = g[0]?.length ?? 0;
  const start = st.header ? 1 : 0;
  const q = filter.trim().toLowerCase();
  const visible: number[] = [];
  for (let y = start; y < g.length && visible.length < limit; y++)
    if (!q || g[y].some((c) => c.toLowerCase().includes(q))) visible.push(y);
  const matches = q
    ? g.slice(start).filter((r) => r.some((c) => c.toLowerCase().includes(q)))
        .length
    : g.length - start;

  const setCell = (y: number, x: number, v: string) => {
    setGrid(g.with(y, g[y].with(x, v)), `cell:${y}:${x}`);
  };
  /** Pasting several cells (from Excel, Numbers, Sheets) spreads them from the current cell. */
  const pasteAt = (y: number, x: number, text: string) => {
    const block = parseCsv(
      text.replace(/\r?\n$/, ""),
      text.includes("\t") ? "\t" : parseAny(text).delim,
    );
    const next = g.map((r) => r.slice());
    block.forEach((r, dy) =>
      r.forEach((c, dx) => {
        while (next.length <= y + dy) next.push([]);
        next[y + dy][x + dx] = c;
      }),
    );
    setGrid(square(next.map((r) => Array.from(r, (c) => c ?? ""))));
  };
  const sort = (x: number) => {
    const dir: 1 | -1 = st.sort?.col === x && st.sort.dir === 1 ? -1 : 1;
    patch({
      grid: sortBy(g, st.header, x, dir, lang),
      sort: { col: x, dir },
      raw: undefined,
    });
  };
  const removeCol = (x: number) =>
    setGrid(
      g
        .map((r) => r.filter((_, i) => i !== x))
        .filter((r) => r.length || g.length === 1),
    );
  const removeRow = (y: number) => setGrid(g.filter((_, i) => i !== y));
  const numeric = (x: number) =>
    kinds[x] === "integer" || kinds[x] === "number";

  // Next to the original only what is needed for correcting; hiding it brings the rest back.
  const fitted = !!st.pdf || !!st.text;
  const beside = (!!st.pdf?.show || !!st.text) && st.view === "grid" && !q;
  const size = (x: number) => (fitted ? Math.min(24, Math.max(6, ...g.slice(0, 200).map((r) => r[x]?.length ?? 0))) : undefined);
  // Sentences from a PDF have to be readable to be compared, so they wrap.
  const low = st.pdf?.list[st.pdf.pick]?.low ?? [];
  const unsure = (c: string) => low.some((w) => holds(c, w));
  const long = (g[0] ?? []).map((_, x) => fitted && g.some((r, y) => y >= start && (r[x]?.length ?? 0) > 28));

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Toolbar className={beside ? "py-2" : undefined}>
        {!beside && <Segmented
          size="sm"
          label={s.view}
          value={st.view}
          onChange={(v) => patch({ view: v, raw: undefined })}
          options={[
            { value: "grid", label: s.views.grid },
            { value: "text", label: s.views.text },
          ]}
        />}
        {st.view === "grid" && (
          <>
            {!beside && <label className="relative flex items-center">
              <Search
                size={16}
                aria-hidden
                className="pointer-events-none absolute left-3 text-subtle"
              />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={s.filter}
                aria-label={s.filter}
                className="h-9 w-56 pl-9"
              />
            </label>}
            {q && (
              <span className="text-sm text-muted">{s.matches(matches)}</span>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() =>
                  setGrid([...g, Array(Math.max(1, cols)).fill("")])
                }
              >
                <Plus size={16} aria-hidden />
                {s.addRow}
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setGrid(
                    (g.length ? g : [[]]).map((r, y) => [
                      ...r,
                      y === 0 && st.header ? s.newCol(cols + 1) : "",
                    ]),
                  )
                }
              >
                <Plus size={16} aria-hidden />
                {s.addCol}
              </Button>
            </div>
          </>
        )}
      </Toolbar>

      {st.view === "text" ? (
        <Panel
          title={s.views.text}
          titleFor="tbl-raw"
          meta={<span>{s.textHint}</span>}
        >
          <textarea
            id="tbl-raw"
            spellCheck={false}
            value={st.raw ?? toCsv(g, st.delim)}
            onChange={(e) => {
              const raw = e.target.value;
              const { grid, delim } = parseAny(raw);
              patch({ raw, grid, delim, sort: undefined }, "raw");
            }}
            className="code-area block h-[420px] w-full resize-y bg-surface p-4 outline-none lg:h-[520px]"
          />
        </Panel>
      ) : (
        <div tabIndex={0} role="region" aria-label={s.input} className="max-h-[620px] overflow-auto rounded-md border border-line bg-surface">
          <table className="tbl w-full border-separate border-spacing-0 text-[14px]">
            {g[0] && (
              <thead className="sticky top-0 z-10">
                <tr>
                  <td className="w-10 border-b border-line bg-surface-2" />
                  {g[0].map((c, x) => (
                    <th
                      key={x}
                      className={cn("group border-b border-l border-line bg-surface-2 p-0 text-left", !fitted && "min-w-[140px]")}
                    >
                      <div className="flex items-center">
                        {!st.header ? (
                          <span className="flex h-10 min-w-0 flex-1 items-center px-3 font-semibold text-muted">
                            {colName(x)}
                          </span>
                        ) : (
                        <input
                          value={c}
                          size={fitted ? Math.max(4, Math.min(20, c.length)) : undefined}
                          onChange={(e) => setCell(0, x, e.target.value)}
                          onPaste={(e) => {
                            const t = e.clipboardData.getData("text");
                            if (/[\t\n]/.test(t)) {
                              e.preventDefault();
                              pasteAt(0, x, t);
                            }
                          }}
                          aria-label={s.colLabel(colName(x))}
                          title={unsure(c) ? s.pdf.unsure : undefined}
                          className={cn("h-10 min-w-0 flex-1 bg-transparent px-3 font-semibold outline-none focus:bg-cat-tint", unsure(c) && MARK)}
                        />
                        )}
                        <button
                          type="button"
                          onClick={() => sort(x)}
                          aria-label={s.sortBy((st.header && c) || colName(x))}
                          title={s.sortBy((st.header && c) || colName(x))}
                          className="grid size-8 place-items-center rounded-sm text-subtle hover:text-ink"
                        >
                          {st.sort?.col === x ? (
                            st.sort.dir === 1 ? (
                              <ArrowUp size={15} />
                            ) : (
                              <ArrowDown size={15} />
                            )
                          ) : (
                            <ArrowUpDown size={15} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeCol(x)}
                          aria-label={s.removeCol((st.header && c) || colName(x))}
                          title={s.removeCol((st.header && c) || colName(x))}
                          className="mr-1 grid size-8 place-items-center rounded-sm text-subtle opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:text-err"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {visible.map((y) => (
                <tr key={y} className="group">
                  <td className="relative w-10 border-b border-line bg-surface-2 px-2 text-right font-mono text-[12px] text-subtle tabular-nums">
                    <span className="group-hover:invisible group-focus-within:has-[+:focus-visible]:invisible [@media(hover:none)]:invisible">
                      {y - start + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeRow(y)}
                      aria-label={s.removeRow(y - start + 1)}
                      className="absolute inset-0 grid place-items-center text-subtle opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:text-err"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                  {g[y].map((c, x) => (
                    <td
                      key={x}
                      className={cn("border-b border-l border-line p-0", long[x] ? "w-[70%] min-w-[260px]" : !st.pdf && "min-w-[140px]")}
                    >
                      <Cell
                        long={long[x]}
                        mark={unsure(c)}
                        size={size(x)}
                        value={c}
                        onChange={(e) => setCell(y, x, e.target.value)}
                        onPaste={(e) => {
                          const t = e.clipboardData.getData("text");
                          if (/[\t\n]/.test(t)) {
                            e.preventDefault();
                            pasteAt(y, x, t);
                          }
                        }}
                        aria-label={s.cellLabel(colName(x), y - start + 1)}
                        className={cn(
                          "h-9 w-full bg-transparent px-3 outline-none focus:bg-cat-tint",
                          numeric(x) && "text-right font-mono tabular-nums",
                        )}
                        title={unsure(c) ? s.pdf.unsure : undefined}
                        aria-description={unsure(c) ? s.pdf.unsure : undefined}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && (
            <p className="p-6 text-muted">{q ? s.noMatch : s.empty}</p>
          )}
          {matches > visible.length && (
            <div className="border-t border-line p-3 text-center">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setLimit((l) => l + PAGE)}
              >
                {s.more(matches - visible.length)}
              </Button>
            </div>
          )}
        </div>
      )}
      {!st.text && <p className="text-[13px] text-muted">{!st.pdf ? s.pasteHint : st.pdf.list[st.pdf.pick]?.kind === "table" ? s.pdf.compare : s.pdf.check}
        {low.length > 0 && (st.grid.some((r) => r.some(unsure)) ? ` ${s.pdf.marked}` : "")}
      </p>}
    </div>
  );
}

const MARK = "bg-warn-soft shadow-[inset_0_-2px_0_var(--warn)]";
/** A field of one line, or one that grows with its text: the hidden copy gives the height. */
function Cell({ long, size, mark, className, ...props }: { long: boolean; /** read from a picture, and not sure */ mark: boolean; size?: number; value: string; className: string } & Pick<React.ComponentProps<"input">, "aria-label" | "aria-description" | "title"> & { onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void; onPaste: (e: React.ClipboardEvent) => void }) {
  if (!long) return <input {...props} size={size} className={cn(className, mark && MARK)} />;
  return (
    <div className="grid leading-snug">
      <span aria-hidden className="invisible col-start-1 row-start-1 min-h-9 px-3 py-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{props.value + " "}</span>
      <textarea {...props} rows={1} className={cn("col-start-1 row-start-1 h-full w-full resize-none overflow-hidden bg-transparent px-3 py-2 outline-none [overflow-wrap:anywhere] focus:bg-cat-tint", mark && MARK)} />
    </div>
  );
}

function Clean({
  st,
  s,
  setGrid,
}: {
  st: St;
  s: Strings;
  setGrid: (g: Grid) => void;
}) {
  const [find, setFind] = useState("");
  const [repl, setRepl] = useState("");
  const [re, setRe] = useState(false);
  const counts = useMemo(
    () => cleanCounts(st.grid, st.header),
    [st.grid, st.header],
  );
  let rx: RegExp | null = null;
  try {
    rx = find
      ? new RegExp(re ? find : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")
      : null;
  } catch {
    rx = null;
  }
  const hits = rx
    ? st.grid.reduce(
        (n, r) => n + r.reduce((m, c) => m + (c.match(rx!)?.length ?? 0), 0),
        0,
      )
    : 0;
  const ops: [keyof typeof counts, string, string][] = [
    ["trim", s.ops.trim, s.units.cells],
    ["emptyRows", s.ops.emptyRows, s.units.rows],
    ["emptyCols", s.ops.emptyCols, s.units.cols],
    ["dupes", s.ops.dupes, s.units.rows],
    ["fillDown", s.ops.fillDown, s.units.cells],
    ["transpose", s.ops.transpose, ""],
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={s.cleanTitle}>
        <ul className="flex flex-col">
          {ops.map(([k, label, unit]) => (
            <li
              key={k}
              className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{label}</p>
                <p className="text-[13px] text-muted">
                  {k === "transpose"
                    ? s.transposeHint
                    : counts[k]
                      ? `${counts[k]} ${unit}`
                      : s.nothing}
                </p>
              </div>
              <Button
                size="sm"
                disabled={!counts[k]}
                onClick={() =>
                  setGrid(
                    k === "dupes" || k === "fillDown"
                      ? cleaners[k](st.grid, st.header)
                      : cleaners[k](st.grid),
                  )
                }
              >
                {s.apply}
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={s.replaceTitle}>
        <div className="flex flex-col gap-3 p-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {s.find}
            <Input
              value={find}
              onChange={(e) => setFind(e.target.value)}
              className="font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {s.replaceWith}
            <Input
              value={repl}
              onChange={(e) => setRepl(e.target.value)}
              className="font-mono"
            />
          </label>
          <Checkbox
            label={s.regex}
            checked={re}
            onChange={(e) => setRe(e.target.checked)}
          />
          <div className="flex items-center gap-3">
            <Button
              disabled={!hits}
              onClick={() =>
                rx &&
                setGrid(st.grid.map((r) => r.map((c) => (re ? c.replace(rx!, repl) : c.replace(rx!, () => repl)))))
              }
            >
              {s.replaceAll}
            </Button>
            <span className="text-sm text-muted" role="status">
              {find ? (rx ? s.hits(hits) : s.badRegex) : ""}
            </span>
          </div>
          <p className="text-[13px] text-muted">{s.undoHint}</p>
        </div>
      </Panel>
    </div>
  );
}

function Stats({
  grid,
  header,
  s,
  lang,
  nl,
}: {
  grid: Grid;
  header: boolean;
  s: Strings;
  lang: string;
  nl: string;
}) {
  const cols = useMemo(() => stats(grid, header, nl), [grid, header, nl]);
  // Two decimals are enough from 1 upwards; smaller values keep four digits so 0.0012 is not "0".
  const big = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const small = new Intl.NumberFormat(lang, { maximumSignificantDigits: 4 });
  const f = { format: (n: number) => (n && Math.abs(n) < 1 ? small : big).format(n) };
  if (!cols.length) return <p className="text-muted">{s.empty}</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {cols.map((c, i) => (
        <section
          key={i}
          className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="truncate text-[17px] font-bold">{c.name}</h2>
            <span className="shrink-0 rounded-[6px] bg-cat-tint px-2 py-0.5 text-[13px] font-medium text-cat">
              {s.kinds[c.kind]}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label={s.filled} value={f.format(c.filled)} />
            <Stat label={s.emptyCells} value={f.format(c.empty)} />
            <Stat label={s.unique} value={f.format(c.unique)} />
          </div>
          {c.sum != null ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {(
                [
                  ["sum", c.sum],
                  ["mean", c.mean],
                  ["median", c.median],
                  ["min", c.min],
                  ["max", c.max],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{s.agg[k]}</dt>
                  <dd className="text-right font-mono tabular-nums">
                    {v == null ? "–" : f.format(v)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            c.top.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="text-[13px] font-semibold text-muted">{s.top}</p>
                {c.top.map(([v, n]) => (
                  <div key={v} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{v}</span>
                    <span
                      className="h-1.5 rounded-full bg-cat"
                      style={{
                        width: `${Math.max(6, (n / c.top[0][1]) * 80)}px`,
                      }}
                      aria-hidden
                    />
                    <span className="w-8 text-right font-mono text-[13px] tabular-nums">
                      {n}
                    </span>
                  </div>
                ))}
              </div>
            )
          )}
        </section>
      ))}
    </div>
  );
}
