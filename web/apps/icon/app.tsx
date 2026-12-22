"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { zipSync, strToU8 } from "fflate";
import { Check, Download, ImageUp, Loader2, Package, TriangleAlert } from "lucide-react";
import { useLang } from "@/components/providers/lang";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { conform, HEX, oneOf } from "@/platform/conform";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { artFromBlob, artFromSvg, artFromText, build, homeStyle, render, snippet, visibleOn, type Art, type Out, type Shape, type Style, type Target } from "./lib";

/** plumari icon: favicon and app icon sets from an image, SVG, letters or an emoji, checked at real size. */
type From = "image" | "text" | "emoji";
type St = { mode: string; from: From; blob: Blob | null; svg: string; file: string; text: string; emoji: string; color: string; weight: number; font: string; shape: Shape; bg: string; pad: number; name: string; theme: string };
const APP = "icon";
const initial = (mode: string = "web"): St => ({ mode, from: "text", blob: null, svg: "", file: "", text: "p", emoji: "🪶", color: "#ffffff", weight: 800, font: "sans", shape: "round", bg: "#5340d6", pad: 18, name: "", theme: "#5340d6" });
function clean(x: unknown, d: St): St {
  const o = (x ?? {}) as Partial<St>, v = conform({ ...d, blob: null }, x);
  // The colours are written into the SVG file, so nothing but a colour may pass.
  for (const k of ["color", "bg"] as const) if (!HEX.test(v[k])) v[k] = d[k];
  return {
    ...v, blob: o.blob instanceof Blob ? o.blob : null, from: oneOf(v.from, ["image", "text", "emoji"], d.from), shape: oneOf(v.shape, ["none", "square", "round", "circle", "feather"], d.shape),
    font: oneOf(v.font, ["sans", "serif", "mono"], d.font), pad: Math.min(45, Math.max(0, v.pad)),
  };
}
const EMOJI = ["🪶", "🌿", "🔥", "⚡", "🎧", "📚", "🍋", "🚲", "🧭", "🐙", "🌙", "☕"];

