"use client";

// ==============================================================================
// V5.14 : ALERTES DE NOUVELLES COMMANDES (navigateur du personnel)
// - 3 sonneries fournies par le site, synthétisées avec Web Audio (aucun fichier à télécharger)
// - Abonnement de l'appareil aux notifications push (service worker /sw.js)
// ==============================================================================

import { createClient } from "@/lib/supabase/client";

export type OrderAlertSound = "sonnerie" | "alarme" | "carillon";

export const ORDER_ALERT_SOUNDS: { id: OrderAlertSound; label: string; description: string }[] = [
  { id: "sonnerie", label: "Sonnerie", description: "Sonnerie de téléphone, forte et reconnaissable" },
  { id: "alarme", label: "Alarme", description: "Sirène très perçante, pour une cuisine bruyante" },
  { id: "carillon", label: "Carillon", description: "Ding-dong répété, plus doux mais bien audible" },
];

export function normalizeAlertSound(value: unknown): OrderAlertSound {
  return value === "alarme" || value === "carillon" ? value : "sonnerie";
}

/** Intervalle entre deux sonneries tant qu'une commande n'est pas confirmée (ms). */
export const RING_INTERVAL_MS = 2600;

// ------------------------------------------------------------------------------
// Son
// ------------------------------------------------------------------------------

type AudioCtor = typeof AudioContext;
let audioCtx: AudioContext | null = null;
let master: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const Ctor: AudioCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  audioCtx = new Ctor();
  // Compresseur : son fort sans saturation
  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 6;
  compressor.ratio.value = 8;
  master = audioCtx.createGain();
  master.gain.value = 1;
  master.connect(compressor);
  compressor.connect(audioCtx.destination);
  return audioCtx;
}

/** Le navigateur autorise-t-il le son ? (il faut en général un premier clic sur la page) */
export function isAudioUnlocked(): boolean {
  return audioCtx?.state === "running";
}

/**
 * Active le son (à appeler pendant un clic / une touche : exigence des navigateurs).
 * Joue un son silencieux pour débloquer aussi iOS.
 */
export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state !== "running") await ctx.resume();
    const buffer = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    return false;
  }
  return ctx.state === "running";
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  {
    start,
    duration,
    freq,
    type = "sine",
    volume = 0.5,
    endFreq,
    attack = 0.01,
    release = 0.05,
  }: {
    start: number;
    duration: number;
    freq: number;
    type?: OscillatorType;
    volume?: number;
    endFreq?: number;
    attack?: number;
    release?: number;
  }
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.linearRampToValueAtTime(endFreq, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.setValueAtTime(volume, Math.max(start + attack, start + duration - release));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(out);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** Joue UNE fois le motif de la sonnerie choisie (≈ 1,5 s). Renvoie false si le son est bloqué. */
export function playAlertSound(sound: OrderAlertSound): boolean {
  const ctx = getAudioContext();
  if (!ctx || !master || ctx.state !== "running") return false;
  const t0 = ctx.currentTime + 0.03;

  if (sound === "alarme") {
    // Sirène : 4 balayages montants, onde carrée (très perçante)
    for (let i = 0; i < 4; i++) {
      tone(ctx, master, { start: t0 + i * 0.36, duration: 0.3, freq: 780, endFreq: 1650, type: "square", volume: 0.32 });
    }
  } else if (sound === "carillon") {
    // Ding-dong ×2 (notes longues qui résonnent)
    const notes = [1318.5, 1046.5, 1318.5, 1046.5];
    notes.forEach((freq, i) => {
      const start = t0 + i * 0.38;
      tone(ctx, master!, { start, duration: 0.6, freq, type: "triangle", volume: 0.7, release: 0.45 });
      tone(ctx, master!, { start, duration: 0.6, freq: freq * 2, type: "sine", volume: 0.18, release: 0.45 });
    });
  } else {
    // Sonnerie de téléphone : 2 trilles (deux fréquences alternées rapidement)
    for (let burst = 0; burst < 2; burst++) {
      const base = t0 + burst * 0.75;
      for (let i = 0; i < 12; i++) {
        const freq = i % 2 === 0 ? 1180 : 1480;
        tone(ctx, master, { start: base + i * 0.045, duration: 0.045, freq, type: "square", volume: 0.3, attack: 0.004, release: 0.01 });
      }
    }
  }
  return true;
}

// ------------------------------------------------------------------------------
// Notifications (service worker + Web Push)
// ------------------------------------------------------------------------------

/** Préférence de CET appareil : « 0 » = notifications désactivées volontairement ici. */
const PUSH_PREF_KEY = "shakpot_order_push";

export type PushSupport =
  | "supported"
  | "unsupported" // navigateur sans notifications push
  | "ios-install"; // iPhone / iPad : il faut d'abord installer l'application sur l'écran d'accueil

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function getPushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIOS() && !isStandalone()) return "ios-install";
  return hasApis ? "supported" : "unsupported";
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export function devicePushOptedOut(): boolean {
  try {
    return localStorage.getItem(PUSH_PREF_KEY) === "0";
  } catch {
    return false;
  }
}

function setDevicePushPref(enabled: boolean) {
  try {
    if (enabled) localStorage.removeItem(PUSH_PREF_KEY);
    else localStorage.setItem(PUSH_PREF_KEY, "0");
  } catch {
    // stockage indisponible : sans conséquence
  }
}

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

/** Enregistre (une seule fois) le service worker des notifications. */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve(null);
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => null);
  }
  return registrationPromise;
}

