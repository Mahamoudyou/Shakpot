"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Category, Product, VariationGroup } from "@/types";
import type { Database } from "@/types/database.types";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { generateUUID, isUUID } from "@/lib/uuid";
import { parseTranslations, translationsToPayload } from "@/lib/translations";
import { parseProductSchedule, productScheduleToPayload } from "@/lib/productSchedule";
import { normalizeDisplayOrder, normalizeVariationOrder, sortByDisplayOrder } from "@/lib/productOrder";

// ==================== DONNÉES OFFICIELLES PAR DÉFAUT (AVEC UUIDs VALIDES) ====================
// Utilisées en mode local (sans Supabase) et comme dernier recours si la base est injoignable
// sans cache local disponible. Identiques au seed de supabase.sql.
export const INITIAL_CATEGORIES: Category[] = [
  { id: "a0000000-0000-0000-0000-000000000001", name: "Burgers", slug: "burgers", display_order: 1 },
  { id: "a0000000-0000-0000-0000-000000000002", name: "Tacos", slug: "tacos", display_order: 2 },
  { id: "a0000000-0000-0000-0000-000000000003", name: "Sandwichs", slug: "sandwichs", display_order: 3 },
  { id: "a0000000-0000-0000-0000-000000000004", name: "Boissons", slug: "boissons", display_order: 4 },
];

