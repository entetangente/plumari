const COMMAND = /\\(?:frac|dfrac|tfrac|sqrt|sum|prod|int|iint|oint|lim|binom|left|right|begin|cdot|times|pm|leq?|geq?|neq|approx|equiv|infty|partial|nabla|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|pi|rho|sigma|tau|phi|varphi|omega|Delta|Sigma|Omega|Gamma|vec|hat|bar|overline|underbrace|math(?:bb|bf|cal|rm|frak)|text|sin|cos|tan|log|ln|exp|to|rightarrow|Rightarrow|in|ce|pu)(?![a-zA-Z])/;

/** One LaTeX formula and nothing else. In a file of its own, because recognising content is part of every page. */
export function looksLikeTex(t: string) {
  if (t.length > 5000 || /\\(?:documentclass|usepackage|section|chapter|item)\b/.test(t)) return false;
  const marked = /^(?:\$\$[^$]+\$\$|\$[^$\n]+\$|\\\[[\s\S]+\\\]|\\\([\s\S]+\\\))$/.test(t);
  if (marked) return /[\\^_=+]/.test(t.slice(2, -2));
  if (!COMMAND.test(t) || /^[A-Za-z]:\\|^\\\\/.test(t)) return false;
  // A sentence with a formula in it is a text. Words inside \text{…} and names of commands do not count.
  const words = t.replace(/\\(?:text|mathrm|operatorname|ce|pu|begin|end|textbf)\s*\{[^{}]*\}/g, " ").replace(/\\[a-zA-Z]+/g, " ").match(/\p{L}{3,}/gu);
  return (words?.length ?? 0) <= 2;
}
