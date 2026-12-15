"use client";

import { useState } from "react";
import { Upload, X, ImageIcon } from "lucide-react";
import type { MediaFolder } from "@/lib/supabase/storage";
import { MediaLibraryModal } from "./MediaLibraryModal";

interface ImageFieldProps {
  label: string;
  hint: string;
  value: string | null;
  /** Image affichée par le site tant qu'aucune n'est choisie (aperçu). */
  defaultPreview?: string;
  folder: MediaFolder;
  disabled?: boolean;
  onChange: (url: string | null) => void;
}

/** Champ image : aperçu + « Choisir depuis la bibliothèque » + « Supprimer l'image ». */
export function ImageField({ label, hint, value, defaultPreview, folder, disabled, onChange }: ImageFieldProps) {
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);

  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-foreground">{label}</p>

      <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 p-4 sm:p-6 rounded-2xl border border-border bg-surface">
        <div className="w-32 h-32 mx-auto sm:mx-0 shrink-0 rounded-xl border-2 border-dashed border-sky-200 dark:border-sky-900 flex items-center justify-center overflow-hidden bg-background">
          {value || defaultPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value ?? defaultPreview} alt={label} className="w-full h-full object-contain p-2" />
          ) : (
            <ImageIcon className="w-8 h-8 text-muted" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 flex flex-col gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsLibraryOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-surface hover:bg-surface-hover text-foreground text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Upload className="w-4 h-4" />
            <span>Choisir depuis la bibliothèque</span>
          </button>
          {value && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(null)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <X className="w-4 h-4" />
              <span>{defaultPreview ? "Remettre l'image d'origine" : "Supprimer l'image"}</span>
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-muted px-1">{hint}</p>

      {isLibraryOpen && (
        <MediaLibraryModal
          title={label}
          uploadFolder={folder}
          selectedUrl={value}
          onSelect={(url) => {
            onChange(url);
            setIsLibraryOpen(false);
          }}
          onClose={() => setIsLibraryOpen(false)}
        />
      )}
    </div>
  );
}