export const INITIAL_VARIATIONS: VariationGroup[] = [
  {
    id: "c0000000-0000-0000-0000-000000000001",
    title: "TYPES DE BURGER",
    type: "single",
    isRequired: true,
    categoryIds: ["a0000000-0000-0000-0000-000000000001"],
    options: [
      { id: "d0000000-0000-0000-0000-000000000001", name: "Chicken", price: 0, basePrice: 500 },
      { id: "d0000000-0000-0000-0000-000000000002", name: "Beef burger", price: 100, basePrice: 600 },
      { id: "d0000000-0000-0000-0000-000000000003", name: "Zinger", price: 200, basePrice: 700 },
      { id: "d0000000-0000-0000-0000-000000000004", name: "Double chicken", price: 400, basePrice: 900 },
      { id: "d0000000-0000-0000-0000-000000000005", name: "Double beef", price: 400, basePrice: 900 },
      { id: "d0000000-0000-0000-0000-000000000006", name: "Double Zinger", price: 500, basePrice: 1000 },
    ],
  },
  {
    id: "c0000000-0000-0000-0000-000000000004",
    title: "FORMAT DU TACOS",
    type: "single",
    isRequired: true,
    categoryIds: ["a0000000-0000-0000-0000-000000000002"],
    options: [
      { id: "d0000000-0000-0000-0000-000000000031", name: "Format Simple (L)", price: 0, basePrice: 1500 },
      { id: "d0000000-0000-0000-0000-000000000032", name: "Format Maxi (XL)", price: 300, basePrice: 1800 },
      { id: "d0000000-0000-0000-0000-000000000033", name: "Format Giga (XXL)", price: 700, basePrice: 2200 },
    ],
  },
  {
    id: "c0000000-0000-0000-0000-000000000005",
    title: "TYPE DE PAIN",
    type: "single",
    isRequired: true,
    categoryIds: ["a0000000-0000-0000-0000-000000000003"],
    options: [
      { id: "d0000000-0000-0000-0000-000000000041", name: "Pain Baguette traditionnel", price: 0, basePrice: 1000 },
      { id: "d0000000-0000-0000-0000-000000000042", name: "Galette Tortilla", price: 0, basePrice: 1000 },
    ],
  },
  {
    id: "c0000000-0000-0000-0000-000000000002",
    title: "SAUCES",
    type: "multiple_with_quantity",
    isRequired: false,
    categoryIds: [
      "a0000000-0000-0000-0000-000000000001",
      "a0000000-0000-0000-0000-000000000002",
      "a0000000-0000-0000-0000-000000000003",
    ],
    options: [
      { id: "d0000000-0000-0000-0000-000000000011", name: "Sauce Algérienne", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000012", name: "Sauce Samouraï", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000013", name: "Sauce Barbecue", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000014", name: "Sauce Andalouse", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000015", name: "Sauce Fromagère", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000016", name: "Sauce Shakpot", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000017", name: "Mayonnaise", price: 0 },
      { id: "d0000000-0000-0000-0000-000000000018", name: "Ketchup", price: 0 },
    ],
  },
  {
    id: "c0000000-0000-0000-0000-000000000003",
    title: "EXTRAS ET SUPPLÉMENTS",
    type: "multiple_with_quantity",
    isRequired: false,
    categoryIds: [
      "a0000000-0000-0000-0000-000000000001",
      "a0000000-0000-0000-0000-000000000002",
    ],
    options: [
      { id: "d0000000-0000-0000-0000-000000000021", name: "Double Cheddar fondu", price: 200 },
      { id: "d0000000-0000-0000-0000-000000000022", name: "Frites croustillantes", price: 300 },
      { id: "d0000000-0000-0000-0000-000000000023", name: "Oignons caramélisés", price: 150 },
      { id: "d0000000-0000-0000-0000-000000000024", name: "Jalapeños piments", price: 100 },
      { id: "d0000000-0000-0000-0000-000000000025", name: "Gratiné Cheddar au four", price: 250 },
      { id: "d0000000-0000-0000-0000-000000000026", name: "Canette fraîche 33cl", price: 300 },
    ],
  },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: "b0000000-0000-0000-0000-000000000001",
    name: "Classic Cheeseburger",
    slug: "classic-cheeseburger",
    description: "Steak haché de bœuf, double cheddar fondu, salade, tomate, sauce maison.",
    price: 600,
    category_id: "a0000000-0000-0000-0000-000000000001",
    image_url: "/images/hero-burger.jpg",
    is_available: true,
    is_promotion: false,
  },
  {
    id: "b0000000-0000-0000-0000-000000000002",
    name: "Tacos Maxi Viande",
    slug: "tacos-maxi-viande",
    description: "Poulet mariné, viande hachée, frites, sauce fromagère onctueuse.",
    price: 1800,
    promotion_price: 1600,
    category_id: "a0000000-0000-0000-0000-000000000002",
    image_url: "/images/tacos-maxi.jpg",
    is_available: true,
    is_promotion: true,
  },
  {
    id: "b0000000-0000-0000-0000-000000000003",
    name: "Chicken Burger",
    slug: "chicken-burger",
    description: "Poulet pané croustillant, cheddar, salade, mayonnaise.",
    price: 500,
    category_id: "a0000000-0000-0000-0000-000000000001",
    image_url: "/images/hero-burger.jpg",
    is_available: true,
    is_promotion: false,
  },
  {
    id: "b0000000-0000-0000-0000-000000000004",
    name: "Sandwich Kefta",
    slug: "sandwich-kefta",
    description: "Pain baguette, kefta grillée, oignons, frites, sauce au choix.",
    price: 1000,
    category_id: "a0000000-0000-0000-0000-000000000003",
    image_url: "/images/sandwich-kefta.jpg",
    is_available: true,
    is_promotion: false,
  },
  {
    id: "b0000000-0000-0000-0000-000000000005",
    name: "Coca-Cola",
    slug: "coca-cola",
    description: "Canette 33cl bien fraîche, servie avec glaçons et citron.",
    price: 300,
    category_id: "a0000000-0000-0000-0000-000000000004",
    image_url: "/images/coca-cola.jpg",
    is_available: true,
    is_promotion: false,
  },
];

// Clés localStorage : base locale (mode sans Supabase) ou cache du dernier état distant (mode Supabase)
const STORAGE_KEYS = {
  CATEGORIES: "shakpot_categories",
  VARIATIONS: "shakpot_variations",
  PRODUCTS: "shakpot_products",
} as const;

