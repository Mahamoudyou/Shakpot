"use client";

import { useSyncExternalStore } from "react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { normalizeBranchSlug } from "@/lib/delivery";
import {
  getBranchOpening,
  getRestaurantStatus,
  type BranchOpening,
  type NextOpening,
  type RestaurantStatus,
} from "@/lib/businessHours";
import type { Dictionary } from "@/lib/i18n";

// Horloge partagée : nouvel affichage toutes les 20 secondes au plus. La vérification chaque seconde
// (sans nouvel affichage) permet d'ouvrir / fermer à l'heure pile, sans retard.
const TICK_MS = 20_000;
const subscribeClock = (onChange: () => void) => {
  const id = window.setInterval(onChange, 1_000);
  return () => window.clearInterval(id);
};
const clockSnapshot = () => Math.floor(Date.now() / TICK_MS);
const serverSnapshot = () => null;

export const useClock = (): Date | null => {
  const tick = useSyncExternalStore(subscribeClock, clockSnapshot, serverSnapshot);
  return tick === null ? null : new Date(tick * TICK_MS);
};

/**
 * État ouvert / fermé du restaurant (horaires généraux ou par branche, fermeture exceptionnelle,
 * fuseau horaire), recalculé automatiquement. `null` pendant le rendu serveur (l'heure du visiteur
 * n'est pas connue). Horaires par branche : ouvert dès qu'une branche active est ouverte.
 */
export function useRestaurantStatus(): RestaurantStatus | null {
  const { settings } = useSiteSettings();
  const { activeBranches, branchHoursEnabled } = useDelivery();
  const now = useClock();
  if (!now) return null;
  return getRestaurantStatus(settings, now, branchHoursEnabled ? activeBranches.map((b) => b.openingHours) : null);
}

/**
 * État de chaque branche à l'instant présent (V5.15). Option « horaires par branche » désactivée :
 * toutes les branches suivent les horaires généraux (écran de fermeture du site), donc « ouvertes » ici.
 */
export function useBranchOpening(): (branchId: string | null | undefined) => BranchOpening {
  const { settings } = useSiteSettings();
  const { branches, branchHoursEnabled } = useDelivery();
  const now = useClock();
  return (branchId) => {
    if (!now || !branchHoursEnabled) return { open: true };
    const slug = normalizeBranchSlug(branchId);
    const branch = branches.find((b) => b.id === slug);
    // Branche inconnue : déjà signalée par les contrôles existants
    return branch ? getBranchOpening(branch.openingHours, settings.timezone, now) : { open: true };
  };
}

/** « aujourd'hui à 17:00 », « demain à 10:00 », « Lundi à 10:00 ». */
export function nextOpeningLabel(t: Dictionary, next: NextOpening): string {
  const day = next.inDays === 0 ? t.closed.today : next.inDays === 1 ? t.closed.tomorrow : t.footer.days[next.day];
  return t.closed.nextOpening(day, next.time);
}
