"use client";

import { useState, useMemo, useRef } from "react";
import { useAdminCurrency } from "@/lib/i18n/useI18n";
import { 
  Plus, 
  Search, 
  UtensilsCrossed, 
  Pencil, 
  Trash2, 
  X, 
  AlertCircle, 
  Filter,
  Package,
  Upload,
  ImageIcon,
  Loader2,
  MapPin,
  CalendarClock
} from "lucide-react";
import { Category, Product, VariationGroup } from "@/types";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import type { Translations } from "@/lib/translations";
import { TranslationsEditor } from "./settings/TranslationFields";
import { ProductScheduleEditor } from "./ProductScheduleEditor";
import { ALL_DAYS, ProductSchedule, scheduleError, windowLabel } from "@/lib/productSchedule";
import { useProductSchedule } from "@/lib/useProductSchedule";
import { getDictionary } from "@/lib/i18n";
import { uploadProductImage } from "@/lib/supabase/storage";
import {
  DISPLAY_ORDER_MAX,
  VARIATION_ORDER_MAX,
  nextDisplayOrder,
  normalizeDisplayOrder,
  normalizeVariationRank,
  variationsForProduct,
} from "@/lib/productOrder";

// V5.16 : formulaire vierge (aucune heure prédéfinie : le restaurant choisit les siennes)
const EMPTY_SCHEDULE: ProductSchedule = { enabled: false, days: ALL_DAYS, start: "", end: "", branches: {} };

interface MenuTabProps {
  categories: Category[];
  products: Product[];
  variations?: VariationGroup[];
  onAddProduct: (product: Omit<Product, "id">) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onToggleAvailability: (productId: string) => void;
  /** Lecture seule (rôle staff) : seule la disponibilité peut être modifiée. */
  readOnly?: boolean;
}

