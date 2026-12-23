import { detect, TYPES, type Match } from "./content";

/**
 * Some files show what they are only on the inside: an invoice is a PDF or an XML file by its name.
 * Returns null right away if there is nothing to look for, otherwise the better match or null.
 * All files have to be invoices, because they are opened together. A single PDF may also hold a table.
 * Everything stays on the device.
 */
const MAX_FILES = 20;
const MAX_SIZE = 25 * 1024 * 1024;

export function lookInside(files: File[]): Promise<Match | null> | null {
  const kinds = files.map((f) => detect({ file: { name: f.name, type: f.type } })?.type.id);
  if (!files.length || files.length > MAX_FILES || kinds.some((k) => k !== "pdf" && k !== "xml") || files.some((f) => f.size > MAX_SIZE)) return null;
  return (async () => {
    let electronic = true;
    for (const [i, f] of files.entries()) {
      if (kinds[i] === "xml") {
        if (detect({ text: await f.text() })?.type.id !== "einvoice") return null;
        continue;
      }
      const { readInvoicePdf } = await import("@/apps/invoice/read");
      const r = await readInvoicePdf(f);
      if (r.kind !== "data" && !(r.kind === "text" && r.sure)) return files.length === 1 ? await tableInside(f) : null;
      if (r.kind === "text") electronic = false;
    }
    return { type: electronic ? TYPES.einvoice : TYPES.invoicepdf };
  })().catch(() => null);
}

/** A clear table on the first pages; doubtful ones are left to the person. */
async function tableInside(f: File): Promise<Match | null> {
  const [{ openPdf }, { hasTable }] = await Promise.all([import("@/apps/pdf/lib"), import("@/apps/table/pdf")]);
  return (await hasTable(await openPdf(f))) ? { type: TYPES.tablepdf } : null;
}
