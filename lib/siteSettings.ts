// ==============================================================================
// PARAMÈTRES GÉNÉRAUX DU SITE (Administration → Paramètres → Général)
// Source de vérité : table `restaurants` de Supabase. Ce module (sans dépendance navigateur)
// est partagé par le serveur (métadonnées) et le client (contexte SiteSettings).
// ==============================================================================

import type { Database, Json } from "@/types/database.types";
import { RESTAURANT_INFO } from "@/lib/config";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { getCurrency } from "@/lib/currency";
import { DEFAULT_PHONE_COUNTRY, getPhoneCountry, guessCountryFromPhone } from "@/lib/phoneCountries";
import { DEFAULT_OPENING_HOURS, WeeklySchedule, isValidDate, parseOpeningHours } from "@/lib/businessHours";
import { DEFAULT_TIMEZONE, isAllowedTimezone } from "@/lib/timezones";
import {
  DEFAULT_TWITTER_CARD,
  FAVICON_FORMATS,
  TwitterCard,
  isTwitterCard,
  normalizeKeywords,
  shortHash,
} from "@/lib/seo";
import { HomeDelivery, parseHomeDelivery } from "@/lib/homeDelivery";
import { EMPTY_HOME_CONTENT, HomeContent, parseHomeContent } from "@/lib/homeContent";
import { Translations, parseTranslations, translationsToPayload } from "@/lib/translations";

export type RestaurantRow = Database["public"]["Tables"]["restaurants"]["Row"];

export const SOCIAL_PLATFORMS = [
  { id: "whatsapp", label: "Whatsapp", placeholder: "25377123456" },
  { id: "tiktok", label: "Tiktok", placeholder: "https://www.tiktok.com/@votre-compte" },
  { id: "instagram", label: "Instagram", placeholder: "https://www.instagram.com/votre-compte" },
  { id: "facebook", label: "Facebook", placeholder: "https://www.facebook.com/votre-page" },
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]["id"];

export interface SocialLink {
  id: string;
  platform: SocialPlatform;
  value: string;
  isActive: boolean;
}

export interface SiteSettings {
  name: string;
  description: string;
  /** Traductions de la description (langue absente = description d'origine). */
  descriptionTranslations: Translations;
  email: string;
  logoUrl: string | null;
  coverUrl: string | null;
  currency: string;
  language: string;
  /** Langues activées et leur portée (Paramètres → Général → Langues). */
  languageScopes: LanguageScopes;
  /** Format international compact : « +25377377502 » (vide si non renseigné). */
  phone: string;
  /** Pays du téléphone (code ISO, ex. « DJ ») : indispensable pour distinguer US / CA (+1). */
  phoneCountry: string;
  orderLimitMax: number | null;
  orderLimitPeriodHours: number | null;
  socialLinks: SocialLink[];
  // --- Apparence (Paramètres → Apparence) ---
  displayMode: DisplayMode;
  headerStyle: HeaderStyle;
  layoutTheme: LayoutTheme;
  /** Couleur primaire « #rrggbb » : boutons, liens, accents. */
  primaryColor: string;
  /** Couleur secondaire « #rrggbb » : arrière-plans, bordures, badges. */
  secondaryColor: string;
  // --- Entreprise (Paramètres → Entreprise) ---
  /** Adresses affichées dans le pied de page. */
  addresses: string[];
  /** Numéros affichés dans le pied de page (format international « +253… »). */
  phones: CompanyPhone[];
  closureEnabled: boolean;
  /** « AAAA-MM-JJ » (date locale du restaurant) ; vide si non renseignée. */
  closureStart: string;
  closureEnd: string;
  closureReason: string;
  /** Fuseau horaire IANA (ex. « Africa/Djibouti ») utilisé pour tous les horaires. */
  timezone: string;
  /** Horaires appliqués au site (écran « fermé » + commandes bloquées hors horaires). */
  hoursEnabled: boolean;
  openingHours: WeeklySchedule;
  serviceDelivery: boolean;
  serviceDineIn: boolean;
  serviceTakeaway: boolean;
  // --- SEO (Paramètres → SEO) : métadonnées uniquement, jamais affichées dans les pages ---
  /** Titre de l'onglet du navigateur et des résultats de recherche (vide = nom du restaurant). */
  seoTitle: string;
  /** Balise meta description (vide = description de Paramètres → Général). */
  seoDescription: string;
  seoKeywords: string[];
  /** Favicon et icône de l'application installée (null = logo de Paramètres → Général). */
  faviconUrl: string | null;
  /** Image Open Graph / Twitter (null = image de couverture). */
  ogImageUrl: string | null;
  /** Identifiant Twitter/X sans « @ » (vide si non renseigné). */
  twitterHandle: string;
  twitterCard: TwitterCard;
  /** Code de vérification Google Search Console (vide si non renseigné). */
  googleSiteVerification: string;
  // --- Premier thème (Paramètres → Apparence → Personnaliser) ---
  /** Hero, menu, en-tête et pied de page (vide = contenu d'origine). */
  homeContent: HomeContent;
  /** Bloc « Livraison » de la page d'accueil. */
  /** null = jamais configuré (textes d'origine + téléphone principal). */
  homeDelivery: HomeDelivery | null;
}

