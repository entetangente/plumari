import { evaluate, formatValue } from "@/apps/notes-calc/engine";
import { QS, convert } from "@/apps/units/lib";
import { parseQuantity } from "@/apps/units/parse";
import { parseColor, rgbToHsl, toHex } from "@/lib/color";
import { parseNum } from "@/lib/number";
import type { CatId } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";

/** Answers that need no tool: a converted measurement, a sum, a colour. Made by the tools' own engines. */
export type Instant = { value: string; note: string; cat: CatId; swatch?: string };

export function instant(raw: string, lang: Locale): Instant | null {
  const t = raw.trim();
  if (!t || t.length > 120 || t.includes("\n")) return null;

  const color = /^(#|rgb|hsl|oklch)/i.test(t) ? parseColor(t) : null;
  if (color) {
    const { h, s, l } = rgbToHsl(color);
    const hsl = `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
    const rgb = `rgb(${Math.round(color.r)} ${Math.round(color.g)} ${Math.round(color.b)})`;
    const hex = toHex(color);
    return { value: t.startsWith("#") ? rgb : hex, note: t.startsWith("#") ? hsl : rgb, cat: "design", swatch: hex };
  }

  const q = parseQuantity(t);
  if (q && q.from !== q.to) {
    const quantity = QS.find((x) => x.id === q.q);
    const v = quantity && convert(quantity, parseNum(q.value, lang), q.from, q.to);
    const unit = quantity?.units.find((u) => u.id === q.to)?.name[lang];
    if (v !== undefined && Number.isFinite(v)) return { value: `${new Intl.NumberFormat(lang, { maximumSignificantDigits: 6 }).format(v)} ${unit}`, note: t, cat: "calc" };
  }

  // Only real sums: a digit, and something to do with it.
  if (/\d/.test(t) && /[+*/×÷^%−–-]|\bvon\b|\bof\b|\bin\b/.test(t) && !/^\+?\d[\d\s/()-]{6,}$/.test(t) && !/^\d{4}-\d\d-\d\d|^https?:/.test(t)) {
    try {
      const line = evaluate(t, lang).lines[0];
      if (line?.kind === "value" && line.value) {
        const value = formatValue(line.value, lang);
        if (value !== t) return { value, note: t, cat: "calc" };
      }
    } catch {}
  }
  return null;
}
