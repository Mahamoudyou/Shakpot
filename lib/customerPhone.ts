// ==============================================================================
// TÉLÉPHONE DU CLIENT (panier) — V5.18
// Numéros mobiles de tous les pays (métadonnées « mobile »). Chargé seulement à l'ouverture du
// panier (voir CartDrawer) : le poids de la bibliothèque ne ralentit pas la page d'accueil.
// ==============================================================================

import { getExampleNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/mobile";
import examples from "libphonenumber-js/examples.mobile.json";
import { getPhoneCountry } from "@/lib/phoneCountries";

/** Exemple de mobile au format national du pays. Ex. DJ → « 77 83 10 01 ». */
export function exampleMobile(iso: string): string {
  return getExampleNumber(iso as CountryCode, examples)?.formatNational() ?? "";
}

/**
 * Numéro saisi par le client + pays choisi → « +25377123456 », ou null s'il n'est pas valide.
 * Un numéro saisi avec son propre indicatif (« +251… » ou « 00251… ») est accepté tel quel.
 */
export function parseCustomerMobile(iso: string, input: string): string | null {
  const raw = input.trim();
  if (!raw || /[^\d\s().+-]/.test(raw)) return null;
  const country = getPhoneCountry(iso);
  const digits = raw.replace(/\D/g, "");

  if (raw.startsWith("+") || digits.startsWith("00")) {
    const phone = parsePhoneNumberFromString(`+${digits.replace(/^00/, "")}`);
    return phone?.isValid() ? phone.number : null;
  }

  const phone = parsePhoneNumberFromString(digits, country.iso as CountryCode);
  if (phone?.isValid()) return phone.number;
  // Indicatif recopié sans « + » (ex. « 25377123456 »)
  if (digits.startsWith(country.dial)) {
    const full = parsePhoneNumberFromString(`+${digits}`);
    if (full?.isValid()) return full.number;
  }
  return null;
}
