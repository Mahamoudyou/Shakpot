"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { PaymentMethod, PaymentMethodInput, mapPaymentMethod } from "@/lib/payments";

export interface PaymentActionResult {
  ok: boolean;
  error?: string;
}

interface PaymentContextType {
  /** Méthodes de paiement du restaurant (actives pour le public ; toutes pour son équipe). */
  methods: PaymentMethod[];
  isLoaded: boolean;
  reload: () => Promise<void>;
  /** Administration : créer (methodId null) ou modifier une méthode. */
  saveMethod: (methodId: string | null, input: PaymentMethodInput) => Promise<PaymentActionResult>;
  /** Administration : supprimer définitivement une méthode. */
  deleteMethod: (methodId: string) => Promise<PaymentActionResult>;
}

const PaymentContext = createContext<PaymentContextType | undefined>(undefined);

/** Méthodes de paiement par branche (Administration → Paiements), synchronisées en temps réel. */
export function PaymentProvider({ children }: { children: React.ReactNode }) {
  const useSupabase = isSupabaseConfigured();
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [isLoaded, setIsLoaded] = useState(!useSupabase);
  const loadSeq = useRef(0);

  const reload = useCallback(async () => {
    if (!useSupabase) return;
    const seq = ++loadSeq.current;
    const { data, error } = await createClient()
      .from("payment_methods")
      .select("*")
      .eq("restaurant_id", RESTAURANT_ID)
      .order("sort_order")
      .order("created_at");
    if (seq !== loadSeq.current) return;
    if (error) {
      // Table absente (base pas encore mise à jour) ou réseau : on garde l'état connu
      console.warn("Méthodes de paiement indisponibles :", error.message);
      setIsLoaded(true);
      return;
    }
    setMethods((data ?? []).map(mapPaymentMethod));
    setIsLoaded(true);
  }, [useSupabase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec une source externe
    void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    const supabase = useSupabase ? createClient() : null;
    const channel = supabase
      ?.channel(`shakpot-payments-${RESTAURANT_ID}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment_methods", filter: `restaurant_id=eq.${RESTAURANT_ID}` },
        () => void reload()
      )
      .subscribe();
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [reload, useSupabase]);

  const run = useCallback(
    async (action: () => PromiseLike<{ error: { message: string } | null }>): Promise<PaymentActionResult> => {
      if (!useSupabase) return { ok: false, error: "Supabase n'est pas configuré : enregistrement impossible." };
      try {
        const { error } = await action();
        if (error) return { ok: false, error: error.message };
        await reload();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Erreur réseau : vérifiez votre connexion internet." };
      }
    },
    [useSupabase, reload]
  );

  const saveMethod = useCallback(
    (methodId: string | null, input: PaymentMethodInput) =>
      run(() =>
        createClient().rpc("admin_save_payment_method", {
          p_restaurant_id: RESTAURANT_ID,
          p_method_id: methodId,
          p_settings: {
            branch_slug: input.branchSlug,
            method_type: input.type,
            name: input.name,
            merchant_code: input.merchantCode,
            qr_code_url: input.qrCodeUrl,
            logo_url: input.logoUrl,
            instructions: input.instructions,
            is_active: input.isActive,
          },
        })
      ),
    [run]
  );

  const deleteMethod = useCallback(
    (methodId: string) => run(() => createClient().rpc("admin_delete_payment_method", { p_method_id: methodId })),
    [run]
  );

  return (
    <PaymentContext.Provider value={{ methods, isLoaded, reload, saveMethod, deleteMethod }}>
      {children}
    </PaymentContext.Provider>
  );
}

export function usePayments() {
  const ctx = useContext(PaymentContext);
  if (!ctx) throw new Error("usePayments doit être utilisé dans un PaymentProvider");
  return ctx;
}
