"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FilePlus2, Loader2, X } from "lucide-react";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { formatBytes } from "@/lib/utils";
import { build, type PFile, type PPage } from "./lib";
import type { Level, ShrinkOut } from "./shrink";
import type { ShrinkJob } from "./worker";

export const LEVELS: Level[] = ["high", "medium", "small", "max"];

const S = {
  en: {
    how: "How small?", levels: { high: "Best quality", medium: "Balanced", small: "Very small", max: "At most …" }, mb: "Size limit in MB", badMb: "Enter a number, for example 10.",
    files: (n: number) => `${n} ${n === 1 ? "file" : "files"}`, add: "Add PDFs or images", remove: "Remove", save: "Download PDF", zip: "Download all as ZIP",
    smaller: (a: string, b: string, p: number) => `${a} → ${b}, ${p}% smaller`, same: (a: string) => `${a}, already as small as it gets here`, fits: (a: string) => `${a}, already below the limit`,
    miss: (b: string) => `Does not fit the limit. ${b} is the smallest plumari can make it.`, fail: "This PDF could not be made smaller. The original stays as it is.", busy: (p: number) => `Making it smaller, ${p}%`,
    signed: "This PDF is digitally signed. The signature is no longer valid in the smaller version.",
    note: "Only the pictures in the PDF get smaller. Text stays sharp and searchable.",
  },
  de: {
    how: "Wie klein?", levels: { high: "Beste Qualität", medium: "Ausgewogen", small: "Sehr klein", max: "Höchstens …" }, mb: "Höchstgröße in MB", badMb: "Gib eine Zahl ein, zum Beispiel 10.",
    files: (n: number) => `${n} ${n === 1 ? "Datei" : "Dateien"}`, add: "PDFs oder Bilder hinzufügen", remove: "Entfernen", save: "PDF herunterladen", zip: "Alle als ZIP laden",
    smaller: (a: string, b: string, p: number) => `${a} → ${b}, ${p} % kleiner`, same: (a: string) => `${a}, kleiner geht es hier nicht`, fits: (a: string) => `${a}, liegt schon unter der Grenze`,
    miss: (b: string) => `Passt nicht unter die Grenze. Kleiner als ${b} geht es hier nicht.`, fail: "Dieses PDF ließ sich nicht verkleinern. Das Original bleibt, wie es ist.", busy: (p: number) => `Wird verkleinert, ${p} %`,
    signed: "Dieses PDF ist digital signiert. In der kleineren Fassung ist die Signatur nicht mehr gültig.",
    note: "Nur die Bilder im PDF werden kleiner. Text bleibt scharf und durchsuchbar.",
  },
};

type Result = { blob: Blob; from: number; changed: boolean; fits: boolean; signed: boolean; failed?: boolean };
export type Shrunk = { name: string; blob: Blob };

/** "10", "9,5" → bytes. The limits people are given count in millions, and staying below them is always safe. */
export const limitOf = (mb: string) => {
  const n = Number(mb.trim().replace(",", "."));
  return n > 0 && n <= 10_000 ? Math.floor(n * 1_000_000) : null;
};

