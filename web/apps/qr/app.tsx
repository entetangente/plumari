"use client";

import { useMemo, useState } from "react";
import { Download, ImagePlus, Package, Printer, X } from "lucide-react";
import { zipSync, strToU8 } from "fflate";
import { useLang } from "@/components/providers/lang";
import { Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { csvCell, parseCsv } from "@/lib/csv";
import { downloadBlob, downloadText } from "@/lib/utils";
import { entry, linesFromTable, sheetPdf, SHEETS, type PerPage } from "./labels";
import { AppFrame, type FileIn } from "@/platform/app-frame";
import { detect } from "@/platform/content";
import { useDocuments } from "@/platform/documents";
import { PresetPicker } from "@/platform/preset-picker";
import type { Command } from "@/platform/commands";
import { HEX, oneOf } from "@/platform/conform";
import { LOGO, mailto, qrSvg, smsto, svgToPng, vcard, wifiPayload, type Contact, type Look } from "./render";

/** plumari qr: links, Wi-Fi, contacts, mail and SMS as styled codes; batch to ZIP. */
type Kind = "url" | "text" | "wifi" | "contact" | "email" | "sms";
type St = Look & {
  mode: "create" | "batch";
  kind: Kind;
  url: string;
  text: string;
  wifi: { ssid: string; pass: string; sec: string; hidden: boolean };
  contact: Contact;
  email: { to: string; subject: string; body: string };
  sms: { phone: string; body: string };
  batch: string;
  fmt: "svg" | "png";
  size: number;
  per: PerPage;
};
const APP = "qr";
const initial = (): St => ({
  mode: "create",
  kind: "url",
  url: "https://plumari.io",
  text: "",
  wifi: { ssid: "", pass: "", sec: "WPA", hidden: false },
  contact: { first: "", last: "", org: "", phone: "", email: "", url: "" },
  email: { to: "", subject: "", body: "" },
  sms: { phone: "", body: "" },
  fg: "#17142B",
  bg: "#FFFFFF",
  transparent: false,
  style: "square",
  ec: "M",
  margin: 2,
  batch: "https://plumari.io/de\nhttps://plumari.io/en\nhttps://plumari.io/de/tools",
  fmt: "svg",
  size: 1024,
  per: 12,
});

/** Colours, logo and fixed choices are checked here, value types by the platform. */
const migrate = (x: unknown): St => {
  const b = initial();
  const o = { ...b, ...(x as Partial<St>) };
  return {
    ...o,
    mode: oneOf(o.mode, ["create", "batch"], "create"),
    kind: oneOf(o.kind, ["url", "text", "wifi", "contact", "email", "sms"], "url"),
    fg: HEX.test(o.fg) ? o.fg : b.fg,
    bg: HEX.test(o.bg) ? o.bg : b.bg,
    style: oneOf(o.style, ["square", "rounded", "dots"], "square"),
    ec: oneOf(o.ec, ["L", "M", "Q", "H"], "M"),
    margin: [0, 1, 2, 4].includes(o.margin) ? o.margin : 2,
    fmt: oneOf(o.fmt, ["svg", "png"], "svg"),
    per: o.per in SHEETS ? o.per : 12,
    size: [512, 1024, 2048].includes(o.size) ? o.size : 1024,
    logo: typeof o.logo === "string" && LOGO.test(o.logo) ? o.logo : undefined,
  };
};

const S = {
  en: {
    mode: "Mode", create: "One code", batch: "Many codes",
    kind: "Content", kinds: { url: "Link", text: "Text", wifi: "Wi-Fi", contact: "Contact", email: "E-mail", sms: "SMS" },
    link: "Address", text: "Text", ssid: "Network name", pass: "Password", sec: "Security", none: "None", hidden: "Hidden network",
    first: "First name", last: "Last name", org: "Company", phone: "Phone", mail: "E-mail", web: "Website",
    to: "To", subject: "Subject", body: "Message",
    look: "Look", fg: "Code", bg: "Background", transparent: "Transparent background", style: "Modules", styles: { square: "Square", rounded: "Rounded", dots: "Dots" },
    ec: "Error correction", margin: "Quiet zone", logo: "Logo in the middle", logoAdd: "Add logo", logoHint: "With a logo the code uses the highest error correction.", size: "PNG size",
    qr: "QR code", empty: "Fill in the fields to create a code.", contrast: "Low contrast: many phones will not read this code.",
    lines: "One entry per line", count: (n: number) => `${n} codes`, zip: "Download ZIP", fmt: "Format",
    payload: "Encoded content", file: "File",
    tooLong: "This is too much for one QR code. Shorten the content or choose a lower error correction.",
    batchTooLong: (n: number[]) => `Too long for a QR code, left out: line ${n.slice(0, 8).join(", ")}${n.length > 8 ? " …" : ""}`,
    logoRemove: "Remove logo",
    sheet: "Print sheet (PDF)", per: "Codes per A4 page", tabHint: "Paste two columns from a spreadsheet: the second one is printed below the code.", label: "Label", failed: "The sheet could not be made.",
  },
  de: {
    mode: "Modus", create: "Ein Code", batch: "Viele Codes",
    kind: "Inhalt", kinds: { url: "Link", text: "Text", wifi: "WLAN", contact: "Kontakt", email: "E-Mail", sms: "SMS" },
    link: "Adresse", text: "Text", ssid: "Netzwerkname", pass: "Passwort", sec: "Verschlüsselung", none: "Keine", hidden: "Verstecktes Netzwerk",
    first: "Vorname", last: "Nachname", org: "Firma", phone: "Telefon", mail: "E-Mail", web: "Website",
    to: "An", subject: "Betreff", body: "Nachricht",
    look: "Aussehen", fg: "Code", bg: "Hintergrund", transparent: "Transparenter Hintergrund", style: "Module", styles: { square: "Eckig", rounded: "Abgerundet", dots: "Punkte" },
    ec: "Fehlerkorrektur", margin: "Ruhezone", logo: "Logo in der Mitte", logoAdd: "Logo hinzufügen", logoHint: "Mit Logo nutzt der Code die höchste Fehlerkorrektur.", size: "PNG-Größe",
    qr: "QR-Code", empty: "Felder ausfüllen, um einen Code zu erzeugen.", contrast: "Zu wenig Kontrast: Viele Handys lesen diesen Code nicht.",
    lines: "Ein Eintrag pro Zeile", count: (n: number) => `${n} Codes`, zip: "ZIP herunterladen", fmt: "Format",
    payload: "Kodierter Inhalt", file: "Datei",
    tooLong: "Das ist zu viel für einen QR-Code. Kürze den Inhalt oder wähle eine niedrigere Fehlerkorrektur.",
    batchTooLong: (n: number[]) => `Zu lang für einen QR-Code, wird ausgelassen: Zeile ${n.slice(0, 8).join(", ")}${n.length > 8 ? " …" : ""}`,
    logoRemove: "Logo entfernen",
    sheet: "Druckbogen (PDF)", per: "Codes pro A4-Seite", tabHint: "Zwei Spalten aus einer Tabelle einfügen: Die zweite steht dann unter dem Code.", label: "Beschriftung", failed: "Der Druckbogen ließ sich nicht erstellen.",
  },
};

function lum(hex: string) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export default function QrApp() {
  const { lang } = useLang();
  const s = S[lang];
  const docs = useDocuments<St>(APP, { initial, migrate });
  const st = docs.active.state;
  const set = docs.store.set;
  const patch = (p: Partial<St>, key?: string) => set((o) => ({ ...o, ...p }), key);
  const sub = <K extends "wifi" | "contact" | "email" | "sms">(k: K, p: Partial<St[K]>, key: string) => set((o) => ({ ...o, [k]: { ...o[k], ...p } }), key);
  const [busy, setBusy] = useState(false);
  const [sheetErr, setSheetErr] = useState(false);

  const data = { url: st.url.trim(), text: st.text, wifi: wifiPayload(st.wifi), contact: vcard(st.contact), email: mailto(st.email), sms: smsto(st.sms) }[st.kind];
  const look: Look = { fg: st.fg, bg: st.bg, transparent: st.transparent, style: st.style, ec: st.ec, margin: st.margin, logo: st.logo };
  const svg = useMemo(() => {
    if (!data) return "";
    try {
      return qrSvg(data, look);
    } catch {
      return "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, st.fg, st.bg, st.transparent, st.style, st.ec, st.margin, st.logo]);
  const lowContrast = (() => {
    const a = lum(st.fg);
    const b = st.transparent ? 1 : lum(st.bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 3 || a > b;
  })();

  const tooLong = !!data && !svg;

  const batchLines = st.batch.split("\n").map((l) => l.trim()).filter(Boolean);
  const name = (i: number) => `qr-${String(i + 1).padStart(3, "0")}`;
  const small = useMemo(
    () =>
      st.mode !== "batch"
        ? []
        : batchLines.map((l, i) => {
            l = entry(l).data;
            if (i > 8 && l.length < 1000) return { l, svg: "", ok: true };
            try {
              return { l, svg: qrSvg(l, { ...look, logo: undefined }), ok: !st.logo || !!qrSvg(l, look) };
            } catch {
              return { l, svg: "", ok: false };
            }
          }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [st.mode, st.batch, look.fg, look.bg, look.transparent, look.style, look.ec, look.margin, look.logo],
  );
  const failed = small.flatMap((x, i) => (x.ok ? [] : [i + 1]));
  const zip = async () => {
    setBusy(true);
    try {
      const files: Record<string, Uint8Array> = {};
      const index = [`${s.file};${s.kind};${s.label}`];
      for (const [i, line] of batchLines.entries()) {
        if (!small[i]?.ok) continue;
        const { data: code, label } = entry(line);
        const one = qrSvg(code, look);
        files[`${name(i)}.${st.fmt}`] = st.fmt === "svg" ? strToU8(one) : new Uint8Array(await (await svgToPng(one, st.size)).arrayBuffer());
        index.push(`${name(i)}.${st.fmt};${csvCell(code, ";")};${csvCell(label, ";")}`);
      }
      files["index.csv"] = strToU8("\uFEFF" + index.join("\n"));
      downloadBlob(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), "qr-codes.zip");
    } finally {
      setBusy(false);
    }
  };
  const sheet = async () => {
    setBusy(true);
    setSheetErr(false);
    try {
      downloadBlob(await sheetPdf(batchLines.filter((_, i) => small[i]?.ok), look, st.per), lang === "de" ? "qr-druckbogen.pdf" : "qr-sheet.pdf");
    } catch {
      setSheetErr(true);
    }
    setBusy(false);
  };
  const png = async () => svg && downloadBlob(await svgToPng(svg, st.size), "qr-code.png");

  const onOpen = (f: FileIn) => {
    if (f.mime === "text/uri-list") return docs.store.newDoc({ ...st, mode: "create", kind: "url", url: f.text.trim() });
    if (f.mime === "text/plain" && !f.name && !f.text.trim().includes("\n")) {
      // Pasted: an address or a number gets the code that writes or calls, anything else stays text.
      const t = f.text.trim(), type = detect({ text: t })?.type.id;
      if (type === "mail") return docs.store.newDoc({ ...st, mode: "create", kind: "email", email: { to: t, subject: "", body: "" } });
      return docs.store.newDoc({ ...st, mode: "create", kind: "text", text: type === "phone" ? `tel:${t.replace(/[^\d+]/g, "")}` : t });
    }
    // A table gives codes and their labels; a plain list is taken line by line, commas included.
    const lines = (/csv|tab-sep/.test(f.mime) || /\.csv$/i.test(f.name) ? linesFromTable(parseCsv(f.text)) : f.text.split(/\r?\n/).map((l) => l.trim())).filter(Boolean);
    docs.store.newDoc({ ...st, mode: "batch", batch: lines.join("\n") }, f.name.replace(/\.[^.]+$/, ""));
  };
  const pickLogo = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "image/*";
    i.onchange = () => {
      const f = i.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => patch({ logo: String(r.result) });
      r.readAsDataURL(f);
    };
    i.click();
  };

  const commands: Command[] = [{ id: "png", label: "PNG", keys: "mod+enter", run: png, disabled: !svg || st.mode !== "create", inInputs: true }];

  return (
    <AppFrame
      app={APP}
      docs={docs}
      accept={["text/plain", "text/csv", ".txt", ".csv"]}
      onOpen={onOpen}
      share={() => ({ ...st, logo: undefined })}
      shareSettings={() => ({ mode: st.mode, kind: st.kind, fg: st.fg, bg: st.bg, transparent: st.transparent, style: st.style, ec: st.ec, margin: st.margin, fmt: st.fmt, size: st.size, per: st.per })}
      next={st.mode === "create" && svg ? "svg" : null}
      toTray={() => (st.mode === "create" && svg ? { name: "qr-code.svg", mime: "image/svg+xml", text: svg } : null)}
      exports={
        st.mode === "create"
          ? [
              { id: "svg", label: "SVG", run: () => svg && downloadText(svg, "qr-code.svg", "image/svg+xml") },
              { id: "png", label: `PNG ${st.size}px`, run: png },
            ]
          : [{ id: "zip", label: s.zip, run: zip }, { id: "sheet", label: s.sheet, run: sheet }]
      }
      autoTitle={(x) => (x.mode === "batch" ? s.batch : x.kind === "url" ? x.url.replace(/^https?:\/\//, "").slice(0, 24) : x.kind === "wifi" ? x.wifi.ssid : x.kind === "contact" ? [x.contact.first, x.contact.last].join(" ").trim() : null)}
      commands={commands}
      settings={
        <PresetPicker<Look>
          app={APP}
          current={{ fg: st.fg, bg: st.bg, transparent: st.transparent, style: st.style, ec: st.ec, margin: st.margin, logo: st.logo }}
          apply={(v) => patch(v)}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented label={s.mode} value={st.mode} onChange={(m) => patch({ mode: m })} options={[{ value: "create", label: s.create }, { value: "batch", label: s.batch }]} className="self-start" />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-5 rounded-md border border-line bg-surface p-5 sm:p-6">
            {st.mode === "create" ? (
              <>
                <div className="-mx-1 overflow-x-auto px-1 pb-1">
                  <Segmented label={s.kind} value={st.kind} onChange={(k) => patch({ kind: k })} options={(Object.keys(s.kinds) as Kind[]).map((k) => ({ value: k, label: s.kinds[k] }))} />
                </div>
                {st.kind === "url" && <Field label={s.link} htmlFor="qr-url"><Input id="qr-url" type="url" value={st.url} onChange={(e) => patch({ url: e.target.value }, "url")} /></Field>}
                {st.kind === "text" && <Field label={s.text} htmlFor="qr-text"><Textarea id="qr-text" value={st.text} onChange={(e) => patch({ text: e.target.value }, "text")} /></Field>}
                {st.kind === "wifi" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={s.ssid} htmlFor="qr-ssid" className="sm:col-span-2"><Input id="qr-ssid" value={st.wifi.ssid} onChange={(e) => sub("wifi", { ssid: e.target.value }, "ssid")} /></Field>
                    <Field label={s.sec} htmlFor="qr-sec"><Select id="qr-sec" value={st.wifi.sec} onChange={(e) => sub("wifi", { sec: e.target.value }, "sec")}><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">{s.none}</option></Select></Field>
                    <Field label={s.pass} htmlFor="qr-pass"><Input id="qr-pass" value={st.wifi.pass} onChange={(e) => sub("wifi", { pass: e.target.value }, "pass")} disabled={st.wifi.sec === "nopass"} /></Field>
                    <Checkbox label={s.hidden} checked={st.wifi.hidden} onChange={(e) => sub("wifi", { hidden: e.target.checked }, "hid")} />
                  </div>
                )}
                {st.kind === "contact" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(["first", "last", "org", "phone", "email", "url"] as (keyof Contact)[]).map((k) => (
                      <Field key={k} label={{ first: s.first, last: s.last, org: s.org, phone: s.phone, email: s.mail, url: s.web }[k]} htmlFor={`qr-c-${k}`}>
                        <Input id={`qr-c-${k}`} type={k === "email" ? "email" : k === "phone" ? "tel" : k === "url" ? "url" : "text"} value={st.contact[k]} onChange={(e) => sub("contact", { [k]: e.target.value }, `c${k}`)} />
                      </Field>
                    ))}
                  </div>
                )}
                {st.kind === "email" && (
                  <div className="grid gap-4">
                    <Field label={s.to} htmlFor="qr-to"><Input id="qr-to" type="email" value={st.email.to} onChange={(e) => sub("email", { to: e.target.value }, "to")} /></Field>
                    <Field label={s.subject} htmlFor="qr-sub"><Input id="qr-sub" value={st.email.subject} onChange={(e) => sub("email", { subject: e.target.value }, "sub")} /></Field>
                    <Field label={s.body} htmlFor="qr-body"><Textarea id="qr-body" value={st.email.body} onChange={(e) => sub("email", { body: e.target.value }, "body")} className="min-h-24" /></Field>
                  </div>
                )}
                {st.kind === "sms" && (
                  <div className="grid gap-4">
                    <Field label={s.phone} htmlFor="qr-tel"><Input id="qr-tel" type="tel" value={st.sms.phone} onChange={(e) => sub("sms", { phone: e.target.value }, "tel")} /></Field>
                    <Field label={s.body} htmlFor="qr-sms"><Textarea id="qr-sms" value={st.sms.body} onChange={(e) => sub("sms", { body: e.target.value }, "sms")} className="min-h-24" /></Field>
                  </div>
                )}
              </>
            ) : (
              <Field label={s.lines} htmlFor="qr-batch" hint={s.count(batchLines.length)}>
                <Textarea id="qr-batch" value={st.batch} onChange={(e) => patch({ batch: e.target.value }, "batch")} className="code-area min-h-56" spellCheck={false} />
                <p className="mt-1.5 text-[13px] text-muted">{s.tabHint}</p>
              </Field>
            )}

            <fieldset className="flex flex-col gap-4 border-t border-line pt-5">
              <legend className="sr-only">{s.look}</legend>
              <div className="flex flex-wrap items-end gap-4">
                <Field label={s.fg} htmlFor="qr-fg">
                  <div className="flex items-center gap-2"><input id="qr-fg" type="color" value={st.fg} onChange={(e) => patch({ fg: e.target.value.toUpperCase() }, "fg")} className="h-11 w-14 cursor-pointer rounded-sm border border-line bg-surface p-1" /><span className="font-mono text-sm">{st.fg}</span></div>
                </Field>
                <Field label={s.bg} htmlFor="qr-bg">
                  <div className="flex items-center gap-2"><input id="qr-bg" type="color" value={st.bg} disabled={st.transparent} onChange={(e) => patch({ bg: e.target.value.toUpperCase() }, "bg")} className="h-11 w-14 cursor-pointer rounded-sm border border-line bg-surface p-1 disabled:opacity-40" /><span className="font-mono text-sm">{st.transparent ? "–" : st.bg}</span></div>
                </Field>
                <Checkbox label={s.transparent} checked={st.transparent} onChange={(e) => patch({ transparent: e.target.checked })} />
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold">{s.style}</span>
                  <Segmented size="sm" label={s.style} value={st.style} onChange={(v) => patch({ style: v })} options={(["square", "rounded", "dots"] as const).map((v) => ({ value: v, label: s.styles[v] }))} />
                </div>
                <Field label={s.ec} htmlFor="qr-ec"><Select id="qr-ec" value={st.logo ? "H" : st.ec} disabled={!!st.logo} onChange={(e) => patch({ ec: e.target.value as St["ec"] })} className="h-10 w-auto"><option value="L">L · 7 %</option><option value="M">M · 15 %</option><option value="Q">Q · 25 %</option><option value="H">H · 30 %</option></Select></Field>
                <Field label={s.margin} htmlFor="qr-m"><Select id="qr-m" value={String(st.margin)} onChange={(e) => patch({ margin: Number(e.target.value) })} className="h-10 w-auto">{[0, 1, 2, 4].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
                <Field label={s.size} htmlFor="qr-size"><Select id="qr-size" value={String(st.size)} onChange={(e) => patch({ size: Number(e.target.value) })} className="h-10 w-auto">{[512, 1024, 2048].map((m) => <option key={m} value={m}>{m} px</option>)}</Select></Field>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm font-semibold">{s.logo}</span>
                {st.logo ? (
                  <span className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={st.logo} alt="" className="size-9 rounded-[6px] border border-line object-contain" />
                    <Button size="iconSm" variant="ghost" aria-label={s.logoRemove} onClick={() => patch({ logo: undefined })}><X size={16} /></Button>
                  </span>
                ) : (
                  <Button size="sm" onClick={pickLogo}><ImagePlus size={16} aria-hidden />{s.logoAdd}</Button>
                )}
                {st.logo && <span className="text-[13px] text-muted">{s.logoHint}</span>}
              </div>
            </fieldset>
          </div>

          <Panel kind="output" title={st.mode === "create" ? s.qr : s.count(batchLines.length)}>
            <div className="flex flex-col items-center gap-4 p-5">
              {st.mode === "create" ? (
                svg ? (
                  <div role="img" aria-label={`${s.qr}: ${data.split("\n")[0]}`} className="aspect-square w-full max-w-[300px] rounded-sm border border-line bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)] bg-[length:16px_16px] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
                ) : (
                  <p className="flex aspect-square w-full max-w-[300px] items-center justify-center rounded-sm border border-dashed border-line-strong p-6 text-center text-sm text-muted">{tooLong ? s.tooLong : s.empty}</p>
                )
              ) : (
                <ul className="grid w-full grid-cols-3 gap-2">
                  {small.slice(0, 9).map((x, i) => (
                    <li key={i} title={x.l} className="aspect-square overflow-hidden rounded-[6px] border border-line">
                      <span className="sr-only">{x.l.slice(0, 80)}</span>
                      {x.svg ? <span aria-hidden className="block size-full [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: x.svg }} /> : <span className="flex size-full items-center justify-center text-err" aria-hidden><X size={20} /></span>}
                    </li>
                  ))}
                </ul>
              )}
              {st.mode === "batch" && failed.length > 0 && <p role="alert" className="text-center text-sm font-medium text-err">{s.batchTooLong(failed)}</p>}
              {svg && lowContrast && st.mode === "create" && <p role="alert" className="text-center text-sm font-medium text-warn">{s.contrast}</p>}
              {st.mode === "create" ? (
                <div className="grid w-full grid-cols-2 gap-2">
                  <Button variant="primary" disabled={!svg} onClick={png}><Download size={16} aria-hidden />PNG</Button>
                  <Button disabled={!svg} onClick={() => downloadText(svg, "qr-code.svg", "image/svg+xml")}><Download size={16} aria-hidden />SVG</Button>
                </div>
              ) : (
                <>
                <div className="flex w-full flex-wrap items-end gap-2">
                  <Field label={s.per} htmlFor="qr-per"><Select id="qr-per" value={String(st.per)} onChange={(e) => patch({ per: Number(e.target.value) as PerPage })} className="h-10 w-auto">{Object.entries(SHEETS).map(([n, [c, r]]) => <option key={n} value={n}>{n} ({c} × {r})</option>)}</Select></Field>
                  <Button variant="primary" className="flex-1" disabled={failed.length === batchLines.length || busy} onClick={sheet}><Printer size={16} aria-hidden />{s.sheet}</Button>
                </div>
                {sheetErr && <p role="alert" className="text-center text-sm font-medium text-err">{s.failed}</p>}
                <div className="flex w-full items-center gap-2">
                  <Segmented size="sm" label={s.fmt} value={st.fmt} onChange={(v) => patch({ fmt: v })} options={[{ value: "svg", label: "SVG" }, { value: "png", label: "PNG" }]} />
                  <Button className="flex-1" disabled={failed.length === batchLines.length || busy} onClick={zip}><Package size={16} aria-hidden />{s.zip}</Button>
                </div>
                </>
              )}
              {st.mode === "create" && data && (
                <details className="w-full text-sm">
                  <summary className="cursor-pointer py-1 text-muted">{s.payload}</summary>
                  <pre tabIndex={0} className="code-area mt-2 max-h-40 overflow-auto rounded-sm bg-surface-2 p-3 text-[12px] break-all whitespace-pre-wrap">{data}</pre>
                </details>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </AppFrame>
  );
}