const S = {
  en: {
    from: "Icon from", froms: { image: "Image or SVG", text: "Letters", emoji: "Emoji" }, choose: "Choose image", change: "Choose another", drop: "A square image of at least 512 pixels or an SVG works best.", text: "Letters", emoji: "Emoji", emojiHint: "Emoji look the way your device draws them. For app stores, better use your own artwork.",
    color: "Colour", font: "Font", fonts: { sans: "Sans serif", serif: "Serif", mono: "Monospace" }, weight: "Weight", shape: "Background", shapes: { round: "Rounded", circle: "Circle", square: "Square", feather: "Feather tile", none: "None" }, bg: "Background colour", pad: "Margin", name: "Name", namePh: "Name of the site or app", theme: "Browser colour",
    target: "Use", targets: { web: "Website", next: "Next.js", app: "App" }, look: "How it will look", tabLight: "Tab, light", tabDark: "Tab, dark", phone: "Home screen", sizes: "Real size", newTab: "New tab",
    lost: { light: "Hard to see on a light tab.", dark: "Hard to see on a dark tab." }, lostTip: "A background colour helps.", fine: "Easy to see on light and dark tabs.", small: (w: number) => `The image is only ${w} pixels wide. Large icons will look soft.`,
    files: "Files", all: "Download all as ZIP", html: "For the <head> of the page", htmlHint: "Put the files into the root folder of the site.", nextHint: "Put the files into the app folder. Next.js adds the links on its own.", bad: "This image could not be read.",
    notes: { ico: "All browsers, 16, 32 and 48 px", svg: "Sharp at any size", apple: "iPhone and iPad home screen", png: "Android and installed web apps", mask: "Android, cut into any shape", manifest: "Name, colours and icons for installing", html: "", ios: "App Store and Xcode", play: "Google Play", mac: "macOS, all sizes in one file", win: "Windows, 16 to 256 px" },
  },
  de: {
    from: "Icon aus", froms: { image: "Bild oder SVG", text: "Buchstaben", emoji: "Emoji" }, choose: "Bild auswählen", change: "Anderes auswählen", drop: "Am besten passt ein quadratisches Bild ab 512 Pixeln oder ein SVG.", text: "Buchstaben", emoji: "Emoji", emojiHint: "Emojis sehen so aus, wie dein Gerät sie zeichnet. Für App Stores besser ein eigenes Motiv nehmen.",
    color: "Farbe", font: "Schrift", fonts: { sans: "Ohne Serifen", serif: "Mit Serifen", mono: "Feste Breite" }, weight: "Stärke", shape: "Hintergrund", shapes: { round: "Abgerundet", circle: "Kreis", square: "Quadrat", feather: "Federkachel", none: "Keiner" }, bg: "Hintergrundfarbe", pad: "Rand", name: "Name", namePh: "Name der Seite oder App", theme: "Browserfarbe",
    target: "Verwendung", targets: { web: "Website", next: "Next.js", app: "App" }, look: "So sieht es aus", tabLight: "Tab, hell", tabDark: "Tab, dunkel", phone: "Startbildschirm", sizes: "Echte Größe", newTab: "Neuer Tab",
    lost: { light: "Auf hellen Tabs kaum zu sehen.", dark: "Auf dunklen Tabs kaum zu sehen." }, lostTip: "Eine Hintergrundfarbe hilft.", fine: "Auf hellen und dunklen Tabs gut zu sehen.", small: (w: number) => `Das Bild ist nur ${w} Pixel breit. Große Icons werden dadurch unscharf.`,
    files: "Dateien", all: "Alle als ZIP laden", html: "Für den <head> der Seite", htmlHint: "Die Dateien kommen in den Hauptordner der Website.", nextHint: "Die Dateien kommen in den Ordner app. Next.js verlinkt sie von selbst.", bad: "Dieses Bild konnte nicht gelesen werden.",
    notes: { ico: "Alle Browser, 16, 32 und 48 px", svg: "In jeder Größe scharf", apple: "Startbildschirm von iPhone und iPad", png: "Android und installierte Web-Apps", mask: "Android, in jede Form geschnitten", manifest: "Name, Farben und Icons für die Installation", html: "", ios: "App Store und Xcode", play: "Google Play", mac: "macOS, alle Größen in einer Datei", win: "Windows, 16 bis 256 px" },
  },
};

/** Shows an icon canvas at exact device pixels. */
function Pic({ art, style, size, className }: { art: Art; style: Style; size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const n = Math.round(size * Math.min(3, window.devicePixelRatio || 1));
    c.width = c.height = n;
    c.getContext("2d")!.drawImage(render(art, n, style), 0, 0);
  }, [art, style, size]);
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size }} className={cn("shrink-0", className)} />;
}
function Color({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} htmlFor={id} className="w-[168px]">
      <span className="flex gap-2">
        <input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value)} className="h-11 w-12 shrink-0 cursor-pointer rounded-sm border border-line bg-surface p-1" />
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} className="font-mono text-sm" spellCheck={false} />
      </span>
    </Field>
  );
}

