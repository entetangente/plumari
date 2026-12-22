"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FolderOpen, Loader2 } from "lucide-react";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { Locale } from "@/lib/i18n";
import { downloadBlob, fileText, formatBytes } from "@/lib/utils";
import { guessMime } from "@/platform/app-frame";
import { detect, resolve } from "@/platform/content";
import { handOff } from "@/platform/handoff";
import { ArchiveError, baseName, extract, sniff, type Item, type Source } from "./lib";
import type { Strings } from "./strings";

const TEXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|css|m?[jt]sx?|ya?ml|toml|ini|cfg|conf|log|sh|bat|ps1|py|rb|go|rs|java|kt|swift|c|h|cpp|cs|php|sql|svg|srt|vtt|ics|vcf|tex|rst|env|gitignore|properties|rels|opf|ncx|xhtml)$/i;
const LIMIT = 60 * 1024 * 1024;
type View = { id: string; kind: "image" | "text" | "pdf" | "archive" | "none" | "big"; url?: string; text?: string; cut?: boolean; blob?: Blob; error?: string };

function Pdf({ blob }: { blob: Blob }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (c) import("@/apps/pdf/lib").then((l) => l.renderThumb(blob, 0, c, 440)).catch(() => {});
  }, [blob]);
  return <canvas ref={ref} className="mx-auto max-w-full border border-line bg-white" />;
}

/** Look at one file of the archive and carry it straight on to the app that fits. */
export function Preview({ s, lang, item, source, password, onRename, onOpenArchive }: { s: Strings; lang: Locale; item: Item; source: Source | null; password: string; onRename: (path: string) => void; onOpenArchive: (name: string, blob: Blob) => void }) {
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const name = baseName(item.path);
  const mime = guessMime(name);

  useEffect(() => {
    let live = true;
    let url: string | undefined;
    (async () => {
      const done = (v: Omit<View, "id">) => live && setView({ id: item.id, ...v });
      if (item.size > LIMIT) return done({ kind: "big" });
      try {
        const blob = await extract(item, source, password, mime);
        if (!live) return;
        if (/^image\//.test(mime) && mime !== "image/svg+xml") {
          url = URL.createObjectURL(blob);
          return done({ kind: "image", url, blob });
        }
        if (mime === "application/pdf") return done({ kind: "pdf", blob });
        const k = await sniff(blob);
        if (k === "zip" || k === "gz" || k === "tar") return done({ kind: "archive", blob });
        const head = new Uint8Array(await blob.slice(0, 100_000).arrayBuffer());
        // Unknown extension: text has no zero bytes.
        if (TEXT.test(name) || (head.length > 0 && !head.includes(0) && !/\.\w{2,5}$/.test(name))) return done({ kind: "text", text: await fileText(blob.size > head.length ? new Blob([head.subarray(0, head.lastIndexOf(10) + 1 || head.length)]) : blob), cut: blob.size > head.length, blob });
        done({ kind: "none", blob });
      } catch (e) {
        done({ kind: "none", error: e instanceof ArchiveError ? s.err[e.code](e.detail) : s.err.broken() });
      }
    })();
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item, source, password, mime, name, s]);

  const v = view?.id === item.id ? view : null;
  const actions = detect({ file: { name, type: mime === "application/octet-stream" ? "" : mime } })?.type.actions.slice(0, 3) ?? [];
  const goTo = async (i: number) => {
    const x = actions[i];
    const r = resolve(x, lang);
    const blob = v?.blob;
    if (!r || !blob) return;
    const asText = TEXT.test(name);
    handOff({ app: r.app ?? `tool:${x.tool}`, name, mime, text: asText ? await fileText(blob) : "", blob: asText ? undefined : new Blob([blob], { type: mime }), mode: x.mode });
    router.push(r.href);
  };
  const save = async () => {
    const blob = v?.blob ?? (await extract(item, source, password, mime).catch(() => null));
    if (blob) downloadBlob(blob, name);
  };

  return (
    <Panel kind="output" title={name} meta={formatBytes(item.size, lang)} actions={<Button size="sm" variant="primary" onClick={save} disabled={!!v?.error}><Download size={16} aria-hidden />{s.download}</Button>}>
      <div tabIndex={0} role="region" aria-label={name} className="flex max-h-[420px] min-h-[200px] flex-col overflow-auto bg-surface-2" aria-live="polite">
        {!v ? <Loader2 size={24} className="m-auto animate-spin text-muted" aria-hidden />
          : v.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.url} alt={name} className="m-auto max-h-[400px] max-w-full object-contain" />
          ) : v.kind === "text" ? (
            <pre tabIndex={0} role="region" aria-label={name} className="flex-1 bg-surface p-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">{v.text}{v.cut && `\n…`}</pre>
          ) : v.kind === "pdf" && v.blob ? <div className="p-4"><Pdf blob={v.blob} /></div>
          : v.kind === "archive" ? <Button className="m-auto" onClick={() => v.blob && onOpenArchive(name, v.blob)}><FolderOpen size={18} aria-hidden />{s.openHere}</Button>
          : <p className="m-auto max-w-[40ch] p-6 text-center text-[15px] text-muted">{v.error ?? (v.kind === "big" ? s.big : s.noPreview)}</p>}
      </div>
      <div className="flex flex-col gap-3 border-t border-line p-4">
        {actions.length > 0 && v?.blob && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-muted">{s.openIn}</span>
            {actions.map((a, i) => <Button key={i} size="sm" onClick={() => goTo(i)}>{a.label[lang]}</Button>)}
          </div>
        )}
        <Field label={s.path} htmlFor="ar-path"><Input id="ar-path" key={item.id + item.path} defaultValue={item.path} className="h-10 font-mono text-sm" spellCheck={false} onBlur={(e) => onRename(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></Field>
      </div>
    </Panel>
  );
}
