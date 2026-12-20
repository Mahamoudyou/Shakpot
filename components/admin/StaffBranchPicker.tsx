"use client";

import { useEffect, useRef } from "react";
import { AlertCircle, Store } from "lucide-react";
import type { Branch } from "@/lib/delivery";
import type { StaffBranchChoice } from "@/lib/staff";

interface StaffBranchPickerProps {
  branches: Branch[];
  value: StaffBranchChoice;
  error?: string;
  disabled?: boolean;
  onChange: (choice: StaffBranchChoice) => void;
}

/**
 * Personnel → branches d'un membre Staff (V5.17) : une, plusieurs ou « Toutes les branches »
 * (branches futures comprises). Liste lue dans Supabase, jamais codée en dur.
 */
export function StaffBranchPicker({ branches, value, error, disabled, onChange }: StaffBranchPickerProps) {
  // Amenée à l'écran dès qu'elle apparaît (rôle Staff choisi) ou si le choix manque
  const rootRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error]);

  const isChecked = (id: string) => value.allBranches || value.branchSlugs.includes(id);

  const toggle = (id: string, checked: boolean) => {
    // Décocher une branche alors que « Toutes » est actif : les autres restent cochées
    const current = value.allBranches ? branches.map((b) => b.id) : value.branchSlugs;
    const wanted = branches.map((b) => b.id).filter((x) => (x === id ? checked : current.includes(x)));
    onChange({ allBranches: false, branchSlugs: wanted });
  };

  const row = "flex items-center gap-3 px-3.5 py-3 cursor-pointer text-sm text-foreground hover:bg-surface-hover transition-colors";
  const box = "w-4 h-4 shrink-0 accent-emerald-700 cursor-pointer";

  return (
    <fieldset ref={rootRef} disabled={disabled} aria-invalid={error ? true : undefined}>
      <legend className="block text-sm font-bold text-foreground mb-1.5">
        Sélectionner les branches <span className="text-red-500">*</span>
      </legend>
      {branches.length === 0 ? (
        <p className="text-sm text-muted bg-surface-hover p-3.5 rounded-xl border border-border">
          Aucune branche enregistrée. Ajoutez d&apos;abord une branche dans Paramètres → Entreprise → Gestion des
          branches.
        </p>
      ) : (
        <div className={`rounded-xl border overflow-hidden divide-y divide-border ${error ? "border-red-500" : "border-border"}`}>
          <label className={`${row} bg-surface-hover/60`}>
            <input
              type="checkbox"
              className={box}
              checked={value.allBranches}
              onChange={(e) => onChange({ allBranches: e.target.checked, branchSlugs: [] })}
            />
            <span>
              <span className="block font-bold">Toutes les branches</span>
              <span className="block text-xs text-muted">Y compris celles ajoutées plus tard.</span>
            </span>
          </label>
          {branches.map((b) => (
            <label key={b.id} className={row}>
              <input type="checkbox" className={box} checked={isChecked(b.id)} onChange={(e) => toggle(b.id, e.target.checked)} />
              <Store className="w-4 h-4 text-muted shrink-0" />
              <span className="font-semibold break-words min-w-0">{b.name}</span>
            </label>
          ))}
        </div>
      )}
      {error ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-semibold mt-1 flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
        </p>
      ) : (
        <p className="text-xs text-muted mt-1">
          Ce membre verra uniquement les commandes de ces branches et ne sera alerté que pour elles.
        </p>
      )}
    </fieldset>
  );
}
