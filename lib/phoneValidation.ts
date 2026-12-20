// ==============================================================================
// VALIDATION DU TÉLÉPHONE PRINCIPAL (administration uniquement)
// Bibliothèque libphonenumber-js (métadonnées complètes « max » : plages réelles de numéros).
// ==============================================================================

import { getExampleNumber, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import examples from "libphonenumber-js/examples.mobile.json";
import { getPhoneCountry, guessCountryFromPhone, PHONE_COUNTRIES } from "@/lib/phoneCountries";

export type PhoneValidation =
  | { ok: true; e164: string }
  | { ok: false; error: string };

/** Exemple de numéro national pour un pays (affiché en placeholder). Ex. DJ → « 77 83 10 01 ». */
export function examplePhone(iso: string): string {
  const example = getExampleNumber(iso as CountryCode, examples);
  return example ? example.formatNational() : "";
}

/** « 25377123456 » → « +253 77 12 34 56 » (numéro renvoyé tel quel s'il n'est pas reconnu). */
export function formatInternationalPhone(phone: string): string {
  const e164 = `+${phone.replace(/\D/g, "")}`;
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}

/**
 * Téléphone d'un client (commande) → « +25377123456 ». Depuis la V5.18 il est enregistré avec son
 * indicatif ; avant, c'était toujours un numéro de Djibouti sans indicatif (« 77123456 »).
 */
export function customerPhoneE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return phone.trim().startsWith("+") || digits.length > 8 ? `+${digits}` : `+253${digits}`;
}

/** Numéro enregistré → pays et numéro national, pour le modifier dans un formulaire. */
export function splitPhone(phone: string): { country: string; national: string } {
  const digits = phone.replace(/\D/g, "");
  const parsed = parsePhoneNumberFromString(`+${digits}`);
  const country = PHONE_COUNTRIES.find((c) => c.iso === parsed?.country) ?? guessCountryFromPhone(digits);
  return { country: country.iso, national: parsed?.formatNational() ?? digits.replace(new RegExp(`^${country.dial}`), "") };
}

/** Numéro national saisi (+ pays choisi) → « +25377377502 », ou message d'erreur clair. */
export function validatePhone(countryIso: string, input: string): PhoneValidation {
  const country = getPhoneCountry(countryIso);
  const raw = input.trim();
  if (!raw) return { ok: true, e164: "" };

  if (/[^\d\s().+-]/.test(raw)) {
    return { ok: false, error: "Le numéro ne doit contenir que des chiffres." };
  }

  const digits = raw.replace(/\D/g, "");
  const isInternational = raw.startsWith("+") || digits.startsWith("00");

  let candidate: string;
  if (isInternational) {
    // Numéro saisi avec indicatif (« +253… » ou « 00253… ») : l'indicatif doit être celui du pays choisi
    const intl = `+${digits.replace(/^00/, "")}`;
    if (!intl.startsWith(`+${country.dial}`)) {
      const other = [...PHONE_COUNTRIES]
        .sort((a, b) => b.dial.length - a.dial.length)
        .find((c) => intl.startsWith(`+${c.dial}`));
      return {
        ok: false,
        error: other
          ? `Ce numéro commence par l'indicatif +${other.dial} (${other.name.fr}), mais le pays choisi est ${country.name.fr} (+${country.dial}).`
          : `Ce numéro ne commence pas par l'indicatif de ${country.name.fr} (+${country.dial}).`,
      };
    }
    candidate = intl;
  } else {
    candidate = digits;
  }

  let phone = parsePhoneNumberFromString(candidate, country.iso as CountryCode);

  // Indicatif recopié sans « + » (ex. « 25377377502 » pour Djibouti) : on retire le doublon
  if ((!phone || !phone.isValid()) && !isInternational && digits.startsWith(country.dial)) {
    const withoutDial = parsePhoneNumberFromString(`+${digits}`);
    if (withoutDial?.isValid()) phone = withoutDial;
  }

  const example = examplePhone(country.iso);
  if (!phone || !phone.isValid()) {
    return {
      ok: false,
      error: `Numéro invalide pour ${country.name.fr} (+${country.dial}).${example ? ` Exemple : ${example}` : ""}`,
    };
  }

  if (phone.country && phone.country !== country.iso) {
    const owner = PHONE_COUNTRIES.find((c) => c.iso === phone.country);
    return {
      ok: false,
      error: `Ce numéro appartient à ${owner ? owner.name.fr : phone.country}, pas à ${country.name.fr}. Choisissez le bon pays.`,
    };
  }

  return { ok: true, e164: phone.number };
}
