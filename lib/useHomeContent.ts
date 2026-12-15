"use client";

import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { getDictionary } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/useI18n";
import { EMPTY_HOME_CONTENT, HomeFieldKey, homeButtons, homeText } from "@/lib/homeContent";

/**
 * Contenu du premier thème dans la langue du visiteur (Paramètres → Apparence → Personnaliser).
 * Les autres thèmes gardent leurs textes d'origine.
 */
export function useHomeContent() {
  const { settings } = useSiteSettings();
  const { t, price, language } = useI18n();
  const content = settings.layoutTheme === "modern" ? settings.homeContent : EMPTY_HOME_CONTENT;
  return {
    text: (key: HomeFieldKey) => homeText(content, key, language, { t, price }),
    buttons: homeButtons(content, language, t, getDictionary(settings.language)),
    heroImageUrl: content.heroImageUrl,
    termsUrl: content.termsUrl,
  };
}
