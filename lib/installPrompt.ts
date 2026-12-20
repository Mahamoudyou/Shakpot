"use client";

// ==============================================================================
// INSTALLATION DE L'APPLICATION PAR LES CLIENTS (V5.17)
// Réutilise l'application existante (app/manifest.ts + icônes app/app-icon) : ce module ne fait que
// capter la proposition d'installation du navigateur, savoir si l'application est déjà installée et
// limiter la fréquence des invitations. Affichage : components/layout/InstallPromo.tsx.
// ==============================================================================

import { useSyncExternalStore } from "react";
import { isIOS, isStandalone } from "@/lib/orderAlerts";

/** Événement Chrome / Edge / Samsung Internet (absent des types standard). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallMoment = "visit" | "order";

const INSTALLED_KEY = "shakpot_app_installed";
const PROMO_KEY = "shakpot_install_promo";
const SESSION_KEY = "shakpot_install_promo_seen";
const DAY = 24 * 60 * 60 * 1000;
/** Délai avant de reproposer lors d'une visite, selon le nombre de refus : 3 jours, 7 jours, puis 30 jours. */
const VISIT_DELAYS = [3 * DAY, 7 * DAY, 30 * DAY];
/** Après une commande : au plus une invitation par semaine. */
const ORDER_DELAY = 7 * DAY;

interface InstallState {
  /** Le navigateur autorise l'installation directe (bouton natif) */
  canPrompt: boolean;
  installed: boolean;
  /** Une commande vient d'être envoyée : invitation demandée */
  orderRequested: boolean;
}

const SERVER_STATE: InstallState = { canPrompt: false, installed: false, orderRequested: false };
let state: InstallState = SERVER_STATE;
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setState(patch: Partial<InstallState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function readStorage(storage: "localStorage" | "sessionStorage", key: string): string | null {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: "localStorage" | "sessionStorage", key: string, value: string | null) {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, value);
  } catch {
    // stockage indisponible : la mémoire de la page suffit pour cette visite
  }
}

// Écoute dès le chargement du module : le navigateur peut proposer l'installation très tôt
if (typeof window !== "undefined") {
  const standalone = isStandalone();
  if (standalone) writeStorage("localStorage", INSTALLED_KEY, "1");
  state = { ...state, installed: standalone || readStorage("localStorage", INSTALLED_KEY) === "1" };

  window.addEventListener("beforeinstallprompt", (event) => {
    // L'administration garde le comportement normal du navigateur
    if (!window.location.pathname.startsWith("/admin")) event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    // Le navigateur ne propose l'installation que si l'application n'est pas (ou plus) installée
    writeStorage("localStorage", INSTALLED_KEY, null);
    setState({ canPrompt: true, installed: false });
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    writeStorage("localStorage", INSTALLED_KEY, "1");
    setState({ canPrompt: false, installed: true });
  });
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    () => state,
    () => SERVER_STATE
  );
}

/** Vérification complète : application ouverte, installée sur cet appareil, ou connue du navigateur. */
export async function isAppInstalled(): Promise<boolean> {
  if (state.canPrompt) return false;
  if (state.installed || isStandalone()) return true;
  const nav = navigator as unknown as { getInstalledRelatedApps?: () => Promise<unknown[]> };
  if (!nav.getInstalledRelatedApps) return false;
  try {
    const found = (await nav.getInstalledRelatedApps()).length > 0;
    if (found) setState({ installed: true });
    return found;
  } catch {
    return false;
  }
}

/** Ouvre la fenêtre d'installation du navigateur (à appeler pendant un clic). */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferred;
  if (!event) return "unavailable";
  // Utilisable une seule fois : le navigateur en enverra une nouvelle si besoin
  deferred = null;
  setState({ canPrompt: false });
  try {
    await event.prompt();
    return (await event.userChoice).outcome;
  } catch {
    return "unavailable";
  }
}

// ------------------------------------------------------------------------------
// Fréquence
// ------------------------------------------------------------------------------

interface PromoHistory {
  /** Date de la dernière invitation, par moment */
  visit: number;
  order: number;
  /** Nombre d'invitations refusées ou ignorées lors d'une visite */
  count: number;
}

let memoryHistory: PromoHistory = { visit: 0, order: 0, count: 0 };

function readHistory(): PromoHistory {
  try {
    const raw = JSON.parse(readStorage("localStorage", PROMO_KEY) ?? "null") as Partial<PromoHistory> | null;
    if (raw && typeof raw === "object") {
      return { visit: Number(raw.visit) || 0, order: Number(raw.order) || 0, count: Number(raw.count) || 0 };
    }
  } catch {
    // valeur illisible : comme un nouveau visiteur
  }
  return memoryHistory;
}

/** L'invitation peut-elle être montrée maintenant ? (une seule fois par visite, puis de plus en plus rarement) */
export function canShowPromo(moment: InstallMoment, now = Date.now()): boolean {
  const history = readHistory();
  if (moment === "order") return now - history.order >= ORDER_DELAY;
  if (readStorage("sessionStorage", SESSION_KEY) === "1") return false;
  if (history.count === 0) return true;
  // Refusée il y a peu, quel que soit le moment : on attend
  const last = Math.max(history.visit, history.order);
  return now - last >= VISIT_DELAYS[Math.min(history.count, VISIT_DELAYS.length) - 1];
}

export function markPromoShown(moment: InstallMoment, now = Date.now()) {
  const history = readHistory();
  memoryHistory = { ...history, [moment]: now, count: history.count + 1 };
  writeStorage("localStorage", PROMO_KEY, JSON.stringify(memoryHistory));
  writeStorage("sessionStorage", SESSION_KEY, "1");
}

/** Commande envoyée : l'invitation s'affiche dès que le panier est refermé. */
export function requestInstallAfterOrder() {
  setState({ orderRequested: true });
}

export function clearOrderRequest() {
  if (state.orderRequested) setState({ orderRequested: false });
}

// ------------------------------------------------------------------------------
// Instructions quand le navigateur ne propose pas l'installation directe
// ------------------------------------------------------------------------------

export type InstallGuide = "ios" | "android" | "desktop" | "macSafari" | "inApp" | "unsupported";

export function installGuide(): InstallGuide {
  const ua = navigator.userAgent;
  // Navigateurs intégrés (Instagram, Facebook, TikTok…) : l'installation y est impossible
  if (/FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|Bytedance|Snapchat|Line\/|; wv\)/i.test(ua)) return "inApp";
  if (isIOS()) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Chrome\/|Edg\//.test(ua)) return "desktop";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua)) return "macSafari";
  return "unsupported";
}
