"use client";

import { useSyncExternalStore } from "react";
import { useSiteSettings } from "@/lib/context/SiteSettingsContext";
import { getRestaurantStatus, type RestaurantStatus } from "@/lib/businessHours";

// Horloge partagée : un « tic » toutes les 20 secondes suffit pour ouvrir / fermer à l'heure pile
const TICK_MS = 20_000;
const subscribeClock = (onChange: () => void) => {
  const id = window.setInterval(onChange, TICK_MS);
  return () => window.clearInterval(id);
};
const clockSnapshot = () => Math.floor(Date.now() / TICK_MS);
const serverSnapshot = () => null;

/**
 * État ouvert / fermé du restaurant (horaires, fermeture exceptionnelle, fuseau horaire),
 * recalculé automatiquement. `null` pendant le rendu serveur (l'heure du visiteur n'est pas connue).
 */
export function useRestaurantStatus(): RestaurantStatus | null {
  const { settings } = useSiteSettings();
  const tick = useSyncExternalStore(subscribeClock, clockSnapshot, serverSnapshot);
  if (tick === null) return null;
  return getRestaurantStatus(settings, new Date(tick * TICK_MS));
}
