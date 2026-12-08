// ==============================================================================
// FUSEAUX HORAIRES PROPOSÉS (Paramètres → Entreprise)
// Mêmes pays que la liste des indicatifs téléphoniques / devises (lib/phoneCountries.ts).
// Les pays couvrant plusieurs fuseaux (États-Unis, Canada, Espagne, Portugal) en proposent plusieurs.
// Liste à garder alignée avec v_allowed_tz dans admin_update_restaurant_company (supabase.sql).
// ==============================================================================

import { PHONE_COUNTRIES, type PhoneCountryCode } from "@/lib/phoneCountries";

export const DEFAULT_TIMEZONE = "Africa/Djibouti";

type City = { fr: string; en: string };
const c = (fr: string, en: string = fr): City => ({ fr, en });

/** Fuseau(x) IANA de chaque pays, avec la ville de référence affichée. */
const COUNTRY_ZONES: Record<PhoneCountryCode, { zone: string; city: City }[]> = {
  DJ: [{ zone: "Africa/Djibouti", city: c("Djibouti") }],
  US: [
    { zone: "America/New_York", city: c("New York") },
    { zone: "America/Chicago", city: c("Chicago") },
    { zone: "America/Denver", city: c("Denver") },
    { zone: "America/Phoenix", city: c("Phoenix") },
    { zone: "America/Los_Angeles", city: c("Los Angeles") },
    { zone: "America/Anchorage", city: c("Anchorage") },
    { zone: "Pacific/Honolulu", city: c("Honolulu") },
  ],
  CA: [
    { zone: "America/St_Johns", city: c("Saint-Jean de Terre-Neuve", "St. John's") },
    { zone: "America/Halifax", city: c("Halifax") },
    { zone: "America/Toronto", city: c("Toronto / Montréal", "Toronto / Montreal") },
    { zone: "America/Winnipeg", city: c("Winnipeg") },
    { zone: "America/Regina", city: c("Regina") },
    { zone: "America/Edmonton", city: c("Edmonton / Calgary") },
    { zone: "America/Vancouver", city: c("Vancouver") },
  ],
  GB: [{ zone: "Europe/London", city: c("Londres", "London") }],
  ET: [{ zone: "Africa/Addis_Ababa", city: c("Addis-Abeba", "Addis Ababa") }],
  SO: [{ zone: "Africa/Mogadishu", city: c("Mogadiscio", "Mogadishu") }],
  DE: [{ zone: "Europe/Berlin", city: c("Berlin") }],
  AT: [{ zone: "Europe/Vienna", city: c("Vienne", "Vienna") }],
  BE: [{ zone: "Europe/Brussels", city: c("Bruxelles", "Brussels") }],
  BG: [{ zone: "Europe/Sofia", city: c("Sofia") }],
  CY: [{ zone: "Asia/Nicosia", city: c("Nicosie", "Nicosia") }],
  HR: [{ zone: "Europe/Zagreb", city: c("Zagreb") }],
  ES: [
    { zone: "Europe/Madrid", city: c("Madrid") },
    { zone: "Atlantic/Canary", city: c("Îles Canaries", "Canary Islands") },
  ],
  EE: [{ zone: "Europe/Tallinn", city: c("Tallinn") }],
  FI: [{ zone: "Europe/Helsinki", city: c("Helsinki") }],
  FR: [{ zone: "Europe/Paris", city: c("Paris") }],
  GR: [{ zone: "Europe/Athens", city: c("Athènes", "Athens") }],
  IE: [{ zone: "Europe/Dublin", city: c("Dublin") }],
  IT: [{ zone: "Europe/Rome", city: c("Rome") }],
  LV: [{ zone: "Europe/Riga", city: c("Riga") }],
  LT: [{ zone: "Europe/Vilnius", city: c("Vilnius") }],
  LU: [{ zone: "Europe/Luxembourg", city: c("Luxembourg") }],
  MT: [{ zone: "Europe/Malta", city: c("La Valette", "Valletta") }],
  NL: [{ zone: "Europe/Amsterdam", city: c("Amsterdam") }],
  PT: [
    { zone: "Europe/Lisbon", city: c("Lisbonne", "Lisbon") },
    { zone: "Atlantic/Madeira", city: c("Madère", "Madeira") },
    { zone: "Atlantic/Azores", city: c("Açores", "Azores") },
  ],
  SK: [{ zone: "Europe/Bratislava", city: c("Bratislava") }],
  SI: [{ zone: "Europe/Ljubljana", city: c("Ljubljana") }],
  BJ: [{ zone: "Africa/Porto-Novo", city: c("Porto-Novo") }],
  BF: [{ zone: "Africa/Ouagadougou", city: c("Ouagadougou") }],
  CI: [{ zone: "Africa/Abidjan", city: c("Abidjan") }],
  GW: [{ zone: "Africa/Bissau", city: c("Bissau") }],
  ML: [{ zone: "Africa/Bamako", city: c("Bamako") }],
  NE: [{ zone: "Africa/Niamey", city: c("Niamey") }],
  SN: [{ zone: "Africa/Dakar", city: c("Dakar") }],
  TG: [{ zone: "Africa/Lome", city: c("Lomé", "Lome") }],
  CM: [{ zone: "Africa/Douala", city: c("Douala / Yaoundé", "Douala / Yaounde") }],
  CF: [{ zone: "Africa/Bangui", city: c("Bangui") }],
  CG: [{ zone: "Africa/Brazzaville", city: c("Brazzaville") }],
  GA: [{ zone: "Africa/Libreville", city: c("Libreville") }],
  GQ: [{ zone: "Africa/Malabo", city: c("Malabo") }],
  TD: [{ zone: "Africa/Ndjamena", city: c("N'Djamena") }],
};

export interface TimezoneOption {
  zone: string;
  countryIso: PhoneCountryCode;
  country: { fr: string; en: string };
  city: City;
}

/** Toutes les options, dans l'ordre de la liste des pays (Djibouti en premier). */
export const TIMEZONE_OPTIONS: TimezoneOption[] = PHONE_COUNTRIES.flatMap((country) =>
  COUNTRY_ZONES[country.iso].map((z) => ({
    zone: z.zone,
    countryIso: country.iso,
    country: country.name,
    city: z.city,
  }))
);

export function isAllowedTimezone(zone: string | null | undefined): boolean {
  return TIMEZONE_OPTIONS.some((o) => o.zone === zone);
}

/** Décalage actuel par rapport à GMT (heure d'été comprise), ex. « GMT+3 », « GMT-4 ». */
export function gmtOffsetLabel(zone: string, date: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(date)
      .find((p) => p.type === "timeZoneName")?.value;
    return part === "GMT" ? "GMT+0" : part ?? "GMT";
  } catch {
    return "GMT";
  }
}

/** Libellé affiché dans la liste : « Djibouti — Djibouti (GMT+3) ». */
export function timezoneLabel(option: TimezoneOption, language: "fr" | "en" = "fr", date?: Date): string {
  return `${option.country[language]} — ${option.city[language]} (${gmtOffsetLabel(option.zone, date)})`;
}
