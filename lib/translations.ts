// ==============================================================================
// TRADUCTIONS DES CONTENUS SAISIS PAR LE RESTAURANT (V5.15)
// Les textes de l'interface restent dans lib/i18n. Ici : descriptions des plats, description du
// restaurant, bloc Livraison et textes du premier thème, saisis dans l'administration et
// enregistrés dans Supabase à côté du texte d'origine.
// Règle unique : traduction dans la langue du visiteur, sinon texte d'origine (jamais de vide).
// ==============================================================================

import type { Json } from "@/types/database.types";
import type { SiteLanguage } from "@/lib/siteSettings";

/** Traductions d'un texte : { en: "…", so: "…" }. */
export type Translations = Partial<Record<SiteLanguage, string>>;
/** Traductions de plusieurs textes : { en: { title: "…" } }. */
export type FieldTranslations = Partial<Record<SiteLanguage, Record<string, string>>>;

const LANGUAGES: readonly SiteLanguage[] = ["fr", "en", "am", "om", "so"];

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Lecture tolérante d'une colonne de traductions (langues inconnues et textes vides ignorés). */
export function parseTranslations(raw: unknown): Translations {
  const out: Translations = {};
  if (!isObject(raw)) return out;
  for (const lang of LANGUAGES) {
    const value = raw[lang];
    if (typeof value === "string" && value.trim()) out[lang] = value;
  }
  return out;
}

export function parseFieldTranslations(raw: unknown): FieldTranslations {
  const out: FieldTranslations = {};
  if (!isObject(raw)) return out;
  for (const lang of LANGUAGES) {
    const fields = raw[lang];
    if (!isObject(fields)) continue;
    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (typeof value === "string" && value.trim()) clean[key] = value;
    }
    if (Object.keys(clean).length > 0) out[lang] = clean;
  }
  return out;
}

/** Texte affiché au visiteur : sa langue si une traduction existe, sinon le texte d'origine. */
export function localized(original: string, translations: Translations | null | undefined, language: string): string {
  return translations?.[language as SiteLanguage]?.trim() || original;
}

/** Traduction d'un champ (vide si absente). */
export function fieldTranslation(
  translations: FieldTranslations | null | undefined,
  language: string,
  field: string
): string {
  return translations?.[language as SiteLanguage]?.[field]?.trim() ?? "";
}

/** Copie avec la traduction d'un champ modifiée (texte vide = traduction retirée). */
export function withFieldTranslation(
  translations: FieldTranslations | undefined,
  language: SiteLanguage,
  field: string,
  value: string
): FieldTranslations {
  const fields = { ...translations?.[language] };
  if (value) fields[field] = value;
  else delete fields[field];
  const next: FieldTranslations = { ...translations, [language]: fields };
  if (Object.keys(fields).length === 0) delete next[language];
  return next;
}

export function withTranslation(translations: Translations, language: SiteLanguage, value: string): Translations {
  const next: Translations = { ...translations, [language]: value };
  if (!value) delete next[language];
  return next;
}

/**
 * Langues à traduire dans l'administration : toutes sauf la langue par défaut (le texte d'origine).
 * La langue par défaut reste proposée si une ancienne traduction existe (elle serait affichée).
 */
export function translationLanguages(defaultLanguage: string, existing: object = {}): SiteLanguage[] {
  return LANGUAGES.filter((l) => l !== defaultLanguage || l in existing);
}

/** Objet envoyé aux RPC (textes nettoyés, vides retirés par le serveur). */
export function translationsToPayload(translations: Translations | FieldTranslations): Json {
  return translations as Json;
}
