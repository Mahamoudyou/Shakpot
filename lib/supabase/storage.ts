import { createClient } from "./client";
import { RESTAURANT_ID, isSupabaseConfigured } from "@/lib/config";

export const DEFAULT_RESTAURANT_ID = RESTAURANT_ID;

/** Dossiers d'images du restaurant dans le bucket « restaurant-media ». */
export const MEDIA_FOLDERS = ["logos", "covers", "products", "categories", "seo", "delivery", "payments", "hero"] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

export interface MediaItem {
  path: string;
  url: string;
  folder: MediaFolder;
  createdAt: string | null;
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|svg|avif)$/i;

/**
 * Liste les images déjà envoyées par le restaurant (bibliothèque), les plus récentes en premier.
 * En mode local (sans Supabase), la bibliothèque est vide.
 */
export async function listRestaurantMedia(
  restaurantId: string = DEFAULT_RESTAURANT_ID
): Promise<{ items: MediaItem[]; error?: string }> {
  if (!isSupabaseConfigured()) return { items: [] };
  const supabase = createClient();
  const bucket = supabase.storage.from("restaurant-media");
  const items: MediaItem[] = [];

  const results = await Promise.all(
    MEDIA_FOLDERS.map((folder) =>
      bucket.list(`${restaurantId}/${folder}`, { limit: 200, sortBy: { column: "created_at", order: "desc" } })
    )
  );

  for (let i = 0; i < results.length; i++) {
    const { data, error } = results[i];
    if (error) return { items: [], error: `Bibliothèque indisponible (${error.message}).` };
    for (const file of data ?? []) {
      if (!file.id || !IMAGE_EXTENSIONS.test(file.name)) continue;
      const path = `${restaurantId}/${MEDIA_FOLDERS[i]}/${file.name}`;
      items.push({
        path,
        url: bucket.getPublicUrl(path).data.publicUrl,
        folder: MEDIA_FOLDERS[i],
        createdAt: file.created_at ?? null,
      });
    }
  }

  items.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  return { items };
}

function readAsDataUrl(file: File): Promise<{ url: string; error?: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ url: reader.result as string });
    reader.onerror = () => resolve({ url: "", error: "Erreur lors de la lecture du fichier en local." });
    reader.readAsDataURL(file);
  });
}

/**
 * Téléverse une image vers Supabase Storage dans le bucket 'restaurant-media'.
 * Conforme à la politique Zero-Trust : le chemin débute par le restaurantId (UUID) et
 * l'utilisateur doit être membre du personnel de ce restaurant.
 *
 * - Mode local (Supabase non configuré) : l'image est conservée en Data URL.
 * - Mode Supabase : en cas d'échec, une erreur est renvoyée (aucune image base64 n'est
 *   enregistrée dans la base, ce qui l'alourdirait considérablement).
 */
export async function uploadProductImage(
  file: File,
  folder: MediaFolder = "products",
  restaurantId: string = DEFAULT_RESTAURANT_ID
): Promise<{ url: string; error?: string }> {
  try {
    if (!isSupabaseConfigured()) {
      return readAsDataUrl(file);
    }

    const supabase = createClient();

    // Nettoyer et générer un nom de fichier unique et sécurisé
    const fileExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const sanitizedBase = file.name
      .replace(/\.[^/.]+$/, "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 30);

    // {restaurant_id}/{folder}/{timestamp}_{name}.{ext}
    const fileName = `${restaurantId}/${folder}/${Date.now()}_${sanitizedBase}.${fileExt}`;

    const { data, error } = await supabase.storage
      .from("restaurant-media")
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type || `image/${fileExt}`,
      });

    if (error) {
      return { url: "", error: `Envoi vers Supabase Storage impossible (${error.message}).` };
    }

    const { data: publicUrlData } = supabase.storage
      .from("restaurant-media")
      .getPublicUrl(data.path);

    return { url: publicUrlData.publicUrl };
  } catch (err: unknown) {
    console.error("Upload error:", err);
    return {
      url: "",
      error: err instanceof Error ? err.message : "Erreur inconnue lors du téléversement.",
    };
  }
}
