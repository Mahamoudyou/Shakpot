"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { Branch, BranchServices, DeliveryZone, branchFromRow, zoneFromRow } from "@/lib/delivery";
import type { WeeklySchedule } from "@/lib/businessHours";
import { DEMO_BRANCHES, DEMO_FREE_DELIVERY_ENABLED, DEMO_ZONES } from "@/data/deliveryZones";

export interface DeliveryActionResult {
  ok: boolean;
  error?: string;
}

/** Réglage « livraison gratuite » d'une branche, tel qu'envoyé par l'administration. */
export interface BranchFreeDeliveryInput {
  branchId: string;
  enabled: boolean;
  start: number | null;
  end: number | null;
}

/** Horaires d'une branche envoyés par l'administration (null = horaires retirés). */
export interface BranchHoursInput {
  branchId: string;
  hours: WeeklySchedule | null;
}

interface DeliveryContextType {
  /** Toutes les branches visibles (actives pour le public ; toutes pour l'équipe du restaurant). */
  branches: Branch[];
  /** Branches proposées aux clients. */
  activeBranches: Branch[];
  /** Zones de livraison actives de toutes les branches (filtrer avec zonesForBranch). */
  zones: DeliveryZone[];
  /** Interrupteur général « livraison gratuite » du restaurant (les créneaux sont par branche). */
  freeDeliveryEnabled: boolean;
  /** Horaires indépendants par branche (Paramètres → Entreprise) ; false = horaires généraux seuls. */
  branchHoursEnabled: boolean;
  isLoaded: boolean;
  reload: () => Promise<void>;
  /** Administration : créer (branchId null) ou modifier une branche (nom et numéro WhatsApp) (V5.17). */
  saveBranch: (
    branchId: string | null,
    branch: { name: string; whatsappPhone: string; displayPhone: string }
  ) => Promise<DeliveryActionResult>;
  /** Administration : supprimer une branche et ses réglages (l'historique des commandes est conservé). */
  deleteBranch: (branchId: string) => Promise<DeliveryActionResult>;
  /** Administration : activer / désactiver la livraison d'une branche. */
  setBranchDelivery: (branchId: string, enabled: boolean) => Promise<DeliveryActionResult>;
  /** Administration : options de service d'une branche (Livraison / Sur place / À emporter). */
  setBranchServices: (branchId: string, services: BranchServices) => Promise<DeliveryActionResult>;
  /** Administration : créer (zoneId null) ou modifier une zone d'une branche. */
  saveZone: (
    branchId: string,
    zoneId: string | null,
    zone: { name: string; description: string; price: number }
  ) => Promise<DeliveryActionResult>;
  /** Administration : supprimer définitivement une zone. */
  deleteZone: (zoneId: string) => Promise<DeliveryActionResult>;
  /** Administration : enregistrer l'offre de livraison gratuite (interrupteur général + branches). */
  saveFreeDelivery: (enabled: boolean, branches: BranchFreeDeliveryInput[]) => Promise<DeliveryActionResult>;
  /** Administration : horaires par branche (interrupteur + uniquement les branches modifiées). */
  saveBranchHours: (enabled: boolean, branches: BranchHoursInput[]) => Promise<DeliveryActionResult>;
}

const DeliveryContext = createContext<DeliveryContextType | undefined>(undefined);

