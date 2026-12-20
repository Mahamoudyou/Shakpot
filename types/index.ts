import type { Translations } from "@/lib/translations";
import type { ProductSchedule } from "@/lib/productSchedule";

export type Category = {
  id: string;
  name: string;
  slug: string;
  image_url?: string;
  display_order: number;
};

export type Product = {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Traductions de la description (langue absente = description d'origine) (V5.15). */
  description_translations?: Translations | null;
  /** Prix principal. null = aucun prix renseigné (rien n'est affiché) ; 0 = vrai prix de 0 (V5.13). */
  price: number | null;
  promotion_price?: number | null;
  image_url?: string;
  category_id: string;
  is_available: boolean;
  is_promotion: boolean;
  /** Ordre d'affichage manuel (1 = premier). null / absent = après les produits numérotés. */
  display_order?: number | null;
  /** Rang des groupes de variantes sur la fiche de CE produit : { idGroupe: 1, … } (V5.11). */
  variation_order?: Record<string, number> | null;
  /**
   * Branches (slugs) où le produit est disponible. null / absent = toutes les branches (V5.14).
   * [] = aucune : sa seule branche a été supprimée (V5.17).
   */
  branch_slugs?: string[] | null;
  /** Disponibilité programmée (jours et heures). null / absent = aucun horaire (V5.16). */
  availability_schedule?: ProductSchedule | null;
};

/** Le produit peut-il être commandé dans cette branche ? (null / absent = toutes les branches) */
export function productAvailableInBranch(
  product: Pick<Product, "branch_slugs">,
  branchId: string | null | undefined
): boolean {
  if (!product.branch_slugs) return true;
  if (product.branch_slugs.length === 0) return false;
  if (!branchId) return true;
  return product.branch_slugs.includes(branchId.trim().toLowerCase());
}

export interface OptionItem {
  id: string;
  name: string;
  price?: number;
  basePrice?: number;
  maxQuantity?: number;
}

export interface OptionGroup {
  id: string;
  title: string;
  type: "single" | "multiple_with_quantity";
  options: OptionItem[];
}

export interface SelectedOption {
  groupId: string;
  groupTitle: string;
  optionId: string;
  name: string;
  price: number;
  quantity: number;
  extraTotal?: number;
}

export interface CartItem {
  id: string;
  product: Product;
  quantity: number;
  branch: {
    id: string;
    name: string;
  };
  selectedOptions: SelectedOption[];
  unitPrice: number;
  totalPrice: number;
}

export type OrderMode = "sur_place" | "livraison" | "en_route";

export interface OrderCustomerInfo {
  mode: OrderMode;
  name: string;
  phone: string;
  // Sur place
  tableNumber?: string;
  // Livraison
  deliveryZoneId?: string;
  deliveryZoneName?: string;
  deliveryFee: number;
  deliveryAddress?: string;
  // En route (à emporter)
  pickupTime?: string;
  // Instructions communes
  instructions?: string;
  // Mode de paiement
  paymentMethod?: string;
}

export interface VariationOption {
  id: string;
  name: string;
  price: number;
  basePrice?: number;
}

export interface VariationGroup {
  id: string;
  title: string;
  type: "single" | "multiple_with_quantity";
  isRequired?: boolean;
  categoryIds: string[];
  options: VariationOption[];
}


