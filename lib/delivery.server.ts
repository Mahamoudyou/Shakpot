// Module réservé au serveur (appelé uniquement depuis app/layout.tsx).
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";
import { Branch, DeliveryZone, branchFromRow, zoneFromRow } from "@/lib/delivery";

const REVALIDATE_SECONDS = 60;

export interface DeliveryData {
  branches: Branch[];
  zones: DeliveryZone[];
  /** Interrupteur général « livraison gratuite » du restaurant. */
  freeDeliveryEnabled: boolean;
  /** Horaires indépendants par branche activés. */
  branchHoursEnabled: boolean;
}

/**
 * Branches et zones de livraison du restaurant (lecture publique : seules les lignes actives),
 * pour un premier affichage complet. Le navigateur se met ensuite à jour en temps réel.
 */
export async function fetchDeliveryData(): Promise<DeliveryData | null> {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
  const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };
  const opts = { headers, next: { revalidate: REVALIDATE_SECONDS, tags: ["delivery"] } };

  try {
    const [b, z, r] = await Promise.all([
      fetch(`${url}/rest/v1/branches?select=*&restaurant_id=eq.${RESTAURANT_ID}&order=created_at.asc,name.asc`, opts),
      fetch(`${url}/rest/v1/delivery_zones?select=*&restaurant_id=eq.${RESTAURANT_ID}&is_active=eq.true&order=created_at.asc`, opts),
      fetch(`${url}/rest/v1/restaurants?select=free_delivery_enabled,branch_hours_enabled&id=eq.${RESTAURANT_ID}`, opts),
    ]);
    if (!b.ok || !z.ok) return null;
    const restaurant = r.ok ? ((await r.json()) as { free_delivery_enabled?: boolean; branch_hours_enabled?: boolean }[])[0] : undefined;
    const branches = ((await b.json()) as Parameters<typeof branchFromRow>[0][]).map(branchFromRow).filter((x): x is Branch => x !== null);
    const zones = ((await z.json()) as Parameters<typeof zoneFromRow>[0][]).map(zoneFromRow).filter((x): x is DeliveryZone => x !== null);
    return {
      branches,
      zones,
      freeDeliveryEnabled: restaurant?.free_delivery_enabled === true,
      branchHoursEnabled: restaurant?.branch_hours_enabled === true,
    };
  } catch {
    return null;
  }
}
