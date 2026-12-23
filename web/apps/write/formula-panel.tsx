"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Image as ImageIcon } from "lucide-react";
import { ErrorNote, Panel } from "@/components/tool/panel";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import type { Locale } from "@/lib/i18n";
import { copyPicture } from "./formula-files";
import { useFormula, type Shown } from "./use-tex";

const T = {
  en: {
    in: "LaTeX", out: "Formula", placeholder: "For example \\frac{a}{b}", insert: "Insert", signs: "Greek letters and signs",
    empty: "Your formula appears here. Type it on the left, use the buttons, or start from an example:",
    examples: ["Quadratic formula", "Mean", "Normal distribution", "Matrix", "Reaction"],
    copy: "Copy picture", copied: "Copied", refused: "The picture could not be copied. Save it under Export instead.", word: "Copy for Word", text: "Put into the text",
    hint: "In Word, paste it as text only, then it becomes an equation. If you see code instead, your version is older: use the Word file under Export.",
    comma: "LaTeX puts a gap after a comma. For decimal numbers write 3{,}14.", fix: "Change",
    names: ["Fraction", "Root", "Power", "Index", "Sum", "Integral", "Limit", "Brackets", "Matrix", "Cases", "Text", "Reaction"],
    before: "The last version that could be set",
  },
  de: {
    in: "LaTeX", out: "Formel", placeholder: "Zum Beispiel \\frac{a}{b}", insert: "Einfügen", signs: "Griechische Buchstaben und Zeichen",
    empty: "Hier erscheint deine Formel. Tipp sie ein, nimm die Knöpfe oder fang mit einem Beispiel an:",
    examples: ["Mitternachtsformel", "Mittelwert", "Normalverteilung", "Matrix", "Reaktionsgleichung"],
    copy: "Bild kopieren", copied: "Kopiert", refused: "Das Bild ließ sich nicht kopieren. Speichere es stattdessen unter Exportieren.", word: "Für Word kopieren", text: "In den Text übernehmen",
    hint: "Füge sie in Word als reinen Text ein, dann wird eine Formel daraus. Siehst du stattdessen Code, ist deine Version älter: Nimm die Word-Datei unter Exportieren.",
    comma: "Nach einem Komma lässt LaTeX eine Lücke. Für Kommazahlen schreib 3{,}14.", fix: "Ändern",
    names: ["Bruch", "Wurzel", "Hochgestellt", "Tiefgestellt", "Summe", "Integral", "Grenzwert", "Klammern", "Matrix", "Fälle", "Text", "Reaktion"],
    before: "Die letzte Fassung, die sich setzen ließ",
  },
};
const EXAMPLES = [
  "x_{1,2} = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
  "\\bar{x} = \\frac{1}{n} \\sum_{i=1}^{n} x_i",
  "f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}}\\, e^{-\\frac{1}{2}\\left(\\frac{x-\\mu}{\\sigma}\\right)^2}",
  "A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}",
  "\\ce{2H2 + O2 -> 2H2O}",
];
/** What a button shows and writes. "#" is where the marked text or the cursor goes. */
const PARTS: [string, string][] = [
  ["a/b", "\\frac{#}{}"], ["√", "\\sqrt{#}"], ["xⁿ", "^{#}"], ["xₙ", "_{#}"], ["∑", "\\sum_{i=1}^{n} #"], ["∫", "\\int_{a}^{b} # \\, dx"], ["lim", "\\lim_{x \\to 0} #"], ["( )", "\\left( # \\right)"],
  ["[ ⁝⁝ ]", "\\begin{pmatrix} # & b \\\\ c & d \\end{pmatrix}"], ["{ ⁝", "\\begin{cases} # & x > 0 \\\\ 0 & x \\le 0 \\end{cases}"], ["abc", "\\text{#}"], ["H₂O", "\\ce{#}"],
];
const SIGNS: [string, string][] = "α alpha β beta γ gamma δ delta ε varepsilon ζ zeta η eta θ theta κ kappa λ lambda μ mu ν nu ξ xi π pi ρ rho σ sigma τ tau φ varphi χ chi ψ psi ω omega Γ Gamma Δ Delta Θ Theta Λ Lambda Π Pi Σ Sigma Φ Phi Ψ Psi Ω Omega · cdot × times ± pm ≤ le ≥ ge ≠ ne ≈ approx ≡ equiv ∼ sim ∝ propto ∞ infty ∂ partial ∇ nabla ∈ in ∉ notin ⊂ subset ∪ cup ∩ cap ∅ emptyset ∀ forall ∃ exists → to ⇒ Rightarrow ⇔ Leftrightarrow ° degree".split(" ").reduce<[string, string][]>((o, x, i, a) => (i % 2 ? o : [...o, [x, a[i + 1]]]), []);

/** A decimal comma between digits, but not in an index such as x_{1,2} or a list such as (1,2). */
const COMMA = /(?<![\d_({[,])(\d+),(\d+)(?![\d,)}\]])/g;