export interface CompanyPhone {
  id: string;
  /** Libellé facultatif (ex. « EINGUELLA »). */
  label: string;
  number: string;
}

export const DISPLAY_MODES = ["light", "dark"] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];
export const HEADER_STYLES = ["modern", "classic"] as const;
export type HeaderStyle = (typeof HEADER_STYLES)[number];
export const LAYOUT_THEMES = ["modern", "minimal", "grid"] as const;
export type LayoutTheme = (typeof LAYOUT_THEMES)[number];

export const DEFAULT_PRIMARY_COLOR = "#e11d48";
export const DEFAULT_SECONDARY_COLOR = "#eab308";

const HEX_COLOR = /^#[0-9a-f]{6}$/;

/** « #ABC », « abcdef », « #AbCdEf » → « #abcdef » ; null si la valeur n'est pas une couleur valide. */
export function normalizeHexColor(value: string | null | undefined): string | null {
  if (!value) return null;
  let v = value.trim().toLowerCase();
  if (!v.startsWith("#")) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return HEX_COLOR.test(v) ? v : null;
}

/** Couleur du texte lisible sur un fond donné (noir ou blanc selon la luminance). */
export function readableTextColor(hex: string): "#ffffff" | "#111827" {
  const v = normalizeHexColor(hex) ?? DEFAULT_PRIMARY_COLOR;
  const channel = (i: number) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  // Contraste avec le blanc vs avec un gris très foncé : on garde le meilleur.
  return (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.06) ? "#ffffff" : "#111827";
}

function pick<T extends string>(list: readonly T[], value: string | null | undefined, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

/**
 * Langues prises en charge par le site (interface client traduite : voir lib/i18n).
 * label = nom affiché au visiteur (dans sa langue) ; frLabel = nom dans l'administration.
 */
export const LANGUAGE_OPTIONS = [
  { value: "fr", label: "Français", frLabel: "Français", code: "FR" },
  { value: "en", label: "English", frLabel: "Anglais", code: "EN" },
  { value: "am", label: "አማርኛ", frLabel: "Amharique", code: "AM" },
  { value: "om", label: "Oromo", frLabel: "Oromo", code: "OM" },
  { value: "so", label: "Soomaali", frLabel: "Somali", code: "SO" },
] as const;

export type SiteLanguage = (typeof LANGUAGE_OPTIONS)[number]["value"];

/** Portée d'une langue : site client, administration, ou les deux. Absente = langue désactivée. */
export const LANGUAGE_SCOPES = ["client", "admin", "both"] as const;
export type LanguageScope = (typeof LANGUAGE_SCOPES)[number];
export type LanguageScopes = Partial<Record<SiteLanguage, LanguageScope>>;

export function isSiteLanguage(value: unknown): value is SiteLanguage {
  return LANGUAGE_OPTIONS.some((l) => l.value === value);
}

/** Portées par défaut (jamais configurées) : langue du restaurant pour les clients, français pour l'admin. */
export function defaultLanguageScopes(language: string): LanguageScopes {
  if (!isSiteLanguage(language) || language === "fr") return { fr: "both" };
  return { [language]: "client", fr: "admin" };
}

/** Lecture tolérante de restaurants.language_scopes (valeurs inconnues ignorées). */
export function parseLanguageScopes(raw: unknown, language: string): LanguageScopes {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return defaultLanguageScopes(language);
  const out: LanguageScopes = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isSiteLanguage(key) && LANGUAGE_SCOPES.includes(value as LanguageScope)) out[key] = value as LanguageScope;
  }
  if (Object.keys(out).length === 0) return defaultLanguageScopes(language);
  // La langue par défaut est toujours proposée aux clients
  if (isSiteLanguage(language)) {
    const current = out[language];
    if (!current) out[language] = "client";
    else if (current === "admin") out[language] = "both";
  }
  return out;
}

