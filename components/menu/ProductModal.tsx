"use client";

import { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { X, Plus, Minus, MapPin, ShoppingBag, Check, AlertCircle, Lock } from "lucide-react";
import { Product, SelectedOption, VariationGroup } from "@/types";
import { useCart } from "@/lib/context/CartContext";
import { useRestaurantData } from "@/lib/context/RestaurantContext";
import { BRANCHES } from "@/data/deliveryZones";

interface ProductModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
}

// Vérifie si un groupe de variation correspond aux sauces
function isSauceGroup(group: VariationGroup): boolean {
  return group.title.toLowerCase().includes("sauce");
}

// Petit point rouge indicateur de champ requis
function RequiredDot() {
  return (
    <span
      className="inline-block w-2 h-2 rounded-full bg-red-500 shrink-0"
      title="Champ requis"
      aria-label="Requis"
    />
  );
}

export function ProductModal({ product, isOpen, onClose }: ProductModalProps) {
  const { addItem, lockedBranch } = useCart();
  const { variations } = useRestaurantData();

  // Le composant est remonté pour chaque produit (key={product.id} dans MenuSection) :
  // l'état initial ci-dessous correspond donc toujours à une fiche vierge.
  // Si une commande est déjà en cours (lockedBranch), sa branche est conservée automatiquement.
  const [quantity, setQuantity] = useState(1);
  const [selectedBranch, setSelectedBranch] = useState(() => lockedBranch?.id ?? "");
  const [singleSelections, setSingleSelections] = useState<Record<string, string>>({});
  const [optionQuantities, setOptionQuantities] = useState<Record<string, number>>({});
  const [isAdded, setIsAdded] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Groupes de variations dynamiques correspondant à la catégorie de ce produit
  const productVariations: VariationGroup[] = useMemo(() => {
    if (!product) return [];
    return variations.filter((v) => {
      return (
        !v.categoryIds ||
        v.categoryIds.length === 0 ||
        v.categoryIds.includes(product.category_id)
      );
    });
  }, [variations, product]);

  // Bloquer le défilement de la page tant que la fiche est ouverte
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  if (!isOpen || !product) return null;

  const isAvailable = product.is_available !== false;

  // Calcul du prix unitaire dynamique avec les prix réels des variations + règle des sauces
  // Prix de base : prix promotionnel uniquement si la promotion est active (règle identique au serveur)
  let currentBasePrice =
    product.is_promotion && product.promotion_price ? product.promotion_price : product.price;
  let singleExtras = 0;

  productVariations.forEach((group) => {
    if (group.type === "single") {
      const selectedId = singleSelections[group.id];
      const opt = group.options.find((o) => o.id === selectedId);
      if (opt) {
        if (opt.basePrice !== undefined && opt.basePrice > 0) {
          currentBasePrice = opt.basePrice;
        } else if (opt.price && opt.price > 0) {
          singleExtras += opt.price;
        }
      }
    }
  });

  // Calcul des suppléments multiples :
  // - Pour les SAUCES : 2 unités totales gratuites (2 sauces différentes x1 ou 1 sauce x2), puis 50 FDJ par unité à partir de la 3e
  // - Pour les autres extras : prix unitaire * quantité
  let quantityExtrasTotal = 0;
  productVariations.forEach((group) => {
    if (group.type !== "single") {
      if (isSauceGroup(group)) {
        let totalSauceUnits = 0;
        group.options.forEach((opt) => {
          const key = `${group.id}_${opt.id}`;
          totalSauceUnits += optionQuantities[key] || 0;
        });
        if (totalSauceUnits > 2) {
          quantityExtrasTotal += (totalSauceUnits - 2) * 50;
        }
      } else {
        group.options.forEach((opt) => {
          const key = `${group.id}_${opt.id}`;
          const qty = optionQuantities[key] || 0;
          if (qty > 0 && opt.price) {
            quantityExtrasTotal += opt.price * qty;
          }
        });
      }
    }
  });

  const unitPrice = currentBasePrice + singleExtras + quantityExtrasTotal;
  const totalPrice = unitPrice * quantity;

  // Gestion du clic sur une branche (verrouillage strict si panier non vide)
  const handleSelectBranch = (branchId: string) => {
    if (lockedBranch && lockedBranch.id !== branchId) {
      setValidationError(
        `Tous les articles d'une même commande doivent provenir du même restaurant (${lockedBranch.name}). Veuillez supprimer la commande N°1 dans votre panier pour pouvoir modifier le restaurant.`
      );
      return;
    }
    setSelectedBranch(branchId);
    setValidationError(null);
  };

  // Gestion sélection option unique
  const handleSelectSingle = (groupId: string, optionId: string) => {
    setValidationError(null);
    setSingleSelections((prev) => ({
      ...prev,
      [groupId]: optionId,
    }));
  };

  // Gestion quantité option multiple (20 max pour les sauces, 10 pour les autres extras ; le serveur plafonne à 20)
  const handleUpdateOptionQuantity = (groupId: string, optionId: string, delta: number) => {
    setValidationError(null);
    const group = productVariations.find((g) => g.id === groupId);
    const isSauce = group ? isSauceGroup(group) : false;
    const key = `${groupId}_${optionId}`;

    setOptionQuantities((prev) => {
      const current = prev[key] || 0;
      const next = current + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return {
        ...prev,
        [key]: Math.min(next, isSauce ? 20 : 10),
      };
    });
  };

  // Validation et ajout au panier
  const handleAddToCart = () => {
    setValidationError(null);

    // 1. Vérification de disponibilité du plat
    if (!isAvailable) {
      setValidationError("Ce plat est actuellement en rupture de stock et ne peut pas être commandé.");
      return;
    }

    // 2. Vérification de la branche
    if (!selectedBranch) {
      setValidationError("Veuillez choisir dans quelle branche préparer votre commande.");
      return;
    }

    const branchObj = BRANCHES.find((b) => b.id === selectedBranch);
    if (!branchObj) {
      setValidationError("Veuillez sélectionner une branche valide.");
      return;
    }

    // Double protection sur la branche verrouillée du panier
    if (lockedBranch && lockedBranch.id !== branchObj.id) {
      setValidationError(
        `Tous les articles d'une même commande doivent provenir du même restaurant (${lockedBranch.name}). Veuillez supprimer la commande N°1 dans votre panier pour pouvoir modifier le restaurant.`
      );
      return;
    }

    // 3. Vérification des variations requises
    const missingRequiredGroups: string[] = [];
    productVariations.forEach((group) => {
      if (group.isRequired) {
        if (group.type === "single") {
          const sel = singleSelections[group.id];
          if (!sel) {
            missingRequiredGroups.push(group.title);
          }
        } else {
          const hasSelected = group.options.some((opt) => {
            const key = `${group.id}_${opt.id}`;
            return (optionQuantities[key] || 0) > 0;
          });
          if (!hasSelected) {
            missingRequiredGroups.push(group.title);
          }
        }
      }
    });

    if (missingRequiredGroups.length > 0) {
      setValidationError(
        `Veuillez sélectionner votre choix pour : « ${missingRequiredGroups.join(", ")} » avant d'ajouter au panier.`
      );
      return;
    }

    // Construire la liste des options choisies
    const selectedOptionsList: SelectedOption[] = [];

    productVariations.forEach((group) => {
      if (group.type === "single") {
        const selId = singleSelections[group.id];
        const opt = group.options.find((o) => o.id === selId);
        if (opt) {
          selectedOptionsList.push({
            groupId: group.id,
            groupTitle: group.title,
            optionId: opt.id,
            name: opt.name,
            price: opt.price || 0,
            quantity: 1,
          });
        }
      } else if (isSauceGroup(group)) {
        // Calcul unité par unité : 2 premières unités gratuites, 50 FDJ à partir de la 3e
        let sauceUnitCounter = 0;
        group.options.forEach((opt) => {
          const key = `${group.id}_${opt.id}`;
          const qty = optionQuantities[key] || 0;
          if (qty > 0) {
            let optExtraTotal = 0;
            for (let i = 0; i < qty; i++) {
              sauceUnitCounter += 1;
              if (sauceUnitCounter > 2) {
                optExtraTotal += 50;
              }
            }
            selectedOptionsList.push({
              groupId: group.id,
              groupTitle: group.title,
              optionId: opt.id,
              name: opt.name,
              price: qty > 0 ? Math.round(optExtraTotal / qty) : 0,
              extraTotal: optExtraTotal,
              quantity: qty,
            });
          }
        });
      } else {
        group.options.forEach((opt) => {
          const key = `${group.id}_${opt.id}`;
          const qty = optionQuantities[key] || 0;
          if (qty > 0) {
            selectedOptionsList.push({
              groupId: group.id,
              groupTitle: group.title,
              optionId: opt.id,
              name: opt.name,
              price: opt.price || 0,
              extraTotal: (opt.price || 0) * qty,
              quantity: qty,
            });
          }
        });
      }
    });

    const result = addItem({
      product: {
        ...product,
        price: currentBasePrice,
      },
      quantity,
      branch: {
        id: branchObj.id,
        name: branchObj.name,
      },
      selectedOptions: selectedOptionsList,
      unitPrice,
    });

    if (!result.ok) {
      setValidationError(
        result.error ||
          "Impossible d'ajouter ce produit : tous les articles doivent provenir de la même branche."
      );
      return;
    }

    setIsAdded(true);

    setTimeout(() => {
      onClose();
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 md:p-8 animate-in fade-in duration-200">
      {/* Arrière-plan assombri */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Boîte Modale */}
      <div className="relative w-full max-w-lg bg-surface rounded-3xl shadow-2xl border border-border overflow-hidden z-10 flex flex-col max-h-[92dvh] animate-in zoom-in-95 duration-200">
        
        {/* En-tête avec Image du Produit */}
        <div className={`relative aspect-[16/10] w-full bg-muted/20 overflow-hidden shrink-0 ${
          !isAvailable ? "grayscale-[40%]" : ""
        }`}>
          {product.image_url ? (
            <Image
              src={product.image_url}
              alt={product.name}
              fill
              sizes="(max-width: 768px) 100vw, 512px"
              className="object-cover pointer-events-none select-none"
              priority
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-6xl pointer-events-none select-none">
              🍔
            </div>
          )}

          {/* Dégradé pour lisibilité */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-transparent to-black/30" />

          {/* Bouton Fermer */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 z-20 w-10 h-10 rounded-full bg-surface/85 backdrop-blur-md border border-border text-foreground hover:bg-surface flex items-center justify-center shadow-lg transition-transform active:scale-95 touch-manipulation select-none cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Badges en haut à gauche */}
          <div className="absolute top-4 left-4 flex flex-col gap-1.5 items-start">
            {product.is_promotion && (
              <div className="bg-primary-600 text-white text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-md">
                Offre Spéciale
              </div>
            )}
            {!isAvailable && (
              <div className="bg-rose-600 text-white text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-md">
                Rupture de stock
              </div>
            )}
          </div>
        </div>

        {/* Corps de la Fiche Produit (Scrollable) */}
        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain space-y-6 flex-1">
          
          {/* Titre & Description */}
          <div>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-black text-foreground">
                  {product.name}
                </h3>
                <span className={`inline-block text-xs font-bold mt-1 ${
                  isAvailable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                }`}>
                  {isAvailable ? "● En stock" : "● Rupture de stock (Indisponible)"}
                </span>
              </div>
              <div className="text-right">
                <p className="text-xl font-black text-primary-600">
                  {currentBasePrice.toLocaleString("fr-FR")} FDJ
                </p>
              </div>
            </div>
            <p className="text-sm text-muted mt-2 leading-relaxed">
              {product.description}
            </p>
          </div>

          {/* Message clair si rupture de stock */}
          {!isAvailable && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>Ce produit est actuellement en rupture de stock et ne peut pas être ajouté au panier.</span>
            </div>
          )}

          {/* Choix de la Branche (avec point rouge et verrouillage mono-branche) */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-primary-600" />
                <span>Dans quelle branche ?</span>
                <RequiredDot />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {BRANCHES.map((branch) => {
                const isSelected = selectedBranch === branch.id;
                const isDisabled = Boolean(lockedBranch && lockedBranch.id !== branch.id);
                return (
                  <button
                    key={branch.id}
                    type="button"
                    aria-disabled={isDisabled}
                    onClick={() => handleSelectBranch(branch.id)}
                    className={`py-3 px-2 rounded-xl border text-center transition-all text-xs font-bold flex items-center justify-center gap-1 ${
                      isDisabled
                        ? "border-border bg-surface-hover/50 text-muted opacity-45 cursor-not-allowed"
                        : isSelected
                        ? "border-primary-600 bg-primary-50 dark:bg-primary-950/40 text-primary-600 shadow-sm ring-2 ring-primary-500/30 cursor-pointer"
                        : "border-border hover:bg-surface-hover text-foreground hover:border-primary-500/40 cursor-pointer"
                    }`}
                  >
                    {isDisabled && <Lock className="w-3 h-3 shrink-0" />}
                    <span className="tracking-wide">{branch.name}</span>
                  </button>
                );
              })}
            </div>

            {lockedBranch && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-500/30 rounded-xl px-3 py-2 mt-2.5 leading-relaxed">
                Tous les articles d&apos;une même commande doivent provenir du même restaurant (<strong>{lockedBranch.name}</strong>). Pour changer de restaurant, veuillez aller supprimer la commande N°1 dans votre panier.
              </p>
            )}
          </div>

          {/* Groupes de Variations dynamiques reliés à ce produit */}
          {productVariations.map((group) => {
            const isSauce = isSauceGroup(group);
            return (
              <div key={group.id} className="space-y-2.5">
                {/* Titre avec point rouge si requis, ou mention Facultatif */}
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <span>{group.title}</span>
                    {group.isRequired && <RequiredDot />}
                  </label>
                  {!group.isRequired && (
                    <span className="text-[10px] text-muted font-medium">
                      (Facultatif)
                    </span>
                  )}
                </div>

                {/* Choix affichés horizontalement (SANS prix entre parenthèses) */}
                <div className="flex flex-wrap gap-2">
                  {group.type === "single"
                    ? group.options.map((opt) => {
                        const isSelected = singleSelections[group.id] === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectSingle(group.id, opt.id)}
                            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-all flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? "border-primary-600 bg-primary-50 dark:bg-primary-950/40 text-primary-600 font-bold shadow-sm ring-1 ring-primary-500"
                                : "border-border bg-surface hover:bg-surface-hover text-muted hover:text-foreground"
                            }`}
                          >
                            <span>{opt.name}</span>
                          </button>
                        );
                      })
                    : group.options.map((opt) => {
                        const key = `${group.id}_${opt.id}`;
                        const qty = optionQuantities[key] || 0;
                        const isSelected = qty > 0;

                        return (
                          <div
                            key={opt.id}
                            className={`rounded-xl border transition-all text-xs sm:text-sm flex items-center overflow-hidden ${
                              isSelected
                                ? "border-primary-600 bg-primary-50/80 dark:bg-primary-950/40 text-foreground font-semibold shadow-sm ring-1 ring-primary-500"
                                : "border-border bg-surface hover:bg-surface-hover text-muted hover:text-foreground"
                            }`}
                          >
                            {!isSelected ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateOptionQuantity(group.id, opt.id, 1)
                                }
                                className="px-3 py-2 flex items-center gap-1.5 hover:text-foreground transition-colors cursor-pointer"
                              >
                                <span>{opt.name}</span>
                              </button>
                            ) : (
                              <div className="px-2.5 py-1.5 flex items-center gap-2">
                                <span className="text-foreground">{opt.name}</span>

                                {/* Boutons de contrôle de quantité + et - (zone tactile optimisée mobile) */}
                                <div className="flex items-center gap-1.5 bg-surface border border-border rounded-lg p-0.5 ml-1 shadow-xs">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateOptionQuantity(group.id, opt.id, -1)
                                    }
                                    className="w-8 h-8 sm:w-7 sm:h-7 rounded-md flex items-center justify-center text-muted hover:text-red-500 hover:bg-surface-hover transition-colors cursor-pointer touch-manipulation select-none"
                                    aria-label={`Diminuer ${opt.name}`}
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="w-5 text-center font-black text-xs text-primary-600 select-none">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateOptionQuantity(group.id, opt.id, 1)
                                    }
                                    disabled={!isSauce && qty >= 10}
                                    className="w-8 h-8 sm:w-7 sm:h-7 rounded-md flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover transition-colors disabled:opacity-30 cursor-pointer touch-manipulation select-none"
                                    aria-label={`Augmenter ${opt.name}`}
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                </div>
              </div>
            );
          })}

        </div>

        {/* Pied de la Fiche Produit : Quantité, Alertes et Bouton d'Action */}
        <div className="p-5 border-t border-border bg-surface-hover/50 flex flex-col gap-4">
          
          {/* Alerte de validation */}
          {validationError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2 animate-in zoom-in-95 duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            {/* Sélecteur de Quantité du Plat */}
            <div className="flex items-center gap-3 bg-surface border border-border rounded-full p-1.5 shadow-sm">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1 || !isAvailable}
                className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-40 transition-colors cursor-pointer"
                aria-label="Diminuer la quantité"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-6 text-center font-bold text-foreground text-sm">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                disabled={!isAvailable}
                className="w-8 h-8 rounded-full flex items-center justify-center text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-40 transition-colors cursor-pointer"
                aria-label="Augmenter la quantité"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Total Dynamique */}
            <div className="text-right">
              <p className="text-xs text-muted">Total estimé</p>
              <p className="text-2xl font-black text-foreground">
                {totalPrice.toLocaleString("fr-FR")} <span className="text-primary-600 text-base font-bold">FDJ</span>
              </p>
            </div>
          </div>

          {/* Bouton Ajouter au Panier (Désactivé si rupture de stock) */}
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={!isAvailable || isAdded}
            className={`w-full py-4 px-6 rounded-2xl font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-xl transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${
              !isAvailable
                ? "bg-muted text-muted-foreground shadow-none"
                : isAdded
                ? "bg-emerald-600 text-white shadow-emerald-600/25"
                : "bg-primary-600 hover:bg-primary-700 text-white shadow-primary-600/25"
            }`}
          >
            {!isAvailable ? (
              <span>RUPTURE DE STOCK (INDISPONIBLE)</span>
            ) : isAdded ? (
              <>
                <Check className="w-5 h-5 animate-in zoom-in-50 duration-200" />
                <span>AJOUTÉ AU PANIER !</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-5 h-5" />
                <span>AJOUTER AU PANIER</span>
                <span className="bg-white/20 px-2.5 py-0.5 rounded-full text-xs font-semibold ml-1">
                  {totalPrice.toLocaleString("fr-FR")} FDJ
                </span>
              </>
            )}
          </button>

        </div>

      </div>
    </div>
  );
}
