"use client";

import { Clock, Gift, Moon } from "lucide-react";
import { Branch, isMinuteInWindow, localMinutes, parseTimeInput } from "@/lib/delivery";

/** Réglage « livraison gratuite » d'une branche dans le formulaire (heures au format HH:MM). */
export interface FreeBranchDraft {
  enabled: boolean;
  start: string;
  end: string;
}

export interface FreeDeliveryDraft {
  enabled: boolean;
  branches: Record<string, FreeBranchDraft>;
}

const timeInputClass =
  "w-full sm:w-32 px-3 py-2 rounded-xl border border-border bg-surface text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-600 disabled:opacity-60 disabled:cursor-not-allowed";

/**
 * Paramètres → Livraison → Livraison gratuite : interrupteur général du restaurant et créneau
 * par branche (une, plusieurs ou toutes). Enregistré avec le bouton « Enregistrer les modifications ».
 */
export function FreeDeliveryPanel({
  branches,
  draft,
  disabled,
  timeZone,
  errors,
  onChange,
}: {
  branches: Branch[];
  draft: FreeDeliveryDraft;
  disabled: boolean;
  timeZone: string;
  /** Erreurs de validation par branche (clé = slug) ou générale (clé « _all »). */
  errors: Record<string, string>;
  onChange: (next: FreeDeliveryDraft) => void;
}) {
  const setBranch = (id: string, patch: Partial<FreeBranchDraft>) =>
    onChange({
      ...draft,
      branches: { ...draft.branches, [id]: { ...draft.branches[id], ...patch } },
    });

  const selectedCount = branches.filter((b) => draft.branches[b.id]?.enabled).length;
  const allSelected = branches.length > 0 && selectedCount === branches.length;
  const nowMinutes = localMinutes(new Date(), timeZone);

  return (
    <section className="space-y-5" aria-labelledby="free-delivery-title">
      <div className="space-y-1">
        <h2 id="free-delivery-title" className="flex items-center gap-3 text-lg font-bold text-foreground">
          <Gift className="w-5 h-5 text-emerald-700 dark:text-emerald-500" />
          <span>Livraison gratuite</span>
        </h2>
        <p className="text-xs text-muted">
          Pendant le créneau choisi, les frais de livraison des branches sélectionnées passent automatiquement à 0.
          En dehors, les frais habituels de chaque zone s&apos;appliquent (ils ne sont jamais modifiés). Heures du
          restaurant : <span className="font-semibold">{timeZone}</span> (Entreprise → Fuseau horaire).
        </p>
      </div>

      <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-foreground cursor-pointer">
        <input
          type="checkbox"
          className="w-4 h-4 rounded accent-emerald-700 cursor-pointer disabled:cursor-not-allowed"
          checked={draft.enabled}
          disabled={disabled}
          onChange={(e) => onChange({ ...draft, enabled: e.target.checked })}
        />
        Activer la livraison gratuite
      </label>

      {!draft.enabled ? (
        <p className="text-xs text-muted">
          Livraison gratuite désactivée : les frais habituels s&apos;appliquent dans toutes les branches. Les créneaux
          déjà configurés sont conservés.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-foreground">Branches concernées</p>
            {branches.length > 1 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    ...draft,
                    branches: Object.fromEntries(
                      branches.map((b) => [b.id, { ...draft.branches[b.id], enabled: !allSelected }])
                    ),
                  })
                }
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-500 hover:underline disabled:opacity-50"
              >
                {allSelected ? "Désélectionner toutes les branches" : "Sélectionner toutes les branches"}
              </button>
            )}
          </div>

          {errors._all && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400" role="alert">
              {errors._all}
            </p>
          )}

          <ul className="space-y-3">
            {branches.map((b) => {
              const row = draft.branches[b.id] ?? { enabled: false, start: "", end: "" };
              const start = parseTimeInput(row.start);
              const end = parseTimeInput(row.end);
              const complete = start !== null && end !== null;
              const crossesMidnight = complete && start > end;
              const allDay = complete && start === end;
              const activeNow = row.enabled && complete && isMinuteInWindow(nowMinutes, start, end);
              const error = errors[b.id];
              return (
                <li
                  key={b.id}
                  className={`p-4 rounded-xl border bg-surface shadow-sm space-y-3 ${
                    error ? "border-red-500/60" : row.enabled ? "border-emerald-600/50" : "border-border"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 text-sm font-bold text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded accent-emerald-700 cursor-pointer disabled:cursor-not-allowed"
                        checked={row.enabled}
                        disabled={disabled}
                        onChange={(e) => setBranch(b.id, { enabled: e.target.checked })}
                      />
                      {b.name}
                      {!b.isActive && <span className="text-[11px] font-normal text-muted">(branche fermée)</span>}
                      {!b.deliveryEnabled && (
                        <span className="text-[11px] font-normal text-muted">(livraison désactivée)</span>
                      )}
                    </label>
                    {activeNow && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                        Gratuite en ce moment
                      </span>
                    )}
                  </div>

                  {row.enabled && (
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                      <div>
                        <label htmlFor={`free-start-${b.id}`} className="block text-xs font-semibold text-muted mb-1">
                          Heure de début
                        </label>
                        <input
                          id={`free-start-${b.id}`}
                          type="time"
                          value={row.start}
                          disabled={disabled}
                          onChange={(e) => setBranch(b.id, { start: e.target.value })}
                          className={timeInputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`free-end-${b.id}`} className="block text-xs font-semibold text-muted mb-1">
                          Heure de fin
                        </label>
                        <input
                          id={`free-end-${b.id}`}
                          type="time"
                          value={row.end}
                          disabled={disabled}
                          onChange={(e) => setBranch(b.id, { end: e.target.value })}
                          className={timeInputClass}
                        />
                      </div>
                      {complete && (
                        <p className="text-xs text-muted flex items-center gap-1.5 sm:pb-2.5">
                          {crossesMidnight ? (
                            <>
                              <Moon className="w-3.5 h-3.5 shrink-0" /> De {row.start} à {row.end} le lendemain
                              (traverse minuit)
                            </>
                          ) : allDay ? (
                            <>
                              <Clock className="w-3.5 h-3.5 shrink-0" /> Toute la journée (même heure de début et de fin)
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5 shrink-0" /> De {row.start} à {row.end}
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  )}

                  {error && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400" role="alert">
                      {error}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