/** Langues proposées aux visiteurs (ordre de LANGUAGE_OPTIONS ; la langue par défaut toujours incluse). */
export function clientLanguages(s: Pick<SiteSettings, "language" | "languageScopes">): SiteLanguage[] {
  return LANGUAGE_OPTIONS.map((l) => l.value).filter(
    (code) => code === s.language || s.languageScopes[code] === "client" || s.languageScopes[code] === "both"
  );
}

/** Contrôles identiques à la RPC admin_update_restaurant_settings. Renvoie un message d'erreur ou null. */
export function validateLanguageScopes(language: string, scopes: LanguageScopes): string | null {
  const def = isSiteLanguage(language) ? scopes[language] : undefined;
  if (def !== "client" && def !== "both") {
    return "La langue par défaut doit être activée pour les clients (« Clients » ou « Les deux »).";
  }
  if (!Object.values(scopes).some((v) => v === "admin" || v === "both")) {
    return "Au moins une langue doit être activée pour l'administration (« Administration » ou « Les deux »).";
  }
  return null;
}

const SOCIAL_IDS = SOCIAL_PLATFORMS.map((p) => p.id) as readonly string[];

/**
 * Valeurs utilisées tant que la base n'a pas répondu (premier affichage, mode démonstration
 * sans Supabase). Dès que Supabase répond, ce sont les valeurs de la base qui s'appliquent.
 */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  name: RESTAURANT_INFO.name,
  description:
    "Découvrez NAAN STOP, votre fast-food à Djibouti. Commandez en ligne vos plats préférés et faites-vous livrer rapidement.",
  descriptionTranslations: {},
  email: RESTAURANT_INFO.email,
  logoUrl: null,
  coverUrl: null,
  currency: RESTAURANT_INFO.currency,
  language: "fr",
  languageScopes: { fr: "both" },
  phone: `+${RESTAURANT_INFO.mainPhone}`,
  phoneCountry: DEFAULT_PHONE_COUNTRY,
  orderLimitMax: null,
  orderLimitPeriodHours: null,
  socialLinks: [
    { id: "seed-whatsapp", platform: "whatsapp", value: RESTAURANT_INFO.mainPhone, isActive: true },
    { id: "seed-tiktok", platform: "tiktok", value: RESTAURANT_INFO.socials.tiktok, isActive: true },
    { id: "seed-instagram", platform: "instagram", value: RESTAURANT_INFO.socials.instagram, isActive: true },
    { id: "seed-facebook", platform: "facebook", value: RESTAURANT_INFO.socials.facebook, isActive: true },
  ],
  displayMode: "light",
  headerStyle: "modern",
  layoutTheme: "modern",
  primaryColor: DEFAULT_PRIMARY_COLOR,
  secondaryColor: DEFAULT_SECONDARY_COLOR,
  addresses: [],
  phones: [],
  closureEnabled: false,
  closureStart: "",
  closureEnd: "",
  closureReason: "",
  timezone: DEFAULT_TIMEZONE,
  hoursEnabled: false,
  openingHours: DEFAULT_OPENING_HOURS,
  serviceDelivery: true,
  serviceDineIn: true,
  serviceTakeaway: true,
  seoTitle: "",
  seoDescription: "",
  seoKeywords: [],
  faviconUrl: null,
  ogImageUrl: null,
  twitterHandle: "",
  twitterCard: DEFAULT_TWITTER_CARD,
  googleSiteVerification: "",
  homeContent: EMPTY_HOME_CONTENT,
  homeDelivery: null,
};

/** Colonnes lues pour les paramètres (lecture publique autorisée par la RLS). */
export const SITE_SETTINGS_COLUMNS =
  "name, description, email, logo_url, cover_url, currency, language, phone, phone_country, order_limit_max, order_limit_period_hours, social_links, display_mode, header_style, layout_theme, primary_color, secondary_color, company_addresses, company_phones, closure_enabled, closure_start, closure_end, closure_reason, timezone, opening_hours_enabled, opening_hours, service_delivery, service_dine_in, service_takeaway, seo_title, seo_description, seo_keywords, favicon_url, og_image_url, twitter_handle, twitter_card, google_site_verification, home_delivery, language_scopes, description_translations, home_content";

