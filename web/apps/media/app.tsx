"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Download, Film, Loader2, Pause, Play, X } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadBlob, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { conform, oneOf } from "@/platform/conform";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { AUDIO, clock, convert, gif, inspect, isVideoFormat, MediaError, parseClock, still, VIDEO, type Format, type Info, type Job } from "./lib";
import { S, type Strings } from "./strings";
import { Timeline } from "./timeline";

/** plumari medien: cut and convert video and sound on the device, fit clips into a size limit, make GIFs. */
type Mode = "cut" | "convert" | "audio" | "gif";
const MODES: Mode[] = ["cut", "convert", "audio", "gif"];
type St = { mode: string; blob: Blob | null; name: string; start: number; end: number | null; video: Format; audio: Format; height: number; quality: Job["quality"]; maxMb: number; mute: boolean; exact: boolean; clean: boolean; gifW: number; gifFps: number };
const APP = "media";
const initial = (mode: string = "cut"): St => ({ mode, blob: null, name: "", start: 0, end: null, video: "mp4", audio: "mp3", height: 0, quality: "keep", maxMb: 0, mute: false, exact: true, clean: true, gifW: 480, gifFps: 12 });
type Out = { blob: Blob; name: string; url: string; of: unknown; /** wanted size in MB, if it was missed */ over?: number };

