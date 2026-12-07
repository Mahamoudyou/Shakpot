"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X, Upload, Loader2, ImageOff, Check } from "lucide-react";
import {
  listRestaurantMedia,
  uploadProductImage,
  MediaFolder,
  MediaItem,
} from "@/lib/supabase/storage";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 Mo

interface MediaLibraryModalProps {
  title: string;
  /** Dossier dans lequel les nouvelles images sont envoyées. */
  uploadFolder: MediaFolder;
  selectedUrl: string | null;
  onSelect: (url: string) => void;
  onClose: () => void;
}

/** Bibliothèque des images du restaurant (Supabase Storage) avec envoi de nouvelles images. */
export function MediaLibraryModal({ title, uploadFolder, selectedUrl, onSelect, onClose }: MediaLibraryModalProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    const result = await listRestaurantMedia();
    setItems(result.items);
    setError(result.error ?? null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement depuis Supabase Storage
    void load();
  }, [load]);

  // Fermeture avec la touche Échap
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Le fichier choisi n'est pas une image.");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("Image trop lourde (5 Mo maximum).");
      return;
    }
    setError(null);
    setIsUploading(true);
    const result = await uploadProductImage(file, uploadFolder);
    setIsUploading(false);
    if (result.error || !result.url) {
      setError(result.error || "L'envoi de l'image a échoué.");
      return;
    }
    onSelect(result.url);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[90vh] flex flex-col bg-surface border border-border rounded-t-3xl sm:rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-4 sm:p-5 border-b border-border">
          <h2 className="text-lg font-bold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <p className="text-sm text-muted">Choisissez une image existante ou importez-en une nouvelle.</p>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm disabled:opacity-60 transition-colors shrink-0"
          >
            {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{isUploading ? "Envoi en cours..." : "Importer une image"}</span>
          </button>
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={handleUpload} />
        </div>

        {error && (
          <p className="mx-4 sm:mx-5 mt-4 p-3 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm">{error}</p>
        )}

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-muted text-sm">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Chargement de la bibliothèque...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted text-sm text-center">
              <ImageOff className="w-8 h-8" />
              <span>Aucune image dans la bibliothèque pour le moment.</span>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {items.map((item) => {
                const isSelected = item.url === selectedUrl;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => onSelect(item.url)}
                    className={`relative aspect-square rounded-xl overflow-hidden border-2 bg-surface-hover transition-all hover:scale-[1.03] ${
                      isSelected ? "border-emerald-600 ring-2 ring-emerald-600/30" : "border-border hover:border-emerald-500/60"
                    }`}
                    title={item.path.split("/").pop()}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.url} alt="" loading="lazy" className="w-full h-full object-contain p-1" />
                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                        <Check className="w-4 h-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
