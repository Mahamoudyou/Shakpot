"use client";

import { Product } from "@/types";
import { useI18n } from "@/lib/i18n/useI18n";
import type { LayoutTheme } from "@/lib/siteSettings";
import { localized } from "@/lib/translations";
import { useProductSchedule } from "@/lib/useProductSchedule";

interface ProductCardProps {
  product: Product;
  onSelect?: (product: Product) => void;
  /** Thème par défaut choisi dans Paramètres → Apparence. */
  variant?: LayoutTheme;
}

export function ProductCard({ product, onSelect, variant = "modern" }: ProductCardProps) {
  const isAvailable = product.is_available !== false;
  // V5.16 : hors de ses horaires, le produit reste visible mais n'est pas commandable (≠ rupture de stock)
  const schedule = useProductSchedule().summary(product);
  const outsideHours = isAvailable && schedule?.outside === true;
  const { t, price, language } = useI18n();
  const description = localized(product.description, product.description_translations, language);
  const hasPromo = Boolean(product.is_promotion && product.promotion_price);
  // V5.13 : price === null = produit sans prix principal → aucun prix affiché (ni « 0 FDJ », ni symbole)
  const finalPrice = hasPromo ? (product.promotion_price ?? product.price) : product.price;
  const showStrikePrice = hasPromo && product.price !== null;

  const image = (emojiSize: string) =>
    product.image_url ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={product.image_url}
        alt={product.name}
        draggable={false}
        className="w-full h-full object-cover md:group-hover:scale-105 transition-transform duration-500"
      />
    ) : (
      <span className={emojiSize}>🍔</span>
    );

  // Thème « Minimal » : ligne épurée (petite image, nom, description, prix)
  if (variant === "minimal") {
    return (
      <button
        type="button"
        onClick={() => onSelect && onSelect(product)}
        className={`group w-full text-left flex items-center gap-4 py-4 px-2 sm:px-3 rounded-xl border-b border-border hover:bg-surface transition-colors cursor-pointer touch-manipulation select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
          isAvailable ? "" : "opacity-70"
        }`}
      >
        <div className={`pointer-events-none w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-xl overflow-hidden bg-muted/20 flex items-center justify-center ${isAvailable ? "" : "grayscale-[40%]"}`}>
          {image("text-2xl")}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm sm:text-base font-semibold text-foreground truncate group-hover:text-primary-600 transition-colors">
              {product.name}
            </h3>
            {product.is_promotion && (
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-primary-600">{t.product.promo}</span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted line-clamp-2 mt-0.5">{description}</p>
          {!isAvailable && (
            <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1">{t.product.outOfStock}</p>
          )}
          {outsideHours && (
            <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mt-1">{schedule?.label}</p>
          )}
        </div>
        <div className="shrink-0 text-right">
          {showStrikePrice && <p className="text-xs text-muted line-through">{price(product.price ?? 0)}</p>}
          {finalPrice !== null && (
            <p className={`text-sm sm:text-base font-bold ${hasPromo ? "text-primary-600" : "text-foreground"}`}>
              {price(finalPrice)}
            </p>
          )}
        </div>
      </button>
    );
  }

  // Thème « Grid » : tuile image avec nom et prix en surimpression
  if (variant === "grid") {
    return (
      <button
        type="button"
        onClick={() => onSelect && onSelect(product)}
        className="group relative w-full aspect-square rounded-2xl overflow-hidden bg-muted/20 text-left cursor-pointer touch-manipulation select-none active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 shadow-sm hover:shadow-xl transition-all"
      >
        <div className={`pointer-events-none absolute inset-0 flex items-center justify-center ${isAvailable ? "" : "grayscale-[60%]"}`}>
          {image("text-5xl")}
        </div>
        {product.is_promotion && (
          <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 bg-secondary-500 text-on-secondary text-[10px] sm:text-xs font-bold px-2 sm:px-3 py-0.5 sm:py-1 rounded-full uppercase tracking-wider shadow-md">
            {t.product.promo}
          </span>
        )}
        {!isAvailable && (
          <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 bg-rose-600 text-white text-[10px] sm:text-xs font-black px-2.5 py-0.5 sm:py-1 rounded-full uppercase tracking-wider shadow-md">
            {t.product.outOfStock}
          </span>
        )}
        {outsideHours && (
          <span className="pointer-events-none absolute top-2.5 right-2.5 z-10 bg-amber-600 text-white text-[10px] sm:text-xs font-bold px-2.5 py-0.5 sm:py-1 rounded-full shadow-md">
            {t.product.scheduleBadge}
          </span>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 sm:p-4 bg-gradient-to-t from-black/85 via-black/50 to-transparent text-white">
          <h3 className="text-sm sm:text-lg font-bold line-clamp-1">{product.name}</h3>
          {outsideHours && <p className="text-[11px] sm:text-xs font-semibold text-amber-200">{schedule?.label}</p>}
          {finalPrice !== null && (
            <div className="flex items-baseline gap-2">
              <span className="text-sm sm:text-base font-extrabold text-secondary-300">
                {price(finalPrice)}
              </span>
              {showStrikePrice && <span className="text-xs text-white/70 line-through">{price(product.price ?? 0)}</span>}
            </div>
          )}
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect && onSelect(product)}
      className={`group w-full text-left bg-surface rounded-2xl overflow-hidden border transition-all duration-300 flex flex-col h-full relative cursor-pointer touch-manipulation select-none active:scale-[0.98] md:hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
        isAvailable
          ? "border-border hover:border-primary-500/40 hover:shadow-xl"
          : "border-border/60 opacity-80 hover:border-rose-400/40"
      }`}
    >
      
      {/* Badge Promotion */}
      {product.is_promotion && (
        <div className="pointer-events-none select-none absolute top-2.5 left-2.5 sm:top-4 sm:left-4 z-10 bg-primary-600 text-on-primary text-[10px] sm:text-xs font-bold px-2 sm:px-3 py-0.5 sm:py-1 rounded-full uppercase tracking-wider shadow-md">
          {t.product.promo}
        </div>
      )}

      {/* Badge Statut de stock */}
      {!isAvailable ? (
        <div className="pointer-events-none select-none absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-10 bg-rose-600 text-white text-[10px] sm:text-xs font-black px-2.5 py-0.5 sm:py-1 rounded-full uppercase tracking-wider shadow-md flex items-center gap-1">
          <span>{t.product.outOfStock}</span>
        </div>
      ) : outsideHours ? (
        <div className="pointer-events-none select-none absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-10 bg-amber-600 text-white text-[10px] sm:text-xs font-bold px-2 sm:px-2.5 py-0.5 rounded-full shadow-md">
          {t.product.scheduleBadge}
        </div>
      ) : (
        <div className="pointer-events-none select-none absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-10 bg-emerald-600/90 text-white text-[10px] sm:text-xs font-bold px-2 sm:px-2.5 py-0.5 rounded-full shadow-xs backdrop-blur-xs flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          <span>{t.product.inStock}</span>
        </div>
      )}

      {/* Image */}
      <div className={`pointer-events-none select-none w-full aspect-[4/3] bg-muted/20 relative flex items-center justify-center overflow-hidden ${
        !isAvailable ? "grayscale-[40%]" : ""
      }`}>
        {product.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img 
            src={product.image_url} 
            alt={product.name}
            draggable={false}
            className="w-full h-full object-cover md:group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <span className="text-4xl md:group-hover:scale-110 transition-transform duration-500">🍔</span>
        )}
      </div>

      {/* Contenu */}
      <div className="p-3.5 sm:p-5 flex flex-col flex-1 w-full">
        <h3 className="text-sm sm:text-lg font-bold text-foreground mb-1 sm:mb-2 line-clamp-1 group-hover:text-primary-600 transition-colors">
          {product.name}
        </h3>
        
        <p className="text-xs sm:text-sm text-muted mb-2.5 sm:mb-4 line-clamp-2 flex-1">
          {description}
        </p>

        {outsideHours && (
          <p className="text-[11px] sm:text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2.5 leading-snug">
            {schedule?.label}
          </p>
        )}

        <div className="flex items-center justify-between mt-auto pt-2.5 sm:pt-4 border-t border-border w-full">
          <div className="flex flex-col">
            {product.is_promotion && product.promotion_price ? (
              <>
                {showStrikePrice && (
                  <span className="text-xs sm:text-sm text-muted line-through">
                    {price(product.price ?? 0)}
                  </span>
                )}
                <span className="text-sm sm:text-lg font-bold text-primary-600">
                  {price(product.promotion_price)}
                </span>
              </>
            ) : (
              product.price !== null && (
                <span className="text-sm sm:text-lg font-bold text-foreground">
                  {price(product.price)}
                </span>
              )
            )}
          </div>

          {/* Indicateur textuel de disponibilité */}
          <span className={`text-[11px] font-bold ${
            outsideHours
              ? "text-amber-700 dark:text-amber-400"
              : isAvailable ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
          }`}>
            {isAvailable && !outsideHours ? t.product.available : t.product.unavailable}
          </span>
        </div>
      </div>
    </button>
  );
}
