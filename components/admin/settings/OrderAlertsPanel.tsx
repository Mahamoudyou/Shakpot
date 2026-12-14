"use client";

import { useState } from "react";
import { BellRing, Check, Loader2, Play } from "lucide-react";
import { useOrderAlerts, OrderAlertDeviceControls } from "@/components/admin/OrderAlerts";
import { ORDER_ALERT_SOUNDS, OrderAlertSound } from "@/lib/orderAlerts";
import type { SettingsSectionProps } from "./settingsSections";

/**
 * Paramètres → Entreprise → Alertes de nouvelles commandes (V5.14), tout en bas de la section.
 * Réglage commun à tout le personnel du restaurant (enregistré dans Supabase) : sonnerie activée ou
 * non, et choix parmi les 3 sonneries du site. Plus les réglages propres à CET appareil.
 */
export function OrderAlertsPanel({ canEdit, onNotify }: SettingsSectionProps) {
  const alerts = useOrderAlerts();
  const [draft, setDraft] = useState<{ enabled: boolean; sound: OrderAlertSound } | null>(null);
  const [saving, setSaving] = useState(false);
  if (!alerts) return null;

  const current = draft ?? alerts.settings;
  const dirty =
    draft !== null && (draft.enabled !== alerts.settings.enabled || draft.sound !== alerts.settings.sound);
  const disabled = !canEdit || saving;

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    const result = await alerts.saveSettings(draft);
    setSaving(false);
    if (result.ok) {
      setDraft(null);
      onNotify("Alertes de commandes enregistrées : tout le personnel est à jour.");
    } else {
      onNotify(result.error || "L'enregistrement a échoué.", "error");
    }
  };

  return (
    <section className="p-5 rounded-2xl border border-border bg-surface space-y-5">
      <div>
        <h3 className="text-base font-bold text-foreground flex items-center gap-2">
          <BellRing className="w-4 h-4 text-emerald-600" />
          Alertes de nouvelles commandes
        </h3>
        <p className="text-xs text-muted mt-1">
          Chaque nouvelle commande sonne sur les appareils de l&apos;Admin et du Staff connectés, jusqu&apos;à ce que
          sa réception soit confirmée dans la page Commandes. L&apos;envoi des commandes par WhatsApp ne change pas.
        </p>
      </div>

      <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border cursor-pointer">
        <span className="text-sm font-semibold text-foreground">Sonnerie et notifications activées</span>
        <input
          type="checkbox"
          className="w-5 h-5 accent-emerald-600 cursor-pointer"
          checked={current.enabled}
          disabled={disabled}
          onChange={(e) => setDraft({ ...current, enabled: e.target.checked })}
        />
      </label>

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">Sonnerie</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {ORDER_ALERT_SOUNDS.map((s) => {
            const selected = current.sound === s.id;
            return (
              <div
                key={s.id}
                className={`rounded-xl border-2 p-3 flex flex-col gap-2 ${
                  selected ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30" : "border-border"
                }`}
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setDraft({ ...current, sound: s.id })}
                  aria-pressed={selected}
                  className="text-left disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold text-foreground">
                    {selected && <Check className="w-4 h-4 text-emerald-600" />}
                    {s.label}
                  </span>
                  <span className="block text-[11px] text-muted mt-0.5">{s.description}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void alerts.previewSound(s.id)}
                  className="self-start inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-bold text-foreground hover:bg-surface-hover"
                  aria-label={`Écouter la sonnerie ${s.label}`}
                >
                  <Play className="w-3.5 h-3.5" />
                  Écouter
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!dirty || saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Enregistrer
          </button>
          {dirty && (
            <button
              type="button"
              onClick={() => setDraft(null)}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted hover:text-foreground"
            >
              Annuler
            </button>
          )}
        </div>
      )}

      <OrderAlertDeviceControls onNotify={onNotify} />
    </section>
  );
}