export interface ActionResult {
  ok: boolean;
  error?: string;
}

type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type VariationGroupRow = Database["public"]["Tables"]["variation_groups"]["Row"];
type VariationOptionRow = Database["public"]["Tables"]["variation_options"]["Row"];
type VariationGroupWithOptions = VariationGroupRow & { variation_options: VariationOptionRow[] | null };

interface RestaurantContextType {
  categories: Category[];
  variations: VariationGroup[];
  products: Product[];
  isHydrated: boolean;
  /** "supabase" : données issues de la base ; "local" : mode démonstration (localStorage). */
  dataSource: "supabase" | "local";
  /** Message d'erreur si la base Supabase est injoignable (données affichées depuis le cache). */
  loadError: string | null;

  // Catégories
  addCategory: (cat: Omit<Category, "id">) => Promise<ActionResult>;
  updateCategory: (cat: Category) => Promise<ActionResult>;
  deleteCategory: (catId: string) => Promise<ActionResult>;

  // Variations
  addVariation: (v: Omit<VariationGroup, "id">) => Promise<ActionResult>;
  updateVariation: (v: VariationGroup) => Promise<ActionResult>;
  deleteVariation: (vId: string) => Promise<ActionResult>;

  // Produits
  addProduct: (p: Omit<Product, "id">) => Promise<ActionResult>;
  updateProduct: (p: Product) => Promise<ActionResult>;
  deleteProduct: (pId: string) => Promise<ActionResult>;
  toggleProductAvailability: (pId: string) => Promise<ActionResult>;

  // Réinitialisation (mode local uniquement) & Rechargement
  resetToDefaults: () => void;
  reloadFromBackend: () => Promise<void>;
}

const RestaurantContext = createContext<RestaurantContextType | undefined>(undefined);

// ==================== HELPERS DE CONVERSION ====================
function mapCategory(c: CategoryRow): Category {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    display_order: c.display_order,
    image_url: c.image_url ?? undefined,
  };
}

function mapProduct(p: ProductRow): Product {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description ?? "",
    description_translations: parseTranslations(p.description_translations),
    price: p.price,
    category_id: p.category_id,
    image_url: p.image_url ?? undefined,
    is_available: p.is_available ?? true,
    is_promotion: p.is_promotion ?? false,
    promotion_price: p.promotion_price,
    display_order: normalizeDisplayOrder(p.display_order),
    variation_order: normalizeVariationOrder(p.variation_order),
    branch_slugs: Array.isArray(p.branch_slugs) && p.branch_slugs.length > 0 ? p.branch_slugs : null,
    availability_schedule: parseProductSchedule(p.availability_schedule),
  };
}

function mapVariation(v: VariationGroupWithOptions): VariationGroup {
  const options = [...(v.variation_options ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.created_at.localeCompare(b.created_at)
  );
  return {
    id: v.id,
    title: v.title,
    type: v.type,
    isRequired: v.is_required ?? false,
    categoryIds: v.category_ids ?? [],
    options: options.map((o) => ({
      id: o.id,
      name: o.name,
      price: o.price_adjustment || o.price || 0,
      basePrice: o.base_price ?? undefined,
    })),
  };
}

function readLocal<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function errorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return "Erreur inconnue. Vérifiez votre connexion internet.";
}

