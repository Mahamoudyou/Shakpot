// ==============================================================================
// CONFIGURATION CENTRALE NAAN STOP
// Toutes les constantes partagées (identifiant restaurant, contacts, Supabase)
// sont regroupées ici pour éviter les valeurs codées en dur dispersées.
// ==============================================================================

/** Identifiant (UUID) du restaurant dans Supabase. Surchargeable via NEXT_PUBLIC_RESTAURANT_ID. */
export const RESTAURANT_ID =
  process.env.NEXT_PUBLIC_RESTAURANT_ID || "00000000-0000-0000-0000-000000000001";

/** Fuseau horaire officiel de Djibouti (UTC+3), utilisé pour les offres horaires. */
export const RESTAURANT_TIMEZONE = "Africa/Djibouti";

/** Indique si une instance Supabase réelle est configurée (sinon : mode local / localStorage). */
export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  return (
    url.startsWith("https://") &&
    !url.includes("votre-projet") &&
    !url.includes("mock.supabase.co") &&
    key.length > 0 &&
    !key.includes("votre-anon-key")
  );
}

/** Coordonnées publiques du restaurant. */
export const RESTAURANT_INFO = {
  name: "NAAN STOP",
  fullName: "NAAN STOP Fast-Food",
  city: "Djibouti-ville",
  currency: "FDJ",
  currencyLabel: "Franc Djiboutien (FDJ)",
  email: "contact@shakpot.dj",
  /** Numéro principal au format international sans « + » (utilisé pour wa.me et tel:). */
  mainPhone: "25377377502",
  mainPhoneDisplay: "+253 77 37 75 02",
  /** Réseaux sociaux : laisser vide pour masquer l'icône correspondante. */
  socials: {
    tiktok: "https://www.tiktok.com/@naanstop.fastfood",
    instagram: "https://www.instagram.com/naanstop.dj/",
    facebook: "https://www.facebook.com/search/top?q=Naan-STOP%20fast-food",
  },
} as const;

export function whatsappLink(phone: string, message?: string): string {
  return `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
