"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

/** Fenêtre modale (fermeture par Échap, clic sur le fond ou la croix). */
export function Modal({
  title,
  busy,
  onClose,
  children,
  footer,
  size = "md",
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  size?: "sm" | "md";
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div
        className={`relative w-full ${size === "sm" ? "max-w-md" : "max-w-lg"} max-h-[92vh] flex flex-col rounded-2xl bg-surface text-foreground border border-border shadow-2xl`}
      >
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-border">
          <h3 className="text-lg sm:text-xl font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">{children}</div>
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 px-5 sm:px-6 py-4 border-t border-border">
          {footer}
        </div>
      </div>
    </div>
  );
}
