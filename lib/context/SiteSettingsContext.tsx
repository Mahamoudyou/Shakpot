"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { homeDeliveryToPayload } from "@/lib/homeDelivery";
import { homeContentToPayload } from "@/lib/homeContent";
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_COLUMNS,
  SiteSettings,
  RestaurantRow,
  settingsFromRow,
  settingsToPayload,
  appearanceToPayload,
  companyToPayload,
  seoToPayload,
  siteTitle,
  faviconSource,
  normalizeHexColor,
  readableTextColor,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
} from "@/lib/siteSettings";

/** Dernier mode d'affichage imposé par le restaurant (le visiteur peut ensuite basculer lui-même). */
const DISPLAY_MODE_KEY = "shakpot_display_mode";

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
  /** Enregistre l'apparence (mode, en-tête, thème, couleurs) dans Supabase. */
  saveAppearance: (next: SiteSettings) => Promise<SaveResult>;
  /** Enregistre l'onglet Entreprise (adresses, horaires, fermeture, fuseau, modes de commande). */
  saveCompany: (next: SiteSettings) => Promise<SaveResult>;
  /** Enregistre l'onglet SEO (titre, description, mots-clés, favicon, partage, Google). */
  saveSeo: (next: SiteSettings) => Promise<SaveResult>;
  /** Enregistre le bloc « Livraison » de la page d'accueil (Paramètres → Apparence → Personnaliser). */
  saveHomeDelivery: (next: SiteSettings) => Promise<SaveResult>;
  /** Enregistre le contenu du premier thème : Hero, menu, en-tête, pied de page. */
  saveHomeContent: (next: SiteSettings) => Promise<SaveResult>;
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

  // Langue de la page (<html lang>) : gérée par components/layout/LanguageGate (langue du visiteur).
  const pathname = usePathname();

  const callSaveRpc = useCallback(
    async (
      rpc:
        | "admin_update_restaurant_settings"
        | "admin_update_restaurant_appearance"
        | "admin_update_restaurant_company"
        | "admin_update_restaurant_seo"
        | "admin_update_home_delivery"
        | "admin_update_home_content",
      next: SiteSettings
    ): Promise<SaveResult> => {
      if (!useSupabase) {
        return { ok: false, error: "Supabase n'est pas configuré : enregistrement impossible." };
      }
      try {
        const { data, error } = await createClient().rpc(rpc, {
          p_restaurant_id: RESTAURANT_ID,
          p_settings:
            rpc === "admin_update_restaurant_settings"
              ? settingsToPayload(next)
              : rpc === "admin_update_restaurant_company"
                ? companyToPayload(next)
                : rpc === "admin_update_restaurant_seo"
                  ? seoToPayload(next)
                  : rpc === "admin_update_home_delivery"
                    ? next.homeDelivery ? homeDeliveryToPayload(next.homeDelivery) : null
                    : rpc === "admin_update_home_content"
                      ? homeContentToPayload(next.homeContent)
                      : appearanceToPayload(next),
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

  const saveSettings = useCallback(
    (next: SiteSettings) => callSaveRpc("admin_update_restaurant_settings", next),
    [callSaveRpc]
  );
  const saveAppearance = useCallback(
    (next: SiteSettings) => callSaveRpc("admin_update_restaurant_appearance", next),
    [callSaveRpc]
  );
  const saveCompany = useCallback(
    (next: SiteSettings) => callSaveRpc("admin_update_restaurant_company", next),
    [callSaveRpc]
  );
  const saveSeo = useCallback(
    (next: SiteSettings) => callSaveRpc("admin_update_restaurant_seo", next),
    [callSaveRpc]
  );
  const saveHomeDelivery = useCallback(
    (next: SiteSettings) => callSaveRpc("admin_update_home_delivery", next),
    [callSaveRpc]
  );

  const saveHomeContent = useCallback(
    (next: SiteSettings) => callSaveRpc("admin_update_home_content", next),
    [callSaveRpc]
  );

  // Titre de l'onglet et favicon mis à jour sans rechargement (le HTML servi aux moteurs de
  // recherche est, lui, régénéré côté serveur : voir generateMetadata dans app/layout.tsx).
  const title = siteTitle(settings);
  const favicon = faviconSource(settings);
  useEffect(() => {
    if (document.title !== title) document.title = title;
  }, [title, pathname]);
  useEffect(() => {
    if (!favicon) return;
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]').forEach((link) => {
      if (link.href !== favicon) link.href = favicon;
    });
  }, [favicon]);

  return (
    <SiteSettingsContext.Provider value={{ settings, isLoaded, reload, saveSettings, saveAppearance, saveCompany, saveSeo, saveHomeDelivery, saveHomeContent }}>
      <BrandColors primary={settings.primaryColor} secondary={settings.secondaryColor} />
      <DisplayModeSync mode={settings.displayMode} />
      {children}
    </SiteSettingsContext.Provider>
  );
}

/**
 * Nuances exactes de la palette d'origine du site (avant V5.5) : rose (primaire #e11d48),
 * jaune (secondaire #eab308) et ambre (accents des dégradés). Appliquées uniquement quand le
 * restaurant utilise ces deux couleurs, pour retrouver exactement l'apparence d'origine.
 */
const ORIGINAL_PALETTE_VARS = [
  "--brand-primary-50:#fff1f2",
  "--brand-primary-100:#ffe4e6",
  "--brand-primary-200:oklch(89.2% 0.058 10.001)",
  "--brand-primary-300:oklch(81% 0.117 11.638)",
  "--brand-primary-400:oklch(71.2% 0.194 13.428)",
  "--brand-primary-500:#f43f5e",
  "--brand-primary-600:#e11d48",
  "--brand-primary-700:#be123c",
  "--brand-primary-800:oklch(45.5% 0.188 13.697)",
  "--brand-primary-900:oklch(41% 0.159 10.272)",
  "--brand-primary-950:oklch(27.1% 0.105 12.094)",
  "--brand-secondary-50:#fefce8",
  "--brand-secondary-100:oklch(97.3% 0.071 103.193)",
  "--brand-secondary-200:oklch(94.5% 0.129 101.54)",
  "--brand-secondary-300:oklch(90.5% 0.182 98.111)",
  "--brand-secondary-400:#facc15",
  "--brand-secondary-500:#eab308",
  "--brand-secondary-600:#ca8a04",
  "--brand-secondary-700:oklch(55.4% 0.135 66.442)",
  "--brand-secondary-800:oklch(47.6% 0.114 61.907)",
  "--brand-secondary-900:oklch(42.1% 0.095 57.708)",
  "--brand-secondary-950:oklch(28.6% 0.066 53.813)",
  "--brand-accent-300:oklch(87.9% 0.169 91.605)",
  "--brand-accent-400:oklch(82.8% 0.189 84.429)",
  "--brand-accent-500:oklch(76.9% 0.188 70.08)",
  "--brand-accent-600:oklch(66.6% 0.179 58.318)",
].join(";");

/** Applique la palette du restaurant à tout le site (toutes les nuances en découlent, voir globals.css). */
function BrandColors({ primary, secondary }: { primary: string; secondary: string }) {
  // Valeurs revalidées : seules des couleurs « #rrggbb » peuvent être injectées dans la feuille de style
  const p = normalizeHexColor(primary) ?? DEFAULT_PRIMARY_COLOR;
  const s = normalizeHexColor(secondary) ?? DEFAULT_SECONDARY_COLOR;
  const original = p === DEFAULT_PRIMARY_COLOR && s === DEFAULT_SECONDARY_COLOR ? `;${ORIGINAL_PALETTE_VARS}` : "";
  return <style dangerouslySetInnerHTML={{ __html: `:root{--brand-primary:${p};--brand-secondary:${s};--brand-on-primary:${readableTextColor(p)};--brand-on-secondary:${readableTextColor(s)}${original}}` }} />;
}

/**
 * Quand le restaurant change de mode d'affichage, on l'applique à chaque visiteur
 * (une seule fois : il garde ensuite la possibilité de basculer avec le bouton soleil / lune).
 */
function DisplayModeSync({ mode }: { mode: SiteSettings["displayMode"] }) {
  const { setTheme } = useTheme();
  useEffect(() => {
    try {
      if (localStorage.getItem(DISPLAY_MODE_KEY) === mode) return;
      localStorage.setItem(DISPLAY_MODE_KEY, mode);
    } catch {
      // Stockage indisponible (navigation privée stricte) : on applique quand même
    }
    setTheme(mode);
  }, [mode, setTheme]);
  return null;
}

export function useSiteSettings() {
  const context = useContext(SiteSettingsContext);
  if (!context) {
    throw new Error("useSiteSettings must be used within a SiteSettingsProvider");
  }
  return context;
}
