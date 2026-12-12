"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Globe } from "lucide-react";
import { LANGUAGE_OPTIONS } from "@/lib/siteSettings";
import { useI18n, useSiteLanguage } from "@/lib/i18n/useI18n";
import { setStoredLanguage, useIsClient } from "@/lib/i18n/visitorLanguage";

/** Sélecteur de langue de l'en-tête (affiché seulement si plusieurs langues sont proposées aux clients). */
export function LanguageSwitcher() {
  const { t } = useI18n();
  const { language, available } = useSiteLanguage();
  const isClient = useIsClient();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!isClient || available.length < 2) return null;

  const current = LANGUAGE_OPTIONS.find((l) => l.value === language);
  const options = LANGUAGE_OPTIONS.filter((l) => (available as string[]).includes(l.value));

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.language.change}
        title={t.language.change}
        className="min-h-[40px] px-2 rounded-full hover:bg-surface-hover transition-colors flex items-center gap-1 text-foreground"
      >
        <Globe className="w-5 h-5" />
        <span className="text-xs font-bold">{current?.code ?? language.toUpperCase()}</span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t.language.label}
          className="absolute right-0 mt-2 w-44 py-1.5 rounded-2xl border border-border bg-surface shadow-xl z-[60] animate-in fade-in zoom-in-95 duration-150"
        >
          {options.map((l) => {
            const selected = l.value === language;
            return (
              <li key={l.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  lang={l.value}
                  onClick={() => {
                    setStoredLanguage(l.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm text-left transition-colors ${
                    selected
                      ? "font-bold text-primary-600 bg-primary-50/60 dark:bg-primary-950/40"
                      : "text-foreground hover:bg-surface-hover"
                  }`}
                >
                  <span>{l.label}</span>
                  {selected && <Check className="w-4 h-4 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