export function MenuTab({
  categories,
  products,
  variations = [],
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onToggleAvailability,
  readOnly = false,
}: MenuTabProps) {
  const { price: formatAmount, symbol } = useAdminCurrency();
  // V5.14 : branches du restaurant (Supabase), pour la disponibilité du produit par branche
  const { branches } = useDelivery();
  const { settings } = useSiteSettings();
  const productSchedule = useProductSchedule();
  const allBranchIds = useMemo(() => branches.map((b) => b.id), [branches]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("all");

  // Modal Ajout / Modification
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [modalTab, setModalTab] = useState<"basic" | "variants" | "inventory">("basic");

  // Formulaire
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  // V5.13 : texte saisi ; vide = produit sans prix principal (enregistré NULL, jamais 0)
  const [price, setPrice] = useState<string>("500");
  const [isPromotion, setIsPromotion] = useState(false);
  const [promotionPrice, setPromotionPrice] = useState<number>(0);
  const [description, setDescription] = useState("");
  // V5.15 : traductions de la description (langue absente = description d'origine affichée)
  const [descriptionTranslations, setDescriptionTranslations] = useState<Translations>({});
  // Ordre d'affichage (texte libre du champ ; vide = sans numéro)
  const [displayOrder, setDisplayOrder] = useState("");
  // Rang des groupes de variantes sur la fiche de CE produit (texte des champs ; vide = sans rang)
  const [variantRanks, setVariantRanks] = useState<Record<string, string>>({});
  const [imageUrl, setImageUrl] = useState("");
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAvailable, setIsAvailable] = useState(true);
  // Branches cochées (slugs) où le produit peut être commandé
  const [branchSlugs, setBranchSlugs] = useState<string[]>([]);
  // V5.16 : disponibilité programmée (jours et heures)
  const [schedule, setSchedule] = useState<ProductSchedule>(EMPTY_SCHEDULE);
  const [formError, setFormError] = useState("");

  // Modal Suppression
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  // Ouvrir modal d'ajout
  const handleOpenAdd = () => {
    setEditingProduct(null);
    setModalTab("basic");
    setName("");
    setCategoryId(categories.length > 0 ? categories[0].id : "");
    setPrice("600");
    setIsPromotion(false);
    setPromotionPrice(0);
    setDescription("");
    setDescriptionTranslations({});
    setDisplayOrder("");
    setVariantRanks({});
    setImageUrl("");
    setSelectedImageFile(null);
    setImagePreviewUrl("");
    setIsAvailable(true);
    setBranchSlugs(allBranchIds);
    setSchedule(EMPTY_SCHEDULE);
    setFormError("");
    setIsModalOpen(true);
  };

  // Ouvrir modal de modification
  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setModalTab("basic");
    setName(p.name);
    setCategoryId(p.category_id);
    setPrice(p.price === null || p.price === undefined ? "" : String(p.price));
    setIsPromotion(Boolean(p.is_promotion));
    setPromotionPrice(p.promotion_price || 0);
    setDescription(p.description || "");
    setDescriptionTranslations(p.description_translations ?? {});
    setDisplayOrder(p.display_order ? String(p.display_order) : "");
    setVariantRanks(
      Object.fromEntries(Object.entries(p.variation_order ?? {}).map(([id, rank]) => [id, String(rank)]))
    );
    setImageUrl(p.image_url || "");
    setSelectedImageFile(null);
    setImagePreviewUrl(p.image_url || "");
    setIsAvailable(p.is_available !== false);
    setBranchSlugs(
      p.branch_slugs && p.branch_slugs.length > 0
        ? allBranchIds.filter((id) => p.branch_slugs!.includes(id))
        : allBranchIds
    );
    setSchedule(p.availability_schedule ?? EMPTY_SCHEDULE);
    setFormError("");
    setIsModalOpen(true);
  };

  // Sélection d'un fichier image depuis l'ordinateur
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validation type
    if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.type)) {
      setFormError("Format non supporté. Utilisez JPG, PNG, GIF ou WebP.");
      return;
    }
    // Validation taille (5 Mo max)
    if (file.size > 5 * 1024 * 1024) {
      setFormError("L'image est trop lourde. Taille maximale : 5 Mo.");
      return;
    }

    setFormError("");
    setSelectedImageFile(file);
    const previewUrl = URL.createObjectURL(file);
    setImagePreviewUrl(previewUrl);
  };

  // Basculer la disponibilité en 1 clic
  const handleToggleAvailability = (product: Product) => {
    onToggleAvailability(product.id);
  };

  // Groupes de variantes applicables à la catégorie choisie (ordre par défaut) et aperçu de l'ordre final
  const applicableVariations = variations.filter(
    (v) => !v.categoryIds || v.categoryIds.length === 0 || v.categoryIds.includes(categoryId)
  );
  const previewVariationOrder: Record<string, number> = {};
  for (const [id, raw] of Object.entries(variantRanks)) {
    const rank = normalizeVariationRank(raw);
    if (rank !== null) previewVariationOrder[id] = rank;
  }
  const orderedVariations = variationsForProduct(variations, {
    category_id: categoryId,
    variation_order: previewVariationOrder,
  });

  // Soumission
  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("Le nom du plat est obligatoire.");
      return;
    }
    if (!categoryId) {
      setFormError("Veuillez choisir une catégorie pour ce plat.");
      return;
    }
    const priceText = price.trim();
    const finalPrice = priceText === "" ? null : Number(priceText);
    if (finalPrice !== null && (!Number.isInteger(finalPrice) || finalPrice <= 0)) {
      setFormError("Le prix doit être un nombre entier supérieur à zéro (ou laissez le champ vide).");
      return;
    }
    const finalDisplayOrder = normalizeDisplayOrder(displayOrder);
    if (displayOrder.trim() !== "" && finalDisplayOrder === null) {
      setFormError(`L'ordre d'affichage doit être un nombre entier entre 1 et ${DISPLAY_ORDER_MAX} (ou rester vide).`);
      return;
    }
    // Disponibilité par branche : au moins une branche (toutes cochées = disponible partout)
    const finalBranchSlugs = allBranchIds.filter((id) => branchSlugs.includes(id));
    if (allBranchIds.length > 0 && finalBranchSlugs.length === 0) {
      setModalTab("basic");
      setFormError("Sélectionnez au moins une branche où le produit est disponible.");
      return;
    }
    const branchSlugsToSave = allBranchIds.length > 0 ? finalBranchSlugs : null;

    // Disponibilité programmée : horaires propres gardés seulement pour les branches du produit.
    // Désactivée : anciens réglages conservés pour une prochaine activation (rien si jamais utilisée).
    const scheduleDraft: ProductSchedule = {
      ...schedule,
      branches: Object.fromEntries(Object.entries(schedule.branches).filter(([id]) => finalBranchSlugs.includes(id))),
    };
    const scheduleProblem = scheduleError(scheduleDraft, (id) => branches.find((b) => b.id === id)?.name ?? id);
    if (scheduleProblem) {
      setModalTab("inventory");
      setFormError(scheduleProblem);
      return;
    }
    const previousSchedule = editingProduct?.availability_schedule ?? null;
    const finalSchedule = schedule.enabled
      ? scheduleDraft
      : previousSchedule && {
          ...previousSchedule,
          enabled: false,
          branches: Object.fromEntries(
            Object.entries(previousSchedule.branches).filter(([id]) => allBranchIds.includes(id))
          ),
        };

    // Ordre des variantes : uniquement les groupes applicables à la catégorie choisie
    const finalVariationOrder: Record<string, number> = {};
    for (const group of applicableVariations) {
      const raw = (variantRanks[group.id] ?? "").trim();
      if (raw === "") continue;
      const rank = normalizeVariationRank(raw);
      if (rank === null) {
        setModalTab("variants");
        setFormError(
          `Le rang de la variante « ${group.title} » doit être un nombre entier entre 1 et ${VARIATION_ORDER_MAX} (ou rester vide).`
        );
        return;
      }
      finalVariationOrder[group.id] = rank;
    }

    let finalImageUrl = imageUrl;

    // Si un nouveau fichier a été sélectionné, l'uploader
    if (selectedImageFile) {
      setIsUploading(true);
      const { url, error: uploadError } = await uploadProductImage(selectedImageFile, "products");
      setIsUploading(false);
      if (uploadError || !url) {
        setFormError(`Erreur lors de l'envoi de l'image : ${uploadError || "réponse vide"}`);
        return;
      }
      finalImageUrl = url;
    }

    const slug = name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

    if (editingProduct) {
      onUpdateProduct({
        ...editingProduct,
        name: name.trim(),
        slug: editingProduct.slug || slug,
        description: description.trim(),
        description_translations: descriptionTranslations,
        price: finalPrice,
        category_id: categoryId,
        image_url: finalImageUrl.trim() || undefined,
        is_available: isAvailable,
        is_promotion: isPromotion,
        promotion_price: isPromotion && promotionPrice > 0 ? Number(promotionPrice) : null,
        display_order: finalDisplayOrder,
        variation_order: finalVariationOrder,
        branch_slugs: branchSlugsToSave,
        availability_schedule: finalSchedule,
      });
    } else {
      onAddProduct({
        name: name.trim(),
        slug,
        description: description.trim(),
        description_translations: descriptionTranslations,
        price: finalPrice,
        category_id: categoryId,
        image_url: finalImageUrl.trim() || undefined,
        is_available: isAvailable,
        is_promotion: isPromotion,
        promotion_price: isPromotion && promotionPrice > 0 ? Number(promotionPrice) : null,
        display_order: finalDisplayOrder,
        variation_order: finalVariationOrder,
        branch_slugs: branchSlugsToSave,
        availability_schedule: finalSchedule,
      });
    }

    setIsModalOpen(false);
  };

  // Filtrage
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const query = searchQuery.toLowerCase();
      const matchesSearch =
        p.name.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query);

      const matchesCat =
        selectedCategoryFilter === "all" || p.category_id === selectedCategoryFilter;

      return matchesSearch && matchesCat;
    });
  }, [products, searchQuery, selectedCategoryFilter]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Barre d'action supérieure (Inspirée de l'Image 3 : Search, Dropdown Produit/Catégorie, + Ajouter un Item) */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-surface p-4 sm:p-5 rounded-2xl border border-border">
        
        {/* Recherche */}
        <div className="relative w-full sm:flex-1">
          <Search className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher un plat..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground text-xs p-1"
            >
              ✕
            </button>
          )}
        </div>

        {/* Dropdown Catégorie (comme dans Image 3) */}
        <div className="relative w-full sm:w-60">
          <Filter className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer font-medium"
          >
            <option value="all">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Bouton "+ Ajouter un Item" (Vert, comme dans l'Image 3) */}
        {!readOnly && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0 shrink-0"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Ajouter un Item</span>
          </button>
        )}

      </div>

      {/* Grille des cartes produits (Fidèle à l'Image 3) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredProducts.length > 0 ? (
          filteredProducts.map((product) => {
            const cat = categories.find((c) => c.id === product.category_id);

            return (
              <div
                key={product.id}
                className="group bg-surface rounded-2xl overflow-hidden border border-border hover:border-emerald-500/40 hover:shadow-xl transition-all duration-300 flex flex-col h-full relative"
              >
                {/* Image du produit avec badge prix flottant en haut à droite (Image 3) */}
                <div className="aspect-[4/3] bg-muted/20 relative flex items-center justify-center overflow-hidden">
                  {product.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <span className="text-5xl group-hover:scale-110 transition-transform duration-500">
                      🍔
                    </span>
                  )}

                  {/* Badge Prix Flottant en haut à droite (Style Image 3) */}
                  <div className="absolute top-3 right-3 z-10 px-3 py-1 rounded-full bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md text-foreground font-black text-xs shadow-md border border-black/5 dark:border-white/10 flex items-center gap-1">
                    {product.is_promotion && product.promotion_price ? (
                      <>
                        {product.price !== null && (
                          <span className="line-through text-muted font-normal text-[10px]">
                            {product.price}
                          </span>
                        )}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {formatAmount(product.promotion_price)}
                        </span>
                      </>
                    ) : product.price !== null ? (
                      <span>{formatAmount(product.price)}</span>
                    ) : (
                      <span className="text-muted font-semibold">Sans prix</span>
                    )}
                  </div>

                  {/* Badge Catégorie en haut à gauche */}
                  {(cat || product.display_order) && (
                    <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
                      {product.display_order ? (
                        <span
                          className="px-2 py-0.5 rounded-md bg-neutral-900/85 text-white font-extrabold text-[10px] tracking-wider shadow-sm"
                          title="Ordre d'affichage sur la page d'accueil"
                        >
                          N°{product.display_order}
                        </span>
                      ) : null}
                      {cat && (
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-600/90 text-white font-extrabold text-[10px] uppercase tracking-wider shadow-sm">
                          {cat.name}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Contenu de la carte */}
                <div className="p-4 sm:p-5 flex flex-col flex-1">
                  <h3 className="font-extrabold text-foreground text-base mb-1 line-clamp-1 group-hover:text-emerald-600 transition-colors">
                    {product.name}
                  </h3>

                  <p className="text-xs text-muted mb-4 line-clamp-2 flex-1">
                    {product.description || "Aucune description fournie pour ce plat."}
                  </p>

                  {product.branch_slugs &&
                    product.branch_slugs.length > 0 &&
                    branches.length > 0 &&
                    !allBranchIds.every((id) => product.branch_slugs!.includes(id)) && (
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 mb-3 flex items-center gap-1 line-clamp-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {branches
                          .filter((b) => product.branch_slugs!.includes(b.id))
                          .map((b) => b.name)
                          .join(", ") || "Aucune branche"}
                      </span>
                    </p>
                  )}

                  {/* V5.16 : disponibilité programmée (état actuel) */}
                  {(() => {
                    const info = productSchedule.summary(product);
                    const config = product.availability_schedule;
                    if (!info || !config) return null;
                    const varies = Object.keys(config.branches).length > 0;
                    return (
                      <p
                        className={`text-[11px] font-semibold mb-3 flex items-start gap-1 ${
                          info.outside ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        <CalendarClock className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>
                          {windowLabel(config, getDictionary("fr"))}
                          {varies && ", horaires propres dans certaines branches"}
                          {info.outside && " · hors créneau actuellement"}
                        </span>
                      </p>
                    );
                  })()}

                  {/* Ligne inférieure : Statut en stock & Actions (Crayon vert & Poubelle rouge comme Image 3) */}
                  <div className="flex items-center justify-between pt-3 border-t border-border mt-auto">
                    
                    {/* Indicateur de stock cliquable */}
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(product)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        product.is_available
                          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                          : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                      }`}
                      title="Cliquer pour changer la disponibilité"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>{product.is_available ? "En stock" : "Épuisé"}</span>
                    </button>

                    {/* Actions Crayon & Corbeille */}
                    {!readOnly && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(product)}
                        className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:bg-emerald-600 hover:text-white transition-colors flex items-center justify-center shadow-xs"
                        title="Modifier le plat"
                        aria-label={`Modifier ${product.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeletingProduct(product)}
                        className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-600 hover:text-white transition-colors flex items-center justify-center shadow-xs"
                        title="Supprimer le plat"
                        aria-label={`Supprimer ${product.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    )}

                  </div>
                </div>

              </div>
            );
          })
        ) : (
          <div className="col-span-full text-center py-16 bg-surface rounded-2xl border border-border border-dashed">
            <UtensilsCrossed className="w-12 h-12 mx-auto text-muted/60 mb-3" />
            <p className="text-base font-bold text-foreground">
              Aucun plat dans le menu
            </p>
            <p className="text-xs text-muted mt-1">
              {searchQuery || selectedCategoryFilter !== "all"
                ? "Aucun plat ne correspond à vos filtres de recherche."
                : "Commencez par ajouter des plats à votre carte."}
            </p>
          </div>
        )}
      </div>

      {/* Modal Ajout / Modification Produit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-xl bg-surface border border-border rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            
            {/* En-tête de la modale */}
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-lg font-bold text-foreground">
                {editingProduct ? "Modifier le produit" : "Ajouter un Item"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Onglets internes (Informations de base / Variantes / Inventaire comme dans la Capture 4) */}
            <div className="flex border-b border-border">
              <button
                type="button"
                onClick={() => setModalTab("basic")}
                className={`pb-2.5 px-4 text-xs sm:text-sm font-bold border-b-2 transition-all ${
                  modalTab === "basic"
                    ? "border-emerald-600 text-emerald-600"
                    : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                Informations de base
              </button>
              <button
                type="button"
                onClick={() => setModalTab("variants")}
                className={`pb-2.5 px-4 text-xs sm:text-sm font-bold border-b-2 transition-all ${
                  modalTab === "variants"
                    ? "border-emerald-600 text-emerald-600"
                    : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                Variantes
              </button>
              <button
                type="button"
                onClick={() => setModalTab("inventory")}
                className={`pb-2.5 px-4 text-xs sm:text-sm font-bold border-b-2 transition-all ${
                  modalTab === "inventory"
                    ? "border-emerald-600 text-emerald-600"
                    : "border-transparent text-muted hover:text-foreground"
                }`}
              >
                Inventaire
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-1">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/30 text-rose-600 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* ONGLET 1 : INFORMATIONS DE BASE */}
              {modalTab === "basic" && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Section Image du produit (Fidèle à la Capture 4) */}
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-2">
                      Image du produit
                    </label>
                    
                    <div className="p-4 rounded-2xl border border-border bg-surface-hover/20">
                      <div className="flex flex-col sm:flex-row items-center gap-5">
                        {/* À gauche : Aperçu de l'image sélectionnée dans un cadre carré en pointillés */}
                        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border-2 border-dashed border-emerald-500/40 bg-surface flex items-center justify-center overflow-hidden shrink-0 shadow-xs relative">
                          {(imagePreviewUrl || imageUrl) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={imagePreviewUrl || imageUrl}
                              alt="Aperçu du plat"
                              className="w-full h-full object-contain p-1 rounded-xl"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-muted/60">
                              <ImageIcon className="w-8 h-8 stroke-[1.5]" />
                              <span className="text-[10px] mt-1 font-medium">Aucune</span>
                            </div>
                          )}
                        </div>

                        {/* À droite : Boutons d'action */}
                        <div className="flex-1 w-full space-y-2.5">
                          {/* Input fichier caché */}
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/gif,image/webp"
                            className="hidden"
                            onChange={handleFileSelect}
                          />

                          {/* 1. Choisir une image depuis l'ordinateur */}
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isUploading}
                            className="w-full py-2.5 px-4 rounded-xl border border-border bg-surface hover:bg-surface-hover text-foreground font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isUploading ? (
                              <>
                                <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
                                <span>Upload en cours…</span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-4 h-4 text-emerald-600" />
                                <span>Choisir une image</span>
                              </>
                            )}
                          </button>

                          {/* Nom du fichier sélectionné */}
                          {selectedImageFile && (
                            <p className="text-[11px] text-emerald-600 font-semibold truncate">
                              ✓ {selectedImageFile.name}
                            </p>
                          )}

                          {/* 2. Supprimer l'image */}
                          <button
                            type="button"
                            onClick={() => {
                              setImageUrl("");
                              setImagePreviewUrl("");
                              setSelectedImageFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = "";
                            }}
                            className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
                          >
                            <X className="w-4 h-4 stroke-[2.5]" />
                            <span>Supprimer l’image</span>
                          </button>
                        </div>
                      </div>

                      {/* Mention sous la zone */}
                      <p className="text-[11px] text-muted mt-3">
                        Format recommandé: JPG ou PNG en haute résolution (1920x1080px minimum)
                      </p>
                    </div>
                  </div>

                  {/* V5.14 : branches où le produit est disponible */}
                  {branches.length > 0 && (
                    <div>
                      <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        Disponible dans les branches *
                      </label>
                      <div className="rounded-xl border border-border bg-surface p-3 space-y-2">
                        <label className="flex items-center gap-2.5 cursor-pointer text-sm font-bold text-foreground">
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-emerald-600 cursor-pointer"
                            checked={allBranchIds.every((id) => branchSlugs.includes(id))}
                            onChange={(e) => setBranchSlugs(e.target.checked ? allBranchIds : [])}
                          />
                          Toutes les branches
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border">
                          {branches.map((b) => (
                            <label
                              key={b.id}
                              className="flex items-center gap-2.5 cursor-pointer text-sm font-semibold text-foreground"
                            >
                              <input
                                type="checkbox"
                                className="w-4 h-4 accent-emerald-600 cursor-pointer"
                                checked={branchSlugs.includes(b.id)}
                                onChange={(e) =>
                                  setBranchSlugs((prev) =>
                                    e.target.checked
                                      ? allBranchIds.filter((id) => id === b.id || prev.includes(id))
                                      : prev.filter((id) => id !== b.id)
                                  )
                                }
                              />
                              <span className="truncate">{b.name}</span>
                              {!b.isActive && (
                                <span className="text-[10px] font-bold uppercase text-muted">(inactive)</span>
                              )}
                            </label>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-muted mt-1.5">
                        Le produit reste visible sur l’accueil ; le client ne peut le commander que dans les branches cochées.
                      </p>
                    </div>
                  )}

                  {/* Nom du produit */}
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1.5">
                      Nom du produit *
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Classic Cheeseburger, Tacos Maxi..."
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                      autoFocus
                    />
                  </div>

                  {/* Catégorie */}
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1.5">
                      Catégorie *
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="" disabled>Sélectionner une catégorie</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Ordre d'affichage sur la page d'accueil (V5.10) */}
                  <div>
                    <label htmlFor="product-display-order" className="text-xs font-semibold text-foreground block mb-1.5">
                      Ordre d&apos;affichage
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="product-display-order"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={DISPLAY_ORDER_MAX}
                        step={1}
                        placeholder="Ex : 1"
                        value={displayOrder}
                        onChange={(e) => setDisplayOrder(e.target.value)}
                        className="w-full sm:w-32 px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDisplayOrder(
                              String(nextDisplayOrder(products.filter((p) => p.id !== editingProduct?.id)))
                            )
                          }
                          className="px-3 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors"
                        >
                          Mettre en dernier
                        </button>
                        {displayOrder !== "" && (
                          <button
                            type="button"
                            onClick={() => setDisplayOrder("")}
                            className="px-3 py-2 rounded-xl border border-border text-xs font-semibold text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                          >
                            Effacer
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted mt-1.5 leading-relaxed">
                      1 = affiché en premier sur la page d&apos;accueil, 2 = en deuxième, etc. Laissé vide, le
                      produit s&apos;affiche après les produits numérotés.
                    </p>
                    {(() => {
                      const n = normalizeDisplayOrder(displayOrder);
                      if (displayOrder.trim() !== "" && n === null) {
                        return (
                          <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                            Indiquez un nombre entier entre 1 et {DISPLAY_ORDER_MAX}.
                          </p>
                        );
                      }
                      const same = n === null ? [] : products.filter((p) => p.id !== editingProduct?.id && p.display_order === n);
                      if (same.length === 0) return null;
                      return (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 leading-relaxed">
                          Le n°{n} est déjà utilisé par « {same.map((p) => p.name).join(" », « ")} ». Les produits
                          ayant le même numéro s&apos;affichent l&apos;un après l&apos;autre, le plus ancien en
                          premier.
                        </p>
                      );
                    })()}
                  </div>

                  {/* Prix & Promotion */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-foreground block mb-1.5">
                        Prix ({symbol}) <span className="font-normal text-muted">(facultatif)</span>
                      </label>
                      <input
                        type="number"
                        min="50"
                        step="50"
                        inputMode="numeric"
                        placeholder="Laisser vide = aucun prix affiché"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1.5">
                        <span>En promotion ?</span>
                        <input
                          type="checkbox"
                          checked={isPromotion}
                          onChange={(e) => setIsPromotion(e.target.checked)}
                          className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        placeholder="Prix promo"
                        disabled={!isPromotion}
                        value={promotionPrice || ""}
                        onChange={(e) => setPromotionPrice(Number(e.target.value) || 0)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1.5">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Ingrédients, recette, accompagnements..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                    />
                    <TranslationsEditor
                      key={editingProduct?.id ?? "new"}
                      id="product-description-translation"
                      settings={settings}
                      original={description}
                      translations={descriptionTranslations}
                      max={2000}
                      disabled={false}
                      onChange={setDescriptionTranslations}
                    />
                  </div>
                </div>
              )}

              {/* ONGLET 2 : VARIANTES */}
              {modalTab === "variants" && (
                <div className="space-y-4 animate-in fade-in duration-150 py-2">
                  <div className="p-4 rounded-2xl bg-surface-hover/40 border border-border space-y-2">
                    <p className="text-xs font-bold text-foreground">
                      Variantes associées à ce produit
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      Les groupes de variantes (Sauces, Tailles, Suppléments, etc.) configurés dans l’onglet{" "}
                      <strong className="text-emerald-600 font-semibold">Variations</strong> et assignés à cette catégorie s’appliqueront automatiquement à ce plat.
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      <strong className="text-foreground">Ordre sur la fiche du produit :</strong> donnez un rang à
                      chaque variante (1 = affichée en premier). Cet ordre ne concerne que ce produit. Les variantes
                      sans rang s’affichent après, dans l’ordre par défaut.
                    </p>
                  </div>

                  {applicableVariations.length > 1 && (
                    <p className="text-[11px] text-muted px-1">
                      <span className="font-bold text-foreground">Aperçu de l’ordre : </span>
                      {orderedVariations.map((v) => v.title).join(" → ")}
                    </p>
                  )}

                  {/* Liste des variantes actives pour la catégorie sélectionnée */}
                  <div className="space-y-3">
                    {applicableVariations.length > 0 ? (
                      applicableVariations.map((v) => {
                        const rawRank = variantRanks[v.id] ?? "";
                        const rankInvalid = rawRank.trim() !== "" && normalizeVariationRank(rawRank) === null;
                        return (
                          <div
                            key={v.id}
                            className="p-3.5 rounded-xl bg-surface border border-border space-y-2"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-bold text-xs uppercase text-foreground flex items-center gap-1.5 min-w-0">
                                <span className="truncate">{v.title}</span>
                                {v.isRequired && (
                                  <span
                                    className="inline-block w-2 h-2 rounded-full bg-red-500 shrink-0"
                                    title="Requis"
                                    aria-label="Requis"
                                  />
                                )}
                                {!v.isRequired && (
                                  <span className="text-[10px] text-muted normal-case font-normal">Facultatif</span>
                                )}
                              </span>
                              <label className="flex items-center gap-2 shrink-0 text-[11px] font-bold text-muted">
                                Rang
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={1}
                                  max={VARIATION_ORDER_MAX}
                                  step={1}
                                  placeholder="—"
                                  value={rawRank}
                                  onChange={(e) => {
                                    setVariantRanks((prev) => ({ ...prev, [v.id]: e.target.value }));
                                    setFormError("");
                                  }}
                                  aria-label={`Rang d’affichage de la variante ${v.title}`}
                                  aria-invalid={rankInvalid}
                                  className={`w-16 px-2 py-1.5 rounded-lg border bg-surface text-foreground text-sm text-center font-bold focus:outline-none focus:ring-2 ${
                                    rankInvalid
                                      ? "border-red-500 focus:ring-red-500/30"
                                      : "border-border focus:ring-emerald-600/40 focus:border-emerald-600"
                                  }`}
                                />
                              </label>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {v.options.map((opt) => (
                                <span
                                  key={opt.id}
                                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200"
                                >
                                  {opt.name}
                                  {opt.price > 0 && ` (+${formatAmount(opt.price)})`}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-xs text-muted text-center py-6">
                        Aucune variation assignée à cette catégorie pour le moment. Vous pouvez en créer dans l’onglet Variations.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* ONGLET 3 : INVENTAIRE */}
              {modalTab === "inventory" && (
                <div className="space-y-4 animate-in fade-in duration-150 py-2">
                  <div className="p-4 rounded-2xl bg-surface border border-border space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold text-foreground">
                          Disponibilité du plat
                        </h4>
                        <p className="text-[11px] text-muted mt-0.5">
                          Définissez si ce plat peut être commandé par les clients sur le site.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsAvailable(!isAvailable)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-xs ${
                          isAvailable
                            ? "bg-emerald-600 text-white"
                            : "bg-rose-600 text-white"
                        }`}
                      >
                        {isAvailable ? "En stock (Disponible)" : "En rupture (Indisponible)"}
                      </button>
                    </div>

                    <div className="pt-3 border-t border-border flex items-center justify-between text-xs">
                      <span className="text-muted">Quantité estimée en stock :</span>
                      <span className="font-mono font-bold text-foreground">
                        {isAvailable ? "999999 En stock" : "0 (Rupture)"}
                      </span>
                    </div>
                  </div>

                  <ProductScheduleEditor
                    value={schedule}
                    branches={branches.filter((b) => branchSlugs.includes(b.id))}
                    onChange={(next) => {
                      setSchedule(next);
                      setFormError("");
                    }}
                  />
                </div>
              )}

              {/* Boutons d'action (Style Capture 4 : Annuler + Bouton vert foncé Mettre à jour) */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-border text-muted hover:text-foreground text-sm font-semibold transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-md shadow-emerald-900/20 transition-colors"
                >
                  {editingProduct ? "Mettre à jour" : "Ajouter un Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmation de Suppression */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-surface border border-border rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-200 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 mx-auto flex items-center justify-center border border-rose-500/20">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-foreground">
                Supprimer ce plat ?
              </h3>
              <p className="text-xs text-muted">
                Êtes-vous sûr de vouloir supprimer le plat{" "}
                <strong className="text-foreground">
                  « {deletingProduct.name} »
                </strong>{" "}
                du menu ?
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeletingProduct(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-border text-muted hover:text-foreground text-sm font-semibold transition-colors"
              >
                Annuler
              </button>
              <button
                onClick={() => {
                  onDeleteProduct(deletingProduct.id);
                  setDeletingProduct(null);
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-md shadow-rose-600/20 transition-colors"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Bibliothèque d'images - supprimée, remplacée par upload direct */}

    </div>
  );
}