async function existingRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return (await navigator.serviceWorker.getRegistration("/")) ?? null;
  } catch {
    return null;
  }
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  if (x.length !== b.length) return false;
  for (let i = 0; i < x.length; i++) if (x[i] !== b[i]) return false;
  return true;
}

export type PushResult =
  | { ok: true }
  | { ok: false; reason: "unsupported" | "ios-install" | "denied" | "not_configured" | "error"; message?: string };

async function subscribeAndRegister(
  registration: ServiceWorkerRegistration,
  restaurantId: string
): Promise<PushResult> {
  const supabase = createClient();
  const { data: publicKey, error: keyError } = await supabase.rpc("get_push_public_key");
  if (keyError) return { ok: false, reason: "error", message: keyError.message };
  if (!publicKey) return { ok: false, reason: "not_configured" };

  const appKey = base64UrlToUint8Array(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  // Clé du serveur changée : nouvel abonnement
  if (subscription && !sameKey(subscription.options.applicationServerKey, appKey)) {
    await subscription.unsubscribe().catch(() => undefined);
    subscription = null;
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
  }

  const json = subscription.toJSON();
  const { error } = await supabase.rpc("staff_register_push", {
    p_restaurant_id: restaurantId,
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) return { ok: false, reason: "error", message: error.message };
  return { ok: true };
}

/**
 * Active les notifications sur CET appareil (à appeler depuis un clic : la demande d'autorisation
 * du navigateur l'exige).
 */
export async function enableDevicePush(restaurantId: string): Promise<PushResult> {
  const support = getPushSupport();
  if (support !== "supported") return { ok: false, reason: support };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { ok: false, reason: "denied" };
    const registration = await registerServiceWorker();
    if (!registration) return { ok: false, reason: "error", message: "Service worker indisponible." };
    await navigator.serviceWorker.ready;
    const result = await subscribeAndRegister(registration, restaurantId);
    if (result.ok) setDevicePushPref(true);
    return result;
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * À l'ouverture de l'administration : si l'autorisation est déjà donnée (et non désactivée ici),
 * l'abonnement de l'appareil est (ré)associé au compte connecté. Sans demande ni clic.
 */
export async function syncDevicePush(restaurantId: string): Promise<PushResult> {
  const registration = await registerServiceWorker();
  if (getPushSupport() !== "supported") return { ok: false, reason: getPushSupport() as "unsupported" };
  if (notificationPermission() !== "granted") return { ok: false, reason: "denied" };
  if (devicePushOptedOut() || !registration) return { ok: false, reason: "error" };
  try {
    await navigator.serviceWorker.ready;
    return await subscribeAndRegister(registration, restaurantId);
  } catch (e) {
    return { ok: false, reason: "error", message: e instanceof Error ? e.message : String(e) };
  }
}

/** L'appareil est-il abonné en ce moment ? */
export async function hasDevicePushSubscription(): Promise<boolean> {
  const registration = await existingRegistration();
  if (!registration || !("pushManager" in registration)) return false;
  try {
    return Boolean(await registration.pushManager.getSubscription());
  } catch {
    return false;
  }
}

/** Ferme les notifications affichées (toutes, ou celle d'une commande). */
export async function closeOrderNotifications(tag?: string): Promise<void> {
  const registration = await existingRegistration();
  if (!registration) return;
  try {
    const list = await registration.getNotifications(tag ? { tag } : undefined);
    list.forEach((n) => {
      if (!tag && !n.tag.startsWith("shakpot-")) return;
      n.close();
    });
  } catch {
    // navigateur sans getNotifications : sans conséquence
  }
}

/**
 * Désabonne CET appareil : plus aucune notification. `rememberChoice` = l'utilisateur a désactivé
 * volontairement (pas de réactivation automatique à la prochaine ouverture).
 * À appeler AVANT la déconnexion (la base doit encore reconnaître le compte).
 */
export async function disableDevicePush(rememberChoice: boolean): Promise<void> {
  if (rememberChoice) setDevicePushPref(false);
  const registration = await existingRegistration();
  if (!registration) return;
  try {
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await Promise.race([
        createClient().rpc("staff_unregister_push", { p_endpoint: subscription.endpoint }),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]).catch(() => undefined);
      await subscription.unsubscribe().catch(() => undefined);
    }
  } catch {
    // en cas d'échec réseau : l'abonnement local est de toute façon supprimé ci-dessus si possible
  }
  await closeOrderNotifications();
}

/** Tag commun (service worker + page) : une notification par commande, jamais deux. */
export function orderNotificationTag(orderId: string): string {
  return `shakpot-order-${orderId}`;
}

export const ORDER_NOTIFICATION_TITLE = "Nouvelle commande disponible";
export const ORDER_NOTIFICATION_BODY = "Ouvrez la page Commandes pour confirmer sa réception.";

/** Notification locale (page ouverte en arrière-plan) — même tag que la notification push. */
export async function showLocalOrderNotification(orderId: string): Promise<void> {
  if (notificationPermission() !== "granted" || devicePushOptedOut()) return;
  const registration = await existingRegistration();
  if (!registration) return;
  const tag = orderNotificationTag(orderId);
  try {
    const existing = await registration.getNotifications({ tag });
    if (existing.length > 0) return; // déjà affichée (notification push)
    await registration.showNotification(ORDER_NOTIFICATION_TITLE, {
      body: ORDER_NOTIFICATION_BODY,
      tag,
      requireInteraction: true,
      icon: "/app-icon/192-current.png",
      data: { url: "/admin/dashboard?tab=orders" },
    });
  } catch {
    // sans conséquence : la sonnerie et la page Commandes restent actives
  }
}
