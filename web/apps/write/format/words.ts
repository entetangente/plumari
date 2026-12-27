import { allRules, findFixes, ROUNDS, type Change } from "../fix-all";
import type { OwnRule } from "../own-rules";
import type { Docx, P } from "./docx";
import { rewrite } from "./fix";
import type { Rules } from "./rules";

/**
 * The words of a Word file, put right like those of a text. Captions, notes and headings are marked as
 * headings, there only rules about words count. Cover, contents, tables, quotes and sources stay.
 */
const MARK: Record<string, string> = { body: "", list: "- ", heading: "# ", title: "# ", caption: "# ", foot: "# " };

export function fixWords(d: Docx, own: OwnRule[], rules: Rules, lang: "de" | "en"): Change[] {
  const all = allRules(own, rules, lang);
  const ps = d.paras.filter((p) => !p.other && p.info.kind in MARK && p.info.text.trim());
  // Letters with separate accents hide from the lists and would shift all places.
  const plain = (p: P) => p.info.text === p.info.text.normalize("NFC") && p.info.text.length === p.runs.reduce((n, r) => n + r.text.length, 0);
  const stuck = new Set<string>();
  const changes: Change[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    let text = "";
    const starts = ps.map((p) => {
      text += `${text && "\n\n"}${MARK[p.info.kind]}`;
      const from = text.length;
      text += plain(p) ? p.info.text.replace(/\n/g, " ") : "";
      return from;
    });
    const fixes = findFixes(text, lang, all.own, all.layout);
    let any = false;
    let k = 0;
    ps.forEach((p, n) => {
      const from = starts[n], end = from + p.info.text.length, mine: typeof fixes = [];
      for (; k < fixes.length && fixes[k].from <= end; k++) if (fixes[k].from >= from && fixes[k].to <= end) mine.push(fixes[k]);
      const todo = mine.filter((f) => !stuck.has(`${n} ${text.slice(f.from, f.to)}`));
      if (!todo.length) return;
      rewrite(d, p, todo.map((f) => ({ from: f.from - from, to: f.to - from, put: f.put }))).forEach((ok, j) => {
        const f = todo[j], old = text.slice(f.from, f.to);
        if (!ok) return stuck.add(`${n} ${old}`);
        any = true;
        changes.push({ from: f.from, to: f.to, old, now: f.put, why: f.why });
      });
    });
    if (!any) break;
  }
  return changes;
}
