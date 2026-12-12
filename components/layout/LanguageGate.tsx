"use client";

import { useEffect, useRef } from "react";
import { Globe } from "lucide-react";
import { LANGUAGE_OPTIONS } from "@/lib/siteSettings";
import { getDictionary } from "@/lib/i18n";
import { useSiteLanguage } from "@/lib/i18n/useI18n";
import { setStoredLanguage, useIsClient } from "@/lib/i18n/visitorLanguage";

/**
 * - Met à jour la langue de la page (<html lang>) : celle du visiteur, « fr » dans l'administration.
 * - Première visite du site public : fenêtre OBLIGATOIRE de choix de la langue (aucun bouton
 *   de fermeture), proposant uniquement les langues activées pour les clients. Le choix est
 *   mémorisé ; il se change ensuite avec le sélecteur de l'en-tête.
 */
export function LanguageGate() {
  const { language, available, stored, isAdminPage } = useSiteLanguage();
  const isClient = useIsClient();
  const firstButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.documentElement.lang = isAdminPage ? "fr" : language;
  }, [language, isAdminPage]);

  const mustChoose =
    isClient && !isAdminPage && available.length > 1 && !(stored && (available as string[]).includes(stored));

  // Page bloquée derrière la fenêtre : pas de défilement, focus sur le premier choix
  useEffect(() => {
    if (!mustChoose) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstButton.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mustChoose]);

  if (!mustChoose) return null;

  const t = getDictionary(language);
  const options = LANGUAGE_OPTIONS.filter((l) => (available as string[]).includes(l.value));

  return (
    <div
      className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="language-gate-title"
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full max-w-sm rounded-3xl bg-surface text-foreground border border-border shadow-2xl p-6 sm:p-7 animate-in fade-in zoom-in-95 duration-200">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-primary-50 dark:bg-primary-950/50 text-primary-600 flex items-center justify-center mb-4">
          <Globe className="w-6 h-6" />
        </div>
        <h2 id="language-gate-title" className="text-xl font-black text-center tracking-tight">
          {t.language.choose}
        </h2>
        <p className="text-xs text-muted text-center mt-1 mb-5">{t.language.chooseHint}</p>
        <div className="grid gap-2.5">
          {options.map((l, i) => (
            <button
              key={l.value}
              ref={i === 0 ? firstButton : undefined}
              type="button"
              lang={l.value}
              onClick={() => setStoredLanguage(l.value)}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border-2 border-border bg-surface hover:border-primary-500 hover:bg-primary-50/50 dark:hover:bg-primary-950/30 focus:outline-none focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-500/30 transition-colors cursor-pointer"
            >
              <span className="text-base font-bold">{l.label}</span>
              <span className="text-[11px] font-black text-muted px-2 py-0.5 rounded-md bg-surface-hover border border-border">
                {l.code}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
