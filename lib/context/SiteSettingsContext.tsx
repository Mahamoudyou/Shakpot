"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_COLUMNS,
  SiteSettings,
  RestaurantRow,
  settingsFromRow,
  settingsToPayload,
} from "@/lib/siteSettings";

export interface SaveResult {
  ok: boolean;
  error?: string;
  /** Paramètres réellement enregistrés (nettoyés par le serveur). */
  saved?: SiteSettings;
}

interface SiteSettingsContextType {
  settings: SiteSettings;
  /** true dès que les paramètres proviennent de la base (ou du rendu serveur). */
  isLoaded: boolean;
  reload: () => Promise<void>;
  /** Enregistre les paramètres dans Supabase (réservé aux administrateurs, vérifié côté serveur). */
  saveSettings: (next: SiteSettings) => Promise<SaveResult>;
}

const SiteSettingsContext = createContext<SiteSettingsContextType | undefined>(undefined);

export function SiteSettingsProvider({
  initialSettings,
  children,
}: {
  /** Paramètres lus côté serveur (évite d'afficher des valeurs par défaut au premier rendu). */
  initialSettings: SiteSettings | null;
  children: React.ReactNode;
}) {
  const [settings, setSettings] = useState<SiteSettings>(initialSettings ?? DEFAULT_SITE_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(initialSettings !== null);
  const useSupabase = isSupabaseConfigured();
  const loadSeq = useRef(0);

  const reload = useCallback(async () => {
    if (!useSupabase) {
      setIsLoaded(true);
      return;
    }
    const seq = ++loadSeq.current;
    const { data, error } = await createClient()
      .from("restaurants")
      .select(SITE_SETTINGS_COLUMNS)
      .eq("id", RESTAURANT_ID)
      .maybeSingle();
    if (seq !== loadSeq.current) return;
    if (error) {
      console.warn("Paramètres du site indisponibles :", error.message);
      return;
    }
    if (data) {
      setSettings(settingsFromRow(data as Partial<RestaurantRow>));
      setIsLoaded(true);
    }
  }, [useSupabase]);

  useEffect(() => {
    // Rafraîchissement après le montage + synchronisation en temps réel avec l'administration
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec une source externe
    void reload();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    const supabase = useSupabase ? createClient() : null;
    const channel = supabase
      ?.channel(`shakpot-settings-${RESTAURANT_ID}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "restaurants", filter: `id=eq.${RESTAURANT_ID}` },
        () => void reload()
      )
      .subscribe();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [reload, useSupabase]);

  // Langue de la page (lecteurs d'écran, correcteur) mise à jour sans rechargement
  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  const saveSettings = useCallback(
    async (next: SiteSettings): Promise<SaveResult> => {
      if (!useSupabase) {
        return { ok: false, error: "Supabase n'est pas configuré : enregistrement impossible." };
      }
      try {
        const { data, error } = await createClient().rpc("admin_update_restaurant_settings", {
          p_restaurant_id: RESTAURANT_ID,
          p_settings: settingsToPayload(next),
        });
        if (error) return { ok: false, error: error.message };
        // Valeurs réellement enregistrées (nettoyées et validées par le serveur)
        const saved = settingsFromRow(data as Partial<RestaurantRow>);
        setSettings(saved);
        return { ok: true, saved };
      } catch (e) {
        return {
          ok: false,
          error: e instanceof Error ? e.message : "Erreur réseau : vérifiez votre connexion internet.",
        };
      }
    },
    [useSupabase]
  );

  return (
    <SiteSettingsContext.Provider value={{ settings, isLoaded, reload, saveSettings }}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

export function useSiteSettings() {
  const context = useContext(SiteSettingsContext);
  if (!context) {
    throw new Error("useSiteSettings must be used within a SiteSettingsProvider");
  }
  return context;
}
