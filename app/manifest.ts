import type { MetadataRoute } from "next";
import { fetchSiteSettings } from "@/lib/siteSettings.server";
import { DEFAULT_SITE_SETTINGS, appIconVersion, siteDescription, siteTitle } from "@/lib/siteSettings";
import { appIconPath } from "@/lib/seo";

/** Régénéré au plus toutes les 60 s (même délai que les métadonnées des pages). */
export const revalidate = 60;

/**
 * Manifeste de l'application installée (« Ajouter à l'écran d'accueil » / « Installer l'application ») :
 * nom = Paramètres → SEO → Titre du site ; icônes générées à partir de Paramètres → SEO → Favicon
 * (ou du logo du restaurant tant qu'aucun favicon n'est configuré). Chaque déploiement lit SON
 * restaurant (RESTAURANT_ID) : aucun mélange possible entre restaurants.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = (await fetchSiteSettings()) ?? DEFAULT_SITE_SETTINGS;
  const name = siteTitle(settings);
  const version = appIconVersion(settings);
  const background = settings.displayMode === "dark" ? "#0b1120" : "#ffffff";

  return {
    id: "/",
    name,
    short_name: name,
    description: siteDescription(settings) || undefined,
    lang: settings.language,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: background,
    theme_color: settings.primaryColor,
    // Permet au site de savoir que l'application est déjà installée (aucune invitation dans ce cas)
    related_applications: [{ platform: "webapp", url: "/manifest.webmanifest" }],
    icons: [
      { src: appIconPath("192", version), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: appIconPath("512", version), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: appIconPath("maskable", version), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