export default function IconApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate: (x) => clean(x, initial(entry)) });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const target = (["web", "next", "app"].includes(st.mode) ? st.mode : "web") as Target;
  const [loaded, setLoaded] = useState<{ of: Blob | string; art: Art | null } | null>(null);
  const [made, setMade] = useState<{ files: Out[]; for: unknown } | null>(null);

  const source = st.from === "image" ? (st.svg || st.blob) : null;
  useEffect(() => {
    if (!source) return;
    let live = true;
    (typeof source === "string" ? Promise.resolve().then(() => artFromSvg(source)) : artFromBlob(source)).then((art) => live && setLoaded({ of: source, art }), () => live && setLoaded({ of: source, art: null }));
    return () => {
      live = false;
    };
  }, [source]);
  const typed = useMemo(
    () => (!docs.ready || st.from === "image" ? null : st.from === "emoji" ? (st.emoji ? artFromText(st.emoji, { color: "#000", weight: 400, font: "", emoji: true }) : null) : st.text.trim() ? artFromText(st.text.trim(), { color: st.color, weight: st.weight, font: st.font, emoji: false }) : null),
    [docs.ready, st.from, st.emoji, st.text, st.color, st.weight, st.font],
  );
  const art = st.from === "image" ? (loaded?.of === source ? loaded!.art : null) : typed;
  const style = useMemo<Style>(() => ({ shape: st.shape, bg: st.bg, pad: st.pad }), [st.shape, st.bg, st.pad]);
  const name = st.name.trim() || (lang === "de" ? "Meine Website" : "My website");
  const svg = st.from === "image" && st.svg ? st.svg : null;
  const theme = /^#[0-9a-f]{3,8}$/i.test(st.theme) ? st.theme : "#ffffff";

  const job = useMemo(() => ({ art, style, target, svg, name, theme }), [art, style, target, svg, name, theme]);
  useEffect(() => {
    if (!job.art) return;
    let live = true;
    const t = setTimeout(() => build(job.art!, job.style, job).then((files) => live && setMade({ files, for: job }), () => {}), 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [job]);
  const files = art && made?.for === job ? made.files : null;
  const see = useMemo(() => {
    if (!art) return null;
    const c = render(art, 32, style);
    return { light: visibleOn(c, [255, 255, 255]), dark: visibleOn(c, [43, 42, 51]) };
  }, [art, style]);
  const width = art && st.from === "image" && !st.svg ? Math.round(Math.max(art.w, art.h)) : null;

  const onOpen = (f: FileIn) => {
    const isSvg = /svg/.test(f.mime) || /^\s*<(\?xml|svg)/.test(f.text);
    if (!isSvg && !f.blob) return;
    const p = { from: "image" as const, svg: isSvg ? f.text : "", blob: isSvg ? null : f.blob!, file: f.name, shape: "none" as Shape, pad: 0 };
    docs.store.set((o) => ({ ...o, ...p }));
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "image/*,.svg";
    i.onchange = async () => {
      const f = i.files?.[0];
      if (f) onOpen({ name: f.name, mime: f.type, text: /svg/.test(f.type) ? await f.text() : "", blob: f });
    };
    i.click();
  };
  const bytes = (o: Out) => (typeof o.data === "string" ? strToU8(o.data) : o.data);
  const one = (o: Out) => downloadBlob(new Blob([bytes(o) as BlobPart]), o.path.split("/").pop()!);
  const zip = () => new Blob([zipSync(Object.fromEntries((files ?? []).map((f) => [f.path, [bytes(f), { level: 0 }]]))) as BlobPart], { type: "application/zip" });
  const zipName = `${name.toLowerCase().replace(/[^\p{L}\d]+/gu, "-")}-icons.zip`;
  const save = () => files && downloadBlob(zip(), zipName);

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["image/*", ".svg", ".png", ".jpg", ".jpeg", ".webp"]}
      onOpen={onOpen}
      autoTitle={(x) => x.name || null}
      share={st.from === "image" && !st.svg ? undefined : () => ({ ...st, blob: null })}
      shareSettings={() => ({ shape: st.shape, bg: st.bg, pad: st.pad, theme: st.theme })}
      next={files ? "image" : null}
      toTray={async () => (art ? { name: "icon.png", mime: "image/png", blob: await new Promise<Blob>((ok) => render(art, 512, style).toBlob((b) => ok(b!), "image/png")) } : null)}
      exports={files ? [{ id: "zip", label: s.all, run: save }, ...files.map((f) => ({ id: f.path, label: f.path, run: () => one(f) }))] : []}
    >
      <div className="flex flex-col gap-4">
      <Segmented label={s.target} value={target} onChange={(v) => patch({ mode: v })} options={(["web", "next", "app"] as const).map((v) => ({ value: v, label: s.targets[v] }))} className="self-start" />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-5 rounded-md border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-col gap-3">
            <Segmented label={s.from} value={st.from} onChange={(v) => patch({ from: v })} options={(["text", "image", "emoji"] as const).map((v) => ({ value: v, label: s.froms[v] }))} className="self-start" />
            {st.from === "image" && (
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={pick} variant={source ? "secondary" : "primary"}><ImageUp size={18} aria-hidden />{source ? s.change : s.choose}</Button>
                <p className="min-w-[180px] flex-1 text-sm break-words text-muted">{source ? st.file : s.drop}</p>
              </div>
            )}
            {st.from === "image" && source && loaded?.of === source && !loaded!.art && <ErrorNote>{s.bad}</ErrorNote>}
            {st.from === "text" && (
              <div className="flex flex-wrap gap-3">
                <Field label={s.text} htmlFor="ic-t" className="w-[120px]"><Input id="ic-t" maxLength={5} value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} className="text-lg font-bold" /></Field>
                <Color id="ic-c" label={s.color} value={st.color} onChange={(v) => patch({ color: v }, "color")} />
                <Field label={s.font} htmlFor="ic-f" className="w-[150px]"><Select id="ic-f" value={st.font} onChange={(e) => patch({ font: e.target.value })}>{Object.entries(s.fonts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
                <Field label={s.weight} htmlFor="ic-w" className="w-[100px]"><Select id="ic-w" value={st.weight} onChange={(e) => patch({ weight: +e.target.value })}>{[400, 600, 700, 800].map((v) => <option key={v}>{v}</option>)}</Select></Field>
              </div>
            )}
            {st.from === "emoji" && (
              <>
                <div className="flex flex-wrap items-end gap-2">
                  <Field label={s.emoji} htmlFor="ic-e" className="w-[90px]"><Input id="ic-e" value={st.emoji} onChange={(e) => patch({ emoji: [...new Intl.Segmenter().segment(e.target.value.trim())].at(-1)?.segment ?? "" }, "emoji")} className="text-center text-xl" /></Field>
                  <div className="flex flex-wrap gap-1">{EMOJI.map((e) => <button key={e} type="button" onClick={() => patch({ emoji: e })} className={cn("size-10 rounded-sm text-xl hover:bg-surface-2", st.emoji === e && "bg-cat-tint")}>{e}</button>)}</div>
                </div>
                <p className="text-[13px] text-muted">{s.emojiHint}</p>
              </>
            )}
          </div>
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <Segmented label={s.shape} value={st.shape} onChange={(v) => patch({ shape: v, pad: v !== "none" && st.pad === 0 ? 14 : st.pad })} options={(["round", "circle", "square", "feather", "none"] as const).map((v) => ({ value: v, label: s.shapes[v] }))} className="self-start" />
            <div className="flex flex-wrap items-end gap-4">
              {(st.shape !== "none" || target !== "next") && <Color id="ic-b" label={s.bg} value={st.bg} onChange={(v) => patch({ bg: v }, "bg")} />}
              <Field label={`${s.pad}: ${st.pad} %`} htmlFor="ic-p" className="min-w-[160px] flex-1"><input id="ic-p" type="range" min={0} max={40} value={st.pad} onChange={(e) => patch({ pad: +e.target.value }, "pad")} className="h-11 w-full accent-[var(--cat-solid)]" /></Field>
            </div>
          </div>
          {target !== "next" && (
            <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
              <Field label={s.name} htmlFor="ic-n" className="min-w-[180px] flex-1"><Input id="ic-n" value={st.name} placeholder={s.namePh} onChange={(e) => patch({ name: e.target.value }, "name")} /></Field>
              {target === "web" && <Color id="ic-h" label={s.theme} value={st.theme} onChange={(v) => patch({ theme: v }, "theme")} />}
            </div>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel kind="output" title={s.look}>
            {art ? (
              <div className="flex flex-col gap-5 p-4 sm:p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  {([["#dfe1e6", "#ffffff", "#1f1f24", s.tabLight], ["#1c1b22", "#2b2a33", "#f4f4f6", s.tabDark]] as const).map(([bar, tab, ink, label]) => (
                    <figure key={label} className="min-w-0">
                      <div className="overflow-hidden rounded-md px-2 pt-2" style={{ background: bar }}>
                        <div className="flex h-9 w-[82%] items-center gap-2 rounded-t-[8px] px-3 text-[13px]" style={{ background: tab, color: ink }}><Pic art={art} style={style} size={16} /><span className="truncate">{name}</span></div>
                      </div>
                      <figcaption className="mt-1 text-[13px] text-muted">{label}</figcaption>
                    </figure>
                  ))}
                </div>
                <div className="flex flex-wrap items-end gap-x-7 gap-y-4">
                  <figure>
                    <div className="flex gap-4 rounded-md bg-surface-2 p-4">
                      <span className="flex w-[72px] flex-col items-center gap-1.5"><Pic art={art} style={homeStyle(art, style)} size={60} className="rounded-[14px]" /><span className="w-full truncate text-center text-xs">{name}</span></span>
                      <span className="flex w-[72px] flex-col items-center gap-1.5"><Pic art={art} style={{ ...style, shape: "circle", pad: art.opaque ? st.pad : Math.max(18, st.pad) }} size={60} /><span className="w-full truncate text-center text-xs">{name}</span></span>
                    </div>
                    <figcaption className="mt-1 text-[13px] text-muted">{s.phone}</figcaption>
                  </figure>
                  <figure>
                    <div className="flex items-end gap-3">{[16, 32, 48, 96].map((n) => <Pic key={n} art={art} style={style} size={n} />)}</div>
                    <figcaption className="mt-1 text-[13px] text-muted">{s.sizes}: 16, 32, 48, 96</figcaption>
                  </figure>
                </div>
                <div role="status" className="flex flex-col gap-1.5 text-sm">
                  {see && (see.light && see.dark ? <p className="flex items-center gap-2 text-ok"><Check size={17} aria-hidden />{s.fine}</p> : <p className="flex items-center gap-2 text-warn"><TriangleAlert size={17} aria-hidden className="shrink-0" />{!see.light && s.lost.light} {!see.dark && s.lost.dark} {s.lostTip}</p>)}
                  {width != null && width < 512 && <p className="flex items-center gap-2 text-warn"><TriangleAlert size={17} aria-hidden className="shrink-0" />{s.small(width)}</p>}
                </div>
              </div>
            ) : <p className="flex min-h-[220px] items-center justify-center p-6 text-center text-muted">{s.drop}</p>}
          </Panel>
          {art && (
            <Panel title={s.files} actions={<Button size="sm" variant="primary" disabled={!files} onClick={save}>{files ? <Package size={16} aria-hidden /> : <Loader2 size={16} className="animate-spin" aria-hidden />}{s.all}</Button>}>
              <ul className="divide-y divide-line px-4">
                {(files ?? []).map((f) => (
                  <li key={f.path} className="flex items-center gap-3 py-1.5">
                    <div className="min-w-0 flex-1"><p className="truncate font-mono text-[13px] font-medium">{f.path}</p><p className="text-[13px] text-muted">{s.notes[f.note]}</p></div>
                    <span className="text-[13px] text-muted tabular-nums">{formatBytes(bytes(f).length, lang)}</span>
                    <Button size="iconSm" variant="ghost" aria-label={`${s.files}: ${f.path}`} onClick={() => one(f)}><Download size={16} /></Button>
                  </li>
                ))}
              </ul>
              {target === "next" && <p className="border-t border-line px-4 py-3 text-sm text-muted">{s.nextHint}</p>}
            </Panel>
          )}
          {art && target === "web" && (
            <Panel title={s.html} actions={<CopyButton size="sm" variant="secondary" text={snippet(!!svg, theme)} />}>
              <pre tabIndex={0} className="overflow-x-auto p-4 font-mono text-[13px] leading-6">{snippet(!!svg, theme)}</pre>
              <p className="border-t border-line px-4 py-3 text-sm text-muted">{s.htmlHint}</p>
            </Panel>
          )}
        </div>
      </div>
      </div>
    </AppFrame>
  );
}
