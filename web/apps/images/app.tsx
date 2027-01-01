"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Loader2, Package, Trash2, X } from "lucide-react";
import { zipSync } from "fflate";
import { useLang } from "@/components/providers/lang";
import { Panel, Toolbar } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { downloadBlob, formatBytes } from "@/lib/utils";
import { withoutPhotoData } from "@/lib/photo-meta";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { HEX, oneOf } from "@/platform/conform";
import { useDocuments, useEntryMode } from "@/platform/documents";
import { PresetPicker } from "@/platform/preset-picker";
import type { Command } from "@/platform/commands";
import { FITS, GOALS, shrinkTo, type Goal } from "./goals";

/**
 * plumari bilder: compress, convert and resize many images at once, compare before and after,
 * download one by one or as ZIP. Images never leave the device; with autosave they stay in IndexedDB.
 */
type Fmt = "keep" | "image/jpeg" | "image/png" | "image/webp";
type Resize = "none" | "maxw" | "maxh" | "percent";
type Img = { id: string; name: string; blob: Blob };
type Settings = { fmt: Fmt; q: number; resize: Resize; size: string; pct: string; suffix: string; bg: string };
type St = Settings & { mode: string; goal: Goal | ""; files: Img[] };
/** What is really used: the own settings, or those of the chosen place. */
type Plan = Omit<Settings, "resize"> & { resize: Resize | "side"; maxBytes: number };
type Out = { animated?: boolean; over?: boolean; blob?: Blob; url?: string; w?: number; h?: number; ow?: number; oh?: number; err?: boolean };

const APP = "images";
const DEFAULTS: Record<string, Partial<Settings>> = {
  compress: { fmt: "keep", q: 0.75, resize: "maxw", size: "2000" },
  convert: { fmt: "image/webp", q: 0.85, resize: "none" },
  resize: { fmt: "keep", q: 0.9, resize: "maxw", size: "1200" },
};
const initial = (mode = "compress"): St => ({ mode, goal: "", files: [], fmt: "keep", q: 0.75, resize: "none", size: "2000", pct: "50", suffix: "", bg: "#FFFFFF", ...DEFAULTS[mode] });
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
let seq = 0;

/** Only real image files survive a restore; the rest of the shape is checked by the platform. */
const migrate = (x: unknown): St => {
  const o = { ...initial(), ...(x as Partial<St>) };
  return {
    ...o,
    mode: oneOf(o.mode, ["compress", "convert", "resize"], "compress"),
    goal: oneOf(o.goal, ["", ...GOALS], ""),
    fmt: oneOf(o.fmt, ["keep", "image/jpeg", "image/png", "image/webp"], "keep"),
    resize: oneOf(o.resize, ["none", "maxw", "maxh", "percent"], "none"),
    q: Math.min(1, Math.max(0.3, Number(o.q) || 0.75)),
    bg: HEX.test(o.bg) ? o.bg : "#FFFFFF",
    files: (Array.isArray(o.files) ? o.files : []).filter((f) => f?.blob instanceof Blob && typeof f.id === "string" && typeof f.name === "string"),
  };
};

