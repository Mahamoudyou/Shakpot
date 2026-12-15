// ==============================================================================
// BLOC « LIVRAISON » DE LA PAGE D'ACCUEIL (Paramètres → Apparence → Modern → Livraison)
// Stocké dans restaurants.home_delivery (JSONB). NULL = jamais configuré : le bloc
// garde alors ses textes d'origine et le téléphone principal (Paramètres → Général).
// Dès que le restaurant enregistre ses informations, seules celles-ci sont affichées.
// ==============================================================================

import type { Json } from "@/types/database.types";
import type { Dictionary } from "@/lib/i18n";
import { FieldTranslations, fieldTranslation, parseFieldTranslations, translationsToPayload } from "@/lib/translations";

export const HOME_DELIVERY_LIMITS = {
  badge: 60,
  title: 80,
  text: 400,
  timeNote: 40,
  areaNote: 40,
  footnote: 120,
  label: 40,
  message: 300,
  url: 500,
  calls: 6,
  whatsapps: 6,
  links: 4,
} as const;

export const DEFAULT_DELIVERY_IMAGE = "/images/delivery-scooter.jpg";

/** Image acceptée : adresse https ou chemin du site, formats image courants. */
export const DELIVERY_IMAGE_FORMATS = /^(https:\/\/|\/)[^\s"<>]+\.(png|jpe?g|webp|gif|avif)(\?[^\s"<>]*)?$/i;

/** Lien d'un bouton : https://…, /page, #section ou mailto:… */
export const DELIVERY_LINK_FORMAT = /^(https:\/\/[^\s"<>]+|\/[^\s"<>]*|#[A-Za-z0-9_-]+|mailto:[^\s"<>]+)$/;

export interface DeliveryCall {
  id: string;
  /** Petit texte au-dessus du numéro (ex. « Appeler le livreur »). */
  label: string;
  /** Format international compact « +25377… ». */
  number: string;
  /** Traductions de « label » (V5.15). */
  translations?: FieldTranslations;
}

export interface DeliveryWhatsapp {
  id: string;
  /** Petit texte (ex. « Commander via »). */
  label: string;
  /** Texte principal du bouton (ex. « WhatsApp », « WhatsApp Balbala »). */
  name: string;
  number: string;
  /** Message pré-rempli dans la discussion (facultatif). */
  message: string;
  /** Traductions de « label », « name » et « message » (V5.15). */
  translations?: FieldTranslations;
}

export interface DeliveryLink {
  id: string;
  label: string;
  url: string;
  /** Traductions de « label » (V5.15). */
  translations?: FieldTranslations;
}

export interface HomeDelivery {
  badge: string;
  title: string;
  text: string;
  /** Puce « délai » (vide = non affichée). */
  timeNote: string;
  /** Puce « zone » (vide = non affichée). */
  areaNote: string;
  /** Mention sous les boutons (vide = non affichée). */
  footnote: string;
  /** null = image d'origine (scooter). */
  imageUrl: string | null;
  calls: DeliveryCall[];
  whatsapps: DeliveryWhatsapp[];
  links: DeliveryLink[];
  /** Traductions de badge, title, text, time_note, area_note et footnote (V5.15). */
  translations: FieldTranslations;
}

/** Textes d'origine (traduction en cours) utilisés tant que rien n'est configuré. */
export interface HomeDeliveryDefaults {
  badge: string;
  title: string;
  text: string;
  timeNote: string;
  areaNote: string;
  footnote: string;
  callLabel: string;
  whatsappLabel: string;
  whatsappMessage: string;
}

/** Textes d'origine du bloc dans une langue donnée. */
export const homeDeliveryDefaults = (t: Dictionary, name: string): HomeDeliveryDefaults => ({
  badge: t.delivery.badge,
  title: t.delivery.title,
  text: t.delivery.text,
  timeNote: t.delivery.inMinutes,
  areaNote: t.delivery.allCity,
  footnote: t.delivery.hours,
  callLabel: t.delivery.callDriver,
  whatsappLabel: t.delivery.orderVia,
  whatsappMessage: t.delivery.whatsappGreeting(name),
});

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const objects = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x)) : [];

/** Lecture de la colonne (null si jamais configurée ou illisible). */
export function parseHomeDelivery(raw: Json | null | undefined): HomeDelivery | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const image = str(r.image_url).trim();
  return {
    badge: str(r.badge),
    title: str(r.title),
    text: str(r.text),
    timeNote: str(r.time_note),
    areaNote: str(r.area_note),
    footnote: str(r.footnote),
    imageUrl: image && DELIVERY_IMAGE_FORMATS.test(image) ? image : null,
    calls: objects(r.calls)
      .map((c, i) => ({ id: `call-${i}`, label: str(c.label), number: str(c.number), translations: parseFieldTranslations(c.translations) }))
      .filter((c) => c.number),
    whatsapps: objects(r.whatsapps)
      .map((w, i) => ({
        id: `wa-${i}`,
        label: str(w.label),
        name: str(w.name),
        number: str(w.number),
        message: str(w.message),
        translations: parseFieldTranslations(w.translations),
      }))
      .filter((w) => w.number),
    links: objects(r.links)
      .map((l, i) => ({ id: `link-${i}`, label: str(l.label), url: str(l.url), translations: parseFieldTranslations(l.translations) }))
      .filter((l) => l.label && DELIVERY_LINK_FORMAT.test(l.url)),
    translations: parseFieldTranslations(r.translations),
  };
}

