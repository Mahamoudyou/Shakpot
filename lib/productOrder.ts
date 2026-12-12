/**
 * Ordre d'affichage manuel des produits (V5.10).
 *
 * Règles (identiques sur la page d'accueil et dans l'administration) :
 *  - les produits numérotés passent en premier, du plus petit numéro au plus grand ;
 *  - à numéro identique, le produit créé le plus tôt passe en premier ;
 *  - les produits sans numéro passent ensuite, dans leur ordre de création.
 */
export const DISPLAY_ORDER_MIN = 1;
export const DISPLAY_ORDER_MAX = 9999;

type Ordered = { display_order?: number | null };

/** Numéro valide (entier de 1 à 9999), sinon null (= « sans numéro »). */
export function normalizeDisplayOrder(value: unknown): number | null {
  const n = typeof value === "string" ? (value.trim() === "" ? NaN : Number(value)) : value;
  if (typeof n !== "number" || !Number.isInteger(n)) return null;
  return n >= DISPLAY_ORDER_MIN && n <= DISPLAY_ORDER_MAX ? n : null;
}

/**
 * Trie sans modifier le tableau d'origine. Le tri est stable : l'ordre reçu
 * (ordre de création) départage les numéros identiques et les produits sans numéro.
 */
export function sortByDisplayOrder<T extends Ordered>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const x = normalizeDisplayOrder(a.display_order);
    const y = normalizeDisplayOrder(b.display_order);
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return x - y;
  });
}

// ------------------------------------------------------------------------------
// Ordre des groupes de variantes PAR PRODUIT (V5.11) : { idGroupe: rang } stocké dans
// products.variation_order. Les groupes numérotés passent en premier (1, 2, 3…) ; à rang égal
// et pour les groupes sans rang, l'ordre par défaut (création) est conservé.
// ------------------------------------------------------------------------------
export const VARIATION_ORDER_MIN = 1;
export const VARIATION_ORDER_MAX = 999;

/** Rang valide (entier de 1 à 999), sinon null. */
export function normalizeVariationRank(value: unknown): number | null {
  const n = typeof value === "string" ? (value.trim() === "" ? NaN : Number(value)) : value;
  if (typeof n !== "number" || !Number.isInteger(n)) return null;
  return n >= VARIATION_ORDER_MIN && n <= VARIATION_ORDER_MAX ? n : null;
}

/** Objet { idGroupe: rang } nettoyé (rangs invalides retirés) ; null si vide ou illisible. */
export function normalizeVariationOrder(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const rank = normalizeVariationRank(raw);
    if (key && rank !== null) out[key] = rank;
  }
  return Object.keys(out).length > 0 ? out : null;
}

type VariationLike = { id: string; categoryIds?: string[] | null };

/** Groupes de variantes applicables au produit (selon sa catégorie), triés selon SON ordre. */
export function variationsForProduct<V extends VariationLike>(
  variations: readonly V[],
  product: { category_id: string; variation_order?: Record<string, number> | null }
): V[] {
  const applicable = variations.filter(
    (v) => !v.categoryIds || v.categoryIds.length === 0 || v.categoryIds.includes(product.category_id)
  );
  const order = product.variation_order ?? {};
  return [...applicable].sort((a, b) => {
    const x = normalizeVariationRank(order[a.id]);
    const y = normalizeVariationRank(order[b.id]);
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return x - y;
  });
}

/** Plus petit numéro libre (pour proposer une valeur lors de l'ajout d'un produit). */
export function nextDisplayOrder(items: readonly Ordered[]): number {
  const max = items.reduce((m, p) => Math.max(m, normalizeDisplayOrder(p.display_order) ?? 0), 0);
  return Math.min(max + 1, DISPLAY_ORDER_MAX);
}
