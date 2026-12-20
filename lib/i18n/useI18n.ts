"use client";

import { useCallback, useMemo } from "react";
import { usePathname } from "next/navigation";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { formatPrice, getCurrency } from "@/lib/currency";
import { clientLanguages } from "@/lib/siteSettings";
import { getDictionary } from "./index";
import { useIsClient, useStoredLanguage } from "./visitorLanguage";

/**
 * Langue de l'interface client : celle choisie par le visiteur si elle est activée pour les
 * clients (Paramètres → Général → Langues), sinon la langue par défaut du restaurant.
 * Les pages d'administration gardent la langue par défaut (administration en français).
 */
export function useSiteLanguage() {
  const { settings } = useSiteSettings();
  const stored = useStoredLanguage();
  const pathname = usePathname();
  const isAdminPage = pathname?.startsWith("/admin") ?? false;
  const available = clientLanguages(settings);
  const language =
    !isAdminPage && stored && (available as string[]).includes(stored) ? stored : settings.language;
  return { language, available, stored, isAdminPage };
}

/** Le visiteur doit-il encore choisir sa langue ? (fenêtre de première visite, LanguageGate) */
export function useMustChooseLanguage(): boolean {
  const { available, stored, isAdminPage } = useSiteLanguage();
  const isClient = useIsClient();
  return isClient && !isAdminPage && available.length > 1 && !(stored && (available as string[]).includes(stored));
}

/**
 * Textes de l'interface + formatage des prix, selon la langue du visiteur et la devise du restaurant
 * (Paramètres → Général). Usage : `const { t, price } = useI18n();` puis `t.menu.title`, `price(1500)`.
 */
export function useI18n() {
  const { settings } = useSiteSettings();
  const { currency } = settings;
  const { language } = useSiteLanguage();

  const t = useMemo(() => getDictionary(language), [language]);
  const price = useCallback(
    (amount: number) => formatPrice(amount, currency, language),
    [currency, language]
  );

  return { t, price, language, currency };
}

/** Administration (toujours en français) : prix affichés dans la devise du restaurant. */
export function useAdminCurrency() {
  const { settings } = useSiteSettings();
  const { currency } = settings;
  const price = useCallback((amount: number) => formatPrice(amount, currency, "fr"), [currency]);
  return { price, symbol: getCurrency(currency).symbol };
}
