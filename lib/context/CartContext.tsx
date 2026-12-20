"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { CartItem, Product, SelectedOption } from "@/types";
import { normalizeBranchSlug } from "@/lib/delivery";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { requestInstallAfterOrder } from "@/lib/installPrompt";

/** Branche d'un article : identifiant (slug) normalisé, nom conservé tel qu'enregistré. */
const normalizeBranch = (branch: { id: string; name: string }) => ({
  id: normalizeBranchSlug(branch.id || branch.name),
  name: branch.name,
});

interface AddToCartPayload {
  product: Product;
  quantity: number;
  branch: {
    id: string;
    name: string;
  };
  selectedOptions: SelectedOption[];
  unitPrice: number;
}

interface AddToCartResult {
  ok: boolean;
  error?: string;
}

interface CartContextType {
  items: CartItem[];
  lockedBranch: { id: string; name: string } | null;
  addItem: (payload: AddToCartPayload) => AddToCartResult;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, delta: number) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  totalItemsCount: number;
  subtotal: number;
  lastAddedItemName: string | null;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEY = "shakpot_cart";
/** Posé juste avant l'ouverture de WhatsApp : au rechargement, le panier déjà envoyé est vidé. */
export const ORDER_SENT_KEY = "shakpot_last_order_sent";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { branches } = useDelivery();
  const [items, setItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [lastAddedItemName, setLastAddedItemName] = useState<string | null>(null);

  // Charger le panier depuis le localStorage (en ignorant un panier déjà envoyé).
  // Le localStorage n'existe pas pendant le rendu serveur : la lecture doit se faire après le montage,
  // d'où la mise à jour d'état dans cet effet (synchronisation unique avec un stockage externe).
  useEffect(() => {
    let restored: CartItem[] = [];
    try {
      if (sessionStorage.getItem(ORDER_SENT_KEY) === "1") {
        localStorage.removeItem(STORAGE_KEY);
        sessionStorage.removeItem(ORDER_SENT_KEY);
        requestInstallAfterOrder(); // retour sur le site après une commande envoyée
      } else {
        const stored = localStorage.getItem(STORAGE_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : null;
        if (Array.isArray(parsed)) {
          // Les articles sans branche (très anciens paniers) sont ignorés : la branche est obligatoire
          restored = (parsed as CartItem[])
            .filter((it) => it?.branch && (it.branch.id || it.branch.name))
            .map((it) => ({ ...it, branch: normalizeBranch(it.branch) }));
        }
      }
    } catch (e) {
      console.error("Erreur de chargement du panier :", e);
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydratation unique depuis localStorage
    setItems(restored);
    setIsHydrated(true);
  }, []);

  // Sauvegarder dans le localStorage à chaque changement
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.error("Erreur de sauvegarde du panier :", e);
    }
  }, [items, isHydrated]);

  // Branche verrouillée pour la commande en cours (dès le premier article)
  // (nom actuel de la branche, même si elle a été renommée depuis l'ajout au panier)
  const cartBranch = items.length > 0 && items[0]?.branch ? normalizeBranch(items[0].branch) : null;
  const lockedBranch = cartBranch && {
    ...cartBranch,
    name: branches.find((b) => b.id === cartBranch.id)?.name ?? cartBranch.name,
  };

  const addItem = (payload: AddToCartPayload): AddToCartResult => {
    const incomingBranch = normalizeBranch(payload.branch);

    // Protection stricte : interdire tout mélange de branches dans un même panier
    if (items.length > 0 && items[0]?.branch) {
      const currentBranchId = normalizeBranchSlug(items[0].branch.id);
      if (currentBranchId && currentBranchId !== incomingBranch.id) {
        const currentBranchName = normalizeBranch(items[0].branch).name;
        return {
          ok: false,
          error: `Tous les articles d'une même commande doivent provenir du même restaurant (${currentBranchName}). Veuillez d'abord supprimer la commande N°1 dans votre panier pour pouvoir modifier de restaurant.`,
        };
      }
    }

    const newItem: CartItem = {
      id: `${payload.product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      product: payload.product,
      quantity: payload.quantity,
      branch: incomingBranch,
      selectedOptions: payload.selectedOptions,
      unitPrice: payload.unitPrice,
      totalPrice: payload.unitPrice * payload.quantity,
    };

    setItems((prev) => [...prev, newItem]);
    setLastAddedItemName(payload.product.name);

    // Réinitialiser le nom après 3 secondes
    setTimeout(() => {
      setLastAddedItemName(null);
    }, 3000);

    return { ok: true };
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const updateQuantity = (id: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return {
              ...item,
              quantity: newQty,
              totalPrice: item.unitPrice * newQty,
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const totalItemsCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = items.reduce((acc, item) => acc + item.totalPrice, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        lockedBranch,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        totalItemsCount,
        subtotal,
        lastAddedItemName,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart doit être utilisé au sein d'un CartProvider");
  }
  return context;
}
