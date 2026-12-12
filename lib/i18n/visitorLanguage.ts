"use client";

import { useSyncExternalStore } from "react";

// ==============================================================================
// LANGUE CHOISIE PAR LE VISITEUR (fenêtre de première visite + sélecteur de l'en-tête)
// Mémorisée dans le navigateur (clé distincte des paniers : shakpot_language).
// Si le stockage est indisponible (navigation privée stricte), le choix reste en mémoire
// pour la visite en cours afin que la fenêtre ne réapparaisse pas en boucle.
// ==============================================================================

const STORAGE_KEY = "shakpot_language";
const listeners = new Set<() => void>();
let memoryValue: string | null = null;

function read(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? memoryValue;
  } catch {
    return memoryValue;
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  // Choix fait dans un autre onglet
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** Langue mémorisée (null côté serveur, au premier rendu et tant qu'aucun choix n'a été fait). */
export function useStoredLanguage(): string | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** true une fois dans le navigateur (après l'hydratation) : évite d'afficher la fenêtre côté serveur. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

export function setStoredLanguage(code: string): void {
  memoryValue = code;
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // stockage indisponible : la valeur en mémoire suffit pour cette visite
  }
  listeners.forEach((listener) => listener());
}
