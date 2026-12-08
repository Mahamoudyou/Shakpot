"use client";

import { ShoppingBag, ChevronUp } from "lucide-react";
import { useCart } from "@/lib/context/CartContext";
import { useI18n } from "@/lib/i18n/useI18n";

export function BottomCartBar() {
  const { totalItemsCount, subtotal, setIsCartOpen } = useCart();
  const { t, price } = useI18n();

  if (totalItemsCount === 0) return null;

  return (
    <aside 
      aria-label={t.cartBar.label}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[95%] max-w-xl animate-in slide-in-from-bottom-5 duration-300"
    >
      <div className="bg-surface/95 dark:bg-neutral-900/95 backdrop-blur-md border border-border dark:border-neutral-800 rounded-2xl p-3 sm:p-3.5 shadow-2xl flex items-center justify-between gap-3 text-foreground ring-1 ring-black/5 dark:ring-white/10">
        
        {/* Résumé du Panier */}
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className="flex items-center gap-3 cursor-pointer touch-manipulation select-none text-left group flex-1 min-w-0"
        >
          <div className="relative w-11 h-11 rounded-xl bg-primary-600 text-on-primary flex items-center justify-center font-bold shadow-md shadow-primary-600/30 group-hover:scale-105 transition-transform shrink-0">
            <ShoppingBag className="w-5 h-5" />
            <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-foreground text-background text-[11px] font-black rounded-full flex items-center justify-center shadow-md">
              {totalItemsCount}
            </span>
          </div>

          <div className="truncate">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-bold text-foreground">
                {t.cartBar.myCart}
              </span>
              <span className="text-[11px] text-muted">
                ({t.common.items(totalItemsCount)})
              </span>
            </div>
            <p className="text-sm sm:text-base font-black text-primary-600 leading-tight">
              {price(subtotal)}
            </p>
          </div>
        </button>

        {/* Bouton d'action pour ouvrir le panier */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="py-2.5 px-4 sm:px-5 rounded-xl bg-primary-600 hover:bg-primary-700 text-on-primary font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-primary-600/25 transition-all transform active:scale-95 md:hover:-translate-y-0.5 cursor-pointer touch-manipulation select-none"
          >
            <span>{t.cartBar.viewCart}</span>
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>

      </div>
    </aside>
  );
}
