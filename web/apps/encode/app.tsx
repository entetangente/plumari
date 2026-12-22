"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ArrowDownUp, FileUp } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadText, formatBytes } from "@/lib/utils";
import { AppFrame, isText, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { b64FromBytes, decode, encode, hash, unwrap, type Alg, type Codec } from "./lib";
import { S } from "./strings";

/** plumari kodieren: Base64, URL, HTML, hex and Unicode escapes both ways, layer by layer decoding, hashes. */
export type Mode = Codec | "unwrap" | "hash";
type St = { mode: Mode; dir: "enc" | "dec"; text: string; urlSafe: boolean; all: boolean; alg: Alg; file?: Blob; fileName?: string };
const APP = "encode";
const MODES: Mode[] = ["unwrap", "base64", "url", "html", "hex", "unicode", "hash"];
const ALGS: Alg[] = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const initial = (mode: Mode = "base64"): St => ({ mode, dir: "enc", text: mode === "unwrap" ? "eyJuYW1lIjoicGx1bWFyaSIsImxva2FsIjp0cnVlfQ%3D%3D" : "Kleine Tools. Große Möglichkeiten.", urlSafe: false, all: true, alg: "SHA-256" });

export default function EncodeApp({ mode = "base64" }: { mode?: string }) {
  const { lang, t } = useLang();
  const s = S[lang];
  const entry = oneOf(mode, MODES, "base64");
  const docs = useDocuments<St>(APP, {
    initial: () => initial(entry),
    migrate: (x) => {
      const o = (x && typeof x === "object" ? x : {}) as Partial<St>;
      const d = initial(entry);
      return { ...d, mode: oneOf(o.mode, MODES, d.mode), dir: o.dir === "dec" ? "dec" : "enc", text: typeof o.text === "string" ? o.text : d.text, urlSafe: o.urlSafe === true, all: o.all !== false, alg: oneOf(o.alg, ALGS, d.alg), file: o.file instanceof Blob ? o.file : undefined, fileName: typeof o.fileName === "string" ? o.fileName.slice(0, 200) : undefined };
    },
  });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const text = useDeferredValue(st.text);

  const codec = st.mode !== "unwrap" && st.mode !== "hash" ? st.mode : null;
  const result = useMemo((): { out: string; err?: string } => {
    if (!codec) return { out: "" };
    try {
      return { out: st.dir === "enc" ? encode(codec, text, { urlSafe: st.urlSafe, all: st.all }) : decode(codec, text) };
    } catch {
      return { out: "", err: s.bad[codec] };
    }
  }, [codec, st.dir, text, st.urlSafe, st.all, s]);
  const layers = useMemo(() => (st.mode === "unwrap" ? unwrap(text) : []), [st.mode, text]);

  // Files: Base64 of the bytes (data URL), or a hash of the file.
  const [fileOut, setFileOut] = useState<{ key: Blob; b64: string } | null>(null);
  const [hashes, setHashes] = useState<{ key: string; list: { alg: Alg; hex: string; b64: string }[] } | null>(null);
  useEffect(() => {
    if (st.mode !== "base64" || !st.file) return;
    let live = true;
    const f = st.file;
    f.arrayBuffer().then((b) => live && setFileOut({ key: f, b64: `data:${f.type || "application/octet-stream"};base64,${b64FromBytes(new Uint8Array(b), st.urlSafe)}` }));
    return () => {
      live = false;
    };
  }, [st.mode, st.file, st.urlSafe]);
  const hashKey = `${st.file ? `${st.fileName}:${st.file.size}` : "t"}:${text}`;
  useEffect(() => {
    if (st.mode !== "hash") return;
    let live = true;
    const data = st.file ?? new TextEncoder().encode(text);
    Promise.all(ALGS.map(async (alg) => ({ alg, ...(await hash(alg, data)) }))).then((list) => live && setHashes({ key: hashKey, list }));
    return () => {
      live = false;
    };
  }, [st.mode, st.file, text, hashKey]);

  const out = st.mode === "unwrap" ? (layers[layers.length - 1]?.out ?? "") : st.mode === "base64" && st.file ? (fileOut?.key === st.file ? fileOut.b64 : "") : result.out;
  const onOpen = (f: FileIn) => {
    if (!isText(f.mime, f.name) || st.mode === "hash" || (st.mode === "base64" && st.dir === "enc" && f.mime.startsWith("image/"))) return docs.store.newDoc({ ...st, file: f.blob ?? new Blob([f.text], { type: f.mime }), fileName: f.name, mode: st.mode === "hash" ? "hash" : "base64", dir: "enc" }, f.name);
    docs.store.newDoc({ ...st, text: f.text, file: undefined, fileName: undefined }, f.name.replace(/\.[^.]+$/, "") || undefined);
  };
  const pickFile = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.onchange = () => i.files?.[0] && patch({ file: i.files[0], fileName: i.files[0].name, dir: "enc" });
    i.click();
  };

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", "application/json", "*/*"]}
      onOpen={onOpen}
      share={() => ({ ...st, file: undefined, fileName: undefined })}
      shareSettings={() => ({ mode: st.mode, dir: st.dir, urlSafe: st.urlSafe, all: st.all, alg: st.alg })}
      toTray={() => (out ? { name: "ergebnis.txt", mime: "text/plain", text: out } : null)}
      next={out ? (/^\s*[[{]/.test(out) ? "json" : "text") : null}
      autoTitle={(x) => (x.fileName ? x.fileName : `${S[lang].modes[x.mode]}: ${x.text.slice(0, 18)}`)}
      exports={out ? [{ id: "txt", label: "Text (.txt)", run: () => downloadText(out, "ergebnis.txt") }] : []}
      commands={[
        ...MODES.map((m) => ({ id: `mode-${m}`, label: `${s.mode}: ${s.modes[m]}`, run: () => patch({ mode: m }) })),
        { id: "swap", label: s.swap, keys: "mod+shift+x", run: () => patch({ dir: st.dir === "enc" ? "dec" : "enc", text: out || st.text, file: undefined, fileName: undefined }) },
      ]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={MODES.map((m) => ({ value: m, label: s.modes[m] }))} className="self-start" />
        <Toolbar>
          {codec && <Segmented size="sm" label={s.dirLabel} value={st.dir} onChange={(v) => patch({ dir: v })} options={[{ value: "enc", label: s.enc }, { value: "dec", label: s.dec }]} />}
          {codec && <Button size="sm" variant="ghost" onClick={() => patch({ dir: st.dir === "enc" ? "dec" : "enc", text: out || st.text, file: undefined, fileName: undefined })}><ArrowDownUp size={16} aria-hidden />{s.swap}</Button>}
          {st.mode === "base64" && st.dir === "enc" && <Checkbox label={s.urlSafe} checked={st.urlSafe} onChange={(e) => patch({ urlSafe: e.target.checked })} />}
          {(st.mode === "url" || st.mode === "html" || st.mode === "unicode") && st.dir === "enc" && <Checkbox label={s.all[st.mode]} checked={st.all} onChange={(e) => patch({ all: e.target.checked })} />}
          {st.mode === "unwrap" && <span className="text-sm text-muted">{s.unwrapHint}</span>}
          {(st.mode === "hash" || (st.mode === "base64" && st.dir === "enc")) && (
            <Button size="sm" className="ml-auto" onClick={pickFile}><FileUp size={16} aria-hidden />{s.file}</Button>
          )}
        </Toolbar>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          {st.file ? (
            <Panel title={s.fileTitle} actions={<Button size="sm" variant="ghost" onClick={() => patch({ file: undefined, fileName: undefined })}>{s.backToText}</Button>}>
              <div className="flex flex-col gap-1 p-5">
                <p className="truncate font-semibold">{st.fileName}</p>
                <p className="text-sm text-muted">{formatBytes(st.file.size, lang)}, {st.file.type || "?"}</p>
              </div>
            </Panel>
          ) : (
            <Panel title={s.input} titleFor="enc-in">
              <textarea id="enc-in" value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} spellCheck={false}
                className="code-area block h-[260px] w-full resize-y bg-surface p-4 outline-none lg:h-[380px]" />
            </Panel>
          )}

          {st.mode === "hash" ? (
            <Panel kind="output" title={s.modes.hash}>
              <ul className="divide-y divide-line">
                {(hashes?.key === hashKey ? hashes.list : []).map((h) => (
                  <li key={h.alg} className="flex flex-col gap-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{h.alg}</span>
                      <CopyButton size="sm" variant="ghost" text={h.hex} />
                    </div>
                    <code className="font-mono text-[13px] break-all">{h.hex}</code>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : st.mode === "unwrap" ? (
            <Panel kind="output" title={s.layers} meta={<span>{s.layerCount(layers.length)}</span>} actions={layers.length ? <CopyButton size="sm" text={out} /> : null}>
              {layers.length ? (
                <ol className="flex flex-col">
                  {layers.map((l, i) => (
                    <li key={i} className="border-b border-line px-4 py-3 last:border-0">
                      <p className="mb-1 text-[13px] font-semibold text-cat">{i + 1}. {s.layerName[l.codec]}</p>
                      <pre tabIndex={0} className="max-h-[200px] overflow-auto font-mono text-[13px] whitespace-pre-wrap break-all">{l.out}</pre>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="p-4 text-sm text-muted">{s.noLayers}</p>
              )}
            </Panel>
          ) : (
            <Panel kind="output" title={t.ui.output} actions={out ? <CopyButton size="sm" text={out} /> : null}>
              {result.err && !st.file ? (
                <div className="p-4"><ErrorNote>{result.err}</ErrorNote></div>
              ) : (
                <pre tabIndex={0} className="code-area h-[260px] overflow-auto p-4 break-all whitespace-pre-wrap lg:h-[380px]">{out}</pre>
              )}
            </Panel>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