/**
 * Contenu réellement affiché. Non configuré → textes d'origine + téléphone principal.
 * Configuré → uniquement les informations du restaurant (aucun numéro ni texte imposé).
 */
export function resolveHomeDelivery(
  config: HomeDelivery | null,
  defaults: HomeDeliveryDefaults,
  mainPhone: string
): HomeDelivery {
  if (config) return config;
  const phone = mainPhone.replace(/[^\d+]/g, "");
  const hasPhone = /^\+\d{6,15}$/.test(phone);
  return {
    badge: defaults.badge,
    title: defaults.title,
    text: defaults.text,
    timeNote: defaults.timeNote,
    areaNote: defaults.areaNote,
    footnote: defaults.footnote,
    imageUrl: null,
    calls: hasPhone ? [{ id: "call-0", label: defaults.callLabel, number: phone }] : [],
    whatsapps: hasPhone
      ? [{ id: "wa-0", label: defaults.whatsappLabel, name: "WhatsApp", number: phone, message: defaults.whatsappMessage }]
      : [],
    links: [],
    translations: {},
  };
}

/**
 * Bloc configuré, affiché dans la langue du visiteur (V5.15). Pour chaque texte :
 * vide → reste masqué ; traduction saisie → elle ; texte resté identique au texte d'origine du site →
 * version traduite du site ; sinon texte du restaurant.
 * origin = textes d'origine dans la langue par défaut ; visitor = les mêmes dans la langue du visiteur.
 */
export function localizeHomeDelivery(
  block: HomeDelivery,
  language: string,
  origin: HomeDeliveryDefaults,
  visitor: HomeDeliveryDefaults
): HomeDelivery {
  const pick = (value: string, tr: FieldTranslations | undefined, field: string, key?: keyof HomeDeliveryDefaults) => {
    if (!value) return "";
    return fieldTranslation(tr, language, field) || (key && value === origin[key] ? visitor[key] : value);
  };
  const tr = block.translations;
  return {
    ...block,
    badge: pick(block.badge, tr, "badge", "badge"),
    title: pick(block.title, tr, "title", "title"),
    text: pick(block.text, tr, "text", "text"),
    timeNote: pick(block.timeNote, tr, "time_note", "timeNote"),
    areaNote: pick(block.areaNote, tr, "area_note", "areaNote"),
    footnote: pick(block.footnote, tr, "footnote", "footnote"),
    calls: block.calls.map((c) => ({ ...c, label: pick(c.label, c.translations, "label", "callLabel") })),
    whatsapps: block.whatsapps.map((w) => ({
      ...w,
      label: pick(w.label, w.translations, "label", "whatsappLabel"),
      name: pick(w.name, w.translations, "name"),
      message: pick(w.message, w.translations, "message", "whatsappMessage"),
    })),
    links: block.links.map((l) => ({ ...l, label: pick(l.label, l.translations, "label") })),
  };
}

/** Objet attendu par la RPC admin_update_home_delivery. */
export function homeDeliveryToPayload(h: HomeDelivery): Json {
  return {
    badge: h.badge,
    title: h.title,
    text: h.text,
    time_note: h.timeNote,
    area_note: h.areaNote,
    footnote: h.footnote,
    image_url: h.imageUrl,
    calls: h.calls.map((c) => ({ label: c.label, number: c.number, translations: translationsToPayload(c.translations ?? {}) })),
    whatsapps: h.whatsapps.map((w) => ({
      label: w.label,
      name: w.name,
      number: w.number,
      message: w.message,
      translations: translationsToPayload(w.translations ?? {}),
    })),
    links: h.links.map((l) => ({ label: l.label, url: l.url, translations: translationsToPayload(l.translations ?? {}) })),
    translations: translationsToPayload(h.translations),
  };
}

/** Lien WhatsApp vers un numéro « +253… » avec message pré-rempli facultatif. */
export function whatsappHref(number: string, message: string): string {
  const digits = number.replace(/\D/g, "");
  const text = message.trim();
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

/** Le lien sort-il du site (ouverture dans un nouvel onglet) ? */
export function isExternalLink(url: string): boolean {
  return url.startsWith("https://");
}
