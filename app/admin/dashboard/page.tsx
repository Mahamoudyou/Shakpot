"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Settings,
  LogOut,
  Layers,
  Tag,
  UtensilsCrossed,
  Sparkles,
  Store,
  CheckCircle2,
  AlertCircle,
  ClipboardList,
} from "lucide-react";
import { Category, Product, VariationGroup } from "@/types";
import { createClient } from "@/lib/supabase/client";
import { useRestaurantData, ActionResult } from "@/lib/context/RestaurantContext";
import { RESTAURANT_INFO, isSupabaseConfigured } from "@/lib/config";
import { BRANCHES } from "@/data/deliveryZones";
import { CategoriesTab } from "@/components/admin/CategoriesTab";
import { VariationsTab } from "@/components/admin/VariationsTab";
import { MenuTab } from "@/components/admin/MenuTab";
import { OrdersTab } from "@/components/admin/OrdersTab";
import { useAdminSession, canManageMenu } from "@/components/admin/AdminSession";

type MainTab = "dashboard" | "orders" | "products" | "settings";
type ProductSubTab = "categories" | "variations" | "menu";

interface Toast {
  message: string;
  kind: "success" | "error";
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const session = useAdminSession();
  const isMenuManager = canManageMenu(session?.role);

  const [activeTab, setActiveTab] = useState<MainTab>("orders");
  const [productSubTab, setProductSubTab] = useState<ProductSubTab>(
    isMenuManager ? "categories" : "menu"
  );