/** Shrinks all files one after another in a worker. A change of settings stops what is running. */
export function useShrink(on: boolean, files: PFile[], pages: PPage[], level: Level, mb: string) {
  const [results, setResults] = useState<Record<string, Result>>({});
  const [part, setPart] = useState<{ key: string; part: number } | null>(null);
  const max = limitOf(mb);
  const ready = on && (level !== "max" || max !== null);
  const jobs = ready ? files.map((f) => ({ f, key: `${f.id}|${level === "max" ? max : level}|${pages.filter((p) => p.fid === f.id).map((p) => `${p.i}.${p.rot}`).join()}` })) : [];
  const todo = jobs.filter((j) => !results[j.key]).map((j) => j.key).join("\n");
  const latest = useRef({ jobs, pages, level, max });
  useEffect(() => {
    latest.current = { jobs, pages, level, max };
  });
  useEffect(() => {
    if (!todo) return;
    let live = true, worker: Worker | null = null;
    const next = todo.split("\n")[0];
    // One file per round: its result changes `todo`, and that starts the next one.
    const timer = setTimeout(async () => {
      const { jobs, pages, level, max } = latest.current;
      const f = jobs.find((j) => j.key === next)?.f;
      if (!f) return;
      const finish = (r: Omit<Result, "from">) => live && setResults((o) => ({ ...o, [next]: { ...r, from: f.blob.size } }));
      let src = f.blob;
      try {
        const mine = pages.filter((p) => p.fid === f.id);
        if (mine.length !== f.pages || mine.some((p, i) => p.i !== i || p.rot)) src = await build([f], mine);
        const buffer = await src.arrayBuffer();
        if (!live) return;
        worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        const out = await new Promise<ShrinkOut>((ok, no) => {
          worker!.onmessage = ({ data }: MessageEvent<{ part?: number; out?: ShrinkOut; error?: string }>) => {
            if (data.out) ok(data.out);
            else if (data.error) no(new Error(data.error));
            else if (live) setPart({ key: next, part: data.part ?? 0 });
          };
          worker!.onerror = () => no(new Error("worker"));
          worker!.postMessage({ src: buffer, level, maxBytes: max ?? 0 } satisfies ShrinkJob, [buffer]);
        });
        finish({ blob: out.bytes ? new Blob([out.bytes as BlobPart], { type: "application/pdf" }) : src, changed: !!out.bytes, fits: out.fits, signed: out.signed && !!out.bytes });
      } catch {
        finish({ blob: src, changed: false, fits: true, signed: false, failed: true });
      }
      worker?.terminate();
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [todo]);
  const rows = files.map((f) => {
    const key = jobs.find((j) => j.f.id === f.id)?.key;
    return { f, r: key ? results[key] : undefined, part: key && part?.key === key ? part.part : 0 };
  });
  return { rows, limitOk: level !== "max" || max !== null, done: ready && rows.length > 0 && rows.every((x) => x.r) };
}

export function shrunkFiles(rows: ReturnType<typeof useShrink>["rows"], lang: "en" | "de"): Shrunk[] {
  const used = new Set<string>();
  return rows.flatMap(({ f, r }) => {
    if (!r) return [];
    const base = f.name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[\\/:*?"<>|]+/g, "-") || "plumari";
    const stem = `${base}-${lang === "de" ? "klein" : "small"}`;
    let name = `${stem}.pdf`;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${stem}-${i}.pdf`;
    used.add(name.toLowerCase());
    return [{ name, blob: r.blob }];
  });
}

export function ShrinkPanel({ lang, state, level, mb, onLevel, onMb, onAdd, onRemove, onSave, busy }: {
  lang: "en" | "de"; state: ReturnType<typeof useShrink>; level: Level; mb: string;
  onLevel: (l: Level) => void; onMb: (v: string) => void; onAdd: () => void; onRemove: (id: string) => void; onSave: () => void; busy: boolean;
}) {
  const s = S[lang];
  const { rows, done, limitOk } = state;
  const line = ({ f, r, part }: (typeof rows)[number]) => {
    if (!r) return limitOk ? s.busy(Math.round(part * 100)) : formatBytes(f.blob.size, lang);
    if (r.failed) return s.fail;
    const a = formatBytes(r.from, lang), b = formatBytes(r.blob.size, lang);
    if (!r.fits) return s.miss(b);
    if (r.blob.size >= r.from) return level === "max" ? s.fits(a) : s.same(a);
    return s.smaller(a, b, Math.max(1, Math.round((1 - r.blob.size / r.from) * 100)));
  };
  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <Field label={s.how} htmlFor="pdf-level">
          <Select id="pdf-level" value={level} onChange={(e) => onLevel(e.target.value as Level)} className="h-10 w-44">
            {LEVELS.map((l) => <option key={l} value={l}>{s.levels[l]}</option>)}
          </Select>
        </Field>
        {level === "max" && (
          <Field label={s.mb} htmlFor="pdf-mb" hint={limitOk ? undefined : <span role="alert" className="font-medium text-err">{s.badMb}</span>}>
            <Input id="pdf-mb" inputMode="decimal" value={mb} onChange={(e) => onMb(e.target.value)} aria-invalid={!limitOk} className="h-10 w-28" />
          </Field>
        )}
      </div>
      <Panel
        kind="output"
        title={s.files(rows.length)}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={onAdd}><FilePlus2 size={16} aria-hidden /><span className="max-sm:sr-only">{s.add}</span></Button>
            <Button variant="primary" size="sm" disabled={!done || busy} onClick={onSave}>{done && !busy ? <Download size={16} aria-hidden /> : <Loader2 size={16} className={limitOk ? "animate-spin" : ""} aria-hidden />}{rows.length > 1 ? s.zip : s.save}</Button>
          </>
        }
      >
        <ul className="divide-y divide-line">
          {rows.map((x) => (
            <li key={x.f.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{x.f.name}</p>
                <p role="status" aria-live={x.r ? "polite" : "off"} className={`text-[14px] tabular-nums ${x.r?.changed && x.r.fits ? "font-semibold text-cat" : "text-muted"}`}>{line(x)}</p>
                {x.r?.signed && <p className="mt-1 text-[13px] font-medium text-err">{s.signed}</p>}
              </div>
              <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${x.f.name}`} onClick={() => onRemove(x.f.id)}><X size={16} /></Button>
            </li>
          ))}
        </ul>
      </Panel>
      <p className="text-[13px] text-muted">{s.note}</p>
    </>
  );
}
