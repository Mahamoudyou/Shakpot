"use client";

import { useState, useMemo } from "react";
import { Search } from "lucide-react";
import { Product } from "@/types";
import { useRestaurantData } from "@/lib/context/RestaurantContext";
import { ProductCard } from "./ProductCard";
import { ProductModal } from "./ProductModal";
import { useI18n } from "@/lib/i18n/useI18n";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useHomeContent } from "@/lib/useHomeContent";
import { localized } from "@/lib/translations";

// Disposition de la liste des plats selon le thème (Paramètres → Apparence)
const LAYOUT_GRID_CLASSES = {
  modern: "grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4",
  minimal: "grid grid-cols-1 lg:grid-cols-2 gap-x-10 max-w-5xl mx-auto",
  grid: "grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 lg:grid-cols-4",
} as const;

export function MenuSection() {
  const { categories, products, isHydrated, dataSource } = useRestaurantData();
  const { t, language } = useI18n();
  const { text } = useHomeContent();
  const { settings } = useSiteSettings();
  const layout = settings.layoutTheme;
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // En mode Supabase, attendre les données réelles avant d'afficher le menu
  const isLoadingMenu = dataSource === "supabase" && !isHydrated;

  // Trier les catégories selon l'ordre d'affichage (display_order)
  const sortedCategories = useMemo(() => {
    return [...categories].sort((a, b) => a.display_order - b.display_order);
  }, [categories]);

  // Filtrage des produits selon la catégorie active et la recherche
  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      // 1. Filtre par catégorie
      const matchesCategory =
        activeCategory === "all" || product.category_id === activeCategory;

      // 2. Filtre par recherche (titre ou description)
      const searchLower = searchQuery.toLowerCase();
      const matchesSearch =
        product.name.toLowerCase().includes(searchLower) ||
        (product.description || "").toLowerCase().includes(searchLower) ||
        localized("", product.description_translations, language).toLowerCase().includes(searchLower);

      return matchesCategory && matchesSearch;
    });
  }, [products, activeCategory, searchQuery, language]);

  const menuTitle = text("menu_title");
  const menuSubtitle = text("menu_subtitle");

  return (
    <section id="menu" data-layout-theme={layout} className={`scroll-mt-16 py-16 md:py-24 ${layout === "minimal" ? "bg-background" : "bg-surface-hover"}`}>
      <div className="container mx-auto px-4">

        {/* En-tête de section */}
        {(menuTitle || menuSubtitle) && (
        <div className="text-center mb-12">
          {menuTitle && (
          <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">
            {menuTitle}
          </h2>
          )}
          {menuSubtitle && (
          <p className="text-muted max-w-2xl mx-auto whitespace-pre-line">
            {menuSubtitle}
          </p>
          )}
        </div>
        )}

        {/* Outils de recherche et filtrage */}
        <div className="max-w-4xl mx-auto mb-12 space-y-6">

          {/* Barre de recherche */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-5 w-5 text-muted" />
            </div>
            <input
              type="text"
              placeholder={text("menu_search")}
              aria-label={t.menu.searchPlaceholder}
              className="block w-full pl-12 pr-4 py-4 bg-surface border border-border rounded-full text-foreground placeholder-muted focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent shadow-sm transition-all"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {/* Filtres par catégories (Scroll horizontal sur mobile) */}
          <div className="flex overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-hide gap-3">
            {/* Bouton Tous */}
            <button
              type="button"
              onClick={() => setActiveCategory("all")}
              className={`whitespace-nowrap shrink-0 px-6 py-2.5 rounded-full font-medium transition-colors border touch-manipulation select-none cursor-pointer ${
                activeCategory === "all"
                  ? "bg-primary-600 text-on-primary border-primary-600 shadow-md"
                  : "bg-surface text-muted border-border hover:bg-border/50"
              }`}
            >
              {text("menu_all")}
            </button>

            {/* Catégories dynamiques respectant le nouvel ordre d'affichage */}
            {sortedCategories.map((category) => (
              <button
                type="button"
                key={category.id}
                onClick={() => setActiveCategory(category.id)}
                className={`whitespace-nowrap shrink-0 px-6 py-2.5 rounded-full font-medium transition-colors border touch-manipulation select-none cursor-pointer ${
                  activeCategory === category.id
                    ? "bg-primary-600 text-on-primary border-primary-600 shadow-md"
                    : "bg-surface text-muted border-border hover:bg-border/50"
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>

        {/* Grille des plats */}
        {isLoadingMenu ? (
          <div
            className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4"
            aria-busy="true"
            aria-label={t.menu.loading}
          >
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="bg-surface rounded-2xl border border-border overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-muted/20" />
                <div className="p-3.5 sm:p-5 space-y-2">
                  <div className="h-4 rounded bg-muted/20 w-3/4" />
                  <div className="h-3 rounded bg-muted/15 w-full" />
                  <div className="h-3 rounded bg-muted/15 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className={LAYOUT_GRID_CLASSES[layout]}>
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                variant={layout}
                product={product}
                onSelect={(p) => setSelectedProduct(p)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-surface rounded-2xl border border-border border-dashed">
            <div className="text-5xl mb-4">🔍</div>
            <h3 className="text-xl font-bold text-foreground mb-2">
              {t.menu.noResults}
            </h3>
            <p className="text-muted">
              {searchQuery
                ? t.menu.noResultsSearch(searchQuery)
                : t.menu.noResultsCategory}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveCategory("all");
              }}
              className="mt-6 px-6 py-2 bg-primary-100 text-primary-700 rounded-full font-medium hover:bg-primary-200 transition-colors"
            >
              {t.menu.resetSearch}
            </button>
          </div>
        )}

        {/* Modale Fiche Produit Interactive (remontée à chaque produit pour repartir d'un état vierge) */}
        {selectedProduct && (
          <ProductModal
            key={selectedProduct.id}
            product={products.find((p) => p.id === selectedProduct.id) ?? selectedProduct}
            isOpen
            onClose={() => setSelectedProduct(null)}
          />
        )}

      </div>
    </section>
  );
}