function TimeField({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (t: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => { const t = text == null ? NaN : parseClock(text); if (Number.isFinite(t)) onChange(t); setText(null); };
  return <Field label={label} htmlFor={id} className="w-[104px]"><Input id={id} value={text ?? clock(value)} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && done()} className="h-10 tabular-nums" /></Field>;
}

export default function MediaApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s: Strings = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate: (x) => {
    const d = initial(entry), o = (x ?? {}) as Partial<St>, v = conform({ ...d, blob: null, end: null } as St, x);
    return { ...v, blob: o.blob instanceof Blob ? o.blob : null, end: typeof o.end === "number" && Number.isFinite(o.end) ? o.end : null, start: Math.max(0, v.start), video: oneOf(v.video, VIDEO, d.video), audio: oneOf(v.audio, AUDIO, d.audio), quality: oneOf(v.quality, ["keep", "high", "medium", "low"], d.quality), gifW: Math.min(1920, Math.max(16, v.gifW)), gifFps: Math.min(30, Math.max(1, v.gifFps)) };
  } });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const mode = (MODES.includes(st.mode as Mode) ? st.mode : "cut") as Mode;
  const [seen, setSeen] = useState<{ of: Blob; info: Info | null } | null>(null);
  const [url, setUrl] = useState<{ of: Blob; url: string } | null>(null);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [noPlay, setNoPlay] = useState<Blob | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [out, setOut] = useState<Out | null>(null);
  const stop = useRef<() => void>(() => {});
  const player = useRef<HTMLVideoElement>(null);
  const side = useRef<HTMLDivElement>(null);

  const blob = st.blob;
  useEffect(() => {
    if (!blob) return;
    let live = true;
    const u = URL.createObjectURL(blob);
    Promise.resolve().then(() => live && setUrl({ of: blob, url: u }));
    inspect(blob).then((info) => live && setSeen({ of: blob, info }), () => live && setSeen({ of: blob, info: null }));
    return () => {
      live = false;
      URL.revokeObjectURL(u);
    };
  }, [blob]);
  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url); }, [out]);
  useEffect(() => () => stop.current(), []);

  const info = seen && seen.of === blob ? seen.info : null;
  const failed = !!blob && seen?.of === blob && !seen.info;
  const start = info ? Math.min(st.start, info.seconds) : 0;
  const end = info ? Math.min(st.end ?? info.seconds, info.seconds) : 0;
  const src = url?.of === blob ? url!.url : undefined;
  const videoOut = mode === "convert" || (mode === "cut" && !!info?.video);
  // A cut keeps the kind of file, everything else is a choice.
  const cutFormat: Format = info?.video ? (/webm|matroska/i.test(info.kind) && ["vp8", "vp9", "av1"].includes(info.video.codec) ? "webm" : "mp4") : ({ mp3: "mp3", aac: "m4a", opus: "ogg", vorbis: "ogg" } as Record<string, Format>)[info?.audio?.codec ?? ""] ?? "wav";
  const format: Format = mode === "cut" ? cutFormat : mode === "audio" ? st.audio : st.video;
  const job = useMemo<Job>(() => ({ format, start, end, height: mode === "convert" ? st.height : 0, quality: mode === "cut" ? "keep" : st.quality, maxMb: mode === "cut" || mode === "convert" || mode === "audio" ? st.maxMb : 0, mute: st.mute, exact: st.exact, clean: st.clean }), [format, start, end, mode, st.height, st.quality, st.maxMb, st.mute, st.exact, st.clean]);

  const onOpen = (f: FileIn) => {
    if (!f.blob) return;
    setErr(null);
    const p = { blob: f.blob, name: f.name, start: 0, end: null };
    if (docs.store.get().active.state.blob) docs.store.newDoc({ ...st, ...p }, f.name);
    else docs.store.set((o) => ({ ...o, ...p }));
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "video/*,audio/*,.mkv,.mov,.m4a,.flac,.ogg,.opus,.ts";
    i.onchange = () => { const f = i.files?.[0]; if (f) onOpen({ name: f.name, text: "", mime: f.type, blob: f }); };
    i.click();
  };
  const seek = (t: number) => {
    setNow(t);
    if (player.current) player.current.currentTime = t;
  };
  const toggle = () => {
    const v = player.current;
    if (!v) return;
    if (!v.paused) return v.pause();
    if (v.currentTime < start || v.currentTime >= end - 0.05) v.currentTime = start;
    v.play().catch(() => {});
  };
  const trim = (a: number, b: number, key?: string) => patch({ start: a, end: info && b >= info.seconds - 0.001 ? null : b }, key);

  const base = (st.name || "plumari").replace(/\.[^.]+$/, "");
  const ext = mode === "gif" ? "gif" : format;
  const run = async () => {
    if (!blob || !info || busy != null) return;
    player.current?.pause();
    setErr(null);
    setOut(null);
    setBusy(0);
    let live = true;
    stop.current = () => { live = false; };
    try {
      const r = mode === "gif"
        ? await gif(blob, info, { start, end, width: st.gifW, fps: st.gifFps }, setBusy, () => live)
        : await convert(blob, info, job, setBusy, (f) => { stop.current = f; });
      setOut({ blob: r, name: `${base}${mode === "cut" ? (lang === "de" ? "-schnitt" : "-cut") : ""}.${ext}`, url: URL.createObjectURL(r), of: docs.active.id, over: mode !== "gif" && job.maxMb > 0 && r.size > job.maxMb * 1_000_000 ? job.maxMb : undefined });
      if (window.innerWidth < 1024) requestAnimationFrame(() => side.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    } catch (e) {
      const code = e instanceof MediaError ? e.code : "other";
      setErr(s.err[code] || null);
    }
    stop.current = () => {};
    setBusy(null);
  };
  const frame = async () => {
    if (!blob) return;
    try {
      downloadBlob(await still(blob, player.current?.currentTime ?? now), `${base}-${clock(now).replace(/[:.]/g, "-")}.png`);
    } catch (e) {
      setErr(s.err[e instanceof MediaError ? e.code : "other"]);
    }
  };
  const result = out && out.of === docs.active.id ? out : null;
  const blocked = !info ? null : (mode === "convert" || mode === "gif") && !info.video ? s.noVideo : mode === "audio" && !info.audio ? s.noSound : null;
  const frames = Math.max(1, Math.round((end - start) * st.gifFps));
  const sel = (id: string, label: string, value: string | number, opts: [string | number, string][], on: (v: string) => void, w = "w-[150px]") => (
    <Field label={label} htmlFor={id} className={w}><Select id={id} value={value} onChange={(e) => on(e.target.value)}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select></Field>
  );

  return (
    <AppFrame
      app={APP}
      docs={docs}
      next={result ? (/^video/.test(result.blob.type) ? "video" : /^audio/.test(result.blob.type) ? "audio" : /^image/.test(result.blob.type) ? "image" : null) : null}
      accept={["video/*", "audio/*", ".mkv", ".mov", ".m4a", ".flac", ".ogg", ".opus", ".ts"]}
      onOpen={onOpen}
      autoTitle={(x) => x.name || null}
      shareSettings={() => ({ mode: st.mode, video: st.video, audio: st.audio, height: st.height, quality: st.quality, maxMb: st.maxMb, mute: st.mute, exact: st.exact, clean: st.clean, gifW: st.gifW, gifFps: st.gifFps })}
      toTray={() => (result ? { name: result.name, mime: result.blob.type, blob: result.blob } : null)}
      exports={result ? [{ id: "save", label: result.name, run: () => downloadBlob(result.blob, result.name) }] : []}
      commands={[{ id: "run", label: s.go[mode], keys: "mod+enter", run, disabled: !info || !!blocked, inInputs: true }, ...MODES.map((m) => ({ id: `mode-${m}`, label: s.modes[m], run: () => patch({ mode: m }) }))]}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={mode} onChange={(v) => patch({ mode: v })} options={MODES.map((v) => ({ value: v, label: s.modes[v] }))} className="self-start" />
        {err && <ErrorNote>{err}</ErrorNote>}
        {failed && <ErrorNote>{s.err.read}</ErrorNote>}
        {!blob || failed ? (
          <div className="flex min-h-[340px] flex-col items-center justify-center gap-4 rounded-md border-2 border-dashed border-line-strong bg-surface p-8 text-center">
            <h2 className="text-xl font-bold">{s.empty}</h2>
            <p className="max-w-[56ch] text-muted">{s.emptyText}</p>
            <Button variant="primary" onClick={() => { if (failed) patch({ blob: null, name: "" }); pick(); }}><Film size={18} aria-hidden />{s.choose}</Button>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Panel title={<span className="break-all">{st.name}</span>} meta={info && <span>{[clock(info.seconds, 0), info.video && `${info.video.w} × ${info.video.h}`, formatBytes(blob.size, lang)].filter(Boolean).join(", ")}</span>} actions={<Button size="sm" onClick={pick}>{s.change}</Button>}>
              <div className={info && !info.video ? "p-4 pb-0" : "flex justify-center bg-black"}>
                <video ref={player} src={src} playsInline preload="auto" controls={!!info && !info.video} className={info && !info.video ? "h-12 w-full" : "max-h-[420px] min-h-[180px] w-full"}
                  onTimeUpdate={(e) => { const v = e.currentTarget; setNow(v.currentTime); if (!v.paused && v.currentTime >= end) { v.pause(); v.currentTime = end; } }}
                  onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => src && setNoPlay(blob)} />
              </div>
              {noPlay === blob && <p className="border-b border-line px-4 py-2 text-sm text-muted">{s.noPlay}</p>}
              {info ? (
                <div className="flex flex-col gap-4 py-4">
                  <Timeline blob={blob} info={info} start={start} end={end} now={now} label={s.timeline} names={[s.from, s.to]} onChange={trim} onSeek={seek} />
                  <div className="flex flex-wrap items-end gap-x-3 gap-y-3 px-4">
                    <Button variant="ink" size="icon" className="tile-shape" aria-label={playing ? s.stop : s.play} title={playing ? s.stop : s.play} onClick={toggle}>{playing ? <Pause size={18} /> : <Play size={18} />}</Button>
                    <TimeField id="md-a" label={s.from} value={start} onChange={(t) => t < end && trim(t, end)} />
                    <TimeField id="md-b" label={s.to} value={end} onChange={(t) => t > start && trim(start, Math.min(t, info.seconds))} />
                    <p className="pb-2 text-sm text-muted tabular-nums">{s.length}: {clock(end - start)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 px-4">
                    <Button size="sm" disabled={now >= end} onClick={() => trim(now, end)}>{s.setFrom}</Button>
                    <Button size="sm" disabled={now <= start} onClick={() => trim(start, now)}>{s.setTo}</Button>
                    {info.video && <Button size="sm" variant="ghost" onClick={frame}><Camera size={16} aria-hidden />{s.still}</Button>}
                  </div>
                </div>
              ) : <div className="flex h-24 items-center justify-center"><Loader2 className="animate-spin text-muted" aria-hidden /></div>}
            </Panel>

            <div ref={side} className="flex min-w-0 scroll-mt-20 flex-col gap-4">
              <section className="flex flex-col gap-4 rounded-md border border-line bg-surface p-4">
                {mode === "gif" ? (
                  <>
                    <div className="flex flex-wrap gap-3">
                      {sel("md-w", s.width, st.gifW, [240, 320, 480, 640, 800].map((v) => [v, `${v} px`]), (v) => patch({ gifW: +v }))}
                      {sel("md-f", s.fps, st.gifFps, [5, 8, 10, 12, 15, 20, 25].map((v) => [v, String(v)]), (v) => patch({ gifFps: +v }), "w-[170px]")}
                    </div>
                    <p className="text-sm text-muted">{s.gifHint(frames)}</p>
                  </>
                ) : (
                  <>
                    {mode !== "cut" && <Segmented label={s.format} value={format} onChange={(v) => patch(mode === "audio" ? { audio: v } : { video: v })} options={(mode === "audio" ? AUDIO : VIDEO).map((v) => ({ value: v, label: s.formats[v] }))} className="self-start" />}
                    <div className="flex flex-wrap gap-3">
                      {mode === "convert" && info?.video && sel("md-h", s.size, st.height, [[0, `${s.keepSize} (${info.video.h})`], ...[1080, 720, 480, 360].filter((h) => h < info.video!.h).map((h): [number, string] => [h, `${h}`])], (v) => patch({ height: +v }))}
                      {mode !== "cut" && format !== "wav" && sel("md-q", s.quality, st.quality, (["keep", "high", "medium", "low"] as const).map((q) => [q, s.qualities[q]]), (v) => patch({ quality: v as Job["quality"] }))}
                      {format !== "wav" && sel("md-m", s.max, st.maxMb, Object.keys(s.maxes).map(Number).map((n) => [n, s.maxes[n]]), (v) => patch({ maxMb: +v }), "w-[190px]")}
                    </div>
                    <div className="flex flex-col">
                      {videoOut && info?.audio && <Checkbox label={s.mute} checked={st.mute} onChange={(e) => patch({ mute: e.target.checked })} />}
                      {videoOut && <><Checkbox label={s.exact} checked={st.exact} onChange={(e) => patch({ exact: e.target.checked })} /><p className="-mt-1 mb-1 pl-7 text-[13px] text-muted">{s.exactHint}</p></>}
                      <Checkbox label={s.clean} checked={st.clean} onChange={(e) => patch({ clean: e.target.checked })} />
                      {!!info?.tags.length && <p className="-mt-1 pl-7 text-[13px] text-muted">{s.cleaned(info.tags.map((t) => s.tag[t] ?? t).join(", "))}</p>}
                    </div>
                  </>
                )}
                {blocked && <p role="alert" className="text-sm font-medium text-warn">{blocked}</p>}
                {busy == null ? (
                  <Button variant="primary" size="lg" disabled={!info || !!blocked} onClick={run}>{s.go[mode]}</Button>
                ) : (
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1"><div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy * 100)} aria-label={s.go[mode]} className="h-2 overflow-hidden rounded-full bg-cat-tint"><div className="h-full bg-cat-solid transition-[width] duration-200" style={{ width: `${busy * 100}%` }} /></div><p className="mt-1 text-[13px] text-muted tabular-nums">{s.working(busy.toLocaleString(lang, { style: "percent", maximumFractionDigits: 0 }))}</p></div>
                    <Button size="sm" onClick={() => stop.current()}><X size={16} aria-hidden />{s.cancel}</Button>
                  </div>
                )}
              </section>
              {result && (
                <Panel kind="output" title={s.result} meta={<span role="status">{formatBytes(result.blob.size, lang)}, {s.was(formatBytes(blob.size, lang))}{result.over ? `. ${s.tooBig(result.over)}` : ""}</span>} actions={<Button size="sm" variant="primary" onClick={() => downloadBlob(result.blob, result.name)}><Download size={16} aria-hidden />{s.download}</Button>}>
                  {result.blob.type === "image/gif" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={result.url} alt={result.name} className="mx-auto max-h-[360px] max-w-full" />
                  ) : result.blob.type.startsWith("video") ? <video src={result.url} controls playsInline className="max-h-[360px] w-full bg-black" /> : <audio src={result.url} controls className="w-full p-3" />}
                  <p className="border-t border-line px-4 py-2 text-[13px] break-all text-muted">{result.name}</p>
                  {st.maxMb > 0 && isVideoFormat(format) && mode !== "gif" && result.blob.size > st.maxMb * 1_000_000 && <p role="alert" className="border-t border-line bg-warn-soft px-4 py-2 text-sm">{s.over}</p>}
                </Panel>
              )}
            </div>
          </div>
        )}
      </div>
    </AppFrame>
  );
}
