// Module réservé au serveur (appelé uniquement depuis app/layout.tsx).
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { SITE_SETTINGS_COLUMNS, SiteSettings, RestaurantRow, settingsFromRow } from "@/lib/siteSettings";

/** Délai de mise en cache côté serveur (le navigateur se met ensuite à jour en temps réel). */
const REVALIDATE_SECONDS = 60;

/**
 * Lit les paramètres du restaurant côté serveur (titre, description et langue de la page,
 * premier affichage sans valeurs par défaut). Renvoie null si la base est indisponible.
 */
export async function fetchSiteSettings(): Promise<SiteSettings | null> {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;

  try {
    const query = new URLSearchParams({
      select: SITE_SETTINGS_COLUMNS.replace(/\s/g, ""),
      id: `eq.${RESTAURANT_ID}`,
    });
    const response = await fetch(`${url}/rest/v1/restaurants?${query.toString()}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      next: { revalidate: REVALIDATE_SECONDS, tags: ["site-settings"] },
    });
    if (!response.ok) return null;
    const rows = (await response.json()) as Partial<RestaurantRow>[];
    return rows.length > 0 ? settingsFromRow(rows[0]) : null;
  } catch {
    return null;
  }
}
