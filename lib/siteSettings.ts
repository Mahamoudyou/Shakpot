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
  email: string;
  logoUrl: string | null;
  coverUrl: string | null;
  currency: string;
  language: string;
  /** Format international compact : « +25377377502 » (vide si non renseigné). */
  phone: string;
  /** Pays du téléphone (code ISO, ex. « DJ ») : indispensable pour distinguer US / CA (+1). */
  phoneCountry: string;
  orderLimitMax: number | null;
  orderLimitPeriodHours: number | null;
  socialLinks: SocialLink[];
}

/** Langues prises en charge par le site (interface client traduite : voir lib/i18n). */
export const LANGUAGE_OPTIONS = [
  { value: "fr", label: "Français", code: "FR" },
  { value: "en", label: "English", code: "EN" },
] as const;

export type SiteLanguage = (typeof LANGUAGE_OPTIONS)[number]["value"];

const SOCIAL_IDS = SOCIAL_PLATFORMS.map((p) => p.id) as readonly string[];

/**
 * Valeurs utilisées tant que la base n'a pas répondu (premier affichage, mode démonstration
 * sans Supabase). Dès que Supabase répond, ce sont les valeurs de la base qui s'appliquent.
 */
export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  name: RESTAURANT_INFO.name,
  description:
    "Découvrez NAAN STOP, votre fast-food à Djibouti. Commandez en ligne vos plats préférés et faites-vous livrer rapidement.",
  email: RESTAURANT_INFO.email,
  logoUrl: null,
  coverUrl: null,
  currency: RESTAURANT_INFO.currency,
  language: "fr",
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
};

/** Colonnes lues pour les paramètres (lecture publique autorisée par la RLS). */
export const SITE_SETTINGS_COLUMNS =
  "name, description, email, logo_url, cover_url, currency, language, phone, phone_country, order_limit_max, order_limit_period_hours, social_links";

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
    email: row.email ?? d.email,
    logoUrl: row.logo_url || null,
    coverUrl: row.cover_url || null,
    currency: getCurrency(row.currency || d.currency).value,
    language: LANGUAGE_OPTIONS.some((l) => l.value === row.language) ? (row.language as string) : d.language,
    phone: row.phone ?? "",
    phoneCountry: row.phone_country || guessCountryFromPhone(row.phone ?? "").iso,
    orderLimitMax: row.order_limit_max ?? null,
    orderLimitPeriodHours: row.order_limit_period_hours ?? null,
    socialLinks: parseSocialLinks(row.social_links) ?? d.socialLinks,
  };
}

/** Paramètres → objet attendu par la RPC admin_update_restaurant_settings. */
export function settingsToPayload(s: SiteSettings): Json {
  return {
    name: s.name,
    description: s.description,
    email: s.email,
    logo_url: s.logoUrl,
    cover_url: s.coverUrl,
    currency: s.currency,
    language: s.language,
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
