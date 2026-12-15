"use client";

import { useState } from "react";
import { AlertTriangle, CopyPlus, Store, Trash2 } from "lucide-react";
import type { Branch } from "@/lib/delivery";
import { WeeklySchedule, getBranchOpening } from "@/lib/businessHours";
import { getDictionary } from "@/lib/i18n";
import { nextOpeningLabel } from "@/lib/useRestaurantStatus";
import { WeeklyHoursEditor } from "./WeeklyHoursEditor";

/** Horaires par branche (slug → 7 jours, null = non configurés). */
export type BranchHoursDraft = Record<string, WeeklySchedule | null>;

/**
 * Paramètres → Entreprise → Horaires d'ouverture → horaires par branche (V5.15).
 * Branches lues dans Supabase (ajout / suppression pris en compte automatiquement).
 */
export function BranchHoursPanel({
  branches,
  draft,
  generalHours,
  timezone,
  now,
  disabled,
  onChange,
}: {
  branches: Branch[];
  draft: BranchHoursDraft;
  /** Horaires généraux : point de départ proposé, jamais modifiés ici. */
  generalHours: WeeklySchedule;
  timezone: string;
  /** Heure actuelle (null pendant le rendu serveur). */
  now: Date | null;
  disabled: boolean;
  onChange: (branchId: string, hours: WeeklySchedule | null) => void;
}) {
  const [picked, setPicked] = useState("");
  const branch = branches.find((b) => b.id === picked) ?? branches[0] ?? null;
  const unconfigured = branches.filter((b) => b.isActive && !draft[b.id]);

  if (!branch) {
    return (
      <p className="text-sm text-muted bg-surface-hover p-4 rounded-xl border border-border">
        Aucune branche n&apos;est enregistrée pour ce restaurant.
      </p>
    );
  }

  const hours = draft[branch.id] ?? null;
  const stateOf = (b: Branch) => {
    const schedule = draft[b.id] ?? null;
    if (!b.isActive) return { label: "branche désactivée", open: false };
    if (!schedule) return { label: "non configurée", open: false };
    if (!now) return { label: "", open: true };
    const opening = getBranchOpening(schedule, timezone, now);
    return { label: opening.open ? "ouverte" : "fermée", open: opening.open };
  };
  const opening = hours && now ? getBranchOpening(hours, timezone, now) : null;

  return (
    <div className="rounded-2xl border border-border bg-surface-hover/40 p-4 sm:p-5 space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground">Horaires par branche</h3>
        <p className="text-xs text-muted mt-1">
          Chaque branche suit ses propres horaires, dans le fuseau horaire du restaurant. Une branche fermée ne peut pas
          recevoir de commande ; les autres restent disponibles. Les horaires généraux sont conservés, mais ne décident
          plus de l&apos;ouverture tant que cette option est active.
        </p>
      </div>

      {unconfigured.length > 0 && (
        <p className="flex items-start gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 rounded-xl p-3">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Sans horaires, une branche est considérée comme fermée : {unconfigured.map((b) => b.name).join(", ")}.
          </span>
        </p>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Branches (horaires)">
        {branches.map((b) => {
          const active = b.id === branch.id;
          const state = stateOf(b);
          return (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPicked(b.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 min-h-11 rounded-xl border text-sm font-bold transition-colors ${
                active
                  ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-600/20"
                  : "border-border bg-surface text-foreground hover:bg-surface-hover"
              }`}
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>{b.name}</span>
              {state.label && (
                <span
                  className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
                    state.open
                      ? "bg-emerald-600/15 text-emerald-700 dark:text-emerald-400"
                      : "bg-rose-600/10 text-rose-700 dark:text-rose-400"
                  }`}
                >
                  {state.label}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {hours ? (
        <div className="space-y-4">
          <WeeklyHoursEditor
            hours={hours}
            disabled={disabled}
            labelPrefix={`${branch.name}, `}
            onChange={(next) => onChange(branch.id, next)}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            {opening && (
              <p className={`text-xs font-semibold ${opening.open ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                {opening.open
                  ? `Avec ces horaires, ${branch.name} est actuellement OUVERTE.`
                  : `Avec ces horaires, ${branch.name} est actuellement FERMÉE${
                      opening.next ? ` (ouvre ${nextOpeningLabel(getDictionary("fr"), opening.next)})` : ""
                    }.`}
              </p>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(branch.id, null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Retirer les horaires de cette branche
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-surface p-5 text-center space-y-3">
          <p className="text-sm text-foreground">
            Les horaires de <strong>{branch.name}</strong> ne sont pas encore configurés.
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(branch.id, generalHours.map((d) => ({ ...d })))}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CopyPlus className="w-4 h-4" /> Configurer à partir des horaires généraux
          </button>
        </div>
      )}
    </div>
  );
}
