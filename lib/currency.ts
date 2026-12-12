// ==============================================================================
// DEVISES D'AFFICHAGE (Administration → Paramètres → Général → Devise)
// La devise ne change QUE l'affichage : les montants enregistrés ne sont jamais convertis.
// Liste à garder alignée avec la RPC admin_update_restaurant_settings (supabase.sql).
// ==============================================================================

export interface CurrencyDefinition {
  /** Valeur enregistrée dans `restaurants.currency`. */
  value: string;
  /** Code ISO 4217. */
  iso: string;
  name: { fr: string; en: string };
  symbol: string;
}

export const CURRENCIES = [
  { value: "FDJ", iso: "DJF", name: { fr: "Franc djiboutien", en: "Djiboutian franc" }, symbol: "FDJ" },
  { value: "USD", iso: "USD", name: { fr: "Dollar américain", en: "US dollar" }, symbol: "$" },
  { value: "CAD", iso: "CAD", name: { fr: "Dollar canadien", en: "Canadian dollar" }, symbol: "CA$" },
  { value: "GBP", iso: "GBP", name: { fr: "Livre sterling", en: "British pound" }, symbol: "£" },
  { value: "ETB", iso: "ETB", name: { fr: "Birr éthiopien", en: "Ethiopian birr" }, symbol: "Br" },
  { value: "SOS", iso: "SOS", name: { fr: "Shilling somalien", en: "Somali shilling" }, symbol: "Sh.So." },
  { value: "EUR", iso: "EUR", name: { fr: "Euro", en: "Euro" }, symbol: "€" },
  { value: "XOF", iso: "XOF", name: { fr: "Franc CFA (BCEAO)", en: "West African CFA franc" }, symbol: "F CFA" },
  { value: "XAF", iso: "XAF", name: { fr: "Franc CFA (BEAC)", en: "Central African CFA franc" }, symbol: "FCFA" },
] as const satisfies readonly CurrencyDefinition[];

export type CurrencyCode = (typeof CURRENCIES)[number]["value"];

export const DEFAULT_CURRENCY: CurrencyCode = "FDJ";

/** Symbole placé APRÈS le montant (francs) ; les autres devises le placent avant. */
const SUFFIX_SYMBOL = new Set<string>(["FDJ", "ETB", "SOS", "XOF", "XAF"]);

export function getCurrency(code: string | null | undefined): CurrencyDefinition {
  return CURRENCIES.find((c) => c.value === code) ?? CURRENCIES[0];
}

/**
 * Format des nombres : français « 1 500 », sinon « 1,500 » (usage courant en anglais, amharique,
 * oromo et somali). Identique sur le serveur et dans tous les navigateurs (pas d'écart d'affichage).
 */
export function localeFor(language: string): string {
  return language === "fr" ? "fr-FR" : "en-US";
}

const DATE_LOCALES: Record<string, string> = { fr: "fr-FR", en: "en-US", am: "am-ET", om: "om-ET", so: "so-DJ" };

/** Langue des dates (noms des mois) ; repli sur l'anglais si le navigateur ne la connaît pas. */
export function dateLocaleFor(language: string): string {
  const wanted = DATE_LOCALES[language] ?? "fr-FR";
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([wanted]).length > 0 ? wanted : "en-US";
  } catch {
    return "en-US";
  }
}

/**
 * Formate un montant SANS conversion : seul le symbole de la devise choisie change.
 * Ex. (1500, "FDJ", "fr") → « 1 500 FDJ » ; (1500, "USD", "en") → « $1,500 » ;
 *     (12.5, "EUR", "fr") → « 12,50 € ».
 */
export function formatPrice(amount: number, currencyCode: string, language = "fr"): string {
  const currency = getCurrency(currencyCode);
  const value = Number.isFinite(amount) ? amount : 0;
  const hasCents = Math.round(value * 100) % 100 !== 0;
  const number = value.toLocaleString(localeFor(language), {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
  if (SUFFIX_SYMBOL.has(currency.value) || language === "fr") {
    return `${number} ${currency.symbol}`;
  }
  return `${currency.symbol}${number}`;
}