function parseSocialLinks(raw: Json | null | undefined): SocialLink[] | null {
  if (!Array.isArray(raw)) return null;
  const links: SocialLink[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const platform = typeof item.platform === "string" ? item.platform : "";
    const value = typeof item.value === "string" ? item.value : "";
    if (!SOCIAL_IDS.includes(platform) || !value) return;
    links.push({
      id: typeof item.id === "string" && item.id ? item.id : `link-${index}`,
      platform: platform as SocialPlatform,
      value,
      isActive: item.is_active !== false,
    });
  });
  return links;
}

/** Convertit une ligne `restaurants` en paramètres du site (valeurs par défaut si jamais renseignées). */
export function settingsFromRow(row: Partial<RestaurantRow> | null | undefined): SiteSettings {
  if (!row) return DEFAULT_SITE_SETTINGS;
  const d = DEFAULT_SITE_SETTINGS;
  return {
    name: row.name?.trim() || d.name,
    description: row.description ?? d.description,
    descriptionTranslations: parseTranslations(row.description_translations),
    email: row.email ?? d.email,
    logoUrl: row.logo_url || null,
    coverUrl: row.cover_url || null,
    currency: getCurrency(row.currency || d.currency).value,
    language: isSiteLanguage(row.language) ? row.language : d.language,
    languageScopes: parseLanguageScopes(row.language_scopes, isSiteLanguage(row.language) ? row.language : d.language),
    phone: row.phone ?? "",
    phoneCountry: row.phone_country || guessCountryFromPhone(row.phone ?? "").iso,
    orderLimitMax: row.order_limit_max ?? null,
    orderLimitPeriodHours: row.order_limit_period_hours ?? null,
    socialLinks: parseSocialLinks(row.social_links) ?? d.socialLinks,
    displayMode: pick(DISPLAY_MODES, row.display_mode, d.displayMode),
    headerStyle: pick(HEADER_STYLES, row.header_style, d.headerStyle),
    layoutTheme: pick(LAYOUT_THEMES, row.layout_theme, d.layoutTheme),
    primaryColor: normalizeHexColor(row.primary_color) ?? d.primaryColor,
    secondaryColor: normalizeHexColor(row.secondary_color) ?? d.secondaryColor,
    addresses: parseAddresses(row.company_addresses),
    phones: parseCompanyPhones(row.company_phones),
    closureEnabled: row.closure_enabled === true,
    closureStart: row.closure_start && isValidDate(row.closure_start) ? row.closure_start : "",
    closureEnd: row.closure_end && isValidDate(row.closure_end) ? row.closure_end : "",
    closureReason: row.closure_reason ?? "",
    timezone: isAllowedTimezone(row.timezone) ? (row.timezone as string) : d.timezone,
    hoursEnabled: row.opening_hours_enabled === true,
    openingHours: parseOpeningHours(row.opening_hours),
    serviceDelivery: row.service_delivery !== false,
    serviceDineIn: row.service_dine_in !== false,
    serviceTakeaway: row.service_takeaway !== false,
    seoTitle: row.seo_title ?? "",
    seoDescription: row.seo_description ?? "",
    seoKeywords: Array.isArray(row.seo_keywords)
      ? normalizeKeywords(row.seo_keywords.filter((k): k is string => typeof k === "string"))
      : [],
    faviconUrl: row.favicon_url || null,
    ogImageUrl: row.og_image_url || null,
    twitterHandle: row.twitter_handle ?? "",
    twitterCard: isTwitterCard(row.twitter_card) ? row.twitter_card : DEFAULT_TWITTER_CARD,
    googleSiteVerification: row.google_site_verification ?? "",
    homeContent: parseHomeContent(row.home_content),
    homeDelivery: parseHomeDelivery(row.home_delivery),
  };
}

/** Titre réel du site (onglet du navigateur, résultats de recherche, application installée). */
export function siteTitle(s: SiteSettings): string {
  return s.seoTitle.trim() || s.name;
}

/** Description réelle des métadonnées. */
export function siteDescription(s: SiteSettings): string {
  return s.seoDescription.trim() || s.description.trim();
}

/** Image du favicon : celle de l'onglet SEO, sinon le logo du restaurant (null = aucune). */
export function faviconSource(s: SiteSettings): string | null {
  return s.faviconUrl || s.logoUrl || null;
}

/** Image utilisable pour générer les icônes de l'application installée (PNG, JPG ou SVG). */
export function appIconSource(s: SiteSettings): string | null {
  const src = faviconSource(s);
  return src && FAVICON_FORMATS.test(src) ? src : null;
}

