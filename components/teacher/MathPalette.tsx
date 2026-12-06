"use client";

import { useMemo, useState } from "react";
import { Sigma, Search } from "lucide-react";
import MathText from "@/components/common/MathText";

interface Item { label: string; insert: string; words: string }

/** Structured formulas. They're written as $…$ so they always render as real maths in the question and for students. */
const FORMULAS: Item[] = [
  { label: "Fraction", insert: "$\\frac{a}{b}$", words: "fraction divide over ratio" },
  { label: "Square root", insert: "$\\sqrt{x}$", words: "square root radical surd" },
  { label: "Cube root", insert: "$\\sqrt[3]{x}$", words: "cube root radical" },
  { label: "nth root", insert: "$\\sqrt[n]{x}$", words: "nth root radical index" },
  { label: "Superscript (power)", insert: "$x^{2}$", words: "superscript power exponent index squared cubed" },
  { label: "Subscript", insert: "$x_{1}$", words: "subscript sequence term chemistry" },
  { label: "Power and subscript", insert: "$x_{n}^{2}$", words: "subscript superscript both" },
  { label: "Mixed number", insert: "$2\\frac{1}{3}$", words: "mixed number fraction whole" },
  { label: "Percentage of", insert: "$\\frac{x}{100}\\times y$", words: "percent percentage of" },
  { label: "Absolute value", insert: "$|x|$", words: "absolute modulus value" },
  { label: "Logarithm base 10", insert: "$\\log_{10} x$", words: "log logarithm base" },
  { label: "Natural log", insert: "$\\ln x$", words: "ln natural logarithm" },
  { label: "Sine", insert: "$\\sin\\theta$", words: "sin sine trigonometry trig" },
  { label: "Cosine", insert: "$\\cos\\theta$", words: "cos cosine trigonometry trig" },
  { label: "Tangent", insert: "$\\tan\\theta$", words: "tan tangent trigonometry trig" },
  { label: "Quadratic formula", insert: "$x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}$", words: "quadratic formula roots" },
  { label: "Summation", insert: "$\\sum_{i=1}^{n} x_i$", words: "sigma sum summation series" },
  { label: "Integral", insert: "$\\int_{a}^{b} f(x)\\,dx$", words: "integral integration calculus" },
  { label: "Limit", insert: "$\\lim_{x\\to 0} f(x)$", words: "limit calculus tends" },
  { label: "Derivative", insert: "$\\frac{dy}{dx}$", words: "differentiation derivative gradient calculus" },
  { label: "Vector", insert: "$\\vec{AB}$", words: "vector arrow" },
  { label: "Angle", insert: "$\\angle ABC$", words: "angle geometry" },
  { label: "Factorial / combination", insert: "$\\binom{n}{r}$", words: "combination choose permutation binomial factorial" },
  { label: "Circle area", insert: "$A=\\pi r^{2}$", words: "area circle pi radius" },
  { label: "Mean (x bar)", insert: "$\\bar{x}$", words: "mean average x bar statistics" },
];

/** Single symbols, typed straight into the question. */
const SYMBOLS: Item[] = [
  ["π", "pi"], ["θ", "theta angle"], ["α", "alpha"], ["β", "beta"], ["γ", "gamma"], ["δ", "delta"], ["λ", "lambda wavelength"], ["μ", "mu micro mean"],
  ["σ", "sigma standard deviation"], ["φ", "phi"], ["ω", "omega"], ["Σ", "sigma sum capital"], ["Δ", "delta change triangle capital"], ["Ω", "omega ohm capital"], ["Π", "pi product capital"],
  ["∞", "infinity"], ["±", "plus minus"], ["×", "times multiply"], ["÷", "divide division"], ["≠", "not equal"], ["≈", "approximately equal"], ["≤", "less than or equal"],
  ["≥", "greater than or equal"], ["<", "less than"], [">", "greater than"], ["°", "degree degrees"], ["√", "root square root"], ["∛", "cube root"], ["∠", "angle"],
  ["⊥", "perpendicular"], ["∥", "parallel"], ["∴", "therefore"], ["∵", "because"], ["∈", "element belongs to member set"], ["∉", "not element set"], ["∪", "union set"],
  ["∩", "intersection set"], ["∅", "empty set"], ["⊂", "subset"], ["ℝ", "real numbers"], ["ℕ", "natural numbers"], ["ℤ", "integers"], ["ℚ", "rational numbers"],
  ["→", "arrow tends to"], ["⇒", "implies"], ["⇔", "if and only if"], ["½", "half"], ["¼", "quarter"], ["¾", "three quarters"], ["²", "squared superscript"], ["³", "cubed superscript"],
  ["‰", "per mille"], ["′", "prime minutes feet"], ["″", "double prime seconds inches"], ["∝", "proportional"], ["≡", "congruent identical"], ["≅", "congruent"], ["∫", "integral"],
].map(([s, words]) => ({ label: s, insert: s, words }));

/** A small catalogue of common maths for teachers: search by name, tap to drop it into the question. */
export default function MathPalette({ onInsert }: { onInsert: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const match = (i: Item) => !q.trim() || `${i.label} ${i.words}`.toLowerCase().includes(q.trim().toLowerCase());
  const formulas = useMemo(() => FORMULAS.filter(match), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const symbols = useMemo(() => SYMBOLS.filter(match), [q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mb-2">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 rounded-lg border border-black/10 px-2.5 py-1.5 text-[12px] font-medium text-ink/70 hover:bg-background-muted dark:border-white/15 dark:text-white/70 dark:hover:bg-white/5">
        <Sigma size={14} /> Maths symbols and formulas
      </button>
      {open && (
        <div className="mt-2 rounded-lg border border-black/10 bg-white p-3 shadow-card dark:border-white/15 dark:bg-[#1A1C20]">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-ink/40 dark:text-white/40" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. root, fraction, pi, sigma" className="w-full rounded-lg border border-black/10 py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-crimson-500 dark:border-white/15 dark:bg-transparent" />
          </div>
          <div className="mt-2 max-h-64 overflow-y-auto pr-1">
            {formulas.length > 0 && <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink/45 dark:text-white/45">Formulas</p>}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {formulas.map((f) => (
                <button key={f.label} type="button" onClick={() => onInsert(f.insert)} className="rounded-lg border border-black/5 px-2 py-1.5 text-left hover:border-crimson-500 hover:bg-crimson-50 dark:border-white/10 dark:hover:bg-crimson-600/15">
                  <span className="block text-[13px] text-ink dark:text-white"><MathText text={f.insert} /></span>
                  <span className="block text-[10.5px] text-ink/45 dark:text-white/45">{f.label}</span>
                </button>
              ))}
            </div>
            {symbols.length > 0 && <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-ink/45 dark:text-white/45">Symbols</p>}
            <div className="flex flex-wrap gap-1.5">
              {symbols.map((s) => (
                <button key={s.label + s.words} type="button" title={s.words.split(" ")[0]} onClick={() => onInsert(s.insert)} className="flex h-9 min-w-9 items-center justify-center rounded-lg border border-black/5 px-2 text-[16px] text-ink hover:border-crimson-500 hover:bg-crimson-50 dark:border-white/10 dark:text-white dark:hover:bg-crimson-600/15">
                  {s.label}
                </button>
              ))}
            </div>
            {formulas.length === 0 && symbols.length === 0 && <p className="py-4 text-center text-[12.5px] text-ink/50 dark:text-white/50">Nothing matches that. Try another word.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
