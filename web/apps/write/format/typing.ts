/** Corrections that only change characters. Both keep every other character where it is. */

/** More than one space between words. Spaces at the start of a line may be meant. */
export const fixSpaces = (s: string) => s.replace(/(?<=[^\s]) {2,}(?=[^\s])/g, " ");

/**
 * Double quotation marks in one style, by what stands next to them. A text whose marks do not pair up
 * (5" pipes, a quotation over several paragraphs) is left alone.
 */
export function fixQuotes(s: string, style: "de" | "en"): string {
  const [a, b] = style === "de" ? ["„", "“"] : ["“", "”"];
  let open = false, out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (!/["“”„]/.test(c)) {
      out += c;
      continue;
    }
    const starts = c === "„" || ((i === 0 || /[\s([{/–—-]/.test(s[i - 1])) && /\S/.test(s[i + 1] ?? " "));
    if (starts === open) return s;
    out += starts ? a : b;
    open = starts;
  }
  return open ? s : out;
}