const S = {
  en: {
    modes: { compress: "Compress", convert: "Convert", resize: "Resize" }, mode: "Task",
    add: "Add images", drop: "Drop images here or choose files. JPG, PNG, WebP, GIF, AVIF.", empty: "No images yet.",
    fmt: "Format", keep: "Keep", quality: "Quality", resize: "Size", none: "Original", maxw: "Max. width", maxh: "Max. height", percent: "Percent",
    px: "Pixels", pct: "%", suffix: "File name suffix", bg: "Background for JPG",
    total: (a: string, b: string) => `${a} → ${b}`, saved: (p: number) => (p >= 0 ? `${p} % smaller` : `${-p} % larger`),
    zip: "All as ZIP", remove: "Remove", clear: "Remove all", fail: "This image could not be read.", working: "Working…",
    rejected: (n: string) => `Not added: ${n}. SVG and other files do not work here.`,
    noWebp: "This device cannot write WebP, so the images were saved as PNG.",
    animated: (n: string) => `Only the first frame of the animation is kept: ${n}`,
    images: (n: number) => `${n} ${n === 1 ? "image" : "images"}`, download: "Download", zipName: "plumari-images.zip",
    goal: "Made for", goals: { own: "My own settings", discord: "Discord", whatsapp: "WhatsApp", "whatsapp-hd": "WhatsApp HD", instagram: "Instagram", mail: "E-mail" },
    goalHint: {
      discord: "Full resolution, at most 20 MB per image. That is the limit without Nitro.",
      whatsapp: "At most 1600 pixels on the long side, as JPG. About the size WhatsApp sends normal photos in.",
      "whatsapp-hd": "At most 4096 pixels on the long side, as JPG. Choose HD in WhatsApp when you send it.",
      instagram: "At most 1080 pixels wide, as JPG. Nothing is cropped.",
      mail: "At most 2000 pixels on the long side, as JPG. Several photos fit into one e-mail.",
    },
    over: (n: string) => `Still larger than 20 MB: ${n}`,
    compare: "Before and after", before: "Before", after: "After", slider: "Compare position",
  },
  de: {
    modes: { compress: "Komprimieren", convert: "Umwandeln", resize: "Skalieren" }, mode: "Aufgabe",
    add: "Bilder hinzufügen", drop: "Bilder hier ablegen oder Dateien wählen. JPG, PNG, WebP, GIF, AVIF.", empty: "Noch keine Bilder.",
    fmt: "Format", keep: "Beibehalten", quality: "Qualität", resize: "Größe", none: "Original", maxw: "Max. Breite", maxh: "Max. Höhe", percent: "Prozent",
    px: "Pixel", pct: "%", suffix: "Zusatz im Dateinamen", bg: "Hintergrund für JPG",
    total: (a: string, b: string) => `${a} → ${b}`, saved: (p: number) => (p >= 0 ? `${p} % kleiner` : `${-p} % größer`),
    zip: "Alle als ZIP", remove: "Entfernen", clear: "Alle entfernen", fail: "Dieses Bild konnte nicht gelesen werden.", working: "Wird verarbeitet…",
    rejected: (n: string) => `Nicht hinzugefügt: ${n}. SVG und andere Dateien gehen hier nicht.`,
    noWebp: "Dieses Gerät kann kein WebP schreiben, deshalb wurden die Bilder als PNG gespeichert.",
    animated: (n: string) => `Von der Animation bleibt nur das erste Bild: ${n}`,
    images: (n: number) => `${n} ${n === 1 ? "Bild" : "Bilder"}`, download: "Herunterladen", zipName: "plumari-bilder.zip",
    goal: "Passend für", goals: { own: "Eigene Werte", discord: "Discord", whatsapp: "WhatsApp", "whatsapp-hd": "WhatsApp HD", instagram: "Instagram", mail: "E-Mail" },
    goalHint: {
      discord: "Volle Auflösung, höchstens 20 MB pro Bild. Das ist die Grenze ohne Nitro.",
      whatsapp: "Höchstens 1600 Pixel an der langen Seite, als JPG. Etwa so groß verschickt WhatsApp normale Fotos.",
      "whatsapp-hd": "Höchstens 4096 Pixel an der langen Seite, als JPG. Wähle beim Senden in WhatsApp HD.",
      instagram: "Höchstens 1080 Pixel breit, als JPG. Es wird nichts abgeschnitten.",
      mail: "Höchstens 2000 Pixel an der langen Seite, als JPG. So passen mehrere Fotos in eine E-Mail.",
    },
    over: (n: string) => `Immer noch größer als 20 MB: ${n}`,
    compare: "Vorher und nachher", before: "Vorher", after: "Nachher", slider: "Vergleichsposition",
  },
};

