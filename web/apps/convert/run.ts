import { bareName, ConvertError, MIME, type Done, type Note, type Work } from "./formats";

/** Turns one file into another format. Every kind loads its own code, so that a photo does not wait for the video engine. */
export async function run(w: Work): Promise<Done> {
  let done: Done;
  try {
    done = await go(w);
  } catch (e) {
    if (e instanceof ConvertError) throw e;
    throw new ConvertError(/memory|allocat|Array buffer|Invalid array length/i.test(String(e)) ? "large" : "other");
  }
  if (!done.files.length || done.files.some((f) => !f.blob.size)) throw new ConvertError("other");
  const base = bareName(w.name);
  return { notes: [...new Set(done.notes)], files: done.files.map((f) => ({ name: `${base}${f.name}.${w.to}`, blob: f.blob.type.startsWith(MIME[w.to]) ? f.blob : new Blob([f.blob], { type: MIME[w.to] }) })) };
}

async function go(w: Work): Promise<Done> {
  const { kind } = w.known;
  if (kind === "image" || (kind === "motion" && !/^(mp4|webm)$/.test(w.to))) return (await import("./image")).image(w);
  if (kind === "motion" || kind === "video" || kind === "audio") return (await import("./media")).media(w);
  if (kind === "table") return (await import("./data")).table(w);
  if (kind === "data") return (await import("./data")).data(w);
  if (kind === "subs") return (await import("./data")).subs(w);
  if (kind === "pdf" && /^(jpg|png)$/.test(w.to)) return pages(w);
  const [{ readDoc }, { writeDoc }] = await Promise.all([import("./read-doc"), import("./write-doc")]);
  const d = await readDoc(w.blob, w.name, w.known.ext, w.lang);
  if (!d.blocks.length) throw new ConvertError("shape");
  w.onProgress(0.5);
  const blob = await writeDoc(d, w.to, w.lang);
  const notes: Note[] = [...d.notes];
  if (w.to === "pdf" && !/^(txt|text|log|md|markdown)$/.test(w.known.ext)) notes.push("layout");
  return { files: [{ name: "", blob }], notes };
}

/** Every page of a PDF as a picture, sharp enough to print (200 dots per inch). */
async function pages(w: Work): Promise<Done> {
  const { openPdf } = await import("@/apps/pdf/lib");
  let live = true;
  w.onStop(() => { live = false; });
  const doc = await openPdf(w.blob).catch((e) => { throw new ConvertError((e as Error)?.name === "PasswordException" ? "locked" : "read"); });
  const files: Done["files"] = [], width = String(doc.numPages).length;
  for (let i = 1; i <= doc.numPages; i++) {
    if (!live) throw new ConvertError("canceled");
    const p = await doc.getPage(i), one = p.getViewport({ scale: 1 });
    const v = p.getViewport({ scale: Math.min(200 / 72, 8000 / Math.max(one.width, one.height)) });
    const c = document.createElement("canvas");
    c.width = Math.round(v.width);
    c.height = Math.round(v.height);
    // As for printing: otherwise pdf.js waits for the screen and stands still while the window is covered.
    await p.render({ canvas: c, viewport: v, intent: "print" }).promise;
    const q = { high: 0.92, medium: 0.8, low: 0.6 }[w.quality];
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, MIME[w.to], q));
    c.width = c.height = 0;
    p.cleanup();
    if (!blob) throw new ConvertError("large");
    files.push({ name: doc.numPages > 1 ? `-${String(i).padStart(width, "0")}` : "", blob });
    w.onProgress(i / doc.numPages);
  }
  return { files, notes: [] };
}