/** Version des icônes : change dès que l'image, le titre ou la couleur primaire changent. */
export function appIconVersion(s: SiteSettings): string {
  return shortHash(`${appIconSource(s) ?? ""}|${siteTitle(s)}|${s.primaryColor}`);
}

/** SEO -> objet attendu par la RPC admin_update_restaurant_seo. */
export function seoToPayload(s: SiteSettings): Json {
  return {
    seo_title: s.seoTitle,
    seo_description: s.seoDescription,
    seo_keywords: s.seoKeywords,
    favicon_url: s.faviconUrl,
    og_image_url: s.ogImageUrl,
    twitter_handle: s.twitterHandle,
    twitter_card: s.twitterCard,
    google_site_verification: s.googleSiteVerification,
  };
}

function parseAddresses(raw: Json | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((a): a is string => typeof a === "string" && a.trim() !== "").map((a) => a.trim());
}

function parseCompanyPhones(raw: Json | null | undefined): CompanyPhone[] {
  if (!Array.isArray(raw)) return [];
  const phones: CompanyPhone[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const number = typeof item.number === "string" ? item.number.trim() : "";
    if (!number) return;
    phones.push({ id: `phone-${index}`, label: typeof item.label === "string" ? item.label.trim() : "", number });
  });
  return phones;
}

/** Entreprise -> objet attendu par la RPC admin_update_restaurant_company. */
export function companyToPayload(s: SiteSettings): Json {
  return {
    addresses: s.addresses,
    phones: s.phones.map((p) => ({ label: p.label, number: p.number })),
    closure_enabled: s.closureEnabled,
    closure_start: s.closureStart || null,
    closure_end: s.closureEnd || null,
    closure_reason: s.closureReason,
    timezone: s.timezone,
    opening_hours_enabled: s.hoursEnabled,
    opening_hours: s.openingHours.map((d) => ({ closed: d.closed, open: d.open, close: d.close })),
    service_delivery: s.serviceDelivery,
    service_dine_in: s.serviceDineIn,
    service_takeaway: s.serviceTakeaway,
  };
}

/** Apparence -> objet attendu par la RPC admin_update_restaurant_appearance. */
export function appearanceToPayload(s: SiteSettings): Json {
  return {
    display_mode: s.displayMode,
    header_style: s.headerStyle,
    layout_theme: s.layoutTheme,
    primary_color: s.primaryColor,
    secondary_color: s.secondaryColor,
  };
}

/** Paramètres → objet attendu par la RPC admin_update_restaurant_settings. */
export function settingsToPayload(s: SiteSettings): Json {
  return {
    name: s.name,
    description: s.description,
    description_translations: translationsToPayload(s.descriptionTranslations),
    email: s.email,
    logo_url: s.logoUrl,
    cover_url: s.coverUrl,
    currency: s.currency,
    language: s.language,
    language_scopes: s.languageScopes,
    phone: s.phone,
    phone_country: s.phoneCountry,
    order_limit_max: s.orderLimitMax,
    order_limit_period_hours: s.orderLimitPeriodHours,
    social_links: s.socialLinks.map((l) => ({
      id: l.id,
      platform: l.platform,
      value: l.value,
      is_active: l.isActive,
    })),
  };
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Sépare « +25377377502 » (pays DJ) en indicatif (« 253 ») et numéro national (« 77377502 »). */
export function splitPhone(phone: string, countryIso: string): { dial: string; national: string } {
  const digits = digitsOnly(phone);
  const country = getPhoneCountry(countryIso);
  if (digits.startsWith(country.dial)) {
    return { dial: country.dial, national: digits.slice(country.dial.length) };
  }
  const guess = guessCountryFromPhone(phone);
  return digits.startsWith(guess.dial)
    ? { dial: guess.dial, national: digits.slice(guess.dial.length) }
    : { dial: country.dial, national: digits };
}

/** « +25377377502 » → « +253 77 37 75 02 » (format international officiel du pays). */
export function formatPhoneDisplay(phone: string): string {
  if (!phone) return "";
  const parsed = parsePhoneNumberFromString(phone);
  return parsed ? parsed.formatInternational() : phone;
}

/** Lien cliquable d'un réseau social (WhatsApp : lien wa.me à partir du numéro). */
export function socialHref(link: SocialLink): string {
  return link.platform === "whatsapp" ? `https://wa.me/${digitsOnly(link.value)}` : link.value;
}
