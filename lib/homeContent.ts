// ==============================================================================
// CONTENU DU PREMIER THÈME « MODERN » (Paramètres → Apparence → Personnaliser, V5.15)
// Stocké dans restaurants.home_content (JSONB). NULL = jamais personnalisé : le site garde
// exactement son contenu d'origine (lib/i18n). Champ absent = texte d'origine ; texte vide =
// élément masqué. Les clés et les longueurs sont contrôlées aussi par admin_update_home_content.
// ==============================================================================

import type { Json } from "@/types/database.types";
import type { Dictionary } from "@/lib/i18n";
import { DELIVERY_IMAGE_FORMATS, DELIVERY_LINK_FORMAT } from "@/lib/homeDelivery";
import { FieldTranslations, fieldTranslation, parseFieldTranslations, translationsToPayload } from "@/lib/translations";

export const DEFAULT_HERO_IMAGE = "/images/hero-burger.jpg";
export const HERO_BUTTONS_MAX = 3;
export const HERO_BUTTON_LABEL_MAX = 40;
export const HOME_LINK_MAX = 500;

/** Ce dont dépendent les textes d'origine : langue affichée, format des prix, nom du restaurant. */
export interface HomeTextContext {
  t: Dictionary;
  price: (amount: number) => string;
}

export type HomeFieldTab = "hero" | "page";

interface FieldDef {
  tab: HomeFieldTab;
  group: string;
  label: string;
  max: number;
  multiline?: boolean;
  /** Texte d'un bouton indispensable : vide = texte d'origine (jamais masqué). */
  required?: boolean;
  original: (c: HomeTextContext) => string;
}

const field = (
  tab: HomeFieldTab,
  group: string,
  label: string,
  max: number,
  original: FieldDef["original"],
  extra: Pick<FieldDef, "multiline" | "required"> = {}
): FieldDef => ({ tab, group, label, max, original, ...extra });

const TITLE = "Titre et textes";
const INFOS = "Avantages sous les boutons";
const BADGES = "Étiquettes autour de l'image";
const NAV = "En-tête (barre de navigation)";
const MENU = "Section Menu";
const FOOTER = "Pied de page";

export const HOME_FIELDS = {
  hero_tagline: field("hero", TITLE, "Petit texte au-dessus du titre", 80, ({ t }) => t.hero.tagline),
  hero_title: field("hero", TITLE, "Titre principal (1re partie)", 80, ({ t }) => t.hero.titleStart),
  hero_title_highlight: field("hero", TITLE, "Titre principal (2e partie, en couleur)", 80, ({ t }) => t.hero.titleHighlight),
  hero_description: field("hero", TITLE, "Description sous le titre", 300, () => "", { multiline: true }),

  hero_info1_label: field("hero", INFOS, "Avantage 1 : texte", 40, ({ t }) => t.hero.deliveryIn),
  hero_info1_value: field("hero", INFOS, "Avantage 1 : texte en gras", 40, () => "~30 min"),
  hero_info2_label: field("hero", INFOS, "Avantage 2 : texte", 40, ({ t }) => t.hero.halalMeat),
  hero_info2_value: field("hero", INFOS, "Avantage 2 : texte en gras", 40, () => "100% Halal"),
  hero_info3_label: field("hero", INFOS, "Avantage 3 : texte", 40, ({ t }) => t.hero.payment),
  hero_info3_value: field("hero", INFOS, "Avantage 3 : texte en gras", 40, () => "D-Money & Cash"),

  hero_badge1_label: field("hero", BADGES, "Étiquette du haut : petit texte", 30, ({ t }) => t.hero.express),
  hero_badge1_title: field("hero", BADGES, "Étiquette du haut : titre", 40, ({ t }) => t.hero.fastDelivery),
  hero_badge1_text: field("hero", BADGES, "Étiquette du haut : détail", 60, ({ t }) => t.hero.allDjibouti),
  hero_badge2_rating: field("hero", BADGES, "Étiquette du bas : note", 20, () => "4.9 / 5"),
  hero_badge2_reviews: field("hero", BADGES, "Étiquette du bas : nombre d'avis", 40, ({ t }) => t.hero.reviews),
  hero_badge2_title: field("hero", BADGES, "Étiquette du bas : titre", 60, () => "Double Smash Royal"),
  hero_badge2_text: field("hero", BADGES, "Étiquette du bas : détail", 60, ({ t, price }) => t.hero.fromPrice(price(1200))),
  hero_badge3_text: field("hero", BADGES, "Petite étiquette à gauche (masquée sur mobile)", 60, ({ t }) => t.hero.brioche),

  nav_home: field("page", NAV, "Lien vers l'accueil", 30, ({ t }) => t.header.home),
  nav_menu: field("page", NAV, "Lien vers le menu", 30, ({ t }) => t.header.menu),
  nav_delivery: field("page", NAV, "Lien vers la livraison", 30, ({ t }) => t.header.delivery),

  menu_title: field("page", MENU, "Titre", 80, ({ t }) => t.menu.title),
  menu_subtitle: field("page", MENU, "Description", 200, ({ t }) => t.menu.subtitle, { multiline: true }),
  menu_search: field("page", MENU, "Texte de la barre de recherche", 80, ({ t }) => t.menu.searchPlaceholder),
  menu_all: field("page", MENU, "Bouton « Tous »", 30, ({ t }) => t.menu.all, { required: true }),

  footer_tagline: field("page", FOOTER, "Petit texte sous le nom du restaurant", 80, ({ t }) => t.footer.tagline),
  footer_hours_title: field("page", FOOTER, "Titre des horaires", 40, ({ t }) => t.footer.openingHours),
  footer_cart_title: field("page", FOOTER, "Titre du panier", 40, ({ t }) => t.footer.yourCart),
  footer_cart_ready: field("page", FOOTER, "Texte du panier rempli", 120, ({ t }) => t.footer.cartReady),
  footer_cart_empty: field("page", FOOTER, "Texte du panier vide", 160, ({ t }) => t.footer.cartEmpty),
  footer_checkout: field("page", FOOTER, "Bouton de commande", 40, ({ t }) => t.footer.checkout, { required: true }),
  footer_no_products: field("page", FOOTER, "Message « aucun produit »", 120, ({ t }) => t.footer.noProducts),
  footer_discover: field("page", FOOTER, "Lien vers le menu", 60, ({ t }) => t.footer.discover, { required: true }),
  footer_terms: field("page", FOOTER, "Lien des conditions d'utilisation", 60, ({ t }) => t.footer.terms),
  footer_rights: field("page", FOOTER, "Mention des droits", 80, ({ t }) => t.footer.rights),
} satisfies Record<string, FieldDef>;

