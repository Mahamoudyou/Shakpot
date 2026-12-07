// ==============================================================================
// PAYS PROPOSÉS POUR LE TÉLÉPHONE PRINCIPAL (Paramètres → Général)
// Pays réels des zones demandées (pas un indicatif « par devise »).
// Liste à garder alignée avec v_dial_codes dans admin_update_restaurant_settings (supabase.sql).
// ==============================================================================

export interface PhoneCountry {
  /** Code ISO 3166-1 alpha-2. */
  iso: string;
  name: { fr: string; en: string };
  /** Indicatif international, sans « + ». */
  dial: string;
}

export const PHONE_COUNTRIES = [
  // Pays principaux
  { iso: "DJ", name: { fr: "Djibouti", en: "Djibouti" }, dial: "253" },
  { iso: "US", name: { fr: "États-Unis", en: "United States" }, dial: "1" },
  { iso: "CA", name: { fr: "Canada", en: "Canada" }, dial: "1" },
  { iso: "GB", name: { fr: "Royaume-Uni", en: "United Kingdom" }, dial: "44" },
  { iso: "ET", name: { fr: "Éthiopie", en: "Ethiopia" }, dial: "251" },
  { iso: "SO", name: { fr: "Somalie", en: "Somalia" }, dial: "252" },
  // Zone euro (EUR)
  { iso: "DE", name: { fr: "Allemagne", en: "Germany" }, dial: "49" },
  { iso: "AT", name: { fr: "Autriche", en: "Austria" }, dial: "43" },
  { iso: "BE", name: { fr: "Belgique", en: "Belgium" }, dial: "32" },
  { iso: "BG", name: { fr: "Bulgarie", en: "Bulgaria" }, dial: "359" },
  { iso: "CY", name: { fr: "Chypre", en: "Cyprus" }, dial: "357" },
  { iso: "HR", name: { fr: "Croatie", en: "Croatia" }, dial: "385" },
  { iso: "ES", name: { fr: "Espagne", en: "Spain" }, dial: "34" },
  { iso: "EE", name: { fr: "Estonie", en: "Estonia" }, dial: "372" },
  { iso: "FI", name: { fr: "Finlande", en: "Finland" }, dial: "358" },
  { iso: "FR", name: { fr: "France", en: "France" }, dial: "33" },
  { iso: "GR", name: { fr: "Grèce", en: "Greece" }, dial: "30" },
  { iso: "IE", name: { fr: "Irlande", en: "Ireland" }, dial: "353" },
  { iso: "IT", name: { fr: "Italie", en: "Italy" }, dial: "39" },
  { iso: "LV", name: { fr: "Lettonie", en: "Latvia" }, dial: "371" },
  { iso: "LT", name: { fr: "Lituanie", en: "Lithuania" }, dial: "370" },
  { iso: "LU", name: { fr: "Luxembourg", en: "Luxembourg" }, dial: "352" },
  { iso: "MT", name: { fr: "Malte", en: "Malta" }, dial: "356" },
  { iso: "NL", name: { fr: "Pays-Bas", en: "Netherlands" }, dial: "31" },
  { iso: "PT", name: { fr: "Portugal", en: "Portugal" }, dial: "351" },
  { iso: "SK", name: { fr: "Slovaquie", en: "Slovakia" }, dial: "421" },
  { iso: "SI", name: { fr: "Slovénie", en: "Slovenia" }, dial: "386" },
  // Zone franc CFA BCEAO (XOF)
  { iso: "BJ", name: { fr: "Bénin", en: "Benin" }, dial: "229" },
  { iso: "BF", name: { fr: "Burkina Faso", en: "Burkina Faso" }, dial: "226" },
  { iso: "CI", name: { fr: "Côte d'Ivoire", en: "Côte d'Ivoire" }, dial: "225" },
  { iso: "GW", name: { fr: "Guinée-Bissau", en: "Guinea-Bissau" }, dial: "245" },
  { iso: "ML", name: { fr: "Mali", en: "Mali" }, dial: "223" },
  { iso: "NE", name: { fr: "Niger", en: "Niger" }, dial: "227" },
  { iso: "SN", name: { fr: "Sénégal", en: "Senegal" }, dial: "221" },
  { iso: "TG", name: { fr: "Togo", en: "Togo" }, dial: "228" },
  // Zone franc CFA BEAC (XAF)
  { iso: "CM", name: { fr: "Cameroun", en: "Cameroon" }, dial: "237" },
  { iso: "CF", name: { fr: "Centrafrique", en: "Central African Republic" }, dial: "236" },
  { iso: "CG", name: { fr: "Congo", en: "Republic of the Congo" }, dial: "242" },
  { iso: "GA", name: { fr: "Gabon", en: "Gabon" }, dial: "241" },
  { iso: "GQ", name: { fr: "Guinée équatoriale", en: "Equatorial Guinea" }, dial: "240" },
  { iso: "TD", name: { fr: "Tchad", en: "Chad" }, dial: "235" },
] as const satisfies readonly PhoneCountry[];

export type PhoneCountryCode = (typeof PHONE_COUNTRIES)[number]["iso"];

export const DEFAULT_PHONE_COUNTRY: PhoneCountryCode = "DJ";

export function getPhoneCountry(iso: string | null | undefined): PhoneCountry {
  return PHONE_COUNTRIES.find((c) => c.iso === iso) ?? PHONE_COUNTRIES[0];
}

/** Pays le plus probable d'après l'indicatif d'un numéro « +253… » (anciennes données sans pays). */
export function guessCountryFromPhone(phone: string): PhoneCountry {
  const digits = phone.replace(/\D/g, "");
  const match = [...PHONE_COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial));
  return match ?? PHONE_COUNTRIES[0];
}
