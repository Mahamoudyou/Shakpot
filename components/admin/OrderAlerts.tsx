"use client";

// ==============================================================================
// V5.14 : SONNERIE ET NOTIFICATIONS DES NOUVELLES COMMANDES (Admin et Staff)
// - Chaque commande non confirmée (orders.received_at vide) sonne jusqu'à ce qu'un membre du
//   personnel confirme SA réception (bouton sous la carte, page Commandes). Une confirmation ne
//   coupe que la sonnerie de cette commande ; les autres continuent.
// - Synchronisé en temps réel entre tous les comptes et appareils connectés (Supabase Realtime).
// - Notifications du téléphone / de l'ordinateur : push (service worker), une par commande.
// ==============================================================================

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, BellOff, Volume2, VolumeX, Smartphone, Loader2, ArrowRight, Info } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { useAdminSession } from "@/components/admin/AdminSession";
import {
  OrderAlertSound,
  PushSupport,
  RING_INTERVAL_MS,
  closeOrderNotifications,
  devicePushOptedOut,
  disableDevicePush,
  enableDevicePush,
  getPushSupport,
  hasDevicePushSubscription,
  isAudioUnlocked,
  normalizeAlertSound,
  notificationPermission,
  orderNotificationTag,
  playAlertSound,
  registerServiceWorker,
  showLocalOrderNotification,
  syncDevicePush,
  unlockAudio,
} from "@/lib/orderAlerts";

export interface OrderAlertSettings {
  enabled: boolean;
  sound: OrderAlertSound;
}

export interface DevicePushState {
  support: PushSupport;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
  /** Notifications configurées côté serveur (clés d'envoi présentes) ; null = inconnu */
  configured: boolean | null;
  optedOut: boolean;
}

type Result = { ok: true } | { ok: false; error: string };

interface OrderAlertsValue {
  /** Commandes dont la réception n'est pas encore confirmée (les plus anciennes d'abord) */
  pendingIds: string[];
  isPending: (orderId: string) => boolean;
  acknowledge: (orderId: string) => Promise<Result>;
  acknowledgingIds: string[];
  settings: OrderAlertSettings;
  saveSettings: (next: OrderAlertSettings) => Promise<Result>;
  audioUnlocked: boolean;
  unlockSound: () => Promise<boolean>;
  previewSound: (sound: OrderAlertSound) => Promise<void>;
  push: DevicePushState;
  pushBusy: boolean;
  enablePush: () => Promise<Result>;
  disablePush: () => Promise<void>;
  sendTestPush: () => Promise<Result>;
}

const OrderAlertsContext = createContext<OrderAlertsValue | null>(null);

/** null hors de l'administration (aucune alerte) */
export function useOrderAlerts(): OrderAlertsValue | null {
  return useContext(OrderAlertsContext);
}

const INITIAL_PUSH: DevicePushState = {
  support: "unsupported",
  permission: "unsupported",
  subscribed: false,
  configured: null,
  optedOut: false,
};