export function DeliveryProvider({
  initialData,
  children,
}: {
  /** Données lues côté serveur (évite un premier affichage sans branches). */
  initialData: { branches: Branch[]; zones: DeliveryZone[]; freeDeliveryEnabled: boolean; branchHoursEnabled: boolean } | null;
  children: React.ReactNode;
}) {
  const useSupabase = isSupabaseConfigured();
  const [branches, setBranches] = useState<Branch[]>(initialData?.branches ?? (useSupabase ? [] : DEMO_BRANCHES));
  const [zones, setZones] = useState<DeliveryZone[]>(initialData?.zones ?? (useSupabase ? [] : DEMO_ZONES));
  const [freeDeliveryEnabled, setFreeDeliveryEnabled] = useState<boolean>(
    initialData?.freeDeliveryEnabled ?? (useSupabase ? false : DEMO_FREE_DELIVERY_ENABLED)
  );
  const [branchHoursEnabled, setBranchHoursEnabled] = useState<boolean>(initialData?.branchHoursEnabled ?? false);
  const [isLoaded, setIsLoaded] = useState(initialData !== null || !useSupabase);
  const loadSeq = useRef(0);

  const reload = useCallback(async () => {
    if (!useSupabase) return;
    const seq = ++loadSeq.current;
    const supabase = createClient();
    const [b, z, r] = await Promise.all([
      supabase.from("branches").select("*").eq("restaurant_id", RESTAURANT_ID).order("created_at").order("name"),
      supabase.from("delivery_zones").select("*").eq("restaurant_id", RESTAURANT_ID).eq("is_active", true).order("created_at"),
      supabase.from("restaurants").select("free_delivery_enabled, branch_hours_enabled").eq("id", RESTAURANT_ID).maybeSingle(),
    ]);
    if (seq !== loadSeq.current) return;
    if (b.error || z.error) {
      console.warn("Branches / zones de livraison indisponibles :", (b.error ?? z.error)?.message);
      return;
    }
    if (!r.error) {
      setFreeDeliveryEnabled(r.data?.free_delivery_enabled === true);
      setBranchHoursEnabled(r.data?.branch_hours_enabled === true);
    }
    setBranches((b.data ?? []).map(branchFromRow).filter((x): x is Branch => x !== null));
    setZones((z.data ?? []).map(zoneFromRow).filter((x): x is DeliveryZone => x !== null));
    setIsLoaded(true);
  }, [useSupabase]);

  useEffect(() => {
    // Rafraîchissement après le montage + synchronisation en temps réel avec l'administration
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec une source externe
    void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);

    const supabase = useSupabase ? createClient() : null;
    const filter = `restaurant_id=eq.${RESTAURANT_ID}`;
    const channel = supabase
      ?.channel(`shakpot-delivery-${RESTAURANT_ID}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "branches", filter }, () => void reload())
      .on("postgres_changes", { event: "*", schema: "public", table: "delivery_zones", filter }, () => void reload())
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "restaurants", filter: `id=eq.${RESTAURANT_ID}` },
        () => void reload()
      )
      .subscribe();

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [reload, useSupabase]);

  const run = useCallback(
    async (
      action: () => PromiseLike<{ error: { message: string } | null }>,
      onSuccess?: () => void
    ): Promise<DeliveryActionResult> => {
      if (!useSupabase) return { ok: false, error: "Supabase n'est pas configuré : enregistrement impossible." };
      try {
        const { error } = await action();
        if (error) return { ok: false, error: error.message };
        // Mise à jour locale immédiate (évite un affichage intermédiaire périmé pendant le rechargement)
        onSuccess?.();
        await reload();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Erreur réseau : vérifiez votre connexion internet." };
      }
    },
    [useSupabase, reload]
  );

  const saveBranch = useCallback(
    (branchId: string | null, branch: { name: string; whatsappPhone: string; displayPhone: string }) =>
      run(() =>
        createClient().rpc("admin_save_branch", {
          p_restaurant_id: RESTAURANT_ID,
          p_branch_slug: branchId,
          p_name: branch.name,
          p_whatsapp_phone: branch.whatsappPhone,
          p_display_phone: branch.displayPhone,
        })
      ),
    [run]
  );

  const deleteBranch = useCallback(
    (branchId: string) =>
      run(
        () => createClient().rpc("admin_delete_branch", { p_restaurant_id: RESTAURANT_ID, p_branch_slug: branchId }),
        () => {
          setBranches((prev) => prev.filter((b) => b.id !== branchId));
          setZones((prev) => prev.filter((z) => z.branchId !== branchId));
        }
      ),
    [run]
  );

  const setBranchDelivery = useCallback(
    (branchId: string, enabled: boolean) =>
      run(() =>
        createClient().rpc("admin_set_branch_delivery", {
          p_restaurant_id: RESTAURANT_ID,
          p_branch_slug: branchId,
          p_enabled: enabled,
        }),
        () => setBranches((prev) => prev.map((b) => (b.id === branchId ? { ...b, deliveryEnabled: enabled } : b)))
      ),
    [run]
  );

  const setBranchServices = useCallback(
    (branchId: string, services: BranchServices) =>
      run(
        () =>
          createClient().rpc("admin_set_branch_services", {
            p_restaurant_id: RESTAURANT_ID,
            p_branch_slug: branchId,
            p_delivery: services.delivery,
            p_dine_in: services.dineIn,
            p_takeaway: services.takeaway,
          }),
        () =>
          setBranches((prev) =>
            prev.map((b) =>
              b.id === branchId
                ? { ...b, deliveryEnabled: services.delivery, dineInEnabled: services.dineIn, takeawayEnabled: services.takeaway }
                : b
            )
          )
      ),
    [run]
  );

  const saveZone = useCallback(
    (branchId: string, zoneId: string | null, zone: { name: string; description: string; price: number }) =>
      run(() =>
        createClient().rpc("admin_save_delivery_zone", {
          p_restaurant_id: RESTAURANT_ID,
          p_branch_slug: branchId,
          p_zone_id: zoneId,
          p_name: zone.name,
          p_description: zone.description || null,
          p_price: zone.price,
        })
      ),
    [run]
  );

  const deleteZone = useCallback(
    (zoneId: string) =>
      run(() =>
        createClient().rpc("admin_delete_delivery_zone", { p_restaurant_id: RESTAURANT_ID, p_zone_id: zoneId }),
        () => setZones((prev) => prev.filter((z) => z.id !== zoneId))
      ),
    [run]
  );

  const saveFreeDelivery = useCallback(
    (enabled: boolean, input: BranchFreeDeliveryInput[]) =>
      run(
        () =>
          createClient().rpc("admin_save_free_delivery", {
            p_restaurant_id: RESTAURANT_ID,
            p_enabled: enabled,
            p_branches: input.map((b) => ({ slug: b.branchId, enabled: b.enabled, start: b.start, end: b.end })),
          }),
        () => {
          setFreeDeliveryEnabled(enabled);
          setBranches((prev) =>
            prev.map((b) => {
              const next = input.find((x) => x.branchId === b.id);
              return next
                ? { ...b, freeDeliveryEnabled: next.enabled, freeDeliveryStart: next.start, freeDeliveryEnd: next.end }
                : b;
            })
          );
        }
      ),
    [run]
  );

  const saveBranchHours = useCallback(
    (enabled: boolean, input: BranchHoursInput[]) =>
      run(
        () =>
          createClient().rpc("admin_save_branch_hours", {
            p_restaurant_id: RESTAURANT_ID,
            p_enabled: enabled,
            p_branches: input.map((b) => ({
              slug: b.branchId,
              hours: b.hours?.map((d) => ({ closed: d.closed, open: d.open, close: d.close })) ?? null,
            })),
          }),
        () => {
          setBranchHoursEnabled(enabled);
          setBranches((prev) =>
            prev.map((b) => {
              const next = input.find((x) => x.branchId === b.id);
              return next ? { ...b, openingHours: next.hours } : b;
            })
          );
        }
      ),
    [run]
  );

  const activeBranches = branches.filter((b) => b.isActive);

  return (
    <DeliveryContext.Provider
      value={{
        branches,
        activeBranches,
        zones,
        freeDeliveryEnabled,
        branchHoursEnabled,
        isLoaded,
        reload,
        saveBranch,
        deleteBranch,
        setBranchDelivery,
        setBranchServices,
        saveZone,
        deleteZone,
        saveFreeDelivery,
        saveBranchHours,
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
}

export function useDelivery() {
  const context = useContext(DeliveryContext);
  if (!context) throw new Error("useDelivery must be used within a DeliveryProvider");
  return context;
}