export function FormulaPanel({ tex, lang, onChange, onInsert }: { tex: string; lang: Locale; onChange: (tex: string, key?: string) => void; onInsert: () => void }) {
  const s = T[lang];
  const box = useRef<HTMLTextAreaElement>(null);
  const f = useFormula(tex, lang);
  const [state, setState] = useState<"" | "done" | "refused">("");
  const [word, setWord] = useState(false);
  useEffect(() => {
    if (state !== "done") return;
    const t = setTimeout(() => setState(""), 1600);
    return () => clearTimeout(t);
  }, [state]);

  const put = (part: string) => {
    const el = box.current;
    if (!el) return;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const picked = tex.slice(a, b);
    // "\pi" directly before a letter would become another command.
    const lead = /[a-zA-Z]/.test(part[1] ?? "") && /\\$/.test(tex.slice(0, a)) ? " " : "";
    const tail = !part.includes("#") && /^[a-zA-Z]/.test(tex.slice(b)) ? " " : "";
    const text = lead + part.replace("#", () => picked) + tail;
    const at = part.includes("#") ? a + lead.length + part.indexOf("#") + picked.length : a + text.length;
    onChange(tex.slice(0, a) + text + tex.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at, at); });
  };
  const copy = async () => {
    if (f.good) setState((await copyPicture(f.good.svg)) ? "done" : "refused");
  };
  const comma = lang === "de" && !/\\ce|\\pu/.test(tex) && tex.search(COMMA) >= 0;
  const chip = "h-9 min-w-9 rounded-sm border border-line bg-surface px-2 text-[15px] hover:border-line-strong hover:bg-surface-2";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <Panel title={s.in} titleFor="w-tex">
          <div role="group" aria-label={s.insert} className="flex flex-wrap gap-1 border-b border-line p-2">
            {PARTS.map(([sign, part], i) => <button key={part} type="button" title={s.names[i]} onClick={() => put(part)} className={chip}><span aria-hidden>{sign}</span><span className="sr-only">{s.names[i]}</span></button>)}
          </div>
          <textarea
            id="w-tex"
            ref={box}
            value={tex}
            onChange={(e) => onChange(e.target.value, "tex")}
            placeholder={s.placeholder}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="block h-[170px] w-full resize-y bg-surface p-4 font-mono text-[15px] leading-[1.7] [font-variant-ligatures:none] outline-none placeholder:text-subtle"
          />
          <details className="border-t border-line">
            <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-muted hover:text-ink">{s.signs}</summary>
            <div className="flex flex-wrap gap-1 px-2 pb-2">
              {SIGNS.map(([sign, name]) => <button key={name} type="button" title={`\\${name}`} onClick={() => put(`\\${name}`)} className="size-9 rounded-sm text-[17px] hover:bg-surface-2"><span aria-hidden>{sign}</span><span className="sr-only">{name}</span></button>)}
            </div>
          </details>
        </Panel>
        {comma && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            {s.comma}
            <Button size="sm" onClick={() => onChange(tex.replace(COMMA, "$1{,}$2"))}>{s.fix}</Button>
          </p>
        )}
      </div>
      <Panel
        kind="output"
        title={s.out}
        className="self-start"
        actions={f.good && !f.problem ? <Button size="sm" variant="primary" onClick={copy}>{state === "done" ? <Check size={16} aria-hidden /> : <ImageIcon size={16} aria-hidden />}<span aria-live="polite">{state === "done" ? s.copied : s.copy}</span></Button> : undefined}
      >
        {f.good ? (
          <>
            <Formula shown={f.good} stale={!!f.problem} label={f.problem ? s.before : tex} />
            {f.problem ? <div className="p-3 pt-0"><ErrorNote>{f.problem}</ErrorNote></div> : (
              <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
                <span onClickCapture={() => setWord(true)}><CopyButton size="sm" variant="secondary" text={f.good.mathml} label={s.word} /></span>
                <Button size="sm" onClick={onInsert}>{s.text}</Button>
                {word && <p className="w-full text-[13px] text-muted">{s.hint}</p>}
                {state === "refused" && <p role="alert" className="w-full text-[13px] text-warn">{s.refused}</p>}
              </div>
            )}
          </>
        ) : tex.trim() ? (
          <div className="min-h-[190px] p-3">{f.problem && <ErrorNote>{f.problem}</ErrorNote>}</div>
        ) : (
          <div className="flex flex-col gap-3 p-6">
            <p className="text-[15px] text-muted">{s.empty}</p>
            <div className="flex flex-wrap gap-2">{EXAMPLES.map((x, i) => <Button key={x} size="sm" onClick={() => onChange(x)}>{s.examples[i]}</Button>)}</div>
          </div>
        )}
      </Panel>
    </div>
  );
}

function Formula({ shown, stale, label }: { shown: Shown; stale: boolean; label: string }) {
  return (
    <div tabIndex={0} role="region" aria-label={label} className={`flex min-h-[190px] items-center overflow-x-auto p-4 text-[20px] sm:p-6 sm:text-[26px] ${stale ? "opacity-35" : ""}`}>
      <div className="m-auto shrink-0" dangerouslySetInnerHTML={{ __html: shown.svg }} />
    </div>
  );
}