export type HomeFieldKey = keyof typeof HOME_FIELDS;
export const HOME_FIELD_KEYS = Object.keys(HOME_FIELDS) as HomeFieldKey[];

/** Définition d'un champ (accès uniforme aux options facultatives). */
export const homeField = (key: HomeFieldKey): FieldDef => HOME_FIELDS[key];

export interface HeroButton {
  id: string;
  label: string;
  url: string;
  translations: FieldTranslations;
}

export interface HomeContent {
  texts: Partial<Record<HomeFieldKey, string>>;
  translations: FieldTranslations;
  /** null = image d'origine. */
  heroImageUrl: string | null;
  /** null = bouton d'origine (« Commander maintenant » vers le menu) ; [] = aucun bouton. */
  heroButtons: HeroButton[] | null;
  /** Adresse des conditions d'utilisation (null = pas encore renseignée). */
  termsUrl: string | null;
}

export const EMPTY_HOME_CONTENT: HomeContent = {
  texts: {},
  translations: {},
  heroImageUrl: null,
  heroButtons: null,
  termsUrl: null,
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Lecture de la colonne (contenu d'origine si jamais personnalisé ou illisible). */
export function parseHomeContent(raw: Json | null | undefined): HomeContent {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return EMPTY_HOME_CONTENT;
  const r = raw as Record<string, unknown>;
  const rawTexts = r.texts && typeof r.texts === "object" && !Array.isArray(r.texts) ? (r.texts as Record<string, unknown>) : {};
  const texts: HomeContent["texts"] = {};
  for (const key of HOME_FIELD_KEYS) {
    const value = rawTexts[key];
    if (typeof value === "string") texts[key] = value;
  }
  const image = str(r.hero_image_url).trim();
  const terms = str(r.terms_url).trim();
  return {
    texts,
    translations: parseFieldTranslations(r.translations),
    heroImageUrl: DELIVERY_IMAGE_FORMATS.test(image) ? image : null,
    heroButtons: Array.isArray(r.hero_buttons)
      ? r.hero_buttons
          .filter((b): b is Record<string, unknown> => !!b && typeof b === "object" && !Array.isArray(b))
          .map((b, i) => ({
            id: `hero-btn-${i}`,
            label: str(b.label),
            url: str(b.url),
            translations: parseFieldTranslations(b.translations),
          }))
          .filter((b) => b.label && DELIVERY_LINK_FORMAT.test(b.url))
          .slice(0, HERO_BUTTONS_MAX)
      : null,
    termsUrl: DELIVERY_LINK_FORMAT.test(terms) ? terms : null,
  };
}

/** Objet attendu par la RPC admin_update_home_content. */
export function homeContentToPayload(c: HomeContent): Json {
  return {
    texts: { ...c.texts },
    translations: translationsToPayload(c.translations),
    hero_image_url: c.heroImageUrl,
    hero_buttons:
      c.heroButtons?.map((b) => ({ label: b.label, url: b.url, translations: translationsToPayload(b.translations) })) ?? null,
    terms_url: c.termsUrl,
  };
}

/**
 * Texte affiché dans la langue du visiteur :
 * vidé par le restaurant → masqué ; traduction → elle ; texte personnalisé → lui ; sinon texte d'origine
 * (déjà traduit par le site).
 */
export function homeText(content: HomeContent, key: HomeFieldKey, language: string, context: HomeTextContext): string {
  const def = homeField(key);
  const custom = content.texts[key]?.trim();
  if (custom === "" && !def.required) return "";
  return fieldTranslation(content.translations, language, key) || custom || def.original(context);
}

/**
 * Boutons du Hero dans la langue du visiteur (originT = textes dans la langue par défaut : un libellé
 * resté celui d'origine garde ses traductions automatiques).
 */
export function homeButtons(
  content: HomeContent,
  language: string,
  t: Dictionary,
  originT: Dictionary
): { id: string; label: string; url: string }[] {
  if (!content.heroButtons) return [{ id: "default", label: t.hero.orderNow, url: "#menu" }];
  return content.heroButtons.map((b) => ({
    id: b.id,
    label: fieldTranslation(b.translations, language, "label") || (b.label.toUpperCase() === originT.hero.orderNow.toUpperCase() ? t.hero.orderNow : b.label),
    url: b.url,
  }));
}
