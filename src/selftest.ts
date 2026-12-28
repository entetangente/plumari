/**
 * Only in builds made with VITE_SELFTEST=1, never in the app people get. Opens the tools inside the
 * real window with made-up files, presses their buttons and saves a report to Downloads.
 */
import { TOOLS, toolHref } from "@/lib/catalog";
import { CanvasSource, Mp4OutputFormat, BufferTarget, Output } from "mediabunny";
import { PDFDocument } from "pdf-lib";
import { openTarget } from "~/open";
import { push } from "~/router";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async <T>(f: () => T | undefined | null | false, ms = 12000) => {
  for (const t = Date.now(); Date.now() - t < ms; await wait(100)) {
    const v = f();
    if (v) return v;
  }
  return null;
};
const work = () => document.querySelector<HTMLElement>(".tool-work");
const labels = () => [...(work()?.querySelectorAll("button") ?? [])].map((b) => (b.innerText || b.ariaLabel || "").trim() + (b.disabled ? "*" : ""));

async function picture() {
  const c = Object.assign(document.createElement("canvas"), { width: 1200, height: 800 });
  const x = c.getContext("2d")!;
  for (let i = 0; i < 400; i++) {
    x.fillStyle = `hsl(${i * 7} 70% 50%)`;
    x.fillRect((i * 97) % 1200, (i * 53) % 800, 90, 60);
  }
  return new File([await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"))], "bild.png", { type: "image/png" });
}
async function pdf(n: number) {
  const d = await PDFDocument.create();
  for (let i = 0; i < 2; i++) d.addPage([300, 400]).drawText(`Seite ${i + 1} von ${n}`, { x: 40, y: 300 });
  return new File([(await d.save()) as BlobPart], `dokument-${n}.pdf`, { type: "application/pdf" });
}
async function video() {
  const c = Object.assign(document.createElement("canvas"), { width: 320, height: 240 });
  const x = c.getContext("2d")!;
  const target = new BufferTarget();
  const o = new Output({ format: new Mp4OutputFormat(), target });
  const src = new CanvasSource(c, { codec: "avc", bitrate: 500_000 });
  o.addVideoTrack(src);
  await o.start();
  for (let i = 0; i < 45; i++) {
    x.fillStyle = `hsl(${i * 8} 80% 50%)`;
    x.fillRect(0, 0, 320, 240);
    await src.add(i / 15, 1 / 15);
  }
  await o.finalize();
  return new File([target.buffer!], "film.mp4", { type: "video/mp4" });
}

/** Half a second of a tone in the old AU format, which only the converter's own reader opens. */
function sound() {
  const n = 22050, b = new Uint8Array(24 + n * 2), v = new DataView(b.buffer);
  [0x2e736e64, 24, n * 2, 3, 44100, 1].forEach((x, i) => v.setUint32(i * 4, x));
  for (let i = 0; i < n; i++) v.setInt16(24 + i * 2, Math.sin((i * 440 * 2 * Math.PI) / 44100) * 9000);
  return new File([b], "ton.au", { type: "audio/basic" });
}

export async function selftest() {
  const log: unknown[] = [];
  const errors: string[] = [];
  addEventListener("error", (e) => errors.push(`${e.message}`));
  addEventListener("unhandledrejection", (e) => errors.push(`rejected ${e.reason}`));
  addEventListener("securitypolicyviolation", (e) => errors.push(`csp ${e.violatedDirective} ${e.blockedURI}`));
  const saved: string[] = [];
  addEventListener("plumari:bird", (e) => (e as CustomEvent).detail.name && saved.push((e as CustomEvent).detail.name));
  addEventListener("plumari:save-failed", (e) => errors.push(`save ${(e as CustomEvent).detail}`));
  const report = () => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify({ ua: navigator.userAgent, errors, saved, log }, null, 1)])), download: "plumari-selbsttest.json" });
    a.click();
  };
  await wait(2600);
  let outside = "blocked";
  await fetch("https://example.com").then(() => (outside = "OPEN"), () => {});
  log.push({ outside });
  for (const t of import.meta.env.VITE_SELFTEST === "files" ? [] : TOOLS) {
    const before = errors.length;
    push(toolHref("de", t));
    const ok = await until(() => (work()?.innerText.length ?? 0) > 100, 4000);
    await wait(120);
    if (!ok || errors.length > before) log.push({ tool: t.id, ok: !!ok, chars: work()?.innerText.length });
  }
  const jobs: [string, () => Promise<File[]>, RegExp][] = [
    ["image-compress", async () => [await picture()], /herunterladen|ZIP$/],
    ["convert-files", async () => [await picture(), sound(), new File(["# Titel\n\nEin **Absatz** mit äöü."], "brief.md", { type: "text/markdown" })], /umwandeln$/],
    ["image-convert", async () => [await picture()], /herunterladen|ZIP$/],
    ["pdf-merge", async () => [await pdf(1), await pdf(2)], /speichern|herunterladen|zusammenf/i],
    ["zip-files", async () => [await pdf(1), await picture()], /erstellen|speichern|herunterladen/i],
    ["app-icon", async () => [await picture()], /speichern|herunterladen|zip/i],
    ["video-cut", async () => [await video()], /schneiden|speichern|export/i],
    ["video-convert", async () => [await video()], /umwandeln|starten|export/i],
    ["video-to-gif", async () => [await video()], /gif|erstellen|export/i],
  ];
  for (const [tool, make, press] of jobs) {
    const at = saved.length;
    const e = errors.length;
    try {
      const files = await make();
      openTarget({ tool, text: "", mime: "", files }, "de");
      await wait(2500);
      const seen = labels();
      const hit = () => [...(work()?.querySelectorAll("button") ?? [])].filter((b) => press.test(b.innerText || b.ariaLabel || "") && !b.disabled && b.role !== "radio" && b.role !== "tab").at(-1);
      const b = await until(hit, 8000);
      const pressed = b?.innerText;
      b?.click();
      await until(() => saved.length > at || ((tool.startsWith("video") || tool === "convert-files") && /Herunterladen|als ZIP speichern/.test(work()?.innerText ?? "")), 9000);
      // Some tools make the result first and offer it for saving afterwards.
      if (saved.length === at) {
        const again = [...(work()?.querySelectorAll("button") ?? [])].find((x) => /herunterladen|als ZIP speichern/i.test(`${x.innerText}${x.ariaLabel ?? ""}`) && !x.disabled);
        again?.click();
        await until(() => saved.length > at, 5000);
      }
      log.push({ tool, pressed, saved: saved.slice(at), errors: errors.slice(e), ...(saved.length === at ? { seen, after: labels(), text: work()?.innerText.slice(0, 900) } : {}) });
    } catch (x) {
      log.push({ tool, failed: String(x) });
    }
  }
  push("/de");
  report();
  await until(() => saved.includes("plumari-selbsttest.json"), 3000);
}
