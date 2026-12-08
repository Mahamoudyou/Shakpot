// ==============================================================================
// PARAMÈTRES SEO (Administration → Paramètres → SEO)
// Règles partagées par le formulaire (navigateur), les métadonnées et les icônes (serveur).
// Le serveur Supabase (admin_update_restaurant_seo) revalide tout avec les mêmes règles.
// ==============================================================================

export const TWITTER_CARDS = [
  { value: "summary_large_image", label: "Grande image (summary_large_image)" },
  { value: "summary", label: "Résumé avec petite image (summary)" },
] as const;

export type TwitterCard = (typeof TWITTER_CARDS)[number]["value"];
export const DEFAULT_TWITTER_CARD: TwitterCard = "summary_large_image";

export const SEO_LIMITS = {
  title: 70,
  description: 300,
  keyword: 60,
  keywords: 30,
} as const;

/** Formats acceptés pour le favicon (aussi utilisés pour générer l'icône de l'application installée). */
export const FAVICON_FORMATS = /\.(png|jpe?g|svg)(\?\S*)?$/i;
/** Formats acceptés par Facebook, WhatsApp, LinkedIn et Twitter/X pour l'image de partage. */
export const OG_IMAGE_FORMATS = /\.(png|jpe?g|webp|gif)(\?\S*)?$/i;

export function isTwitterCard(value: unknown): value is TwitterCard {
  return TWITTER_CARDS.some((c) => c.value === value);
}

/** Espaces multiples / retours à la ligne → un seul espace. */
export function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Nettoie une liste de mots-clés (espaces, doublons sans tenir compte des majuscules). */
export function normalizeKeywords(list: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const k = collapseSpaces(raw);
    if (!k || seen.has(k.toLowerCase())) continue;
    seen.add(k.toLowerCase());
    out.push(k);
  }
  return out;
}

/** Erreur d'un mot-clé saisi (null s'il est valide). */
export function keywordError(keyword: string): string | null {
  const k = collapseSpaces(keyword);
  if (!k) return "Le mot-clé est vide.";
  if (k.length > SEO_LIMITS.keyword) return `Mot-clé trop long (${SEO_LIMITS.keyword} caractères maximum).`;
  if (/[,<>"]/.test(k)) return "Un mot-clé ne peut pas contenir de virgule ni les caractères < > \".";
  return null;
}

/** « @nom », « nom », « https://x.com/nom » → « nom » (vide si rien n'est saisi). */
export function normalizeTwitterHandle(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/(www\.)?(twitter|x)\.com\//i, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@+/, "");
}

export function isValidTwitterHandle(handle: string): boolean {
  return /^[A-Za-z0-9_]{1,15}$/.test(handle);
}

/** Accepte le code seul ou la balise <meta name="google-site-verification" content="CODE" /> entière. */
export function extractGoogleVerification(value: string): string {
  const match = value.match(/content\s*=\s*["']([^"']*)["']/i);
  return (match ? match[1] : value).trim();
}

export function isValidGoogleVerification(code: string): boolean {
  return /^[A-Za-z0-9_-]{10,120}$/.test(code);
}

/** Petite empreinte stable (sert de numéro de version des icônes pour forcer leur mise à jour). */
export function shortHash(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** Tailles d'icônes générées pour l'application installée (Android, iOS, navigateurs). */
export const APP_ICON_VARIANTS = {
  "48": { size: 48, maskable: false },
  "180": { size: 180, maskable: false },
  "192": { size: 192, maskable: false },
  "512": { size: 512, maskable: false },
  maskable: { size: 512, maskable: true },
} as const;

export type AppIconVariant = keyof typeof APP_ICON_VARIANTS;

/** Adresse d'une icône générée : la version change dès que le logo, le nom ou la couleur changent. */
export function appIconPath(variant: AppIconVariant, version: string): string {
  return `/app-icon/${variant}-${version}.png`;
}
