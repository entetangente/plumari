"use client";

import { useState } from "react";
import { isObj, kind, pathOf } from "./core";

/** Tokenise JSON text into coloured spans. Works on formatted and minified output. */
export function highlightJson(json: string) {
  const out: React.ReactNode[] = [];
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(json))) {
    if (m.index > last) out.push(json.slice(last, m.index));
    if (m[1]) {
      if (m[2]) out.push(<span key={k++} className="tok-key">{m[1]}</span>, <span key={k++} className="tok-pun">{m[2]}</span>);
      else out.push(<span key={k++} className="tok-str">{m[1]}</span>);
    } else if (m[3]) out.push(<span key={k++} className="tok-num">{m[3]}</span>);
    else if (m[4]) out.push(<span key={k++} className="tok-lit">{m[4]}</span>);
    else if (m[5]) out.push(<span key={k++} className="tok-pun">{m[5]}</span>);
    last = re.lastIndex;
  }
  if (last < json.length) out.push(json.slice(last));
  return out;
}

const MAX_LINES = 4000;

/** Read-only code with line numbers. JSON gets colours, other languages stay plain. */
export function Code({ text, json = false, wrap = false, label, className }: { text: string; json?: boolean; wrap?: boolean; label: string; className?: string }) {
  const lines = text.replace(/\n$/, "").split("\n");
  const shown = lines.length > MAX_LINES ? lines.slice(0, MAX_LINES) : lines;
  const color = json && text.length < 400_000;
  return (
    <pre className={`code-area overflow-auto py-4 pr-4 ${className ?? ""}`} tabIndex={0} aria-label={label}>
      {wrap ? (
        <code className="block pl-4 break-all whitespace-pre-wrap">{color ? highlightJson(text) : text}</code>
      ) : (
        <code className="grid grid-cols-[auto_1fr]">
          {shown.map((l, i) => (
            <span key={i} className="contents">
              <span aria-hidden className="w-12 pr-4 text-right text-subtle select-none">{i + 1}</span>
              <span>{color ? highlightJson(l) : l}{"\n"}</span>
            </span>
          ))}
          {lines.length > MAX_LINES && <span className="col-start-2 text-muted">… {lines.length - MAX_LINES} more lines (download to see all)</span>}
        </code>
      )}
    </pre>
  );
}

function Scalar({ v }: { v: unknown }) {
  const k = kind(v);
  const cls = k === "string" ? "tok-str" : k === "number" ? "tok-num" : "tok-lit";
  const s = JSON.stringify(v);
  return <span className={cls}>{s.length > 140 ? s.slice(0, 140) + "…\"" : s}</span>;
}

const PAGE = 200;

function Node({ name, v, path, depth, onPick, pickLabel }: { name: React.ReactNode; v: unknown; path: (string | number)[]; depth: number; onPick?: (p: string) => void; pickLabel: string }) {
  const [limit, setLimit] = useState(PAGE);
  const entries: [string | number, unknown][] = Array.isArray(v) ? v.map((x, i) => [i, x]) : isObj(v) ? Object.entries(v) : [];
  const keyEl = (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        onPick?.(pathOf(path));
      }}
      title={`${pathOf(path)} · ${pickLabel}`}
      className="rounded-[4px] px-0.5 tok-key hover:bg-cat-tint hover:underline"
    >
      {name}
    </button>
  );
  if (!Array.isArray(v) && !isObj(v)) {
    return (
      <li className="py-0.5 pl-5">
        {keyEl}
        <span className="tok-pun">: </span>
        <Scalar v={v} />
      </li>
    );
  }
  const count = entries.length;
  return (
    <li className="py-0.5">
      <details open={depth < 2} className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1 marker:hidden">
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-90"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>
          {keyEl}
          <span className="text-[12px] text-muted">{Array.isArray(v) ? `[${count}]` : `{${count}}`}</span>
        </summary>
        <ul className="ml-[7px] border-l border-line pl-2">
          {entries.slice(0, limit).map(([k, x]) => (
            <Node key={k} name={typeof k === "number" ? k : k} v={x} path={[...path, k]} depth={depth + 1} onPick={onPick} pickLabel={pickLabel} />
          ))}
          {count > limit && (
            <li className="py-1 pl-5">
              <button type="button" className="text-sm text-primary hover:underline" onClick={() => setLimit((l) => l + PAGE * 5)}>
                + {count - limit}
              </button>
            </li>
          )}
        </ul>
      </details>
    </li>
  );
}

export function Tree({ value, onPick, pickLabel, className }: { value: unknown; onPick?: (p: string) => void; pickLabel: string; className?: string }) {
  return (
    <div className={`code-area overflow-auto p-4 ${className ?? ""}`}>
      <ul>
        <Node name="$" v={value} path={[]} depth={0} onPick={onPick} pickLabel={pickLabel} />
      </ul>
    </div>
  );
}

/** Array of objects (or object of objects) as a table. Nested values stay JSON. */
export function tableRows(v: unknown): { cols: string[]; rows: [string, Record<string, unknown>][] } | null {
  let rows: [string, Record<string, unknown>][] = [];
  if (Array.isArray(v) && v.length && v.every(isObj)) rows = v.map((r, i) => [String(i), r as Record<string, unknown>]);
  else if (isObj(v) && Object.values(v).length && Object.values(v).every(isObj)) rows = Object.entries(v) as [string, Record<string, unknown>][];
  else if (isObj(v)) {
    const arr = Object.entries(v).find(([, x]) => Array.isArray(x) && x.length && x.every(isObj));
    if (!arr) return null;
    rows = (arr[1] as Record<string, unknown>[]).map((r, i) => [String(i), r]);
  } else return null;
  const cols: string[] = [];
  rows.forEach(([, r]) => Object.keys(r).forEach((k) => !cols.includes(k) && cols.push(k)));
  return { cols, rows };
}

export function Table({ value, empty, className }: { value: unknown; empty: string; className?: string }) {
  const t = tableRows(value);
  if (!t) return <p className={`flex items-center justify-center p-6 text-center text-muted ${className ?? ""}`}>{empty}</p>;
  return (
    <div className={`overflow-auto ${className ?? ""}`}>
      <table className="w-full border-collapse text-left font-mono text-[13px]">
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            <th scope="col" className="border-b border-line px-3 py-2 text-muted">#</th>
            {t.cols.map((c) => (
              <th key={c} scope="col" className="border-b border-line px-3 py-2 font-semibold whitespace-nowrap">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.slice(0, 1000).map(([k, r]) => (
            <tr key={k} className="even:bg-surface-2/50 hover:bg-cat-tint">
              <th scope="row" className="border-b border-line px-3 py-1.5 font-normal text-muted">{k}</th>
              {t.cols.map((c) => (
                <td key={c} className="max-w-[320px] truncate border-b border-line px-3 py-1.5" title={typeof r[c] === "object" ? JSON.stringify(r[c]) : undefined}>
                  {Object.hasOwn(r, c) ? <Scalar v={typeof r[c] === "object" && r[c] !== null ? JSON.stringify(r[c]) : r[c]} /> : <span className="text-subtle">·</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