export function OrderAlertsProvider({
  children,
  onOpenOrders,
  ordersTabActive,
  suspended = false,
}: {
  children: React.ReactNode;
  /** Affiche la page Commandes (bannière, clic sur une notification) */
  onOpenOrders: () => void;
  ordersTabActive: boolean;
  /** Déconnexion en cours : plus aucune sonnerie */
  suspended?: boolean;
}) {
  const enabledBackend = isSupabaseConfigured();
  // V5.17 : la base ne renvoie que les commandes des branches du membre ; rechargé si elles changent
  const branchKey = useAdminSession()?.branchSlugs?.join(",") ?? "*";
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [acknowledgingIds, setAcknowledgingIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<OrderAlertSettings>({ enabled: true, sound: "sonnerie" });
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [push, setPush] = useState<DevicePushState>(INITIAL_PUSH);
  const [pushBusy, setPushBusy] = useState(false);

  const knownIds = useRef<Set<string> | null>(null);
  const pendingRef = useRef<string[]>([]);
  const onOpenOrdersRef = useRef(onOpenOrders);
  useEffect(() => {
    onOpenOrdersRef.current = onOpenOrders;
  }, [onOpenOrders]);

  // ---------- Commandes en attente de confirmation ----------
  const loadPending = useCallback(async () => {
    if (!enabledBackend) return;
    const { data, error } = await createClient()
      .from("orders")
      .select("id, created_at")
      .eq("restaurant_id", RESTAURANT_ID)
      .is("received_at", null)
      .not("status", "in", "(livree,annulee)")
      .order("created_at", { ascending: true })
      .limit(100);
    if (error || !data) return;

    const ids = data.map((o) => o.id);
    const previous = pendingRef.current;
    pendingRef.current = ids;
    setPendingIds(ids);

    // Confirmées ailleurs (autre compte / autre appareil) : notification fermée ici aussi
    previous.filter((id) => !ids.includes(id)).forEach((id) => void closeOrderNotifications(orderNotificationTag(id)));

    // Nouvelles commandes depuis l'ouverture : notification (fusionnée avec la notification push)
    if (knownIds.current === null) {
      knownIds.current = new Set(ids);
    } else {
      for (const id of ids) {
        if (!knownIds.current.has(id)) {
          knownIds.current.add(id);
          void showLocalOrderNotification(id);
        }
      }
    }
  }, [enabledBackend]);

  useEffect(() => {
    if (!enabledBackend) return;
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (delay: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadPending(), delay);
    };
    schedule(0);

    // Temps réel : nouvelles commandes et confirmations de réception (tous les comptes)
    const channel = supabase
      .channel(`shakpot-order-alerts-${RESTAURANT_ID}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders", filter: `restaurant_id=eq.${RESTAURANT_ID}` },
        () => schedule(250)
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "restaurants", filter: `id=eq.${RESTAURANT_ID}` },
        (payload) => {
          const row = payload.new as { order_alert_enabled?: boolean; order_alert_sound?: string };
          if (typeof row.order_alert_enabled === "boolean") {
            setSettings({ enabled: row.order_alert_enabled, sound: normalizeAlertSound(row.order_alert_sound) });
          }
        }
      )
      .subscribe();

    // Filet de sécurité (connexion temps réel coupée, téléphone en veille…)
    const poll = setInterval(() => schedule(0), 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") schedule(0);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [enabledBackend, loadPending, branchKey]);

  // ---------- Réglages (Paramètres → Entreprise → Alertes) ----------
  useEffect(() => {
    if (!enabledBackend) return;
    let cancelled = false;
    void createClient()
      .from("restaurants")
      .select("order_alert_enabled, order_alert_sound")
      .eq("id", RESTAURANT_ID)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setSettings({
          enabled: data.order_alert_enabled !== false,
          sound: normalizeAlertSound(data.order_alert_sound),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [enabledBackend]);

  const saveSettings = useCallback(async (next: OrderAlertSettings): Promise<Result> => {
    const { error } = await createClient().rpc("admin_update_order_alerts", {
      p_restaurant_id: RESTAURANT_ID,
      p_enabled: next.enabled,
      p_sound: next.sound,
    });
    if (error) return { ok: false, error: error.message };
    setSettings(next);
    return { ok: true };
  }, []);

  // ---------- Son : débloqué au premier clic / à la première touche sur la page ----------
  useEffect(() => {
    const tryUnlock = () => {
      if (isAudioUnlocked()) return;
      void unlockAudio().then((ok) => setAudioUnlocked(ok));
    };
    document.addEventListener("pointerdown", tryUnlock, true);
    document.addEventListener("keydown", tryUnlock, true);
    document.addEventListener("touchend", tryUnlock, true);
    return () => {
      document.removeEventListener("pointerdown", tryUnlock, true);
      document.removeEventListener("keydown", tryUnlock, true);
      document.removeEventListener("touchend", tryUnlock, true);
    };
  }, []);

  const unlockSound = useCallback(async () => {
    const ok = await unlockAudio();
    setAudioUnlocked(ok);
    return ok;
  }, []);

  const previewSound = useCallback(async (sound: OrderAlertSound) => {
    const ok = await unlockAudio();
    setAudioUnlocked(ok);
    if (ok) playAlertSound(sound);
  }, []);

  // ---------- Sonnerie en boucle tant qu'au moins une commande n'est pas confirmée ----------
  const ringing = !suspended && settings.enabled && pendingIds.length > 0;
  useEffect(() => {
    if (!ringing) return;
    const ring = () => {
      const played = playAlertSound(settings.sound);
      if (!played && isAudioUnlocked() === false) setAudioUnlocked(false);
      if ("vibrate" in navigator) {
        try {
          navigator.vibrate([400, 150, 400]);
        } catch {
          // vibration non disponible
        }
      }
    };
    ring();
    const interval = setInterval(ring, RING_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [ringing, settings.sound, audioUnlocked]);

  // Titre de l'onglet clignotant (visible même dans un autre onglet)
  useEffect(() => {
    if (!ringing) return;
    const original = document.title;
    let flip = false;
    const interval = setInterval(() => {
      flip = !flip;
      document.title = flip ? `🔔 (${pendingIds.length}) Nouvelle commande` : original;
    }, 1000);
    return () => {
      clearInterval(interval);
      document.title = original;
    };
  }, [ringing, pendingIds.length]);

  // ---------- Confirmation de réception d'UNE commande ----------
  const acknowledge = useCallback(async (orderId: string): Promise<Result> => {
    setAcknowledgingIds((prev) => (prev.includes(orderId) ? prev : [...prev, orderId]));
    // Arrêt immédiat de la sonnerie de cette commande
    const before = pendingRef.current;
    pendingRef.current = before.filter((id) => id !== orderId);
    setPendingIds(pendingRef.current);

    const { error } = await createClient().rpc("staff_acknowledge_order", { p_order_id: orderId });
    setAcknowledgingIds((prev) => prev.filter((id) => id !== orderId));
    if (error) {
      // Échec : la commande sonne de nouveau
      pendingRef.current = before;
      setPendingIds(before);
      return { ok: false, error: error.message };
    }
    void closeOrderNotifications(orderNotificationTag(orderId));
    return { ok: true };
  }, []);

  // ---------- Notifications de CET appareil ----------
  const refreshPush = useCallback(async (checkConfigured: boolean) => {
    const support = getPushSupport();
    const subscribed = await hasDevicePushSubscription();
    let configured: boolean | null = null;
    if (checkConfigured && enabledBackend) {
      const { data, error } = await createClient().rpc("get_push_public_key");
      configured = error ? null : Boolean(data);
    }
    setPush((prev) => ({
      support,
      permission: notificationPermission(),
      subscribed,
      configured: checkConfigured ? configured : prev.configured,
      optedOut: devicePushOptedOut(),
    }));
  }, [enabledBackend]);

  useEffect(() => {
    if (!enabledBackend) return;
    let cancelled = false;
    void (async () => {
      await registerServiceWorker();
      // Autorisation déjà donnée sur cet appareil : abonnement associé au compte connecté
      await syncDevicePush(RESTAURANT_ID);
      if (!cancelled) await refreshPush(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabledBackend, refreshPush]);

  // Messages du service worker : notification reçue / touchée
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const type = (event.data as { type?: string } | null)?.type;
      if (type === "shakpot-push") void loadPending();
      if (type === "shakpot-open-orders") onOpenOrdersRef.current();
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [loadPending]);

  const enablePush = useCallback(async (): Promise<Result> => {
    setPushBusy(true);
    // Le clic sert aussi à débloquer le son
    void unlockAudio().then((ok) => setAudioUnlocked(ok));
    const result = await enableDevicePush(RESTAURANT_ID);
    await refreshPush(true);
    setPushBusy(false);
    if (result.ok) return { ok: true };
    const messages: Record<string, string> = {
      unsupported: "Ce navigateur ne permet pas les notifications. Utilisez Chrome, Edge, Firefox ou Safari récent.",
      "ios-install":
        "Sur iPhone / iPad : installez d'abord l'application (Partager → « Sur l'écran d'accueil »), ouvrez-la depuis l'écran d'accueil, puis réessayez.",
      denied:
        "Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur (icône à gauche de l'adresse), puis réessayez.",
      not_configured:
        "Les notifications ne sont pas encore configurées sur le serveur. La sonnerie dans la page fonctionne quand même.",
      error: "Impossible d'activer les notifications sur cet appareil.",
    };
    return {
      ok: false,
      error: messages[result.reason] + (result.reason === "error" && result.message ? ` (${result.message})` : ""),
    };
  }, [refreshPush]);

  const disablePush = useCallback(async () => {
    setPushBusy(true);
    await disableDevicePush(true);
    await refreshPush(false);
    setPushBusy(false);
  }, [refreshPush]);

  const sendTestPush = useCallback(async (): Promise<Result> => {
    const { data, error } = await createClient().rpc("staff_send_test_push", { p_restaurant_id: RESTAURANT_ID });
    if (error) return { ok: false, error: error.message };
    const reason = (data as { success?: boolean; reason?: string | null } | null)?.reason ?? null;
    const success = (data as { success?: boolean } | null)?.success === true;
    if (success) return { ok: true };
    const messages: Record<string, string> = {
      not_configured: "Les notifications ne sont pas encore configurées sur le serveur.",
      no_subscription: "Activez d'abord les notifications sur cet appareil.",
      too_soon: "Patientez quelques secondes avant un nouvel essai.",
    };
    return { ok: false, error: (reason && messages[reason]) || "L'envoi de la notification de test a échoué." };
  }, []);

  const value = useMemo<OrderAlertsValue>(
    () => ({
      pendingIds,
      isPending: (id: string) => pendingIds.includes(id),
      acknowledge,
      acknowledgingIds,
      settings,
      saveSettings,
      audioUnlocked,
      unlockSound,
      previewSound,
      push,
      pushBusy,
      enablePush,
      disablePush,
      sendTestPush,
    }),
    [
      pendingIds,
      acknowledge,
      acknowledgingIds,
      settings,
      saveSettings,
      audioUnlocked,
      unlockSound,
      previewSound,
      push,
      pushBusy,
      enablePush,
      disablePush,
      sendTestPush,
    ]
  );

  return (
    <OrderAlertsContext.Provider value={value}>
      {ringing && (
        <div
          role="alert"
          className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-rose-600 text-white shadow-2xl shadow-rose-600/40 px-4 py-3 flex items-center gap-3 animate-in slide-in-from-top-4 duration-200"
        >
          <BellRing className="w-6 h-6 shrink-0 animate-bounce" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black leading-tight">
              {pendingIds.length === 1
                ? "1 nouvelle commande à confirmer"
                : `${pendingIds.length} nouvelles commandes à confirmer`}
            </p>
            {!audioUnlocked ? (
              <button
                type="button"
                onClick={() => void unlockSound()}
                className="mt-1 inline-flex items-center gap-1 text-xs font-bold underline underline-offset-2"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Touchez ici pour activer la sonnerie
              </button>
            ) : (
              <p className="text-[11px] text-rose-100 mt-0.5">
                Confirmez la réception avec le bouton <BellRing className="inline w-3 h-3" /> sous chaque commande.
              </p>
            )}
          </div>
          {!ordersTabActive && (
            <button
              type="button"
              onClick={() => onOpenOrdersRef.current()}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white text-rose-700 text-xs font-black"
            >
              Voir
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
      {children}
    </OrderAlertsContext.Provider>
  );
}

/**
 * Bandeau « cet appareil » (page Commandes et Paramètres) : son et notifications du téléphone.
 * `compact` : n'affiche que ce qui demande une action.
 */
export function OrderAlertDeviceControls({
  compact = false,
  onNotify,
}: {
  compact?: boolean;
  onNotify?: (message: string, kind?: "success" | "error") => void;
}) {
  const alerts = useOrderAlerts();
  const [testing, setTesting] = useState(false);
  if (!alerts) return null;
  const { settings, audioUnlocked, unlockSound, push, pushBusy, enablePush, disablePush, sendTestPush } = alerts;

  const pushActive = push.subscribed && push.permission === "granted";
  const needsSound = settings.enabled && !audioUnlocked;
  const canOfferPush = push.support === "supported" && push.configured !== false && !pushActive;

  if (compact && !needsSound && !canOfferPush && push.support !== "ios-install") return null;
  if (compact && !settings.enabled) return null;

  const handleEnable = async () => {
    const result = await enablePush();
    if (result.ok) onNotify?.("Notifications activées sur cet appareil.");
    else onNotify?.(result.error, "error");
  };

  const handleTest = async () => {
    setTesting(true);
    const result = await sendTestPush();
    setTesting(false);
    if (result.ok) onNotify?.("Notification de test envoyée : elle doit apparaître dans quelques secondes.");
    else onNotify?.(result.error, "error");
  };

  return (
    <div
      className={`rounded-2xl border p-3 sm:p-4 space-y-2.5 ${
        compact ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500/30" : "bg-surface border-border"
      }`}
    >
      {!compact && (
        <p className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
          <Smartphone className="w-3.5 h-3.5" />
          Cet appareil
        </p>
      )}

      {/* Son */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          {audioUnlocked ? (
            <Volume2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <VolumeX className="w-4 h-4 text-amber-600" />
          )}
          {audioUnlocked
            ? "Sonnerie active sur cet appareil (gardez le volume fort)."
            : "Le navigateur bloque le son tant que vous n'avez pas touché la page."}
        </p>
        {!audioUnlocked && (
          <button
            type="button"
            onClick={() => void unlockSound()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Activer le son
          </button>
        )}
      </div>

      {/* Notifications du téléphone */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5 min-w-0">
          {pushActive ? (
            <BellRing className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <BellOff className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span>
            {push.support === "ios-install"
              ? "iPhone / iPad : pour recevoir les notifications, installez l'application (Partager → « Sur l'écran d'accueil ») et ouvrez-la depuis l'écran d'accueil (iOS 16.4 ou plus récent)."
              : push.support === "unsupported"
              ? "Ce navigateur ne permet pas les notifications."
              : push.configured === false
              ? "Notifications du téléphone : pas encore configurées sur le serveur."
              : pushActive
              ? "Notifications activées sur cet appareil."
              : push.permission === "denied"
              ? "Notifications bloquées pour ce site : autorisez-les dans les réglages du navigateur."
              : "Recevez une notification pour chaque nouvelle commande, même hors du site."}
          </span>
        </p>
        <div className="flex items-center gap-2">
          {canOfferPush && push.permission !== "denied" && (
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleEnable()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
            >
              {pushBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BellRing className="w-3.5 h-3.5" />}
              Activer les notifications
            </button>
          )}
          {!compact && pushActive && (
            <>
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTest()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Tester
              </button>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void disablePush()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
              >
                Désactiver ici
              </button>
            </>
          )}
        </div>
      </div>

      {!compact && (
        <p className="text-[11px] text-muted flex items-start gap-1.5 leading-relaxed">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            Page ouverte (ordinateur ou téléphone) : la sonnerie continue jusqu&apos;à la confirmation de chaque
            commande. Application fermée ou téléphone verrouillé : une notification par commande, avec le son de
            notification du téléphone (les navigateurs n&apos;autorisent pas une sonnerie continue en arrière-plan).
            Le bouton Déconnexion arrête tout sur cet appareil.
          </span>
        </p>
      )}
    </div>
  );
}
