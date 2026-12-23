import { attachments, pdfLines } from "@/apps/pdf/lib";
import { fileText } from "@/lib/utils";
import { looksLikeInvoice, parseInvoice, type Invoice } from "./parse";
import { readText } from "./text";

/** What is in a PDF: invoice data (ZUGFeRD, Factur-X), printed text, or only a picture. */
export type FromPdf =
  | { kind: "data"; xml: string }
  | { kind: "text"; invoice: Invoice; sure: boolean; maybe: boolean }
  | { kind: "scan"; invoice: Invoice };

export async function readInvoicePdf(blob: Blob): Promise<FromPdf> {
  const inside = await attachments(blob).catch(() => []);
  for (const a of inside) {
    const xml = await fileText(new Blob([a.data as BlobPart]));
    if (looksLikeInvoice(xml) && parseInvoice(xml)) return { kind: "data", xml };
  }
  const { lines } = await pdfLines(blob);
  const found = readText(lines);
  return lines.length ? { kind: "text", ...found } : { kind: "scan", invoice: found.invoice };
}
