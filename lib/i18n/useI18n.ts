"use client";

import { useCallback, useMemo } from "react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { formatPrice, getCurrency } from "@/lib/currency";
import { getDictionary } from "./index";

/**
 * Textes de l'interface + formatage des prix, selon la langue et la devise du restaurant
 * (Paramètres → Général). Usage : `const { t, price } = useI18n();` puis `t.menu.title`, `price(1500)`.
 */
export function useI18n() {
  const { settings } = useSiteSettings();
  const { language, currency } = settings;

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
