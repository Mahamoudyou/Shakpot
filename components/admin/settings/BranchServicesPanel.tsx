"use client";

import { useState } from "react";
import { AlertTriangle, Bike, Check, Loader2, Package, Store, Utensils, X } from "lucide-react";
import { useDelivery } from "@/lib/context/DeliveryContext";
import { Branch, BranchServices } from "@/lib/delivery";
import type { SettingsSectionProps } from "./settingsSections";

/**
 * Paramètres → Entreprise → Options de service (V5.12).
 * Livraison / Sur place / À emporter se règlent indépendamment pour CHAQUE branche du restaurant
 * (branches lues dans Supabase, jamais codées en dur). Le serveur (create_order_with_items)
 * applique les mêmes règles : une option désactivée ne peut pas être utilisée pour commander.
 */

const SERVICES = [
  { key: "delivery", label: "Livraison", icon: Bike },
  { key: "dineIn", label: "Sur place", icon: Utensils },
  { key: "takeaway", label: "À emporter", icon: Package },
] as const;

const servicesOf = (b: Branch): BranchServices => ({
  delivery: b.deliveryEnabled,
  dineIn: b.dineInEnabled,
  takeaway: b.takeawayEnabled,
});

const sameServices = (a: BranchServices, b: BranchServices) =>
  a.delivery === b.delivery && a.dineIn === b.dineIn && a.takeaway === b.takeaway;

export function BranchServicesPanel({ canEdit, onNotify }: SettingsSectionProps) {
  const { branches, isLoaded, setBranchServices } = useDelivery();
  const [pickedBranch, setPickedBranch] = useState<string | null>(null);
  // Modifications en cours, par branche (non enregistrées)
  const [drafts, setDrafts] = useState<Record<string, BranchServices>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const branch = branches.find((b) => b.id === pickedBranch) ?? branches[0] ?? null;
  const draftOf = (b: Branch) => drafts[b.id] ?? servicesOf(b);
  const isDirty = (b: Branch) => drafts[b.id] !== undefined && !sameServices(drafts[b.id], servicesOf(b));

  const current = branch ? draftOf(branch) : null;
  const disabled = !canEdit || savingId !== null;
  const noneEnabled = current !== null && !current.delivery && !current.dineIn && !current.takeaway;

  const toggle = (key: keyof BranchServices) => {
    if (!branch || !current) return;
    setDrafts((prev) => ({ ...prev, [branch.id]: { ...current, [key]: !current[key] } }));
  };

  const handleSave = async () => {
    if (!branch || !current) return;
    setSavingId(branch.id);
    const result = await setBranchServices(branch.id, current);
    setSavingId(null);
    if (result.ok) {
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[branch.id];
        return next;
      });
      onNotify(`Options de service de ${branch.name} enregistrées : le panier est à jour.`);
    } else {
      onNotify(result.error || "L'enregistrement a échoué.", "error");
    }
  };

  const handleCancel = () => {
    if (!branch) return;
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[branch.id];
      return next;
    });
  };

  return (
    <section className="@container p-5 rounded-2xl border border-border bg-surface space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground">Options de Service</h3>
        <p className="text-xs text-muted mt-1">
          Choisissez une branche, puis activez ou désactivez chaque mode de commande pour elle seule. Les clients ne
          voient que les modes de la branche qu&apos;ils ont choisie. « Livraison » est le même réglage que dans
          Paramètres → Livraison.
        </p>
      </div>

      {!isLoaded ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement des branches…
        </p>
      ) : branches.length === 0 ? (
        <p className="text-sm text-muted bg-surface-hover p-4 rounded-xl border border-border">
          Aucune branche n&apos;est enregistrée pour ce restaurant.
        </p>
      ) : (
        <>
          {/* Choix de la branche */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Branches">
            {branches.map((b) => {
              const active = branch?.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPickedBranch(b.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${
                    active
                      ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-600/20"
                      : "border-border text-foreground hover:bg-surface-hover"
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" />
                  <span>{b.name}</span>
                  {isDirty(b) && (
                    <span className="w-2 h-2 rounded-full bg-amber-500" title="Modifications non enregistrées" />
                  )}
                  {!b.isActive && <span className="text-[11px] text-muted">(branche fermée)</span>}
                </button>
              );
            })}
          </div>

          {branch && current && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 @2xl:grid-cols-3 gap-3">
                {SERVICES.map(({ key, label, icon: Icon }) => {
                  const on = current[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${label} — branche ${branch.name}`}
                      disabled={disabled}
                      onClick={() => toggle(key)}
                      className={`flex items-center gap-3 p-4 rounded-2xl border text-left transition-all disabled:cursor-not-allowed ${
                        on
                          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30"
                          : "border-border bg-surface hover:bg-surface-hover"
                      } ${disabled && !savingId ? "opacity-70" : ""}`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          on ? "bg-emerald-600 text-white" : "bg-surface-hover text-muted"
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-bold text-foreground">{label}</span>
                        <span
                          className={`block text-xs font-semibold ${
                            on ? "text-emerald-700 dark:text-emerald-400" : "text-muted"
                          }`}
                        >
                          {on ? "Activé" : "Désactivé"}
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${
                          on ? "bg-emerald-600" : "bg-border"
                        }`}
                      >
                        <span
                          className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all ${
                            on ? "left-5" : "left-1"
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              {noneEnabled && (
                <p className="flex items-start gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-500/30 rounded-xl p-3">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Aucun mode activé : les clients de {branch.name} ne pourront plus passer de commande en ligne.
                </p>
              )}

              {canEdit && (
                <div className="flex flex-col @md:flex-row @md:items-center @md:justify-end gap-3">
                  {isDirty(branch) && savingId === null && (
                    <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold @md:mr-auto">
                      Modifications non enregistrées pour {branch.name}
                    </p>
                  )}
                  {isDirty(branch) && (
                    <button
                      type="button"
                      onClick={handleCancel}
                      disabled={savingId !== null}
                      className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground hover:bg-surface-hover disabled:opacity-50"
                    >
                      Annuler
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={!isDirty(branch) || savingId !== null}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {savingId === branch.id && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Enregistrer pour {branch.name}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Vue d'ensemble de toutes les branches (valeurs enregistrées) */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">Options de service enregistrées par branche</caption>
              <thead>
                <tr className="bg-surface-hover text-xs uppercase tracking-wider text-muted">
                  <th scope="col" className="text-left font-bold px-4 py-2.5">Branche</th>
                  {SERVICES.map((s) => (
                    <th key={s.key} scope="col" className="text-center font-bold px-3 py-2.5 whitespace-nowrap">
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => {
                  const saved = servicesOf(b);
                  return (
                    <tr key={b.id} className="border-t border-border">
                      <th scope="row" className="text-left font-semibold text-foreground px-4 py-2.5 whitespace-nowrap">
                        {b.name}
                        {!b.isActive && <span className="ml-1 text-[11px] font-normal text-muted">(fermée)</span>}
                      </th>
                      {SERVICES.map((s) => (
                        <td key={s.key} className="text-center px-3 py-2.5">
                          {saved[s.key] ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 text-xs font-bold">
                              <Check className="w-4 h-4" /> Activé
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-muted text-xs font-semibold">
                              <X className="w-4 h-4" /> Désactivé
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
