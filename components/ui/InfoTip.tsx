"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Info } from "lucide-react";

/**
 * A small "i" button. Tap it to reveal a short plain-language explanation; tap anywhere else (or press Esc) to close it.
 * Works on touch and mouse, and flips to the other side when it would run off the edge of the screen.
 */
export default function InfoTip({ text, label = "What is this?" }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open || !root.current) return;
    const rect = root.current.getBoundingClientRect();
    setAlignRight(rect.left + 270 > window.innerWidth - 12);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span ref={root} className="relative inline-flex align-middle">
      {/* A span (not a <button>) on purpose: this sits inside <label>s, and a label hands taps on its text to its FIRST button/input. */}
      <span
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault(); // don't let the tap also reach the field this label belongs to
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            setOpen((v) => !v);
          }
        }}
        className={`flex h-[18px] w-[18px] cursor-pointer items-center justify-center rounded-full transition-colors ${open ? "bg-crimson-600 text-on-crimson" : "text-ink/35 hover:bg-black/5 hover:text-crimson-600 dark:text-white/35 dark:hover:bg-white/10"}`}
      >
        <Info size={13} />
      </span>
      {open && (
        <span
          role="tooltip"
          className={`absolute top-full z-30 mt-1.5 w-64 max-w-[calc(100vw-2rem)] rounded-lg bg-ink px-3 py-2.5 text-left text-[12px] font-normal normal-case leading-relaxed tracking-normal text-white shadow-card-hover dark:bg-white dark:text-ink ${alignRight ? "right-0" : "left-0"}`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
