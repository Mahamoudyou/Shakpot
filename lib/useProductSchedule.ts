"use client";

import type { Product } from "@/types";
import { productAvailableInBranch } from "@/types";
import type { BranchOpening, NextOpening } from "@/lib/businessHours";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { normalizeBranchSlug } from "@/lib/delivery";
import { useI18n } from "@/lib/i18n/useI18n";
import { getWindowOpening, productWindow, windowLabel } from "@/lib/productSchedule";
import { nextOpeningLabel, useClock } from "@/lib/useRestaurantStatus";

export interface ProductScheduleSummary {
  /** Hors créneau dans toutes les branches qui proposent le produit. */
  outside: boolean;
  /** « Disponible de 10h à 15h » (horaires communs) ou mention « selon la branche ». */
  label: string;
  /** « Prochain créneau : demain à 10h » (vide si le produit est dans son créneau). */
  next: string;
}

/**
 * Disponibilité programmée à l'instant présent (V5.16), recalculée automatiquement.
 * Pendant le rendu serveur (heure inconnue), les produits sont affichés normalement.
 */
export function useProductSchedule() {
  const { settings } = useSiteSettings();
  const { activeBranches } = useDelivery();
  const { t } = useI18n();
  const now = useClock();

  const openingIn = (product: Product, branchId: string | null | undefined): BranchOpening =>
    now
      ? getWindowOpening(productWindow(product.availability_schedule, normalizeBranchSlug(branchId)), settings.timezone, now)
      : { open: true };

  const labelIn = (product: Product, branchId: string | null | undefined): string => {
    const w = productWindow(product.availability_schedule, normalizeBranchSlug(branchId));
    return w ? windowLabel(w, t) : "";
  };

  const nextLabel = (next: NextOpening | null): string =>
    next ? t.product.scheduleNext(nextOpeningLabel(t, { ...next, time: t.product.scheduleTime(next.time) })) : "";

  /** Résumé pour l'ensemble des branches du produit ; null = aucune disponibilité programmée. */
  const summary = (product: Product): ProductScheduleSummary | null => {
    if (!product.availability_schedule?.enabled) return null;
    const ids: (string | null)[] = activeBranches.filter((b) => productAvailableInBranch(product, b.id)).map((b) => b.id);
    if (ids.length === 0) ids.push(null);
    const labels = [...new Set(ids.map((id) => labelIn(product, id)))];
    const openings = ids.map((id) => openingIn(product, id));
    const outside = openings.every((o) => !o.open);
    const next = outside
      ? openings
          .map((o) => (o.open ? null : o.next))
          .filter((n): n is NextOpening => n !== null)
          .sort((a, b) => a.inDays - b.inDays || a.time.localeCompare(b.time))[0] ?? null
      : null;
    return { outside, label: labels.length === 1 ? labels[0] : t.product.scheduleVaries, next: nextLabel(next) };
  };

  return { openingIn, labelIn, nextLabel, summary };
}