  // Notifications toast (succès ou erreur)
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string, kind: Toast["kind"] = "success") => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, kind });
    toastTimer.current = setTimeout(() => setToast(null), kind === "error" ? 6000 : 3000);
  };

  // Source de données unifiée et synchronisée avec le site client
  const {
    categories,
    variations,
    products,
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
  } = useRestaurantData();

  /** Affiche le résultat réel de l'opération (et non un succès présumé). */
  const report = async (operation: Promise<ActionResult>, successMessage: string) => {
    const result = await operation;
    if (result.ok) {
      showToast(successMessage);
    } else {
      showToast(result.error || "L'opération a échoué.", "error");
    }
  };

  // Déconnexion
  const handleLogout = async () => {
    try {
      if (isSupabaseConfigured()) {
        await createClient().auth.signOut();
      }
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  };

  const sidebarItems: { id: MainTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Tableau de bord", icon: LayoutDashboard },
    { id: "orders", label: "Commandes", icon: ClipboardList },
    { id: "products", label: "Produits", icon: Package },
    { id: "settings", label: "Paramètres", icon: Settings },
  ];

  const productSubTabs: { id: ProductSubTab; label: string; icon: typeof Layers; count: number }[] = [
    ...(isMenuManager
      ? [
          { id: "categories" as const, label: "Catégories", icon: Layers, count: categories.length },
          { id: "variations" as const, label: "Variations", icon: Tag, count: variations.length },
        ]
      : []),
    { id: "menu", label: "Menu", icon: UtensilsCrossed, count: products.length },
  ];

  // ==================== GESTION CATÉGORIES ====================
  const handleAddCategory = (newCat: Omit<Category, "id">) =>
    void report(addCategory(newCat), `Catégorie « ${newCat.name} » créée avec succès !`);

  const handleUpdateCategory = (updatedCat: Category) =>
    void report(updateCategory(updatedCat), `Catégorie « ${updatedCat.name} » mise à jour !`);

  const handleDeleteCategory = (categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId);
    void report(deleteCategory(categoryId), `Catégorie « ${cat?.name || ""} » supprimée.`);
  };

  // ==================== GESTION VARIATIONS ====================
  const handleAddVariation = (newVar: Omit<VariationGroup, "id">) =>
    void report(addVariation(newVar), `Variante « ${newVar.title} » ajoutée avec succès !`);

  const handleUpdateVariation = (updatedVar: VariationGroup) =>
    void report(updateVariation(updatedVar), `Variante « ${updatedVar.title} » mise à jour !`);

  const handleDeleteVariation = (variationId: string) => {
    const v = variations.find((item) => item.id === variationId);
    void report(deleteVariation(variationId), `Variante « ${v?.title || ""} » supprimée.`);
  };

  // ==================== GESTION PRODUITS / MENU ====================
  const handleAddProduct = (newProd: Omit<Product, "id">) =>
    void report(addProduct(newProd), `Plat « ${newProd.name} » ajouté au menu !`);

  const handleUpdateProduct = (updatedProd: Product) =>
    void report(updateProduct(updatedProd), `Plat « ${updatedProd.name} » mis à jour !`);

  const handleDeleteProduct = (productId: string) => {
    const p = products.find((item) => item.id === productId);
    void report(deleteProduct(productId), `Plat « ${p?.name || ""} » supprimé du menu.`);
  };

  const handleToggleAvailability = (productId: string) => {
    const p = products.find((item) => item.id === productId);
    const nextLabel = p?.is_available ? "épuisé" : "disponible";
    void report(toggleProductAvailability(productId), `Plat « ${p?.name || ""} » marqué ${nextLabel}.`);
  };

  return (
    <div className="container mx-auto px-4 py-8">

      {/* Toast de confirmation / d'erreur */}
      {toast && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          className={`fixed bottom-6 right-6 z-50 max-w-sm flex items-start gap-2.5 px-4 py-3 rounded-2xl text-white font-bold text-xs sm:text-sm shadow-2xl animate-in slide-in-from-bottom-4 duration-200 ${
            toast.kind === "error" ? "bg-rose-600" : "bg-emerald-600"
          }`}
        >
          {toast.kind === "error" ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Base de données injoignable */}
      {loadError && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-sm flex items-start gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>
            La base de données est momentanément injoignable ({loadError}). Les données affichées
            proviennent du dernier chargement réussi ; les modifications seront refusées tant que la
            connexion n&apos;est pas rétablie.
          </span>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6">

        {/* Sidebar Administrative */}
        <div className="w-full md:w-64 flex-shrink-0">
          <div className="bg-surface border border-border rounded-2xl p-4 space-y-2 sticky top-24 shadow-xs">
            <div className="px-4 pb-4 mb-2 border-b border-border">
              <p className="text-xs uppercase font-extrabold text-muted tracking-wider">
                Menu Administration
              </p>
            </div>

            <nav className="space-y-1">
              {sidebarItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                    activeTab === item.id
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                      : "text-muted hover:bg-surface-hover hover:text-foreground"
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>

            <div className="pt-4 mt-4 border-t border-border">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
              >
                <LogOut className="w-5 h-5" />
                <span>Déconnexion</span>
              </button>
            </div>
          </div>
        </div>

        {/* Zone de contenu principale */}
        <div className="flex-1 space-y-6 min-w-0">

          {/* ==================== VUE 1 : TABLEAU DE BORD (STATS) ==================== */}
          {activeTab === "dashboard" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-surface p-6 rounded-2xl border border-border">
                <h1 className="text-2xl font-black text-foreground tracking-tight">
                  Tableau de bord
                </h1>
                <p className="text-sm text-muted mt-0.5">
                  Vue d&apos;ensemble des activités et données du restaurant NAAN STOP.
                </p>
              </div>

              {/* Cartes d'indicateurs dynamiques */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-surface p-5 rounded-2xl border border-border flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted font-bold uppercase tracking-wider mb-1">
                      Total Plats
                    </p>
                    <p className="text-3xl font-black text-foreground">{products.length}</p>
                    <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                      {products.filter((p) => p.is_available).length} en stock
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                    <UtensilsCrossed className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-surface p-5 rounded-2xl border border-border flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted font-bold uppercase tracking-wider mb-1">
                      Catégories
                    </p>
                    <p className="text-3xl font-black text-foreground">{categories.length}</p>
                    <p className="text-[11px] text-muted font-semibold mt-1">
                      Organisées au menu
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center">
                    <Layers className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-surface p-5 rounded-2xl border border-border flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted font-bold uppercase tracking-wider mb-1">
                      Variations
                    </p>
                    <p className="text-3xl font-black text-foreground">{variations.length}</p>
                    <p className="text-[11px] text-muted font-semibold mt-1">
                      Groupes d&apos;options
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
                    <Tag className="w-6 h-6" />
                  </div>
                </div>

                <div className="bg-surface p-5 rounded-2xl border border-border flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted font-bold uppercase tracking-wider mb-1">
                      Promotions
                    </p>
                    <p className="text-3xl font-black text-emerald-600">
                      {products.filter((p) => p.is_promotion).length}
                    </p>
                    <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                      Offres actives
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center">
                    <Sparkles className="w-6 h-6" />
                  </div>
                </div>
              </div>

              {/* Raccourcis */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
                <div>
                  <h3 className="text-lg font-black">
                    Suivre les commandes en temps réel
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-100 mt-1">
                    Les commandes passées sur le site apparaissent instantanément dans l&apos;onglet Commandes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className="px-5 py-2.5 rounded-xl bg-white text-emerald-800 font-bold text-sm shadow-md hover:bg-emerald-50 transition-colors shrink-0"
                >
                  Voir les commandes →
                </button>
              </div>
            </div>
          )}

          {/* ==================== VUE 2 : COMMANDES ==================== */}
          {activeTab === "orders" && <OrdersTab onNotify={showToast} />}

          {/* ==================== VUE 3 : PRODUITS (ONGLETS HORIZONTAUX) ==================== */}
          {activeTab === "products" && (
            <div className="space-y-6 animate-in fade-in duration-200">

              <div className="bg-surface p-2 rounded-2xl border border-border shadow-xs">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {productSubTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProductSubTab(tab.id)}
                      className={`flex items-center gap-2.5 px-5 py-3 rounded-xl font-bold text-sm transition-all whitespace-nowrap shrink-0 ${
                        productSubTab === tab.id
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
                          : "text-muted hover:text-foreground hover:bg-surface-hover"
                      }`}
                    >
                      <tab.icon className="w-4 h-4" />
                      <span>{tab.label}</span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-extrabold ${
                          productSubTab === tab.id
                            ? "bg-white/25 text-white"
                            : "bg-muted/15 text-muted"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {!isMenuManager && (
                <p className="text-xs text-muted bg-surface p-3 rounded-xl border border-border">
                  Rôle Staff : vous pouvez marquer les plats « En stock » / « Épuisé ». La modification du
                  menu est réservée aux administrateurs.
                </p>
              )}

              {isMenuManager && productSubTab === "categories" && (
                <CategoriesTab
                  categories={categories}
                  products={products}
                  onAddCategory={handleAddCategory}
                  onUpdateCategory={handleUpdateCategory}
                  onDeleteCategory={handleDeleteCategory}
                />
              )}

              {isMenuManager && productSubTab === "variations" && (
                <VariationsTab
                  categories={categories}
                  variations={variations}
                  onAddVariation={handleAddVariation}
                  onUpdateVariation={handleUpdateVariation}
                  onDeleteVariation={handleDeleteVariation}
                />
              )}

              {(productSubTab === "menu" || !isMenuManager) && (
                <MenuTab
                  categories={categories}
                  products={products}
                  variations={variations}
                  onAddProduct={handleAddProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onToggleAvailability={handleToggleAvailability}
                  readOnly={!isMenuManager}
                />
              )}

            </div>
          )}

          {/* ==================== VUE 4 : PARAMÈTRES ==================== */}
          {activeTab === "settings" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-surface p-6 rounded-2xl border border-border">
                <h1 className="text-2xl font-black text-foreground tracking-tight">
                  Paramètres du Restaurant
                </h1>
                <p className="text-sm text-muted mt-0.5">
                  Configuration générale de l&apos;établissement NAAN STOP.
                </p>
              </div>

              <div className="bg-surface p-6 rounded-2xl border border-border space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-border">
                  <Store className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-bold text-foreground">Informations de contact</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-xs text-muted block">Nom de l&apos;établissement</span>
                    <span className="font-bold text-foreground">{RESTAURANT_INFO.fullName}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted block">Numéro principal</span>
                    <span className="font-bold text-emerald-600 font-mono">{RESTAURANT_INFO.mainPhoneDisplay}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted block">Localisation</span>
                    <span className="font-bold text-foreground">{RESTAURANT_INFO.city}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted block">Devise</span>
                    <span className="font-bold text-foreground">{RESTAURANT_INFO.currencyLabel}</span>
                  </div>
                </div>
              </div>

              <div className="bg-surface p-6 rounded-2xl border border-border space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-border">
                  <Store className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-bold text-foreground">Branches & numéros WhatsApp de commande</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  {BRANCHES.map((branch) => (
                    <div key={branch.id}>
                      <span className="text-xs text-muted block">{branch.name}</span>
                      <span className="font-bold text-emerald-600 font-mono">{branch.displayPhone}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted">
                  Ces informations sont définies dans <code>lib/config.ts</code> et{" "}
                  <code>data/deliveryZones.ts</code> (et dans les tables <code>branches</code> /{" "}
                  <code>delivery_zones</code> de Supabase pour les tarifs de livraison).
                </p>
              </div>
            </div>
          )}

        </div>
      </div>

    </div>
  );
}
