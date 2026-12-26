import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { fromText, read } from "@/apps/write/format";
import type { Model } from "@/apps/write/format/model";

export type FileModel = { model?: Model; busy: boolean; bad: boolean };

/** The document the format rules look at: the file, or the text as long as there is none. */
export function useFileModel(file: { name: string; blob: Blob } | undefined, text: string, lang: Locale): FileModel & { from?: Blob } {
  const [got, setGot] = useState<{ blob: Blob; model?: Model } | null>(null);
  const blob = file?.blob, name = file?.name ?? "";
  useEffect(() => {
    if (!blob) return;
    let live = true;
    read(blob, name, lang).then((model) => live && setGot({ blob, model }), () => live && setGot({ blob }));
    return () => {
      live = false;
    };
  }, [blob, name, lang]);
  const own = useMemo(() => (!blob && text.trim() ? fromText(text) : undefined), [blob, text]);
  if (!blob) return { model: own, busy: false, bad: false };
  const now = got?.blob === blob ? got : null;
  return { model: now?.model, busy: !now, bad: !!now && !now.model, from: now?.model && blob };
}

const PROSE = new Set(["body", "list", "quote", "heading", "title", "references"]);
/** The text of a file as people would paste it, with its headings. Cover, contents, tables and footnotes stay out. */
export const proseOf = (m: Model) =>
  m.paras
    .filter((p) => PROSE.has(p.kind) && p.text.trim())
    .map((p) => {
      const t = p.text.replace(/\ufffc/g, "").replace(/\s*\n\s*/g, " ").trim();
      return p.kind === "heading" ? `${"#".repeat(Math.min(6, Math.max(1, p.level ?? 1)))} ${t}` : p.kind === "list" ? `- ${t}` : t;
    })
    .filter((t) => t && !/^[#\s-]+$/.test(t))
    .join("\n\n");
