const SUPERS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '−': '⁻',
  'n': 'ⁿ',
  'p': 'ᵖ',
  't': 'ᵗ',
  'x': 'ˣ',
  'i': 'ⁱ',
  '(': '⁽',
  ')': '⁾',
};

const SUBS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '−': '₋',
  't': 'ₜ',
  'n': 'ₙ',
  'i': 'ᵢ',
  'g': '₉',
  '10': '₁₀',
};

const LATEX_MAP: Array<[RegExp, string]> = [
  [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)'],
  [/\\times/g, '×'],
  [/\\cdot/g, '·'],
  [/\\eta/g, 'η'],
  [/\\theta/g, 'θ'],
  [/\\nabla/g, '∇'],
  [/\\infty/g, '∞'],
  [/\\propto/g, '∝'],
  [/\\Delta/g, 'Δ'],
  [/\\delta/g, 'δ'],
  [/\\alpha/g, 'α'],
  [/\\beta/g, 'β'],
  [/\\lambda/g, 'λ'],
  [/\\sigma/g, 'σ'],
  [/\\epsilon|\\varepsilon/g, 'ε'],
  [/\\pi/g, 'π'],
  [/\\mu/g, 'μ'],
  [/\\Omega/g, 'Ω'],
  [/\\le(?:q)?/g, '≤'],
  [/\\ge(?:q)?/g, '≥'],
  [/\\ne(?:q)?/g, '≠'],
  [/\\approx/g, '≈'],
  [/\\equiv/g, '≡'],
  [/\\Rightarrow|\\implies/g, '⇒'],
  [/\\rightarrow|\\to/g, '→'],
  [/\\perp/g, '⊥'],
  [/\\pm/g, '±'],
  [/\\sqrt\{([^{}]+)\}/g, '√($1)'],
  [/\\text\{([^{}]+)\}/g, '$1'],
  [/\\mathrm\{([^{}]+)\}/g, '$1'],
  [/\\left|\\right/g, ''],
  [/\\\(/g, ''],
  [/\\\)/g, ''],
  [/\$/g, ''],
];

function mapChars(input: string, table: Record<string, string>): string {
  return input
    .split('')
    .map((ch) => table[ch] ?? ch)
    .join('');
}

/** Converts common LaTeX tokens into crisp Unicode math for HUD & AI copy. */
export function formatMathFormula(raw: string): string {
  if (!raw) return '';
  let out = raw;
  for (const [pattern, replacement] of LATEX_MAP) {
    out = out.replace(pattern, replacement);
  }
  out = out.replace(/\^\{([^{}]+)\}/g, (_, exp: string) => mapChars(exp, SUPERS));
  out = out.replace(/\^([0-9nptxi+-])/g, (_, ch: string) => SUPERS[ch] ?? `^${ch}`);
  out = out.replace(/_\{([^{}]+)\}/g, (_, sub: string) => mapChars(sub, SUBS));
  out = out.replace(/_([0-9tnig+-])/g, (_, ch: string) => SUBS[ch] ?? `_${ch}`);
  return out.replace(/\s{2,}/g, ' ').trim();
}
