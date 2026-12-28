import type { ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { Node } from "./expr";

type Tag = React.ClassAttributes<Element> & React.HTMLAttributes<Element> & { mathvariant?: string; width?: string; display?: string };
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- the only way to teach JSX new elements
  namespace JSX {
    interface IntrinsicElements { math: Tag; mi: Tag; mn: Tag; mo: Tag; mtext: Tag; mspace: Tag; mrow: Tag; msub: Tag; msup: Tag; mfrac: Tag; msqrt: Tag }
  }
}

/** Sets a formula with MathML, which every system behind plumari can draw by itself. */
const FN: Record<string, string> = { log: "lg" };
const level = (n: Node): number => (n.k === "+" || n.k === "-" ? 1 : n.k === "neg" ? 1 : n.k === "*" ? 2 : n.k === "/" ? 4 : 5);

export function Letter({ n }: { n: string }) {
  const m = /^(Δ?(?:pOH|pH|pK|HZV|SV|RQ|\p{L})°?)(?:_?(.+))?$/u.exec(n);
  const head = m?.[1] ?? n, low = m?.[2];
  const base = <mi mathvariant={head.length > 1 ? "normal" : undefined}>{head}</mi>;
  return low ? <msub>{base}{/^\d+$/.test(low) ? <mn>{low}</mn> : <mtext>{low}</mtext>}</msub> : base;
}
const paren = (n: Node, lang: string): ReactElement => <mrow><mo>(</mo>{draw(n, lang)}<mo>)</mo></mrow>;
const wrap = (n: Node, min: number, lang: string) => (level(n) < min ? paren(n, lang) : draw(n, lang));
/** ½ reads better than 0,5 in front of a letter. */
const factor = (n: Node, lang: string) => (n.k === "num" && n.v === 0.5 ? <mfrac><mn>1</mn><mn>2</mn></mfrac> : wrap(n, 2, lang));
const digits = (v: number, lang: string) => String(+v.toPrecision(10)).replace(".", lang === "de" ? "," : ".");

function draw(n: Node, lang: string): ReactElement {
  switch (n.k) {
    case "num": return <mn>{digits(n.v, lang)}</mn>;
    case "qty": return <mrow>{n.v !== 1 && <><mn>{digits(n.v, lang)}</mn><mspace width="0.2em" /></>}<mtext>{n.u.text}</mtext></mrow>;
    case "var": return <Letter n={n.n} />;
    case "neg": return <mrow><mo>−</mo>{wrap(n.a, 2, lang)}</mrow>;
    case "fact": return <mrow>{wrap(n.a, 5, lang)}<mo>!</mo></mrow>;
    case "fn":
      if (n.f === "sqrt") return <msqrt>{draw(n.a, lang)}</msqrt>;
      if (n.f === "exp") return <msup><mi mathvariant="normal">e</mi>{draw(n.a, lang)}</msup>;
      if (n.f === "abs") return <mrow><mo>|</mo>{draw(n.a, lang)}<mo>|</mo></mrow>;
      return <mrow><mi>{n.f.startsWith("a") ? `arc${n.f.slice(1)}` : FN[n.f] ?? n.f}</mi>{paren(n.a, lang)}</mrow>;
    case "+": return <mrow>{draw(n.a, lang)}<mo>+</mo>{n.b.k === "neg" ? paren(n.b, lang) : draw(n.b, lang)}</mrow>;
    case "-": return <mrow>{draw(n.a, lang)}<mo>−</mo>{wrap(n.b, 2, lang)}</mrow>;
    case "*": return <mrow>{factor(n.a, lang)}<mo>·</mo>{factor(n.b, lang)}</mrow>;
    case "/": return <mfrac>{draw(n.a, lang)}{draw(n.b, lang)}</mfrac>;
    case "^": return <msup>{n.a.k === "var" || n.a.k === "num" || n.a.k === "qty" ? draw(n.a, lang) : paren(n.a, lang)}{draw(n.b, lang)}</msup>;
  }
}
export function MathLine({ sides, lang, className }: { sides: Node[]; lang: string; className?: string }) {
  return (
    <math className={cn("[&_mfrac>*]:px-[0.15em] [&_mfrac>*]:py-[0.08em]", className)} display="block">
      <mrow>{sides.map((s, i) => <mrow key={i}>{i > 0 && <mo>=</mo>}{draw(s, lang)}</mrow>)}</mrow>
    </math>
  );
}
export const MathLetter = ({ n }: { n: string }) => <math><Letter n={n} /></math>;