/** Garantit des identifiants UUID valides pour les options (exigés par PostgreSQL). */
function withValidOptionIds(options: VariationGroup["options"]): VariationGroup["options"] {
  return (options || []).map((o) => ({ ...o, id: isUUID(o.id) ? o.id : generateUUID() }));
}

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [variations, setVariations] = useState<VariationGroup[]>(INITIAL_VARIATIONS);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [isHydrated, setIsHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const useSupabase = isSupabaseConfigured();
  const loadSeq = useRef(0);

  // Applique le cache local (base locale ou dernier état distant connu)
  const applyLocalSnapshot = useCallback(() => {
    const cats = readLocal<Category>(STORAGE_KEYS.CATEGORIES);
    const vars = readLocal<VariationGroup>(STORAGE_KEYS.VARIATIONS);
    const prods = readLocal<Product>(STORAGE_KEYS.PRODUCTS);
    // Le snapshot n'est appliqué que s'il est complet, pour ne jamais mélanger plusieurs sources
    if (cats && vars && prods) {
      setCategories(cats);
      setVariations(vars);
      setProducts(prods);
    }
  }, []);

  // Chargement : Supabase est la seule source de vérité lorsqu'il est configuré
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;

    if (!useSupabase) {
      applyLocalSnapshot();
      setIsHydrated(true);
      return;
    }

    try {
      const supabase = createClient();
      const [catsRes, varsRes, prodsRes] = await Promise.all([
        supabase
          .from("categories")
          .select("*")
          .eq("restaurant_id", RESTAURANT_ID)
          .order("display_order", { ascending: true }),
        supabase
          .from("variation_groups")
          .select("*, variation_options(*)")
          .eq("restaurant_id", RESTAURANT_ID)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("products")
          .select("*")
          .eq("restaurant_id", RESTAURANT_ID)
          .order("created_at", { ascending: true }),
      ]);

      const firstError = catsRes.error || varsRes.error || prodsRes.error;
      if (firstError) throw firstError;

      // Une réponse plus récente a déjà été appliquée : ignorer celle-ci
      if (seq !== loadSeq.current) return;

      const loadedCats = (catsRes.data ?? []).map(mapCategory);
      const loadedVars = ((varsRes.data ?? []) as VariationGroupWithOptions[]).map(mapVariation);
      const loadedProds = (prodsRes.data ?? []).map(mapProduct);

      setCategories(loadedCats);
      setVariations(loadedVars);
      setProducts(loadedProds);
      setLoadError(null);
    } catch (e) {
      if (seq !== loadSeq.current) return;
      console.warn("Supabase injoignable, affichage du dernier état connu :", e);
      setLoadError(errorMessage(e));
      applyLocalSnapshot();
    } finally {
      if (seq === loadSeq.current) setIsHydrated(true);
    }
  }, [useSupabase, applyLocalSnapshot]);

  // Persistance : base locale (mode local) ou cache hors-ligne (mode Supabase)
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
      localStorage.setItem(STORAGE_KEYS.VARIATIONS, JSON.stringify(variations));
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    } catch {
      // Stockage plein ou indisponible (navigation privée) : sans conséquence
    }
  }, [categories, variations, products, isHydrated]);

  useEffect(() => {
    // Chargement initial après le montage (localStorage / Supabase indisponibles pendant le rendu serveur)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec une source externe
    void load();

    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => void load(), 250);
    };

    // Mode local : synchronisation entre onglets du même navigateur
    const handleStorageChange = (e: StorageEvent) => {
      if (
        !useSupabase &&
        (e.key === STORAGE_KEYS.CATEGORIES ||
          e.key === STORAGE_KEYS.VARIATIONS ||
          e.key === STORAGE_KEYS.PRODUCTS)
      ) {
        scheduleReload();
      }
    };

    // Retour sur l'onglet (smartphones) : rafraîchir les données
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") scheduleReload();
    };

    window.addEventListener("storage", handleStorageChange);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Supabase Realtime : synchronisation instantanée multi-appareils
    const supabase = useSupabase ? createClient() : null;
    const channel = supabase
      ?.channel(`shakpot-menu-${RESTAURANT_ID}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products", filter: `restaurant_id=eq.${RESTAURANT_ID}` },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "categories", filter: `restaurant_id=eq.${RESTAURANT_ID}` },
        scheduleReload
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "variation_groups", filter: `restaurant_id=eq.${RESTAURANT_ID}` },
        scheduleReload
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "variation_options" }, scheduleReload)
      .subscribe();

    return () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      window.removeEventListener("storage", handleStorageChange);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [load, useSupabase]);

  /**
   * Exécute une écriture distante. La mise à jour optimiste est déjà appliquée par l'appelant ;
   * en cas d'échec, l'état est rechargé depuis la base pour annuler la modification.
   */
  const runRemote = useCallback(
    async (operation: () => PromiseLike<{ error: { message: string } | null }>): Promise<ActionResult> => {
      if (!useSupabase) return { ok: true };
      try {
        const { error } = await operation();
        if (error) throw error;
        return { ok: true };
      } catch (e) {
        await load();
        return { ok: false, error: errorMessage(e) };
      }
    },
    [useSupabase, load]
  );

  // ==================== ACTIONS CATÉGORIES ====================
  const upsertCategoryRemote = (cat: Category) =>
    runRemote(() =>
      createClient().rpc("admin_upsert_category", {
        p_category_id: cat.id,
        p_restaurant_id: RESTAURANT_ID,
        p_name: cat.name,
        p_slug: cat.slug,
        p_display_order: cat.display_order ?? 0,
        p_image_url: cat.image_url || null,
      })
    );

  const addCategory = async (catData: Omit<Category, "id">): Promise<ActionResult> => {
    const newCat: Category = { ...catData, id: generateUUID() };
    setCategories((prev) => [...prev, newCat]);
    return upsertCategoryRemote(newCat);
  };

  const updateCategory = async (cat: Category): Promise<ActionResult> => {
    setCategories((prev) => prev.map((c) => (c.id === cat.id ? cat : c)));
    return upsertCategoryRemote(cat);
  };

  const deleteCategory = async (catId: string): Promise<ActionResult> => {
    if (products.some((p) => p.category_id === catId)) {
      return {
        ok: false,
        error: "Cette catégorie contient encore des plats. Déplacez-les ou supprimez-les d'abord.",
      };
    }
    setCategories((prev) => prev.filter((c) => c.id !== catId));
    setVariations((prev) =>
      prev.map((v) => ({ ...v, categoryIds: v.categoryIds.filter((id) => id !== catId) }))
    );
    return runRemote(() => createClient().rpc("admin_delete_category", { p_category_id: catId }));
  };

  // ==================== ACTIONS VARIATIONS ====================
  const upsertVariationRemote = (v: VariationGroup) =>
    runRemote(() =>
      createClient().rpc("admin_upsert_variation_group", {
        p_group_id: v.id,
        p_restaurant_id: RESTAURANT_ID,
        p_title: v.title,
        p_type: v.type,
        p_is_required: v.isRequired ?? false,
        p_category_ids: v.categoryIds ?? [],
        p_options: v.options.map((o) => ({
          id: o.id,
          name: o.name,
          price: o.price ?? 0,
          basePrice: o.basePrice ?? null,
        })),
      })
    );

  const addVariation = async (vData: Omit<VariationGroup, "id">): Promise<ActionResult> => {
    const newVar: VariationGroup = {
      ...vData,
      id: generateUUID(),
      options: withValidOptionIds(vData.options),
    };
    setVariations((prev) => [...prev, newVar]);
    return upsertVariationRemote(newVar);
  };

  const updateVariation = async (v: VariationGroup): Promise<ActionResult> => {
    const updated: VariationGroup = { ...v, options: withValidOptionIds(v.options) };
    setVariations((prev) => prev.map((item) => (item.id === v.id ? updated : item)));
    return upsertVariationRemote(updated);
  };

  const deleteVariation = async (vId: string): Promise<ActionResult> => {
    setVariations((prev) => prev.filter((item) => item.id !== vId));
    return runRemote(() => createClient().rpc("admin_delete_variation_group", { p_group_id: vId }));
  };

  // ==================== ACTIONS PRODUITS ====================
  const upsertProductRemote = (p: Product) =>
    runRemote(() =>
      createClient().rpc("admin_upsert_product", {
        p_product_id: p.id,
        p_restaurant_id: RESTAURANT_ID,
        p_category_id: p.category_id,
        p_name: p.name,
        p_slug: p.slug,
        p_description: p.description ?? "",
        p_price: p.price,
        p_promotion_price: p.promotion_price ?? null,
        p_image_url: p.image_url || null,
        p_is_available: p.is_available ?? true,
        p_is_promotion: p.is_promotion ?? false,
        p_display_order: normalizeDisplayOrder(p.display_order),
        // Seulement les groupes encore existants (un groupe supprimé serait refusé par le serveur)
        p_variation_order: Object.fromEntries(
          Object.entries(normalizeVariationOrder(p.variation_order) ?? {}).filter(([id]) =>
            variations.some((v) => v.id === id)
          )
        ),
        // Branches cochées dans le formulaire (toutes cochées → enregistré « toutes les branches »).
        // null = ne pas modifier (ex. autres actions sur un produit disponible partout).
        p_branch_slugs: p.branch_slugs ?? null,
        // V5.15 : traductions de la description (null = traductions actuelles conservées)
        p_description_translations: p.description_translations ? translationsToPayload(p.description_translations) : null,
        // V5.16 : disponibilité programmée (null = réglage actuel conservé)
        p_availability_schedule: p.availability_schedule ? productScheduleToPayload(p.availability_schedule) : null,
      })
    );

  const addProduct = async (pData: Omit<Product, "id">): Promise<ActionResult> => {
    const newProd: Product = { ...pData, id: generateUUID() };
    setProducts((prev) => [...prev, newProd]);
    return upsertProductRemote(newProd);
  };

  const updateProduct = async (p: Product): Promise<ActionResult> => {
    setProducts((prev) => prev.map((item) => (item.id === p.id ? p : item)));
    return upsertProductRemote(p);
  };

  const deleteProduct = async (pId: string): Promise<ActionResult> => {
    setProducts((prev) => prev.filter((item) => item.id !== pId));
    return runRemote(() => createClient().rpc("admin_delete_product", { p_product_id: pId }));
  };

  // Basculement de la disponibilité (Épuisé / Disponible), autorisé à tout le personnel
  const toggleProductAvailability = async (pId: string): Promise<ActionResult> => {
    const current = products.find((p) => p.id === pId);
    if (!current) return { ok: false, error: "Produit introuvable." };
    const nextAvailable = !current.is_available;
    setProducts((prev) => prev.map((p) => (p.id === pId ? { ...p, is_available: nextAvailable } : p)));
    return runRemote(() =>
      createClient().rpc("admin_toggle_product_availability", {
        p_product_id: pId,
        p_is_available: nextAvailable,
      })
    );
  };

  // Ordre d'affichage manuel : appliqué partout (accueil, promotions, administration)
  const orderedProducts = useMemo(() => sortByDisplayOrder(products), [products]);

  // Réinitialisation du menu de démonstration (sans effet sur la base Supabase)
  const resetToDefaults = () => {
    if (useSupabase) return;
    setCategories(INITIAL_CATEGORIES);
    setVariations(INITIAL_VARIATIONS);
    setProducts(INITIAL_PRODUCTS);
  };

  return (
    <RestaurantContext.Provider
      value={{
        categories,
        variations,
        products: orderedProducts,
        isHydrated,
        dataSource: useSupabase ? "supabase" : "local",
        loadError,
        addCategory,
        updateCategory,
        deleteCategory,
        addVariation,
        updateVariation,
        deleteVariation,
        addProduct,
        updateProduct,
        deleteProduct,
        toggleProductAvailability,
        resetToDefaults,
        reloadFromBackend: load,
      }}
    >
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurantData() {
  const context = useContext(RestaurantContext);
  if (!context) {
    throw new Error("useRestaurantData must be used within a RestaurantProvider");
  }
  return context;
}