/** GIF, WebP or PNG with more than one frame. The browser can only re-encode the first one. */
async function isAnimated(blob: Blob) {
  if (!/gif|webp|png/.test(blob.type)) return false;
  const b = new Uint8Array(await blob.arrayBuffer());
  const has = (s: string, from: number, to: number) => {
    const c = [...s].map((x) => x.charCodeAt(0));
    for (let i = from; i < Math.min(to, b.length - c.length); i++) if (c.every((v, k) => b[i + k] === v)) return true;
    return false;
  };
  if (blob.type === "image/webp") return has("ANIM", 12, 64);
  if (blob.type === "image/png") return has("acTL", 8, 200);
  // GIF: count graphic control blocks (0x21 0xF9 0x04) that are followed by a frame.
  let frames = 0;
  for (let i = 13; i < b.length - 8 && frames < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4 && b[i + 7] === 0) frames++;
  return frames > 1;
}

async function encode(blob: Blob, st: Plan) {
  const animated = await isAnimated(blob);
  const bmp = await createImageBitmap(blob);
  const n = Number(st.size) || 0;
  let scale = 1;
  if (st.resize === "maxw" && n > 0 && bmp.width > n) scale = n / bmp.width;
  if (st.resize === "maxh" && n > 0 && bmp.height > n) scale = n / bmp.height;
  if (st.resize === "side" && n > 0) scale = Math.min(1, n / Math.max(bmp.width, bmp.height));
  if (st.resize === "percent") scale = Math.max(0.01, (Number(st.pct) || 100) / 100);
  const ow = bmp.width;
  const oh = bmp.height;
  const px = (k: number) => [Math.max(1, Math.round(ow * k)), Math.max(1, Math.round(oh * k))];
  let [w, h] = px(scale);
  // An untouched animation is better than its first frame.
  if (animated && st.fmt === "keep" && w === ow && h === oh) {
    bmp.close();
    return { blob, w, h, ow, oh, animated: false, over: st.maxBytes > 0 && blob.size > st.maxBytes };
  }
  // Photos from phones (HEIC, AVIF) would become huge as PNG where a size has to be met.
  const type = st.fmt !== "keep" ? st.fmt : EXT[blob.type] ? blob.type : st.maxBytes && /hei[cf]|avif/.test(blob.type) ? "image/jpeg" : "image/png";
  const draw = (t: { type: string; q: number; scale: number }) => {
    const c = new OffscreenCanvas(...(px(t.scale) as [number, number]));
    const ctx = c.getContext("2d")!;
    if (t.type === "image/jpeg") {
      ctx.fillStyle = st.bg;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return c.convertToBlob({ type: t.type, quality: t.q });
  };
  /** Whether nothing is see-through, looked at in strips to spare the memory. */
  const opaque = () => {
    const rows = 256;
    const ctx = new OffscreenCanvas(ow, rows).getContext("2d", { willReadFrequently: true })!;
    for (let y = 0; y < oh; y += rows) {
      ctx.clearRect(0, 0, ow, rows);
      ctx.drawImage(bmp, 0, -y);
      const d = ctx.getImageData(0, 0, ow, Math.min(rows, oh - y)).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return false;
    }
    return true;
  };
  let out = await draw({ type, q: st.q, scale });
  if (st.maxBytes && out.size > st.maxBytes && blob.size > st.maxBytes) {
    const fit = await shrinkTo(out, { type, q: st.q, scale }, st.maxBytes, draw, opaque);
    out = fit.blob;
    [w, h] = px(fit.scale);
  }
  bmp.close();
  // Re-encoding an already small file in the same format can make it larger: keep the original then,
  // but without place and camera data, which drawing it again would have removed too.
  if (out.size >= blob.size && type === blob.type && w === ow && h === oh) {
    const kept = await withoutPhotoData(blob);
    if (kept) return { blob: kept, w, h, ow, oh, animated: false };
  }
  return { blob: out, w, h, ow, oh, animated, over: st.maxBytes > 0 && out.size > st.maxBytes };
}

const outName = (name: string, st: { suffix: string }, type: string) => `${name.replace(/\.[^.]+$/, "")}${st.suffix}.${EXT[type] ?? "png"}`;

export default function ImagesApp({ mode: entry }: { mode?: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial: () => initial(entry), migrate });
  useEntryMode(docs, entry);
  const st = docs.active.state;
  const patch = (p: Partial<St>, key?: string) => docs.store.set((o) => ({ ...o, ...p }), key);
  const settings: Settings = { fmt: st.fmt, q: st.q, resize: st.resize, size: st.size, pct: st.pct, suffix: st.suffix, bg: st.bg };
  const goal = st.mode === "compress" ? st.goal : "";
  const plan: Plan = goal ? { ...settings, ...FITS[goal], suffix: "" } : { ...settings, maxBytes: 0 };
  const sig = JSON.stringify(plan);

  const [outs, setOuts] = useState<Record<string, Out & { sig: string }>>({});
  const [srcUrls, setSrcUrls] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [split, setSplit] = useState(50);
  const [rejected, setRejected] = useState<string[]>([]);

  // Preview URLs for the inputs.
  useEffect(() => {
    const m: Record<string, string> = {};
    st.files.forEach((f) => (m[f.id] = URL.createObjectURL(f.blob)));
    const t = setTimeout(() => setSrcUrls(m), 0);
    return () => {
      clearTimeout(t);
      Object.values(m).forEach(URL.revokeObjectURL);
    };
  }, [st.files]);

  // Encode what is missing whenever files or settings change. Debounced, one at a time. Results that
  // still fit are kept, so adding one image to fifty does not start over.
  const done = useRef(new Map<string, { sig: string; url?: string }>());
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      const here = new Set(st.files.map((f) => f.id));
      for (const [id, o] of done.current) {
        if (here.has(id)) continue;
        if (o.url) URL.revokeObjectURL(o.url);
        done.current.delete(id);
      }
      for (const f of st.files) {
        const old = done.current.get(f.id);
        if (old?.sig === sig) continue;
        let r: Out;
        try {
          r = await encode(f.blob, JSON.parse(sig));
          if (!live) return;
          r.url = URL.createObjectURL(r.blob!);
        } catch {
          r = { err: true };
        }
        if (!live) return;
        done.current.set(f.id, { sig, url: r.url });
        setOuts((o) => ({ ...o, [f.id]: { ...r, sig } }));
        if (old?.url) setTimeout(() => URL.revokeObjectURL(old.url!), 1000);
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [st.files, sig]);
  useEffect(() => {
    const m = done.current;
    return () => {
      m.forEach((o) => o.url && URL.revokeObjectURL(o.url));
      m.clear();
    };
  }, []);

  const ready = st.files.filter((f) => outs[f.id]?.sig === sig && outs[f.id]?.blob);
  const busy = ready.length + st.files.filter((f) => outs[f.id]?.sig === sig && outs[f.id]?.err).length < st.files.length;
  const after = ready.reduce((n, f) => n + (outs[f.id].blob?.size ?? 0), 0);
  const allBefore = ready.reduce((n, f) => n + f.blob.size, 0);
  const noWebp = plan.fmt === "image/webp" && ready.some((f) => outs[f.id].blob!.type !== "image/webp");
  const over = ready.filter((f) => outs[f.id].over);
  const firstFrame = ready.filter((f) => outs[f.id].animated);
  const selected = st.files.find((f) => f.id === sel) ?? st.files[0];

  const addFiles = (list: { name?: string; blob: Blob }[]) => {
    const good = list.filter((f) => f.blob.type.startsWith("image/") && f.blob.type !== "image/svg+xml");
    setRejected(list.filter((f) => !good.includes(f)).map((f) => f.name || "?"));
    if (!good.length) return;
    const add = good.map((f) => ({ id: `im${Date.now().toString(36)}${seq++}`, name: f.name || "image", blob: f.blob }));
    docs.store.set((o) => ({ ...o, files: [...o.files, ...add] }));
  };
  const onOpen = (f: FileIn) => addFiles([{ name: f.name, blob: f.blob ?? new Blob([f.text], { type: f.mime }) }]);

  const zip = () => {
    Promise.all(ready.map(async (f) => [outName(f.name, plan, outs[f.id].blob!.type), new Uint8Array(await outs[f.id].blob!.arrayBuffer())] as const)).then((entries) => {
      const files: Record<string, [Uint8Array, { level: 0 }]> = {};
      entries.forEach(([n, d]) => {
        let name = n;
        for (let i = 2; files[name]; i++) name = n.replace(/(\.\w+)$/, `-${i}$1`);
        files[name] = [d, { level: 0 }];
      });
      downloadBlob(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), s.zipName);
    });
  };
  const pick = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.multiple = true;
    i.accept = "image/*";
    i.onchange = () => i.files && addFiles(Array.from(i.files).map((f) => ({ name: f.name, blob: f })));
    i.click();
  };

  const commands: Command[] = [
    { id: "zip", label: s.zip, keys: "mod+enter", run: zip, disabled: !ready.length, inInputs: true },
    { id: "add", label: s.add, run: pick },
  ];

  const sOut = selected && outs[selected.id]?.sig === sig ? outs[selected.id] : undefined;

  return (
    <AppFrame
      shareSettings={() => ({ mode: st.mode, goal: st.goal, fmt: st.fmt, q: st.q, resize: st.resize, size: st.size, pct: st.pct, suffix: st.suffix, bg: st.bg })}
      app={APP}
      docs={docs}
      accept={["image/*"]}
      onOpen={onOpen}
      exports={ready.length ? [{ id: "zip", label: s.zip, run: zip }, ...ready.slice(0, 8).map((f) => ({ id: f.id, label: outName(f.name, plan, outs[f.id].blob!.type), run: () => downloadBlob(outs[f.id].blob!, outName(f.name, plan, outs[f.id].blob!.type)) }))] : []}
      next={selected && sOut?.blob ? "image" : null}
      hold={busy || ready.length < st.files.length || rejected.length > 0}
      results={() => ready.map((f) => ({ name: outName(f.name, plan, outs[f.id].blob!.type), mime: outs[f.id].blob!.type, blob: outs[f.id].blob! }))}
      toTray={() => (selected && sOut?.blob ? { name: outName(selected.name, plan, sOut.blob.type), mime: sOut.blob.type, blob: sOut.blob } : null)}
      commands={commands}
      autoTitle={(x) => (x.files.length ? `${x.files[0].name.replace(/\.[^.]+$/, "")}${x.files.length > 1 ? ` +${x.files.length - 1}` : ""}` : null)}
      settings={<PresetPicker<Settings & { goal?: Goal | "" }> app={APP} current={{ ...settings, goal }} apply={(v) => patch({ goal: "", ...v, ...(v.goal ? { mode: "compress" } : {}) })} />}
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m, ...DEFAULTS[m] })} options={(["compress", "convert", "resize"] as const).map((m) => ({ value: m, label: s.modes[m] }))} className="self-start" />

        {st.mode === "compress" && (
          <div className="flex flex-col items-start gap-1.5">
            <span aria-hidden className="text-sm font-semibold">{s.goal}</span>
            <Segmented size="sm" label={s.goal} value={goal || "own"} onChange={(g) => patch({ goal: g === "own" ? "" : g })} options={(["own", ...GOALS] as const).map((g) => ({ value: g, label: s.goals[g] }))} />
            {goal && <p className="text-sm text-muted">{s.goalHint[goal]}</p>}
          </div>
        )}

        {!goal && <Toolbar>
          <Field label={s.fmt} htmlFor="im-fmt">
            <Select id="im-fmt" value={st.fmt} onChange={(e) => patch({ fmt: e.target.value as Fmt })} className="h-10 w-auto">
              <option value="keep">{s.keep}</option>
              <option value="image/jpeg">JPG</option>
              <option value="image/png">PNG</option>
              <option value="image/webp">WebP</option>
            </Select>
          </Field>
          <Field label={`${s.quality} ${Math.round(st.q * 100)} %`} htmlFor="im-q">
            <input id="im-q" type="range" min={0.3} max={1} step={0.05} value={st.q} disabled={st.fmt === "image/png"} onChange={(e) => patch({ q: Number(e.target.value) }, "q")} className="h-10 w-40 accent-[var(--cat-solid)]" />
          </Field>
          <Field label={s.resize} htmlFor="im-rs">
            <div className="flex items-center gap-2">
              <Select id="im-rs" value={st.resize} onChange={(e) => patch({ resize: e.target.value as Resize })} className="h-10 w-auto">
                <option value="none">{s.none}</option>
                <option value="maxw">{s.maxw}</option>
                <option value="maxh">{s.maxh}</option>
                <option value="percent">{s.percent}</option>
              </Select>
              {(st.resize === "maxw" || st.resize === "maxh") && <Input aria-label={s.px} inputMode="numeric" value={st.size} onChange={(e) => patch({ size: e.target.value.replace(/\D/g, "") }, "size")} className="h-10 w-24 font-mono" />}
              {st.resize === "percent" && <Input aria-label={s.pct} inputMode="numeric" value={st.pct} onChange={(e) => patch({ pct: e.target.value.replace(/\D/g, "") }, "pct")} className="h-10 w-20 font-mono" />}
            </div>
          </Field>
          <Field label={s.suffix} htmlFor="im-sfx"><Input id="im-sfx" value={st.suffix} placeholder="-web" onChange={(e) => patch({ suffix: e.target.value }, "sfx")} className="h-10 w-28" /></Field>
          {(st.fmt === "image/jpeg" || (st.fmt === "keep" && st.files.some((f) => f.blob.type === "image/jpeg"))) && (
            <Field label={s.bg} htmlFor="im-bg"><input id="im-bg" type="color" value={st.bg} onChange={(e) => patch({ bg: e.target.value.toUpperCase() }, "bg")} className="h-10 w-14 cursor-pointer rounded-sm border border-line bg-surface p-1" /></Field>
          )}
        </Toolbar>}

        {(noWebp || over.length > 0 || firstFrame.length > 0 || rejected.length > 0) && (
          <ul role="status" className="flex flex-col gap-1.5 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm">
            {rejected.length > 0 && <li>{s.rejected(rejected.join(", "))}</li>}
            {noWebp && <li>{s.noWebp}</li>}
            {over.length > 0 && <li>{s.over(over.map((f) => f.name).join(", "))}</li>}
            {firstFrame.length > 0 && <li>{s.animated(firstFrame.map((f) => f.name).join(", "))}</li>}
          </ul>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel
            title={s.images(st.files.length)}
            meta={ready.length ? <span role="status">{s.total(formatBytes(allBefore, lang), formatBytes(after, lang))} · {s.saved(Math.round((1 - after / Math.max(1, allBefore)) * 100))}</span> : null}
            actions={
              <>
                <Button variant="ghost" size="sm" onClick={pick}><ImagePlus size={16} aria-hidden /><span className="max-sm:sr-only">{s.add}</span></Button>
                {st.files.length > 0 && <Button variant="ghost" size="sm" onClick={() => patch({ files: [] })}><Trash2 size={16} aria-hidden /><span className="max-sm:sr-only">{s.clear}</span></Button>}
              </>
            }
          >
            {st.files.length === 0 ? (
              <button type="button" onClick={pick} className="flex h-[360px] w-full flex-col items-center justify-center gap-3 p-6 text-center text-muted hover:bg-surface-2">
                <ImagePlus size={32} className="text-cat" aria-hidden />
                <span className="max-w-[36ch]">{s.drop}</span>
              </button>
            ) : (
              <ul className="max-h-[520px] divide-y divide-line overflow-auto">
                {st.files.map((f) => {
                  const o = outs[f.id]?.sig === sig ? outs[f.id] : undefined;
                  const on = selected?.id === f.id;
                  return (
                    <li key={f.id} className={`flex items-center gap-3 px-3 py-2 ${on ? "bg-cat-tint" : "hover:bg-surface-2"}`}>
                      <button type="button" onClick={() => setSel(f.id)} aria-pressed={on} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {srcUrls[f.id] ? <img src={srcUrls[f.id]} alt="" className="size-12 shrink-0 rounded-[6px] border border-line object-cover" /> : <span className="size-12 shrink-0 rounded-[6px] bg-surface-2" />}
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{f.name}</span>
                          <span className="block text-[13px] text-muted">
                            {o?.err ? <span className="text-err">{s.fail}</span> : o?.blob ? (
                              <>
                                {o.ow}×{o.oh} → {o.w}×{o.h} · {formatBytes(f.blob.size, lang)} → <strong className="text-ink">{formatBytes(o.blob.size, lang)}</strong>
                              </>
                            ) : (
                              <span className="inline-flex items-center gap-1"><Loader2 size={13} className="animate-spin" aria-hidden />{s.working}</span>
                            )}
                          </span>
                        </span>
                      </button>
                      {o?.blob && <Button size="iconSm" variant="ghost" aria-label={`${s.download}: ${outName(f.name, plan, o.blob.type)}`} onClick={() => downloadBlob(o.blob!, outName(f.name, plan, o.blob!.type))}><Download size={16} /></Button>}
                      <Button size="iconSm" variant="ghost" aria-label={`${s.remove}: ${f.name}`} onClick={() => patch({ files: st.files.filter((x) => x.id !== f.id) })}><X size={16} /></Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <Panel kind="output" title={s.compare} actions={<Button variant="primary" size="sm" disabled={!ready.length || busy} onClick={zip}>{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Package size={16} aria-hidden />}{s.zip}</Button>}>
            {selected && srcUrls[selected.id] ? (
              <div className="flex flex-col gap-3 p-4">
                <div className="relative overflow-hidden rounded-sm border border-line bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)] bg-[length:16px_16px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sOut?.url ?? srcUrls[selected.id]} alt={`${s.after}: ${selected.name}`} className="block max-h-[420px] w-full object-contain" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={srcUrls[selected.id]} alt={`${s.before}: ${selected.name}`} className="absolute inset-0 block h-full w-full object-contain" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-cat-solid" style={{ left: `${split}%` }} />
                  <span className="absolute top-2 left-2 rounded-[6px] bg-ink/75 px-2 py-0.5 text-[12px] font-semibold text-bg">{s.before}</span>
                  <span className="absolute top-2 right-2 rounded-[6px] bg-ink/75 px-2 py-0.5 text-[12px] font-semibold text-bg">{s.after}</span>
                </div>
                <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label={s.slider} className="w-full accent-[var(--cat-solid)]" />
                {sOut?.blob && <p className="text-sm text-muted">{formatBytes(selected.blob.size, lang)} → <strong className="text-ink">{formatBytes(sOut.blob.size, lang)}</strong> · {s.saved(Math.round((1 - sOut.blob.size / selected.blob.size) * 100))}</p>}
              </div>
            ) : (
              <p className="flex h-[360px] items-center justify-center p-6 text-muted">{s.empty}</p>
            )}
          </Panel>
        </div>
      </div>
    </AppFrame>
  );
}
