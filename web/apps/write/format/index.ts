/** Entry points for the view: read any file or text, and write a corrected copy of a Word file. */
import { check, type Result } from "./check";
import { Docx, DocxProblem } from "./docx";
import { facts } from "./facts";
import { fix } from "./fix";
import type { Model } from "./model";
import type { RuleId, Rules } from "./rules";

export type Problem = "old" | "locked" | "broken" | "scan";
export const isDocx = (name: string, type = "") => /\.(?:docx|docm|dotx)$/i.test(name) || /wordprocessingml/.test(type);
export const isPdf = (name: string, type = "") => /\.pdf$/i.test(name) || type === "application/pdf";

export async function read(file: Blob, name: string, lang: "de" | "en"): Promise<Model> {
  if (isPdf(name, file.type)) return (await import("./pdf")).readPdfModel(file, lang);
  const d = new Docx(new Uint8Array(await file.arrayBuffer()));
  return { ...d.model(), facts: facts(d) };
}
export const problem = (e: unknown): Problem => ((e as { why?: Problem })?.why ?? (e instanceof DocxProblem ? e.why : "broken"));

export { fromText } from "./text-model";

/** The corrected copy, and what the same check says about it. The original is never written. */
export async function correct(file: Blob, rules: Rules, ids: RuleId[], lang: "de" | "en"): Promise<{ blob: Blob; after: Result[] }> {
  let bytes = new Uint8Array(await file.arrayBuffer());
  let after: Result[] = [];
  // A line that only looked like a heading because of its size is ordinary text once that is put right,
  // so what is left over gets a second pass.
  for (let todo = ids, i = 0; todo.length && i < 2; i++) {
    const d = new Docx(bytes);
    fix(d, rules, todo);
    bytes = d.save() as typeof bytes;
    // Judged from the finished file, not from what we meant to do.
    after = check(new Docx(bytes).model(), rules, lang);
    todo = after.filter((r) => r.fix && ids.includes(r.id)).map((r) => r.id);
  }
  return { blob: new Blob([bytes as BlobPart], { type: file.type || "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), after };
}
